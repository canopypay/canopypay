// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IUniversalResolver} from "../../src/interfaces/IUniversalResolver.sol";
import {EnsName} from "../../src/libraries/EnsName.sol";

struct Grant {
    address account;
    uint256 roleBitmap;
}

interface IMintable is IERC20 {
    function mint(address to, uint256 amount) external;
}

interface IEthRegistrar {
    function MIN_COMMITMENT_AGE() external view returns (uint64);
    function getRegisterPrice(string calldata label, uint64 duration, address paymentToken)
        external
        view
        returns (uint256 base, uint256 premium);
    function makeCommitment(
        string calldata label,
        address owner,
        bytes32 secret,
        address subregistry,
        address resolver,
        uint64 duration,
        bytes32 referrer
    ) external pure returns (bytes32);
    function commit(bytes32 commitment) external;
    function register(
        string calldata label,
        address owner,
        bytes32 secret,
        address subregistry,
        address resolver,
        uint64 duration,
        address paymentToken,
        bytes32 referrer
    ) external returns (uint256 tokenId);
}

interface IRegistry {
    function initialize(Grant[] calldata grants) external;
    function register(
        string calldata label,
        address owner,
        address registry,
        address resolver,
        uint256 roleBitmap,
        uint64 expiry
    ) external returns (uint256 tokenId);
    function findTokenId(string calldata label) external view returns (uint256);
    function unregister(uint256 anyId) external;
    function grantRootRoles(uint256 roleBitmap, address account) external returns (bool);
}

interface IResolver {
    function initialize(Grant[] calldata grants, bytes[] calldata calls) external;
    function setAddress(bytes calldata name, uint256 coinType, bytes calldata addressBytes) external;
    function setText(bytes calldata name, string calldata key, string calldata value) external;
    function grantSetterRoles(bytes calldata setter, address account) external returns (bool);
}

interface IVerifiableFactory {
    function deployProxy(address implementation, uint256 salt, bytes calldata data)
        external
        returns (address);
}

