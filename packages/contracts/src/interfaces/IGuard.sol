// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IGuard
/// @notice Types, events and errors of the Canopy Guard.
/// @dev Names are passed DNS-encoded and identified in storage by their ENS namehash ("node").
interface IGuard {
    struct Budget {
        uint128 limit;
        uint128 spent;
        uint128 autoLimit;
        uint64 period;
        uint64 periodStart;
        bool exists;
    }

    struct Payee {
        bool allowed;
        address accepted;
        address pending;
        uint64 pendingSince;
    }

    struct Proposal {
        bytes agentName;
        bytes payeeName;
        uint256 amount;
    }

    /// @notice The token a payee wants to receive and the Uniswap pool fee tier to swap through.
    struct SwapPreference {
        address token;
        uint24 poolFee;
    }

    event PaidWithSwap(
        bytes32 indexed agentNode,
        bytes32 indexed payeeNode,
        address indexed to,
        uint256 amountIn,
        address tokenOut,
        uint256 amountOut,
        uint256 fee
    );
    event PayeeTokenSet(bytes32 indexed payeeNode, address token, uint24 poolFee);
    event SwapRouterSet(address router);

    error AboveAutoLimit(bytes32 node, uint256 autoLimit);
    error AutoLimitExceedsParent(uint128 autoLimit, uint128 parentAutoLimit);
    error NoPayeeToken(bytes32 payeeNode);
    error SwapDisabled();

    event Allocated(
        bytes32 indexed parentNode,
        bytes32 indexed childNode,
        bytes childName,
        uint128 limit,
        uint64 period,
        uint128 autoLimit
    );
    event Paid(
        bytes32 indexed agentNode,
        bytes32 indexed payeeNode,
        address indexed to,
        uint256 amount,
        uint256 fee
    );
    event Proposed(
        uint256 indexed id, bytes32 indexed agentNode, bytes32 indexed payeeNode, uint256 amount
    );
    event Approved(uint256 indexed id, address indexed by);
    event Rejected(uint256 indexed id, address indexed by);
    event PayeeAllowed(bytes32 indexed payeeNode, bytes payeeName, bool allowed, address accepted);
    event PayeeChangeNoted(bytes32 indexed payeeNode, address pending, uint64 acceptableAt);
    event PayeeChangeAccepted(bytes32 indexed payeeNode, address accepted);
    event FeeSet(uint16 feeBps, address feeVault);
    event RootBudgetSet(uint128 limit, uint64 period);

    /// @notice The caller is not the address the name resolves to.
    error NotController(bytes32 node);
    /// @notice The name has no budget in this Guard.
    error UnknownName(bytes32 node);
    /// @notice The child name is not exactly one label below the parent name.
    error NotDirectChild();
    /// @notice A child cannot be given a larger limit than its parent.
    error ExceedsParent(uint128 requested, uint128 parentLimit);
    /// @notice The payment does not fit in the budget of `node` for the current period.
    error OverBudget(bytes32 node, uint256 remaining);
    /// @notice A name between the agent and the root no longer resolves to an address.
    error AncestorRevoked(bytes32 node);
    /// @notice The payee name is not on the allow list.
    error PayeeNotAllowed(bytes32 payeeNode);
    /// @notice The payee name does not resolve to an address.
    error PayeeUnresolved(bytes32 payeeNode);
    /// @notice The payee name resolves to a different address than the accepted one.
    error PayeeChanged(bytes32 payeeNode, address accepted, address current);
    /// @notice The changed payee address cannot be accepted before `acceptableAt`.
    error CooldownActive(uint64 acceptableAt);
    error UnknownProposal(uint256 id);
    error ZeroAmount();
    error ZeroPeriod();
    error FeeTooHigh(uint16 feeBps);
    error FeeVaultRequired();
}
