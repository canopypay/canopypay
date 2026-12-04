// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";

/// @notice Forks Sepolia a few blocks behind the head.
/// @dev The head block is sometimes missing on load-balanced public endpoints, and a pinned
/// block eventually needs an archive node. A short distance behind the head avoids both.
abstract contract SepoliaFork is Test {
    uint256 private constant BLOCKS_BEHIND_HEAD = 16;

    function _forkSepolia() internal {
        vm.createSelectFork("sepolia");
        vm.rollFork(block.number - BLOCKS_BEHIND_HEAD);
    }
}
