// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title EnsName
/// @notice Helpers for DNS-encoded ENS names, for example `\x03ops\x04acme\x03eth\x00`.
library EnsName {
    /// @notice The bytes are not a well formed DNS-encoded name.
    error MalformedName();

    /// @notice Computes the ENS namehash of a DNS-encoded name.
    function namehash(bytes memory name) internal pure returns (bytes32) {
        return _namehashFrom(name, 0);
    }

    /// @notice Returns the name with its first label removed: `ops.acme.eth` gives `acme.eth`.
    function parent(bytes memory name) internal pure returns (bytes memory parentName) {
        uint256 start = _firstLabelLength(name) + 1;
        if (start >= name.length) revert MalformedName();

        parentName = new bytes(name.length - start);
        for (uint256 i = 0; i < parentName.length; ++i) {
            parentName[i] = name[start + i];
        }
    }

    /// @notice True when `child` is exactly one label below `parentName`.
    function isDirectChildOf(bytes memory child, bytes memory parentName)
        internal
        pure
        returns (bool)
    {
        return keccak256(parent(child)) == keccak256(parentName);
    }

    function _firstLabelLength(bytes memory name) private pure returns (uint256 length) {
        if (name.length == 0) revert MalformedName();
        length = uint8(name[0]);
        if (length == 0) revert MalformedName();
    }

    function _namehashFrom(bytes memory name, uint256 offset) private pure returns (bytes32) {
        if (offset >= name.length) revert MalformedName();

        uint256 labelLength = uint8(name[offset]);
        if (labelLength == 0) {
            if (offset != name.length - 1) revert MalformedName();
            return bytes32(0);
        }

        uint256 next = offset + 1 + labelLength;
        if (next >= name.length) revert MalformedName();

        bytes32 labelHash;
        assembly ("memory-safe") {
            labelHash := keccak256(add(add(name, 33), offset), labelLength)
        }
        return keccak256(abi.encodePacked(_namehashFrom(name, next), labelHash));
    }
}
