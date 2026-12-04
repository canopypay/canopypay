// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {
    INonfungiblePositionManager,
    ISwapRouter02,
    IWETH9
} from "../../src/interfaces/uniswap/IUniswapV3.sol";
import {EnsV2Sepolia} from "./EnsV2Sepolia.sol";

/// @notice Uniswap v3 on Sepolia, and the test pool Canopy swaps through.
/// @dev Addresses from the Uniswap v3 deployment reference, checked on chain.
library UniswapSepolia {
    ISwapRouter02 internal constant SWAP_ROUTER =
        ISwapRouter02(0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E);
    INonfungiblePositionManager internal constant POSITION_MANAGER =
        INonfungiblePositionManager(0x1238536071E1c677A632429e3655c799b22cDA52);
    IWETH9 internal constant WETH = IWETH9(0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14);

    uint24 internal constant POOL_FEE = 3000;
    /// @dev Full range for the 0.3% tier (tick spacing 60).
    int24 internal constant TICK_LOWER = -887_220;
    int24 internal constant TICK_UPPER = 887_220;
    /// @dev sqrt(WETH per USDC in base units) * 2^96 at 3,000 USDC per WETH. USDC is token0.
    uint160 internal constant SQRT_PRICE_X96 = 1_446_501_726_624_926_453_368_063_137_513_205;

    /// @dev Creates the USDC/WETH pool of the given fee tier if needed and adds liquidity from the caller, who must
    /// hold `usdcAmount` test USDC and send `wethAmount` of ether's worth through `WETH.deposit`.
    function seedPool(
        address provider,
        uint256 usdcAmount,
        uint256 wethAmount,
        uint24 poolFee,
        int24 tickLower,
        int24 tickUpper
    ) internal {
        address usdc = EnsV2Sepolia.MOCK_USDC;
        POSITION_MANAGER.createAndInitializePoolIfNecessary(
            usdc, address(WETH), poolFee, SQRT_PRICE_X96
        );

        IERC20(usdc).approve(address(POSITION_MANAGER), usdcAmount);
        WETH.approve(address(POSITION_MANAGER), wethAmount);
        POSITION_MANAGER.mint(
            INonfungiblePositionManager.MintParams({
                token0: usdc,
                token1: address(WETH),
                fee: poolFee,
                tickLower: tickLower,
                tickUpper: tickUpper,
                amount0Desired: usdcAmount,
                amount1Desired: wethAmount,
                amount0Min: 0,
                amount1Min: 0,
                recipient: provider,
                deadline: block.timestamp + 1 hours
            })
        );
    }
}
