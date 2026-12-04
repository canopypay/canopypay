// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice The part of the ENS Universal Resolver that Canopy reads.
interface IUniversalResolver {
    /// @param name DNS-encoded name.
    /// @param data ABI-encoded resolver call, for example `addr(bytes32)`.
    /// @return result ABI-encoded return value of the resolver call.
    /// @return resolver The resolver that answered.
    function resolve(bytes calldata name, bytes calldata data)
        external
        view
        returns (bytes memory result, address resolver);
}
