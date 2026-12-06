// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

import {EnsName} from "../libraries/EnsName.sol";
import {EnsAuthority} from "./EnsAuthority.sol";

/// @title Budgets
/// @notice A spending allowance per name, charged at every ancestor up to the root.
/// @dev Invariant: a name can never spend more than the name above it allowed.
abstract contract Budgets is EnsAuthority, Pausable {
    using EnsName for bytes;

    bytes32 public immutable ROOT_NODE;

    bytes public rootName;

    mapping(bytes32 node => Budget) internal _budgets;

    constructor(bytes memory rootName_, uint128 rootLimit, uint64 rootPeriod) {
        if (rootPeriod == 0) revert ZeroPeriod();

        ROOT_NODE = rootName_.namehash();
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

    /// @notice Gives `childName` a budget carved from `parentName`. A limit of zero revokes it.
    /// Neither the limit nor the automatic limit may exceed the parent's.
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
        // Without this a name could give a subname it controls a higher automatic limit than
        // its own, and pay through it with no approval.
        if (autoLimit > parentBudget.autoLimit) {
            revert AutoLimitExceedsParent(autoLimit, parentBudget.autoLimit);
        }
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

    function budgetOf(bytes32 node) external view returns (Budget memory) {
        return _budgets[node];
    }

    /// @dev Charges `amount` to the agent and to every ancestor up to the root. Each ancestor
    /// must still resolve to an address, so removing a name cuts off the branch below it.
    function _charge(bytes memory agentName, bytes32 agentNode, uint256 amount) internal {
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

    /// @dev What is left of the budget in the current period.
    function _remaining(Budget storage budget) internal view returns (uint256) {
        if (_periodElapsed(budget)) return budget.limit;
        return budget.limit > budget.spent ? budget.limit - budget.spent : 0;
    }

    function _periodElapsed(Budget storage budget) internal view returns (bool) {
        return block.timestamp >= uint256(budget.periodStart) + budget.period;
    }
}
