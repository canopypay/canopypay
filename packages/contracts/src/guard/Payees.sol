// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {EnsName} from "../libraries/EnsName.sol";
import {EnsAuthority} from "./EnsAuthority.sol";

/// @title Payees
/// @notice The names that may be paid, each pinned to the address it resolved to when allowed.
/// @dev Invariant: a changed address record is unpayable until it has been noted and has then
/// stayed the same for the cooldown.
abstract contract Payees is EnsAuthority {
    using EnsName for bytes;

    /// @notice Seconds a changed payee address must stay unchanged before it is accepted.
    uint64 public immutable PAYEE_COOLDOWN;

    mapping(bytes32 node => Payee) private _payees;
    mapping(bytes32 node => SwapPreference) private _payeeTokens;

    constructor(uint64 payeeCooldown) {
        PAYEE_COOLDOWN = payeeCooldown;
    }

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

    /// @notice Records the token a payee wants to be paid in. A zero token clears it.
    /// @dev Set by the owner, like the payee address, so an agent cannot choose the token.
    function setPayeeToken(bytes calldata payeeName, address token, uint24 poolFee)
        external
        onlyOwner
    {
        bytes32 payeeNode = payeeName.namehash();
        if (!_payees[payeeNode].allowed) revert PayeeNotAllowed(payeeNode);
        _payeeTokens[payeeNode] = SwapPreference({token: token, poolFee: poolFee});
        emit PayeeTokenSet(payeeNode, token, poolFee);
    }

    function payeeTokenOf(bytes32 node) public view returns (SwapPreference memory) {
        return _payeeTokens[node];
    }

    function payeeOf(bytes32 node) external view returns (Payee memory) {
        return _payees[node];
    }

    /// @dev The address to pay for an allowed name; reverts when it is not safely payable.
    function _payeeAddress(bytes memory payeeName)
        internal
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
}
