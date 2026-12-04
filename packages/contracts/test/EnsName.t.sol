// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {EnsName} from "../src/libraries/EnsName.sol";

contract EnsNameTest is Test {
    // \x07vitalik\x03eth\x00
    bytes private constant VITALIK = hex"07766974616c696b0365746800";
    // \x03eth\x00
    bytes private constant ETH = hex"0365746800";
    // \x03ops\x07vitalik\x03eth\x00
    bytes private constant OPS_VITALIK = hex"036f707307766974616c696b0365746800";

    function test_NamehashMatchesKnownValue() public pure {
        assertEq(
            EnsName.namehash(VITALIK),
            0xee6c4522aab0003e8d14cd40a6af439055fd2577951148c14b6cea9a53475835
        );
    }

    function test_NamehashOfRootIsZero() public pure {
        assertEq(EnsName.namehash(hex"00"), bytes32(0));
    }

    function test_ParentRemovesFirstLabel() public pure {
        assertEq(EnsName.parent(OPS_VITALIK), VITALIK);
        assertEq(EnsName.parent(VITALIK), ETH);
    }

    function test_IsDirectChildOf() public pure {
        assertTrue(EnsName.isDirectChildOf(OPS_VITALIK, VITALIK));
        assertFalse(EnsName.isDirectChildOf(OPS_VITALIK, ETH));
        assertFalse(EnsName.isDirectChildOf(VITALIK, VITALIK));
    }

    /// forge-config: default.allow_internal_expect_revert = true
    function test_RevertWhen_NameIsMalformed() public {
        vm.expectRevert(EnsName.MalformedName.selector);
        EnsName.namehash(hex"");

        vm.expectRevert(EnsName.MalformedName.selector);
        EnsName.namehash(hex"07766974616c696b");

        vm.expectRevert(EnsName.MalformedName.selector);
        EnsName.namehash(hex"0365746800ff");

        vm.expectRevert(EnsName.MalformedName.selector);
        EnsName.parent(hex"00");
    }
}
