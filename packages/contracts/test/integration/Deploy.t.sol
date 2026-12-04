// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {Guard} from "../../src/Guard.sol";
import {EnsV2Sepolia} from "../../script/lib/EnsV2Sepolia.sol";
import {Deploy} from "../../script/Deploy.s.sol";
import {Dns} from "../../script/lib/Dns.sol";

/// @notice Runs the deployment script on a Sepolia fork and uses the result.
contract DeployTest is Test {
    uint256 private constant FORK_BLOCK = 12_267_112;
    string private constant ROOT_LABEL = "canopy-deploy-test";

    function test_DeployedFleetCanPay() public {
        vm.createSelectFork("sepolia", FORK_BLOCK);
        (address opsAgent, uint256 deployerKey) = (makeAddr("canopy deploy ops"), 0xCA90B1);
        address supplier = makeAddr("canopy deploy supplier");

        vm.setEnv("DEPLOYER_PRIVATE_KEY", vm.toString(deployerKey));
        vm.setEnv("ROOT_LABEL", ROOT_LABEL);
        vm.setEnv("OPS_AGENT", vm.toString(opsAgent));
        vm.setEnv("SUPPLIER", vm.toString(supplier));
        vm.setEnv("REGISTRATION_SECRET", vm.toString(keccak256("deploy test secret")));
        vm.deal(vm.addr(deployerKey), 1 ether);

        Deploy script = new Deploy();
        script.commit();
        skip(EnsV2Sepolia.ETH_REGISTRAR.MIN_COMMITMENT_AGE() + 1);
        Guard guard = script.deploy();

        vm.prank(opsAgent);
        guard.pay(
            Dns.encode("ops", ROOT_LABEL, "eth"), Dns.encode("dataco", ROOT_LABEL, "eth"), 25e6
        );

        assertEq(IERC20(EnsV2Sepolia.MOCK_USDC).balanceOf(supplier), 25e6);
    }
}
