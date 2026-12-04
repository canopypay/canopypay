// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {Guard} from "./Guard.sol";
import {
    Grant,
    IEthRegistrar,
    IPermissionedRegistry,
    IPermissionedResolver,
    IVerifiableFactory
} from "./interfaces/ensv2/IEnsV2.sol";
import {IUniversalResolver} from "./interfaces/IUniversalResolver.sol";
import {ISwapRouter02} from "./interfaces/uniswap/IUniswapV3.sol";

interface IMintableToken is IERC20 {
    function mint(address to, uint256 amount) external;
}

/// @title GuardFactory
/// @notice Lets anyone start their own organisation: a `.eth` name on ENSv2 and a Guard that
/// they own, in two transactions. Every Guard it makes guards a name it registered to the
/// Guard's first owner, so a Guard from this factory cannot claim someone else's name.
/// @dev Testnet only. It pays the registration and fills the treasury by minting the test
/// token, which has an open `mint`. The factory keeps no role on anything it creates.
contract GuardFactory {
    struct Ens {
        IEthRegistrar registrar;
        IVerifiableFactory proxyFactory;
        address registryImpl;
        address resolverImpl;
        IUniversalResolver universalResolver;
    }

    /// @notice How a new Guard starts. `treasury` is minted into it in test tokens.
    struct Terms {
        uint128 rootLimit;
        uint64 rootPeriod;
        uint64 payeeCooldown;
        uint256 treasury;
    }

    uint256 private constant ALL_ROLES =
        0x1111111111111111111111111111111111111111111111111111111111111111;
    uint256 private constant COIN_TYPE_ETH = 60;
    uint64 private constant NAME_DURATION = 365 days;
    /// @notice Most test tokens a new treasury can be filled with.
    uint256 public constant MAX_TREASURY = 10_000e6;

    IEthRegistrar public immutable REGISTRAR;
    IVerifiableFactory public immutable PROXY_FACTORY;
    address public immutable REGISTRY_IMPL;
    address public immutable RESOLVER_IMPL;
    IUniversalResolver public immutable UNIVERSAL_RESOLVER;
    IMintableToken public immutable TOKEN;
    ISwapRouter02 public immutable SWAP_ROUTER;

    event GuardCreated(address indexed owner, Guard indexed guard, bytes rootName);

    error TreasuryTooLarge(uint256 max);
    error LabelTooLong();

    constructor(Ens memory ens, IMintableToken token, ISwapRouter02 swapRouter) {
        REGISTRAR = ens.registrar;
        PROXY_FACTORY = ens.proxyFactory;
        REGISTRY_IMPL = ens.registryImpl;
        RESOLVER_IMPL = ens.resolverImpl;
        UNIVERSAL_RESOLVER = ens.universalResolver;
        TOKEN = token;
        SWAP_ROUTER = swapRouter;
    }

    /// @notice Step one: creates the caller's registry and resolver and commits to the name.
    /// @dev `launch` can follow once the registrar's minimum commitment age has passed. Calling
    /// it again with a new secret starts the wait over.
    function reserve(string calldata label, bytes32 secret) external {
        Grant[] memory grants = new Grant[](1);
        grants[0] = Grant({account: msg.sender, roleBitmap: ALL_ROLES});

        bytes[] memory records = new bytes[](1);
        records[0] = abi.encodeCall(
            IPermissionedResolver.setAddress,
            (_rootName(label), COIN_TYPE_ETH, abi.encodePacked(msg.sender))
        );

        address registry = registryOf(msg.sender, label);
        address resolver = resolverOf(msg.sender, label);
        // A second reservation, after a lost secret or an expired commitment, reuses both.
        if (registry.code.length == 0) {
            PROXY_FACTORY.deployProxy(
                REGISTRY_IMPL,
                _salt(msg.sender, label, 0),
                abi.encodeCall(IPermissionedRegistry.initialize, (grants))
            );
            PROXY_FACTORY.deployProxy(
                RESOLVER_IMPL,
                _salt(msg.sender, label, 1),
                abi.encodeCall(IPermissionedResolver.initialize, (grants, records))
            );
        }
        REGISTRAR.commit(
            REGISTRAR.makeCommitment(
                label, msg.sender, secret, registry, resolver, NAME_DURATION, bytes32(0)
            )
        );
    }

    /// @notice Step two: registers `label.eth` to the caller and creates their Guard.
    function launch(string calldata label, bytes32 secret, Terms calldata terms)
        external
        returns (Guard)
    {
        (uint256 base, uint256 premium) =
            REGISTRAR.getRegisterPrice(label, NAME_DURATION, address(TOKEN));
        TOKEN.mint(address(this), base + premium);
        TOKEN.approve(address(REGISTRAR), base + premium);
        REGISTRAR.register(
            label,
            msg.sender,
            secret,
            registryOf(msg.sender, label),
            resolverOf(msg.sender, label),
            NAME_DURATION,
            address(TOKEN),
            bytes32(0)
        );
        return _create(msg.sender, _rootName(label), terms);
    }

    /// @notice The registry that holds the names below `label.eth` reserved by `owner`.
    function registryOf(address owner, string calldata label) public view returns (address) {
        return PROXY_FACTORY.predictProxyAddress(address(this), _salt(owner, label, 0));
    }

    function resolverOf(address owner, string calldata label) public view returns (address) {
        return PROXY_FACTORY.predictProxyAddress(address(this), _salt(owner, label, 1));
    }

    function _create(address owner, bytes memory rootName, Terms calldata terms)
        private
        returns (Guard guard)
    {
        if (terms.treasury > MAX_TREASURY) revert TreasuryTooLarge(MAX_TREASURY);

        // The factory owns the Guard only long enough to switch swapping on.
        guard = new Guard(
            address(this),
            UNIVERSAL_RESOLVER,
            TOKEN,
            rootName,
            terms.rootLimit,
            terms.rootPeriod,
            terms.payeeCooldown
        );
        guard.setSwapRouter(SWAP_ROUTER);
        guard.transferOwnership(owner);
        emit GuardCreated(owner, guard, rootName);

        if (terms.treasury != 0) TOKEN.mint(address(guard), terms.treasury);
    }

    /// @dev The salt includes the caller, so nobody can take a name another caller reserved.
    function _salt(address owner, string calldata label, uint256 index)
        private
        pure
        returns (uint256)
    {
        return uint256(keccak256(abi.encode(owner, label, index)));
    }

    /// @dev DNS-encodes `label.eth`.
    function _rootName(string calldata label) private pure returns (bytes memory) {
        if (bytes(label).length > 63) revert LabelTooLong();
        return abi.encodePacked(uint8(bytes(label).length), label, uint8(3), "eth", uint8(0));
    }
}