/// @notice Risk test for issue 7: build the agent fleet on ENSv2 on a Sepolia fork.
/// Answers whether a plain key can register subnames with per-agent resolvers, whether an
/// agent can be limited to one text record, whether an agent can spawn its own children, and
/// what removing a name does to the branch below it.
contract EnsV2FleetTest is Test {
    using EnsName for bytes;

    IEthRegistrar private constant REGISTRAR =
        IEthRegistrar(0xf633e7FC17e2bbE0D0965D18ec1821dcB754a3d3);
    IVerifiableFactory private constant FACTORY =
        IVerifiableFactory(0xDa70306C98E97eCe36F997a21368e53298572991);
    IUniversalResolver private constant UNIVERSAL_RESOLVER =
        IUniversalResolver(0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe);
    IMintable private constant USDC = IMintable(0x240b0316Df57887DBBE58b586508b19e633a14aa);
    address private constant USER_REGISTRY_IMPL = 0x9BD8a88719068D09ecee662f36C0E3856708366a;
    address private constant RESOLVER_IMPL = 0x115eb53F0c60696633855F90b138178Fb40b2b2C;

    uint256 private constant ALL_ROLES =
        0x1111111111111111111111111111111111111111111111111111111111111111;
    uint256 private constant ROLE_REGISTRAR = 1 << 0;
    uint256 private constant COIN_TYPE_ETH = 60;
    uint64 private constant YEAR = 365 days;
    string private constant ROOT_LABEL = "canopy-risk-test-7";

    address private owner = makeAddr("canopy fleet owner");
    address private opsAgent = makeAddr("canopy ops agent");
    address private researchAgent = makeAddr("canopy research agent");

    bytes private rootName = _dns(ROOT_LABEL, "eth");
    bytes private opsName = _dns("ops", ROOT_LABEL, "eth");
    bytes private researchName = _dns("research", "ops", ROOT_LABEL, "eth");

    IRegistry private rootRegistry;
    IRegistry private opsRegistry;
    IResolver private opsResolver;
    uint256 private salt;

    function setUp() public {
        vm.createSelectFork("sepolia", 12267112);

        vm.startPrank(owner);
        rootRegistry = _deployRegistry(owner, ALL_ROLES);
        _registerRoot();

        // The ops agent may register names in its own registry, and nothing else.
        opsRegistry = _deployRegistry(owner, ALL_ROLES);
        opsRegistry.grantRootRoles(ROLE_REGISTRAR, opsAgent);
        opsResolver = _deployResolver(owner);
        opsResolver.setAddress(opsName, COIN_TYPE_ETH, abi.encodePacked(opsAgent));
        opsResolver.grantSetterRoles(
            abi.encodeCall(IResolver.setText, (opsName, "status", "")), opsAgent
        );
        rootRegistry.register(
            "ops", owner, address(opsRegistry), address(opsResolver), ALL_ROLES, _expiry()
        );
        vm.stopPrank();
    }

    function test_SubnameWithOwnResolverResolves() public view {
        assertEq(_resolve(opsName), opsAgent);
    }

    function test_AgentCanWriteOnlyItsStatusRecord() public {
        vm.startPrank(opsAgent);
        opsResolver.setText(opsName, "status", "idle");

        vm.expectRevert();
        opsResolver.setText(opsName, "description", "anything");

        vm.expectRevert();
        opsResolver.setAddress(opsName, COIN_TYPE_ETH, abi.encodePacked(researchAgent));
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
        opsResolver.setAddress(opsName, COIN_TYPE_ETH, "");

        assertEq(_resolve(opsName), address(0));
        // The child still resolves, so the Guard must walk the ancestors itself.
        assertEq(_resolve(researchName), researchAgent);
    }

    function test_UnregisteringParentStopsChildResolving() public {
        _spawnResearch();

        uint256 opsTokenId = rootRegistry.findTokenId("ops");
        vm.prank(owner);
        rootRegistry.unregister(opsTokenId);

        assertEq(_resolve(opsName), address(0));
        assertEq(_resolve(researchName), address(0));
    }

    // --- helpers ------------------------------------------------------------

    function _spawnResearch() private {
        vm.startPrank(opsAgent);
        IResolver researchResolver = _deployResolver(opsAgent);
        researchResolver.setAddress(researchName, COIN_TYPE_ETH, abi.encodePacked(researchAgent));
        opsRegistry.register(
            "research", opsAgent, address(0), address(researchResolver), ALL_ROLES, _expiry()
        );
        vm.stopPrank();
    }

    function _registerRoot() private {
        (uint256 base, uint256 premium) =
            REGISTRAR.getRegisterPrice(ROOT_LABEL, YEAR, address(USDC));
        USDC.mint(owner, base + premium);
        USDC.approve(address(REGISTRAR), base + premium);

        bytes32 secret = keccak256("secret");
        REGISTRAR.commit(
            REGISTRAR.makeCommitment(
                ROOT_LABEL, owner, secret, address(rootRegistry), address(0), YEAR, bytes32(0)
            )
        );
        skip(REGISTRAR.MIN_COMMITMENT_AGE() + 1);
        REGISTRAR.register(
            ROOT_LABEL,
            owner,
            secret,
            address(rootRegistry),
            address(0),
            YEAR,
            address(USDC),
            bytes32(0)
        );
    }

    function _deployRegistry(address admin, uint256 roles) private returns (IRegistry) {
        Grant[] memory grants = new Grant[](1);
        grants[0] = Grant({account: admin, roleBitmap: roles});
        return IRegistry(
            FACTORY.deployProxy(
                USER_REGISTRY_IMPL, ++salt, abi.encodeCall(IRegistry.initialize, (grants))
            )
        );
    }

    function _deployResolver(address admin) private returns (IResolver) {
        Grant[] memory grants = new Grant[](1);
        grants[0] = Grant({account: admin, roleBitmap: ALL_ROLES});
        return IResolver(
            FACTORY.deployProxy(
                RESOLVER_IMPL,
                ++salt,
                abi.encodeCall(IResolver.initialize, (grants, new bytes[](0)))
            )
        );
    }

    function _expiry() private view returns (uint64) {
        return uint64(block.timestamp) + YEAR - 1 days;
    }

    function _resolve(bytes memory name) private view returns (address) {
        bytes memory call = abi.encodeWithSignature("addr(bytes32)", name.namehash());
        try UNIVERSAL_RESOLVER.resolve(name, call) returns (bytes memory result, address) {
            return result.length == 32 ? address(uint160(uint256(bytes32(result)))) : address(0);
        } catch {
            return address(0);
        }
    }

    function _dns(string memory a, string memory b) private pure returns (bytes memory) {
        return abi.encodePacked(_label(a), _label(b), uint8(0));
    }

    function _dns(string memory a, string memory b, string memory c)
        private
        pure
        returns (bytes memory)
    {
        return abi.encodePacked(_label(a), _label(b), _label(c), uint8(0));
    }

    function _dns(string memory a, string memory b, string memory c, string memory d)
        private
        pure
        returns (bytes memory)
    {
        return abi.encodePacked(_label(a), _label(b), _label(c), _label(d), uint8(0));
    }

    function _label(string memory label) private pure returns (bytes memory) {
        return abi.encodePacked(uint8(bytes(label).length), label);
    }
}
