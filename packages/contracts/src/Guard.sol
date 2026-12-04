// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

import {IGuard} from "./interfaces/IGuard.sol";
import {IUniversalResolver} from "./interfaces/IUniversalResolver.sol";
import {EnsName} from "./libraries/EnsName.sol";

/// @title Guard
/// @notice Holds an organisation's funds and pays out only as its ENS name tree allows.
/// @dev Invariant: an agent can never spend more than its parent name allowed, and can only
/// pay a name. Authority is read from ENS at call time: the controller of a name is the
/// address that name resolves to.
contract Guard is IGuard, Ownable, Pausable {
    using SafeERC20 for IERC20;
    using EnsName for bytes;

    uint16 public constant MAX_FEE_BPS = 100;
    uint256 private constant BPS_DENOMINATOR = 10_000;
    bytes4 private constant ADDR_SELECTOR = bytes4(keccak256("addr(bytes32)"));

    IUniversalResolver public immutable UNIVERSAL_RESOLVER;
    IERC20 public immutable TOKEN;
    bytes32 public immutable ROOT_NODE;
    /// @notice Seconds a changed payee address must stay unchanged before it is accepted.
    uint64 public immutable PAYEE_COOLDOWN;

    bytes public rootName;
    uint16 public feeBps;
    address public feeVault;
    uint256 public proposalCount;

    mapping(bytes32 node => Budget) private _budgets;
    mapping(bytes32 node => Payee) private _payees;
    mapping(uint256 id => Proposal) private _proposals;

    constructor(
        address owner_,
        IUniversalResolver universalResolver,
        IERC20 token,
        bytes memory rootName_,
        uint128 rootLimit,
        uint64 rootPeriod,
        uint64 payeeCooldown
    ) Ownable(owner_) {
        if (rootPeriod == 0) revert ZeroPeriod();

        UNIVERSAL_RESOLVER = universalResolver;
        TOKEN = token;
        ROOT_NODE = rootName_.namehash();
        PAYEE_COOLDOWN = payeeCooldown;
        rootName = rootName_;

        _budgets[ROOT_NODE] = Budget({
            limit: rootLimit,
            spent: 0,
            autoLimit: rootLimit,
            period: rootPeriod,
            periodStart: uint64(block.timestamp),
            exists: true
        });
    }

    // ---------------------------------------------------------------------
    // Budgets
    // ---------------------------------------------------------------------

    /// @notice Gives `childName` a budget carved from `parentName`. A limit of zero revokes it.
    /// @dev Callable by the address `parentName` resolves to, or by the owner.
    function allocate(
        bytes calldata parentName,
        bytes calldata childName,
        uint128 limit,
        uint64 period,
        uint128 autoLimit
    ) external whenNotPaused {
        bytes32 parentNode = parentName.namehash();
        Budget storage parentBudget = _budgets[parentNode];
        if (!parentBudget.exists) revert UnknownName(parentNode);
        _requireControllerOrOwner(parentName, parentNode);

        if (!EnsName.isDirectChildOf(childName, parentName)) revert NotDirectChild();
        if (limit > parentBudget.limit) revert ExceedsParent(limit, parentBudget.limit);
        if (period == 0) revert ZeroPeriod();

        bytes32 childNode = childName.namehash();
        Budget storage childBudget = _budgets[childNode];
        if (!childBudget.exists) {
            childBudget.exists = true;
            childBudget.periodStart = uint64(block.timestamp);
        }
        childBudget.limit = limit;
        childBudget.period = period;
        childBudget.autoLimit = autoLimit;

        emit Allocated(parentNode, childNode, childName, limit, period, autoLimit);
    }

    function setRootBudget(uint128 limit, uint64 period) external onlyOwner {
        if (period == 0) revert ZeroPeriod();
        Budget storage rootBudget = _budgets[ROOT_NODE];
        rootBudget.limit = limit;
        rootBudget.autoLimit = limit;
        rootBudget.period = period;
        emit RootBudgetSet(limit, period);
    }

    // ---------------------------------------------------------------------
    // Payments
    // ---------------------------------------------------------------------

    /// @notice Pays `amount` from the agent's budget to the address `payeeName` resolves to.
    /// @dev Callable only by the address `agentName` resolves to. Amounts above the agent's
    /// automatic limit are stored as a proposal for the parent name's controller.
    /// @return proposalId Zero when paid immediately, otherwise the id of the proposal.
    function pay(bytes calldata agentName, bytes calldata payeeName, uint256 amount)
        external
        whenNotPaused
        returns (uint256 proposalId)
    {
        if (amount == 0) revert ZeroAmount();

        bytes32 agentNode = agentName.namehash();
        Budget storage agentBudget = _budgets[agentNode];
        if (!agentBudget.exists) revert UnknownName(agentNode);
        if (msg.sender != _resolve(agentName, agentNode)) revert NotController(agentNode);

        if (amount <= agentBudget.autoLimit) {
            _execute(agentName, agentNode, payeeName, amount);
            return 0;
        }

        // A proposal that could never be approved is refused now rather than stored.
        uint256 remaining = _remaining(agentBudget);
        if (amount > remaining) revert OverBudget(agentNode, remaining);
        (bytes32 payeeNode,) = _payeeAddress(payeeName);
        proposalId = ++proposalCount;
        _proposals[proposalId] =
            Proposal({agentName: agentName, payeeName: payeeName, amount: amount});
        emit Proposed(proposalId, agentNode, payeeNode, amount);
    }

    /// @notice Executes a proposal. Callable by the controller of the proposer's parent name.
    function approve(uint256 id) external whenNotPaused {
        Proposal memory proposal = _takeProposal(id);
        bytes32 agentNode = proposal.agentName.namehash();
        if (_resolve(proposal.agentName, agentNode) == address(0)) {
            revert AncestorRevoked(agentNode);
        }

        _execute(proposal.agentName, agentNode, proposal.payeeName, proposal.amount);
        emit Approved(id, msg.sender);
    }

    /// @notice Discards a proposal. Callable by the controller of the proposer's parent name.
    function reject(uint256 id) external {
        _takeProposal(id);
        emit Rejected(id, msg.sender);
    }

    // ---------------------------------------------------------------------
    // Payees
    // ---------------------------------------------------------------------

    /// @notice Adds or removes a payee name. Adding records the address it resolves to now.
    function setPayeeAllowed(bytes calldata payeeName, bool allowed) external onlyOwner {
        bytes32 payeeNode = payeeName.namehash();
        address accepted;
        if (allowed) {
            accepted = _resolve(payeeName, payeeNode);
            if (accepted == address(0)) revert PayeeUnresolved(payeeNode);
        }
        _payees[payeeNode] =
            Payee({allowed: allowed, accepted: accepted, pending: address(0), pendingSince: 0});
        emit PayeeAllowed(payeeNode, payeeName, allowed, accepted);
    }

    /// @notice Notes a changed payee address, or accepts it once the cooldown has passed.
    /// @dev Anyone may call this. A changed address is unpayable until it has been noted and
    /// has then stayed the same for `PAYEE_COOLDOWN` seconds.
    function refreshPayee(bytes calldata payeeName) external {
        bytes32 payeeNode = payeeName.namehash();
        Payee storage payee = _payees[payeeNode];
        if (!payee.allowed) revert PayeeNotAllowed(payeeNode);

        address current = _resolve(payeeName, payeeNode);
        if (current == address(0)) revert PayeeUnresolved(payeeNode);

        if (current == payee.accepted) {
            payee.pending = address(0);
            payee.pendingSince = 0;
            return;
        }

        if (current != payee.pending) {
            payee.pending = current;
            payee.pendingSince = uint64(block.timestamp);
            emit PayeeChangeNoted(payeeNode, current, payee.pendingSince + PAYEE_COOLDOWN);
            return;
        }

        uint64 acceptableAt = payee.pendingSince + PAYEE_COOLDOWN;
        if (block.timestamp < acceptableAt) revert CooldownActive(acceptableAt);

        payee.accepted = current;
        payee.pending = address(0);
        payee.pendingSince = 0;
        emit PayeeChangeAccepted(payeeNode, current);
    }

    // ---------------------------------------------------------------------
    // Owner
    // ---------------------------------------------------------------------

    function setFee(uint16 feeBps_, address feeVault_) external onlyOwner {
        if (feeBps_ > MAX_FEE_BPS) revert FeeTooHigh(feeBps_);
        if (feeBps_ != 0 && feeVault_ == address(0)) revert FeeVaultRequired();
        feeBps = feeBps_;
        feeVault = feeVault_;
        emit FeeSet(feeBps_, feeVault_);
    }

    function withdraw(address to, uint256 amount) external onlyOwner {
        TOKEN.safeTransfer(to, amount);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    function budgetOf(bytes32 node) external view returns (Budget memory) {
        return _budgets[node];
    }

    function payeeOf(bytes32 node) external view returns (Payee memory) {
        return _payees[node];
    }

    function proposalOf(uint256 id) external view returns (Proposal memory) {
        return _proposals[id];
    }

    // ---------------------------------------------------------------------
    // Internals
    // ---------------------------------------------------------------------

    function _execute(
        bytes memory agentName,
        bytes32 agentNode,
        bytes memory payeeName,
        uint256 amount
    ) private {
        (bytes32 payeeNode, address to) = _payeeAddress(payeeName);
        _charge(agentName, agentNode, amount);

        uint256 fee = (amount * feeBps) / BPS_DENOMINATOR;
        emit Paid(agentNode, payeeNode, to, amount, fee);

        TOKEN.safeTransfer(to, amount - fee);
        if (fee != 0) TOKEN.safeTransfer(feeVault, fee);
    }

    /// @dev Charges `amount` to the agent and to every ancestor up to the root. Each ancestor
    /// must still resolve to an address, so removing a name cuts off the branch below it.
    function _charge(bytes memory agentName, bytes32 agentNode, uint256 amount) private {
        bytes memory name = agentName;
        bytes32 node = agentNode;

        while (true) {
            Budget storage budget = _budgets[node];
            if (!budget.exists) revert UnknownName(node);
            if (node != agentNode && _resolve(name, node) == address(0)) {
                revert AncestorRevoked(node);
            }

            uint256 remaining = _remaining(budget);
            if (amount > remaining) revert OverBudget(node, remaining);
            if (_periodElapsed(budget)) {
                budget.periodStart = uint64(block.timestamp);
                budget.spent = 0;
            }
            // Safe: amount <= remaining <= type(uint128).max.
            budget.spent += uint128(amount);

            if (node == ROOT_NODE) return;
            name = name.parent();
            node = name.namehash();
        }
    }

    function _takeProposal(uint256 id) private returns (Proposal memory proposal) {
        proposal = _proposals[id];
        if (proposal.amount == 0) revert UnknownProposal(id);

        bytes memory parentName = proposal.agentName.parent();
        _requireControllerOrOwner(parentName, parentName.namehash());
        delete _proposals[id];
    }

    /// @dev What is left of the budget in the current period.
    function _remaining(Budget storage budget) private view returns (uint256) {
        if (_periodElapsed(budget)) return budget.limit;
        return budget.limit > budget.spent ? budget.limit - budget.spent : 0;
    }

    function _periodElapsed(Budget storage budget) private view returns (bool) {
        return block.timestamp >= uint256(budget.periodStart) + budget.period;
    }

    function _requireControllerOrOwner(bytes memory name, bytes32 node) private view {
        if (msg.sender != owner() && msg.sender != _resolve(name, node)) {
            revert NotController(node);
        }
    }

    function _payeeAddress(bytes memory payeeName)
        private
        view
        returns (bytes32 payeeNode, address current)
    {
        payeeNode = payeeName.namehash();
        Payee storage payee = _payees[payeeNode];
        if (!payee.allowed) revert PayeeNotAllowed(payeeNode);

        current = _resolve(payeeName, payeeNode);
        if (current == address(0)) revert PayeeUnresolved(payeeNode);
        if (current != payee.accepted) revert PayeeChanged(payeeNode, payee.accepted, current);
    }

    /// @dev Returns the zero address when the name has no address record or resolution fails.
    function _resolve(bytes memory name, bytes32 node) private view returns (address) {
        try UNIVERSAL_RESOLVER.resolve(name, abi.encodeWithSelector(ADDR_SELECTOR, node)) returns (
            bytes memory result, address
        ) {
            if (result.length != 32) return address(0);
            return address(uint160(uint256(bytes32(result))));
        } catch {
            return address(0);
        }
    }
}
