// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {
    IEthRegistrar,
    IPermissionedRegistry,
    IVerifiableFactory
} from "../../src/interfaces/ensv2/IEnsV2.sol";
import {IUniversalResolver} from "../../src/interfaces/IUniversalResolver.sol";

/// @notice ENSv2 deployment on Ethereum Sepolia.
library EnsV2Sepolia {
    IEthRegistrar internal constant ETH_REGISTRAR =
        IEthRegistrar(0xf633e7FC17e2bbE0D0965D18ec1821dcB754a3d3);
    IPermissionedRegistry internal constant ETH_REGISTRY =
        IPermissionedRegistry(0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4);
    IVerifiableFactory internal constant VERIFIABLE_FACTORY =
        IVerifiableFactory(0xDa70306C98E97eCe36F997a21368e53298572991);
    IUniversalResolver internal constant UNIVERSAL_RESOLVER =
        IUniversalResolver(0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe);

    address internal constant USER_REGISTRY_IMPL = 0x9BD8a88719068D09ecee662f36C0E3856708366a;
    address internal constant PERMISSIONED_RESOLVER_IMPL =
        0x115eb53F0c60696633855F90b138178Fb40b2b2C;
    /// @dev Test USDC accepted by the registrar, with an open `mint`.
    address internal constant MOCK_USDC = 0x240b0316Df57887DBBE58b586508b19e633a14aa;
}
