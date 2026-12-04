// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

import {Guard} from "../src/Guard.sol";
import {
    IEthRegistrar,
    IPermissionedRegistry,
    IPermissionedResolver
} from "../src/interfaces/ensv2/IEnsV2.sol";
import {Dns} from "./lib/Dns.sol";
import {EnsV2Sepolia} from "./lib/EnsV2Sepolia.sol";
import {FleetBuilder} from "./lib/FleetBuilder.sol";

interface IMintable is IERC20 {
    function mint(address to, uint256 amount) external;
}

/// @notice Registers the fleet on ENSv2 Sepolia and deploys the Guard.
/// @dev ENS registration is commit and reveal, so this runs in two steps at least one minute
/// apart:
///   forge script script/Deploy.s.sol --sig "commit()" --rpc-url sepolia --broadcast \
///     --slow --gas-estimate-multiplier 500
///   forge script script/Deploy.s.sol --sig "deploy()" --rpc-url sepolia --broadcast \
///     --slow --gas-estimate-multiplier 500
/// The multiplier is required: proxy deployments through the VerifiableFactory need about
/// four times the gas that the local simulation reports.
/// Environment: DEPLOYER_PRIVATE_KEY, ROOT_LABEL, OPS_AGENT, SUPPLIER, REGISTRATION_SECRET.
contract Deploy is Script, FleetBuilder {
    uint64 private constant YEAR = 365 days;
    uint64 private constant WEEK = 7 days;
    uint64 private constant PAYEE_COOLDOWN = 2 days;

    uint128 private constant ROOT_LIMIT = 1000e6;
    uint128 private constant OPS_LIMIT = 500e6;
    uint128 private constant OPS_AUTO_LIMIT = 100e6;
    uint256 private constant TREASURY = 1000e6;

    uint256 private constant ROOT_REGISTRY_SALT = 1;
    uint256 private constant ROOT_RESOLVER_SALT = 2;
    uint256 private constant OPS_SALT = 10;
    uint256 private constant SUPPLIER_SALT = 20;

    string private constant OPS_LABEL = "ops";
    string private constant SUPPLIER_LABEL = "dataco";
    string private constant GUARD_KEY = "guard";

    struct Config {
        uint256 deployerKey;
        address deployer;
        string rootLabel;
        address opsAgent;
        address supplier;
        bytes32 secret;
    }

    /// @notice Step one: deploy the root registry and resolver, then commit to the name.
    function commit() external {
        Config memory config = _config();
        IEthRegistrar registrar = EnsV2Sepolia.ETH_REGISTRAR;
        require(registrar.isAvailable(config.rootLabel), "root label is taken");

        vm.startBroadcast(config.deployerKey);
        address registry = address(_deployRegistry(config.deployer, ROOT_REGISTRY_SALT));
        address resolver = address(_deployResolver(config.deployer, ROOT_RESOLVER_SALT));
        registrar.commit(
            registrar.makeCommitment(
                config.rootLabel,
                config.deployer,
                config.secret,
                registry,
                resolver,
                YEAR,
                bytes32(0)
            )
        );
        vm.stopBroadcast();

        console.log("root registry", registry);
        console.log("root resolver", resolver);
        console.log("wait seconds before deploy()", registrar.MIN_COMMITMENT_AGE());
    }

    /// @notice Step two: register the names, deploy and fund the Guard, set the budgets.
    function deploy() external returns (Guard guard) {
        Config memory config = _config();
        IMintable usdc = IMintable(EnsV2Sepolia.MOCK_USDC);
        Name memory root = Name({
            registry: IPermissionedRegistry(
                EnsV2Sepolia.VERIFIABLE_FACTORY
                .predictProxyAddress(config.deployer, ROOT_REGISTRY_SALT)
            ),
            resolver: IPermissionedResolver(
                EnsV2Sepolia.VERIFIABLE_FACTORY
                    .predictProxyAddress(config.deployer, ROOT_RESOLVER_SALT)
            )
        });

        bytes memory rootName = Dns.encode(config.rootLabel, "eth");
        bytes memory opsName = Dns.encode(OPS_LABEL, config.rootLabel, "eth");
        bytes memory supplierName = Dns.encode(SUPPLIER_LABEL, config.rootLabel, "eth");
        uint64 expiry = uint64(block.timestamp) + YEAR - 1 days;

        vm.startBroadcast(config.deployerKey);
        root.resolver.setAddress(rootName, COIN_TYPE_ETH, abi.encodePacked(config.deployer));
        _registerRoot(config, root, usdc);

        Name memory ops = _addAgent(
            root.registry, OPS_LABEL, opsName, config.deployer, config.opsAgent, expiry, OPS_SALT
        );
        _addAddressName(
            root.registry,
            SUPPLIER_LABEL,
            supplierName,
            config.deployer,
            config.supplier,
            expiry,
            SUPPLIER_SALT
        );

        guard = new Guard(
            config.deployer,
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
        root.resolver.setText(rootName, GUARD_KEY, Strings.toHexString(address(guard)));
        vm.stopBroadcast();

        console.log("guard", address(guard));
        console.log("ops registry", address(ops.registry));
        console.log("ops resolver", address(ops.resolver));
    }

    function _registerRoot(Config memory config, Name memory root, IMintable usdc) private {
        IEthRegistrar registrar = EnsV2Sepolia.ETH_REGISTRAR;
        (uint256 base, uint256 premium) =
            registrar.getRegisterPrice(config.rootLabel, YEAR, address(usdc));
        usdc.mint(config.deployer, base + premium);
        usdc.approve(address(registrar), base + premium);
        registrar.register(
            config.rootLabel,
            config.deployer,
            config.secret,
            address(root.registry),
            address(root.resolver),
            YEAR,
            address(usdc),
            bytes32(0)
        );
    }

    function _config() private view returns (Config memory config) {
        config.deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        config.deployer = vm.addr(config.deployerKey);
        config.rootLabel = vm.envString("ROOT_LABEL");
        config.opsAgent = vm.envAddress("OPS_AGENT");
        config.supplier = vm.envAddress("SUPPLIER");
        config.secret = vm.envBytes32("REGISTRATION_SECRET");
    }
}
