// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";

import {GuardFactory, IMintableToken} from "../src/GuardFactory.sol";
import {ISwapRouter02} from "../src/interfaces/uniswap/IUniswapV3.sol";
import {EnsV2Sepolia} from "./lib/EnsV2Sepolia.sol";

/// @notice Deploys the factory that lets anyone start their own organisation on Sepolia.
///   forge script script/DeployFactory.s.sol --rpc-url sepolia --broadcast
/// Environment: DEPLOYER_PRIVATE_KEY.
contract DeployFactory is Script {
    /// @dev Uniswap v3 SwapRouter02 on Sepolia.
    address private constant SWAP_ROUTER = 0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E;

    function run() external returns (GuardFactory factory) {
        vm.startBroadcast(vm.envUint("DEPLOYER_PRIVATE_KEY"));
        factory = new GuardFactory(
            GuardFactory.Ens({
                registrar: EnsV2Sepolia.ETH_REGISTRAR,
                proxyFactory: EnsV2Sepolia.VERIFIABLE_FACTORY,
                registryImpl: EnsV2Sepolia.USER_REGISTRY_IMPL,
                resolverImpl: EnsV2Sepolia.PERMISSIONED_RESOLVER_IMPL,
                universalResolver: EnsV2Sepolia.UNIVERSAL_RESOLVER
            }),
            IMintableToken(EnsV2Sepolia.MOCK_USDC),
            ISwapRouter02(SWAP_ROUTER)
        );
        vm.stopBroadcast();
        console.log("factory", address(factory));
    }
}
