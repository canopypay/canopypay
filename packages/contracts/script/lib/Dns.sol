// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice DNS-encodes names from their labels, for scripts and tests.
library Dns {
    function encode(string memory a, string memory b) internal pure returns (bytes memory) {
        return abi.encodePacked(_label(a), _label(b), uint8(0));
    }

    function encode(string memory a, string memory b, string memory c)
        internal
        pure
        returns (bytes memory)
    {
        return abi.encodePacked(_label(a), _label(b), _label(c), uint8(0));
    }

    function encode(string memory a, string memory b, string memory c, string memory d)
        internal
        pure
        returns (bytes memory)
    {
        return abi.encodePacked(_label(a), _label(b), _label(c), _label(d), uint8(0));
    }

    function _label(string memory label) private pure returns (bytes memory) {
        return abi.encodePacked(uint8(bytes(label).length), label);
    }
}
