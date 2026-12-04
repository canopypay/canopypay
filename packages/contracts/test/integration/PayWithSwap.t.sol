// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Guard} from "../../src/Guard.sol";
import {IGuard} from "../../src/interfaces/IGuard.sol";
import {ISwapRouter02} from "../../src/interfaces/uniswap/IUniswapV3.sol";
import {EnsName} from "../../src/libraries/EnsName.sol";
import {EnsV2Sepolia} from "../../script/lib/EnsV2Sepolia.sol";
import {UniswapSepolia} from "../../script/lib/UniswapSepolia.sol";
import {EnsV2FleetFixture} from "../fixtures/EnsV2FleetFixture.sol";

/// @notice The Guard paying a name in the token it prefers, through the live Uniswap v3
/// contracts and the live ENSv2 contracts on a Sepolia fork.
contract PayWithSwapTest is EnsV2FleetFixture {
    using EnsName for bytes;

    uint64 private constant WEEK = 7 days;
    address private constant WETH = address(UniswapSepolia.WETH);
    /// @dev 30 USDC at 3,000 USDC per WETH is 0.01 WETH before the pool fee and price impact.
    uint256 private constant EXPECTED_WETH = 0.01 ether;

    /// @dev The 1% tier, so the test builds its own pool and does not depend on the state of
    /// the 0.3% pool that is live on Sepolia.
    uint24 private constant TEST_POOL_FEE = 10_000;
    int24 private constant TEST_TICK = 887_200;

    Guard private guard;

    function setUp() public override {
        super.setUp();

        guard =
            new Guard(owner, EnsV2Sepolia.UNIVERSAL_RESOLVER, USDC, rootName, 1000e6, WEEK, 2 days);
        USDC.mint(address(guard), 1000e6);

        vm.deal(owner, 1 ether);
        USDC.mint(owner, 3000e6);
        vm.startPrank(owner);
        UniswapSepolia.WETH.deposit{value: 1 ether}();
        UniswapSepolia.seedPool(owner, 3000e6, 1 ether, TEST_POOL_FEE, -TEST_TICK, TEST_TICK);

        guard.allocate(rootName, opsName, 500e6, WEEK, 100e6);
        guard.setPayeeAllowed(datacoName, true);
        guard.setPayeeToken(datacoName, WETH, TEST_POOL_FEE);
        guard.setSwapRouter(UniswapSepolia.SWAP_ROUTER);
        vm.stopPrank();
    }

    function test_PayeeReceivesItsPreferredToken() public {
        vm.prank(opsAgent);
        uint256 amountOut = guard.payWithSwap(opsName, datacoName, 30e6, 0.0095 ether);

        assertEq(UniswapSepolia.WETH.balanceOf(supplier), amountOut);
        assertApproxEqRel(amountOut, EXPECTED_WETH, 0.03e18);
        // The budget is charged in the treasury token, at every level.
        assertEq(guard.budgetOf(opsName.namehash()).spent, 30e6);
        assertEq(guard.budgetOf(rootName.namehash()).spent, 30e6);
        assertEq(USDC.balanceOf(address(guard)), 970e6);
    }

    function test_RevertWhen_SwapReturnsLessThanMinimum() public {
        vm.prank(opsAgent);
        vm.expectRevert();
        guard.payWithSwap(opsName, datacoName, 30e6, 0.011 ether);

        assertEq(guard.budgetOf(opsName.namehash()).spent, 0);
    }

    function test_RevertWhen_AmountIsAboveAutomaticLimit() public {
        vm.prank(opsAgent);
        vm.expectRevert(
            abi.encodeWithSelector(IGuard.AboveAutoLimit.selector, opsName.namehash(), 100e6)
        );
        guard.payWithSwap(opsName, datacoName, 150e6, 0);
    }

    function test_RevertWhen_PayeeHasNoPreferredToken() public {
        vm.prank(owner);
        guard.setPayeeToken(datacoName, address(0), 0);

        vm.prank(opsAgent);
        vm.expectRevert(abi.encodeWithSelector(IGuard.NoPayeeToken.selector, datacoName.namehash()));
        guard.payWithSwap(opsName, datacoName, 30e6, 0);
    }

    function test_RevertWhen_SwappingIsDisabled() public {
        vm.prank(owner);
        guard.setSwapRouter(ISwapRouter02(address(0)));

        vm.prank(opsAgent);
        vm.expectRevert(IGuard.SwapDisabled.selector);
        guard.payWithSwap(opsName, datacoName, 30e6, 0);
    }

    function test_RevertWhen_CallerIsNotTheAgent() public {
        vm.prank(supplier);
        vm.expectRevert(abi.encodeWithSelector(IGuard.NotController.selector, opsName.namehash()));
        guard.payWithSwap(opsName, datacoName, 30e6, 0);
    }
}
