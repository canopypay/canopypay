// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice The parts of the ENSv2 contracts that Canopy calls to build an agent fleet.
/// @dev Signatures taken from the verified sources of the Sepolia deployment.

struct Grant {
    address account;
    uint256 roleBitmap;
}

interface IEthRegistrar {
    function MIN_COMMITMENT_AGE() external view returns (uint64);

    function isAvailable(string calldata label) external view returns (bool);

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

interface IPermissionedRegistry {
    function initialize(Grant[] calldata grants) external;

    function register(
        string calldata label,
        address owner,
        address registry,
        address resolver,
        uint256 roleBitmap,
        uint64 expiry
    ) external returns (uint256 tokenId);

    function unregister(uint256 anyId) external;

    function grantRootRoles(uint256 roleBitmap, address account) external returns (bool);

    function findTokenId(string calldata label) external view returns (uint256);

    function getSubregistry(string calldata label) external view returns (address);

    function getResolver(string calldata label) external view returns (address);
}

interface IPermissionedResolver {
    function initialize(Grant[] calldata grants, bytes[] calldata calls) external;

    function setAddress(bytes calldata name, uint256 coinType, bytes calldata addressBytes) external;

    function setText(bytes calldata name, string calldata key, string calldata value) external;

    function grantSetterRoles(bytes calldata setter, address account) external returns (bool);
}

interface IVerifiableFactory {
    function deployProxy(address implementation, uint256 salt, bytes calldata data)
        external
        returns (address);

    function predictProxyAddress(address deployer, uint256 salt) external view returns (address);
}
