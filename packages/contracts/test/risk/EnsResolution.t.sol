// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IUniversalResolver} from "../../src/interfaces/IUniversalResolver.sol";

/// @notice Risk test for issue 6: can a contract on Sepolia resolve an ENS name on chain,
/// without an offchain lookup, and what does one resolution cost?
contract EnsResolutionTest is Test {
    IUniversalResolver private constant UNIVERSAL_RESOLVER =
        IUniversalResolver(0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe);

    bytes4 private constant ADDR_SELECTOR = bytes4(keccak256("addr(bytes32)"));

    // \x07vitalik\x03eth\x00
    bytes private constant VITALIK_DNS = hex"07766974616c696b0365746800";
    bytes32 private constant VITALIK_NODE =
        0xee6c4522aab0003e8d14cd40a6af439055fd2577951148c14b6cea9a53475835;
    address private constant VITALIK_ADDRESS = 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045;

    function setUp() public {
        vm.createSelectFork("sepolia", 12267112);
    }

    function test_ResolvesAddressOnChain() public view {
        assertEq(_resolveAddress(VITALIK_DNS, VITALIK_NODE), VITALIK_ADDRESS);
    }

    function test_UnsetNameResolvesToZero() public view {
        // \x1ccanopy-risk-test-unregistered\x03eth\x00
        bytes memory dnsName =
            abi.encodePacked(uint8(28), "canopy-risk-test-unregistered", uint8(3), "eth", uint8(0));
        bytes32 node = keccak256(
            abi.encodePacked(
                keccak256(abi.encodePacked(bytes32(0), keccak256("eth"))),
                keccak256("canopy-risk-test-unregistered")
            )
        );
        assertEq(_tryResolveAddress(dnsName, node), address(0));
    }

    function test_GasPerResolutionIsBounded() public {
        uint256 gasBefore = gasleft();
        _resolveAddress(VITALIK_DNS, VITALIK_NODE);
        uint256 gasUsed = gasBefore - gasleft();
        emit log_named_uint("gas per resolution", gasUsed);
        assertLt(gasUsed, 200_000);
    }

    function _resolveAddress(bytes memory dnsName, bytes32 node) private view returns (address) {
        (bytes memory result,) =
            UNIVERSAL_RESOLVER.resolve(dnsName, abi.encodeWithSelector(ADDR_SELECTOR, node));
        return abi.decode(result, (address));
    }

    function _tryResolveAddress(bytes memory dnsName, bytes32 node) private view returns (address) {
        try UNIVERSAL_RESOLVER.resolve(
            dnsName, abi.encodeWithSelector(ADDR_SELECTOR, node)
        ) returns (
            bytes memory result, address
        ) {
            return result.length == 32 ? abi.decode(result, (address)) : address(0);
        } catch {
            return address(0);
        }
    }
}
