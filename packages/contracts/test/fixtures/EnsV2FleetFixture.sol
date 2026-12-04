// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {IEthRegistrar, IPermissionedRegistry} from "../../src/interfaces/ensv2/IEnsV2.sol";
import {EnsName} from "../../src/libraries/EnsName.sol";
import {EnsV2Sepolia} from "../../script/lib/EnsV2Sepolia.sol";
import {FleetBuilder} from "../../script/lib/FleetBuilder.sol";
import {Dns} from "../../script/lib/Dns.sol";

interface IMintable is IERC20 {
    function mint(address to, uint256 amount) external;
}

/// @notice Builds a small agent fleet on the live ENSv2 contracts of a Sepolia fork:
/// a root name, an `ops` agent below it and a `dataco` payee name.
abstract contract EnsV2FleetFixture is Test, FleetBuilder {
    using EnsName for bytes;

    uint256 internal constant FORK_BLOCK = 12_267_112;
    uint64 internal constant YEAR = 365 days;
    string internal constant ROOT_LABEL = "canopy-fixture";
    IMintable internal constant USDC = IMintable(EnsV2Sepolia.MOCK_USDC);

    address internal owner = makeAddr("canopy fleet owner");
    address internal opsAgent = makeAddr("canopy ops agent");
    address internal researchAgent = makeAddr("canopy research agent");
    address internal supplier = makeAddr("canopy supplier");

    bytes internal rootName = Dns.encode(ROOT_LABEL, "eth");
    bytes internal opsName = Dns.encode("ops", ROOT_LABEL, "eth");
    bytes internal researchName = Dns.encode("research", "ops", ROOT_LABEL, "eth");
    bytes internal datacoName = Dns.encode("dataco", ROOT_LABEL, "eth");

    Name internal root;
    Name internal ops;

    function setUp() public virtual {
        vm.createSelectFork("sepolia", FORK_BLOCK);

        vm.startPrank(owner);
        root.registry = _deployRegistry(owner, 1);
        root.resolver = _deployResolver(owner, 2);
        root.resolver.setAddress(rootName, COIN_TYPE_ETH, abi.encodePacked(owner));
        _registerRoot();

        ops = _addAgent(root.registry, "ops", opsName, owner, opsAgent, _expiry(), 10);
        _addAddressName(root.registry, "dataco", datacoName, owner, supplier, _expiry(), 20);
        vm.stopPrank();
    }

    /// @dev The ops agent registers `research` under its own name, with its own key.
    function _spawnResearch() internal {
        vm.startPrank(opsAgent);
        _addAddressName(
            ops.registry, "research", researchName, opsAgent, researchAgent, _expiry(), 30
        );
        vm.stopPrank();
    }

    function _resolve(bytes memory name) internal view returns (address) {
        bytes memory call = abi.encodeWithSignature("addr(bytes32)", name.namehash());
        try EnsV2Sepolia.UNIVERSAL_RESOLVER.resolve(name, call) returns (
            bytes memory result, address
        ) {
            return result.length == 32 ? address(uint160(uint256(bytes32(result)))) : address(0);
        } catch {
            return address(0);
        }
    }

    function _expiry() internal view returns (uint64) {
        return uint64(block.timestamp) + YEAR - 1 days;
    }

    function _registerRoot() private {
        IEthRegistrar registrar = EnsV2Sepolia.ETH_REGISTRAR;
        (uint256 base, uint256 premium) =
            registrar.getRegisterPrice(ROOT_LABEL, YEAR, address(USDC));
        USDC.mint(owner, base + premium);
        USDC.approve(address(registrar), base + premium);

        bytes32 secret = keccak256("fixture secret");
        registrar.commit(
            registrar.makeCommitment(
                ROOT_LABEL,
                owner,
                secret,
                address(root.registry),
                address(root.resolver),
                YEAR,
                bytes32(0)
            )
        );
        skip(registrar.MIN_COMMITMENT_AGE() + 1);
        registrar.register(
            ROOT_LABEL,
            owner,
            secret,
            address(root.registry),
            address(root.resolver),
            YEAR,
            address(USDC),
            bytes32(0)
        );
    }
}
