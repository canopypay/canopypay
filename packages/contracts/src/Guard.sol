// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {Budgets} from "./guard/Budgets.sol";
import {EnsAuthority} from "./guard/EnsAuthority.sol";
import {Payees} from "./guard/Payees.sol";
import {IUniversalResolver} from "./interfaces/IUniversalResolver.sol";
import {ISwapRouter02} from "./interfaces/uniswap/IUniswapV3.sol";
import {EnsName} from "./libraries/EnsName.sol";

/// @title Guard
/// @notice Holds an organisation's funds and pays out only as its ENS name tree allows.
/// @dev Invariant: an agent can never spend more than its parent name allowed, and can only
/// pay a name. Composed of three modules: `EnsAuthority` (who controls a name), `Budgets`
/// (how much a name may spend) and `Payees` (which names may be paid). This contract adds
/// the treasury, payments, proposals and the protocol fee.
contract Guard is Budgets, Payees {
    using SafeERC20 for IERC20;
    using EnsName for bytes;

    uint16 public constant MAX_FEE_BPS = 100;
    uint256 private constant BPS_DENOMINATOR = 10_000;

    IERC20 public immutable TOKEN;

    uint16 public feeBps;
    address public feeVault;
    uint256 public proposalCount;
    /// @notice Uniswap v3 router used by `payWithSwap`. Zero disables swapping.
    ISwapRouter02 public swapRouter;

    mapping(uint256 id => Proposal) private _proposals;

    constructor(
        address owner_,
        IUniversalResolver universalResolver,
        IERC20 token,
        bytes memory rootName_,
        uint128 rootLimit,
        uint64 rootPeriod,
        uint64 payeeCooldown
    )
        EnsAuthority(owner_, universalResolver)
        Budgets(rootName_, rootLimit, rootPeriod)
        Payees(payeeCooldown)
    {
        TOKEN = token;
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
        (bytes32 agentNode, Budget storage agentBudget) = _authorizeAgent(agentName, amount);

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

    /// @notice Pays a payee in the token it prefers by swapping the treasury token on Uniswap.
    /// @dev The budget is charged `amountIn` in the treasury token. Only for amounts within the
    /// agent's automatic limit; larger payments go through `pay` and its approval.
    /// @param minOut Least amount of the payee's token that must arrive, or the call reverts.
    function payWithSwap(
        bytes calldata agentName,
        bytes calldata payeeName,
        uint256 amountIn,
        uint256 minOut
    ) external whenNotPaused returns (uint256 amountOut) {
        (bytes32 agentNode, Budget storage agentBudget) = _authorizeAgent(agentName, amountIn);
        if (amountIn > agentBudget.autoLimit) {
            revert AboveAutoLimit(agentNode, agentBudget.autoLimit);
        }
        if (address(swapRouter) == address(0)) revert SwapDisabled();

        (bytes32 payeeNode, address to) = _payeeAddress(payeeName);
        SwapPreference memory preference = payeeTokenOf(payeeNode);
        if (preference.token == address(0)) revert NoPayeeToken(payeeNode);

        _charge(agentName, agentNode, amountIn);
        uint256 fee = (amountIn * feeBps) / BPS_DENOMINATOR;

        TOKEN.forceApprove(address(swapRouter), amountIn - fee);
        amountOut = swapRouter.exactInputSingle(
            ISwapRouter02.ExactInputSingleParams({
                tokenIn: address(TOKEN),
                tokenOut: preference.token,
                fee: preference.poolFee,
                recipient: to,
                amountIn: amountIn - fee,
                amountOutMinimum: minOut,
                sqrtPriceLimitX96: 0
            })
        );
        emit PaidWithSwap(agentNode, payeeNode, to, amountIn, preference.token, amountOut, fee);

        if (fee != 0) TOKEN.safeTransfer(feeVault, fee);
    }

    /// @notice Executes a proposal. Callable by the owner, or by the controller of a name above
    /// the proposer that may itself pay the amount without asking. A name whose own automatic
    /// limit is lower cannot approve it, or it could approve what it may not pay alone.
    function approve(uint256 id) external whenNotPaused {
        Proposal memory proposal = _takeProposal(id, true);
        bytes32 agentNode = proposal.agentName.namehash();
        if (_resolve(proposal.agentName, agentNode) == address(0)) {
            revert AncestorRevoked(agentNode);
        }

        _execute(proposal.agentName, agentNode, proposal.payeeName, proposal.amount);
        emit Approved(id, msg.sender);
    }

    /// @notice Discards a proposal. Callable by the controller of the proposer's parent name.
    function reject(uint256 id) external {
        _takeProposal(id, false);
        emit Rejected(id, msg.sender);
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

    function setSwapRouter(ISwapRouter02 router) external onlyOwner {
        swapRouter = router;
        emit SwapRouterSet(address(router));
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

    function proposalOf(uint256 id) external view returns (Proposal memory) {
        return _proposals[id];
    }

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

    /// @dev The caller must be the address the agent's name resolves to.
    function _authorizeAgent(bytes calldata agentName, uint256 amount)
        private
        view
        returns (bytes32 agentNode, Budget storage agentBudget)
    {
        if (amount == 0) revert ZeroAmount();

        agentNode = agentName.namehash();
        agentBudget = _budgets[agentNode];
        if (!agentBudget.exists) revert UnknownName(agentNode);
        if (msg.sender != _resolve(agentName, agentNode)) revert NotController(agentNode);
    }

    function _takeProposal(uint256 id, bool isApproval) private returns (Proposal memory proposal) {
        proposal = _proposals[id];
        if (proposal.amount == 0) revert UnknownProposal(id);

        bytes memory parentName = proposal.agentName.parent();
        bytes32 parentNode = parentName.namehash();
        if (isApproval && msg.sender != owner()) {
            if (!_mayApprove(parentName, parentNode, proposal.amount)) {
                revert NotController(parentNode);
            }
        } else {
            _requireControllerOrOwner(parentName, parentNode);
        }
        delete _proposals[id];
    }

    /// @dev Walks up from the proposer's parent to the root, looking for a name the caller
    /// controls whose automatic limit covers `amount`.
    function _mayApprove(bytes memory name, bytes32 node, uint256 amount)
        private
        view
        returns (bool)
    {
        while (true) {
            if (amount <= _budgets[node].autoLimit && msg.sender == _resolve(name, node)) {
                return true;
            }
            if (node == ROOT_NODE) return false;
            name = name.parent();
            node = name.namehash();
        }
        return false;
    }
}
