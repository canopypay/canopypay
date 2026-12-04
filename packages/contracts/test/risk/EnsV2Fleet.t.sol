// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {EnsV2FleetFixture} from "../fixtures/EnsV2FleetFixture.sol";

/// @notice Risk test for issue 7: build the agent fleet on ENSv2 on a Sepolia fork.
/// Answers whether a plain key can register subnames with per-agent resolvers, whether an
/// agent can be limited to one text record, whether an agent can spawn its own children, and
/// what removing a name does to the branch below it.
contract EnsV2FleetTest is EnsV2FleetFixture {
    function test_RootAndSubnameResolve() public view {
        assertEq(_resolve(rootName), owner);
        assertEq(_resolve(opsName), opsAgent);
        assertEq(_resolve(datacoName), supplier);
    }

    function test_AgentCanWriteOnlyItsStatusRecord() public {
        vm.startPrank(opsAgent);
        ops.resolver.setText(opsName, STATUS_KEY, "idle");

        vm.expectRevert();
        ops.resolver.setText(opsName, "description", "anything");

        vm.expectRevert();
        ops.resolver.setAddress(opsName, COIN_TYPE_ETH, abi.encodePacked(researchAgent));
        vm.stopPrank();

        assertEq(_resolve(opsName), opsAgent);
    }

    function test_AgentCanSpawnChildUnderItsOwnName() public {
        _spawnResearch();
        assertEq(_resolve(researchName), researchAgent);
    }

    function test_ClearingParentAddressLeavesChildResolving() public {
        _spawnResearch();

        vm.prank(owner);
        ops.resolver.setAddress(opsName, COIN_TYPE_ETH, "");

        assertEq(_resolve(opsName), address(0));
        // The child still resolves, so the Guard must walk the ancestors itself.
        assertEq(_resolve(researchName), researchAgent);
    }

    function test_UnregisteringParentStopsChildResolving() public {
        _spawnResearch();

        uint256 opsTokenId = root.registry.findTokenId("ops");
        vm.prank(owner);
        root.registry.unregister(opsTokenId);

        assertEq(_resolve(opsName), address(0));
        assertEq(_resolve(researchName), address(0));
    }
}
