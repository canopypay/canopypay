// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IUniversalResolver} from "../../src/interfaces/IUniversalResolver.sol";

/// @notice Address records keyed by node, standing in for ENS in unit tests.
contract MockUniversalResolver is IUniversalResolver {
    mapping(bytes32 node => address) public addressOf;

    function setAddress(bytes32 node, address account) external {
        addressOf[node] = account;
    }

    function resolve(bytes calldata, bytes calldata data)
        external
        view
        returns (bytes memory result, address resolver)
    {
        bytes32 node = abi.decode(data[4:], (bytes32));
        return (abi.encode(addressOf[node]), address(this));
    }
}
