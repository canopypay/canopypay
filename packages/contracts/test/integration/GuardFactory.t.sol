// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {SepoliaFork} from "../utils/SepoliaFork.sol";

import {Guard} from "../../src/Guard.sol";
import {GuardFactory, IMintableToken} from "../../src/GuardFactory.sol";
import {IPermissionedRegistry} from "../../src/interfaces/ensv2/IEnsV2.sol";
import {ISwapRouter02} from "../../src/interfaces/uniswap/IUniswapV3.sol";
import {Dns} from "../../script/lib/Dns.sol";
import {EnsV2Sepolia} from "../../script/lib/EnsV2Sepolia.sol";
import {FleetBuilder} from "../../script/lib/FleetBuilder.sol";

/// @notice A stranger starts an organisation through the factory on a Sepolia fork, then
/// adds an agent and a payee with their own key and the agent pays.
contract GuardFactoryTest is SepoliaFork, FleetBuilder {
    string private constant LABEL = "canopy-factory-test";
    bytes32 private constant SECRET = keccak256("factory test secret");
    address private constant SWAP_ROUTER = 0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E;

    IMintableToken private constant USDC = IMintableToken(EnsV2Sepolia.MOCK_USDC);

    address private founder = makeAddr("canopy factory founder");
    address private agent = makeAddr("canopy factory agent");
    address private supplier = makeAddr("canopy factory supplier");

    function test_StrangerLaunchesAndAgentPays() public {
        _forkSepolia();
        GuardFactory factory = _deployFactory();

        vm.startPrank(founder);
        factory.reserve(LABEL, SECRET);
        skip(EnsV2Sepolia.ETH_REGISTRAR.MIN_COMMITMENT_AGE() + 1);
        Guard guard = factory.launch(LABEL, SECRET, _terms(1000e6));

        assertEq(guard.owner(), founder);
        assertEq(USDC.balanceOf(address(guard)), 1000e6);
        assertEq(address(guard.swapRouter()), SWAP_ROUTER);

        bytes memory rootName = Dns.encode(LABEL, "eth");
        bytes memory agentName = Dns.encode("ops", LABEL, "eth");
        bytes memory supplierName = Dns.encode("dataco", LABEL, "eth");
        IPermissionedRegistry registry = IPermissionedRegistry(factory.registryOf(founder, LABEL));
        uint64 expiry = uint64(block.timestamp) + 300 days;

        _addAddressName(registry, "ops", agentName, founder, agent, expiry, 10);
        _addAddressName(registry, "dataco", supplierName, founder, supplier, expiry, 20);
        guard.allocate(rootName, agentName, 500e6, 7 days, 100e6);
        guard.setPayeeAllowed(supplierName, true);
        vm.stopPrank();

        vm.prank(agent);
        guard.pay(agentName, supplierName, 25e6);
        assertEq(USDC.balanceOf(supplier), 25e6);
    }

    function test_ReservingAgainAfterALostSecretStillLaunches() public {
        _forkSepolia();
        GuardFactory factory = _deployFactory();
        uint64 age = EnsV2Sepolia.ETH_REGISTRAR.MIN_COMMITMENT_AGE();

        vm.startPrank(founder);
        factory.reserve(LABEL, keccak256("a secret the founder lost"));
        skip(age + 1);
        factory.reserve(LABEL, SECRET);
        skip(age + 1);
        Guard guard = factory.launch(LABEL, SECRET, _terms(0));
        vm.stopPrank();

        assertEq(guard.owner(), founder);
    }

    function test_RevertWhen_AnotherCallerLaunchesAReservedName() public {
        _forkSepolia();
        GuardFactory factory = _deployFactory();

        vm.prank(founder);
        factory.reserve(LABEL, SECRET);
        skip(EnsV2Sepolia.ETH_REGISTRAR.MIN_COMMITMENT_AGE() + 1);

        vm.prank(makeAddr("canopy factory thief"));
        vm.expectRevert();
        factory.launch(LABEL, SECRET, _terms(0));
    }

    function test_RevertWhen_TreasuryIsAboveTheCap() public {
        _forkSepolia();
        GuardFactory factory = _deployFactory();
        uint256 max = factory.MAX_TREASURY();

        vm.startPrank(founder);
        factory.reserve(LABEL, SECRET);
        skip(EnsV2Sepolia.ETH_REGISTRAR.MIN_COMMITMENT_AGE() + 1);
        vm.expectRevert(abi.encodeWithSelector(GuardFactory.TreasuryTooLarge.selector, max));
        factory.launch(LABEL, SECRET, _terms(max + 1));
        vm.stopPrank();
    }

    function _deployFactory() private returns (GuardFactory) {
        return new GuardFactory(
            GuardFactory.Ens({
                registrar: EnsV2Sepolia.ETH_REGISTRAR,
                proxyFactory: EnsV2Sepolia.VERIFIABLE_FACTORY,
                registryImpl: EnsV2Sepolia.USER_REGISTRY_IMPL,
                resolverImpl: EnsV2Sepolia.PERMISSIONED_RESOLVER_IMPL,
                universalResolver: EnsV2Sepolia.UNIVERSAL_RESOLVER
            }),
            USDC,
            ISwapRouter02(SWAP_ROUTER)
        );
    }

    function _terms(uint256 treasury) private pure returns (GuardFactory.Terms memory) {
        return GuardFactory.Terms({
            rootLimit: 1000e6, rootPeriod: 7 days, payeeCooldown: 2 days, treasury: treasury
        });
    }
}
