// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {
    Grant,
    IPermissionedRegistry,
    IPermissionedResolver
} from "../../src/interfaces/ensv2/IEnsV2.sol";
import {EnsV2Sepolia} from "./EnsV2Sepolia.sol";

/// @notice Steps for building a fleet of agent names on ENSv2.
/// @dev Shared by the deployment scripts and the fork tests. Every function acts as the
/// current caller, so wrap calls in a broadcast or a prank.
abstract contract FleetBuilder {
    uint256 internal constant ALL_ROLES =
        0x1111111111111111111111111111111111111111111111111111111111111111;
    uint256 internal constant ROLE_REGISTRAR = 1 << 0;
    uint256 internal constant COIN_TYPE_ETH = 60;
    string internal constant STATUS_KEY = "status";

    struct Name {
        IPermissionedRegistry registry;
        IPermissionedResolver resolver;
    }

    /// @dev Deploys the registry that will hold the subnames of a name.
    function _deployRegistry(address admin, uint256 salt) internal returns (IPermissionedRegistry) {
        Grant[] memory grants = new Grant[](1);
        grants[0] = Grant({account: admin, roleBitmap: ALL_ROLES});
        return IPermissionedRegistry(
            EnsV2Sepolia.VERIFIABLE_FACTORY
                .deployProxy(
                    EnsV2Sepolia.USER_REGISTRY_IMPL,
                    salt,
                    abi.encodeCall(IPermissionedRegistry.initialize, (grants))
                )
        );
    }

    /// @dev Deploys a resolver used by one name only. Resolver roles are scoped per record
    /// key, not per name, so sharing a resolver would let agents edit each other's records.
    function _deployResolver(address admin, uint256 salt) internal returns (IPermissionedResolver) {
        Grant[] memory grants = new Grant[](1);
        grants[0] = Grant({account: admin, roleBitmap: ALL_ROLES});
        return IPermissionedResolver(
            EnsV2Sepolia.VERIFIABLE_FACTORY
                .deployProxy(
                    EnsV2Sepolia.PERMISSIONED_RESOLVER_IMPL,
                    salt,
                    abi.encodeCall(IPermissionedResolver.initialize, (grants, new bytes[](0)))
                )
        );
    }

    /// @dev Registers `label` under `parent` as an agent: the name resolves to `agent`, the
    /// agent may write only its status record and may register names in its own registry.
    function _addAgent(
        IPermissionedRegistry parent,
        string memory label,
        bytes memory dnsName,
        address admin,
        address agent,
        uint64 expiry,
        uint256 salt
    ) internal returns (Name memory name) {
        name.registry = _deployRegistry(admin, salt);
        name.registry.grantRootRoles(ROLE_REGISTRAR, agent);

        name.resolver = _deployResolver(admin, salt + 1);
        name.resolver.setAddress(dnsName, COIN_TYPE_ETH, abi.encodePacked(agent));
        name.resolver
            .grantSetterRoles(
                abi.encodeCall(IPermissionedResolver.setText, (dnsName, STATUS_KEY, "")), agent
            );

        parent.register(
            label, admin, address(name.registry), address(name.resolver), ALL_ROLES, expiry
        );
    }

    /// @dev Registers `label` under `parent` as a name that only resolves to `account`.
    function _addAddressName(
        IPermissionedRegistry parent,
        string memory label,
        bytes memory dnsName,
        address admin,
        address account,
        uint64 expiry,
        uint256 salt
    ) internal returns (IPermissionedResolver resolver) {
        resolver = _deployResolver(admin, salt);
        resolver.setAddress(dnsName, COIN_TYPE_ETH, abi.encodePacked(account));
        parent.register(label, admin, address(0), address(resolver), ALL_ROLES, expiry);
    }
}
