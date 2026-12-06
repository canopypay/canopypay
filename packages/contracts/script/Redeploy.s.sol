// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

import {Guard} from "../src/Guard.sol";
import {IPermissionedResolver} from "../src/interfaces/ensv2/IEnsV2.sol";
import {Dns} from "./lib/Dns.sol";
import {EnsV2Sepolia} from "./lib/EnsV2Sepolia.sol";
import {UniswapSepolia} from "./lib/UniswapSepolia.sol";

interface IMintable is IERC20 {
    function mint(address to, uint256 amount) external;
}

/// @notice Deploys a new Guard for a fleet whose names already exist, as set up by Deploy.s.sol.
///   forge script script/Redeploy.s.sol --rpc-url sepolia --broadcast --slow
/// Environment: DEPLOYER_PRIVATE_KEY, ROOT_LABEL.
contract Redeploy is Script {
    uint64 private constant WEEK = 7 days;
    uint64 private constant PAYEE_COOLDOWN = 2 days;
    uint128 private constant ROOT_LIMIT = 1000e6;
    uint128 private constant OPS_LIMIT = 500e6;
    uint128 private constant OPS_AUTO_LIMIT = 100e6;
    uint256 private constant TREASURY = 1000e6;
    /// @dev The salt Deploy.s.sol gave the root name's resolver.
    uint256 private constant ROOT_RESOLVER_SALT = 2;

    function run() external returns (Guard guard) {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);
        string memory rootLabel = vm.envString("ROOT_LABEL");
        IMintable usdc = IMintable(EnsV2Sepolia.MOCK_USDC);

        bytes memory rootName = Dns.encode(rootLabel, "eth");
        bytes memory opsName = Dns.encode("ops", rootLabel, "eth");
        bytes memory supplierName = Dns.encode("dataco", rootLabel, "eth");
        IPermissionedResolver rootResolver = IPermissionedResolver(
            EnsV2Sepolia.VERIFIABLE_FACTORY.predictProxyAddress(deployer, ROOT_RESOLVER_SALT)
        );

        vm.startBroadcast(deployerKey);
        guard = new Guard(
            deployer,
            EnsV2Sepolia.UNIVERSAL_RESOLVER,
            usdc,
            rootName,
            ROOT_LIMIT,
            WEEK,
            PAYEE_COOLDOWN
        );
        usdc.mint(address(guard), TREASURY);
        guard.allocate(rootName, opsName, OPS_LIMIT, WEEK, OPS_AUTO_LIMIT);
        guard.setPayeeAllowed(supplierName, true);
        guard.setSwapRouter(UniswapSepolia.SWAP_ROUTER);
        guard.setPayeeToken(supplierName, address(UniswapSepolia.WETH), UniswapSepolia.POOL_FEE);
        rootResolver.setText(rootName, "guard", Strings.toHexString(address(guard)));
        vm.stopBroadcast();

        console.log("guard", address(guard));
    }
}
