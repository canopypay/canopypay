// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Guard} from "../../src/Guard.sol";
import {IGuard} from "../../src/interfaces/IGuard.sol";
import {IPermissionedResolver} from "../../src/interfaces/ensv2/IEnsV2.sol";
import {EnsName} from "../../src/libraries/EnsName.sol";
import {EnsV2Sepolia} from "../../script/lib/EnsV2Sepolia.sol";
import {EnsV2FleetFixture} from "../fixtures/EnsV2FleetFixture.sol";
import {Dns} from "../../script/lib/Dns.sol";

/// @notice The Guard reading authority from the live ENSv2 contracts on a Sepolia fork.
contract GuardOnEnsV2Test is EnsV2FleetFixture {
    using EnsName for bytes;

    uint64 private constant WEEK = 7 days;
    uint64 private constant COOLDOWN = 2 days;

    Guard private guard;

    function setUp() public override {
        super.setUp();

        guard = new Guard(
            owner, EnsV2Sepolia.UNIVERSAL_RESOLVER, USDC, rootName, 1000e6, WEEK, COOLDOWN
        );
        USDC.mint(address(guard), 1000e6);

        vm.startPrank(owner);
        guard.allocate(rootName, opsName, 500e6, WEEK, 100e6);
        guard.setPayeeAllowed(datacoName, true);
        vm.stopPrank();
    }

    function test_AgentPaysAName() public {
        vm.prank(opsAgent);
        guard.pay(opsName, datacoName, 40e6);

        assertEq(USDC.balanceOf(supplier), 40e6);
    }

    function test_SpawnedAgentSpendsWithinItsSlice() public {
        _spawnAndFundResearch();

        vm.startPrank(researchAgent);
        guard.pay(researchName, datacoName, 30e6);

        vm.expectRevert(
            abi.encodeWithSelector(IGuard.OverBudget.selector, researchName.namehash(), 20e6)
        );
        guard.pay(researchName, datacoName, 30e6);
        vm.stopPrank();

        assertEq(USDC.balanceOf(supplier), 30e6);
        assertEq(guard.budgetOf(opsName.namehash()).spent, 30e6);
    }

    function test_RevertWhen_PayeeNameIsNotAllowed() public {
        bytes memory strangerName = Dns.encode("vitalik", "eth");

        vm.prank(opsAgent);
        vm.expectRevert(
            abi.encodeWithSelector(IGuard.PayeeNotAllowed.selector, strangerName.namehash())
        );
        guard.pay(opsName, strangerName, 1e6);
    }

    function test_RevertWhen_PayeeAddressRecordChanges() public {
        address attacker = makeAddr("canopy attacker");
        _setDatacoAddress(attacker);

        vm.prank(opsAgent);
        vm.expectRevert(
            abi.encodeWithSelector(
                IGuard.PayeeChanged.selector, datacoName.namehash(), supplier, attacker
            )
        );
        guard.pay(opsName, datacoName, 1e6);
    }

    function test_ClearingParentAddressCutsOffTheBranch() public {
        _spawnAndFundResearch();

        vm.prank(owner);
        ops.resolver.setAddress(opsName, COIN_TYPE_ETH, "");

        vm.prank(researchAgent);
        vm.expectRevert(abi.encodeWithSelector(IGuard.AncestorRevoked.selector, opsName.namehash()));
        guard.pay(researchName, datacoName, 1e6);
    }

    function test_UnregisteringParentCutsOffTheBranch() public {
        _spawnAndFundResearch();

        uint256 opsTokenId = root.registry.findTokenId("ops");
        vm.prank(owner);
        root.registry.unregister(opsTokenId);

        vm.prank(researchAgent);
        vm.expectRevert(
            abi.encodeWithSelector(IGuard.NotController.selector, researchName.namehash())
        );
        guard.pay(researchName, datacoName, 1e6);
    }

    function test_GasOfPaymentThreeLevelsDeep() public {
        _spawnAndFundResearch();

        vm.prank(researchAgent);
        uint256 gasBefore = gasleft();
        guard.pay(researchName, datacoName, 1e6);
        emit log_named_uint("gas for a payment three levels deep", gasBefore - gasleft());
    }

    function _spawnAndFundResearch() private {
        _spawnResearch();
        vm.prank(opsAgent);
        guard.allocate(opsName, researchName, 50e6, WEEK, 50e6);
    }

    function _setDatacoAddress(address account) private {
        IPermissionedResolver resolver = IPermissionedResolver(root.registry.getResolver("dataco"));
        vm.prank(owner);
        resolver.setAddress(datacoName, COIN_TYPE_ETH, abi.encodePacked(account));
    }
}
