// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

import {IGuard} from "../interfaces/IGuard.sol";
import {IUniversalResolver} from "../interfaces/IUniversalResolver.sol";

/// @title EnsAuthority
/// @notice Reads authority from ENS: the controller of a name is the address it resolves to.
abstract contract EnsAuthority is IGuard, Ownable {
    bytes4 private constant ADDR_SELECTOR = bytes4(keccak256("addr(bytes32)"));

    IUniversalResolver public immutable UNIVERSAL_RESOLVER;

    constructor(address owner_, IUniversalResolver universalResolver) Ownable(owner_) {
        UNIVERSAL_RESOLVER = universalResolver;
    }

    function _requireControllerOrOwner(bytes memory name, bytes32 node) internal view {
        if (msg.sender != owner() && msg.sender != _resolve(name, node)) {
            revert NotController(node);
        }
    }

    /// @dev Returns the zero address when the name has no address record or resolution fails.
    function _resolve(bytes memory name, bytes32 node) internal view returns (address) {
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
