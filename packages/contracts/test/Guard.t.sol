// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

import {Guard} from "../src/Guard.sol";
import {IGuard} from "../src/interfaces/IGuard.sol";
import {EnsName} from "../src/libraries/EnsName.sol";
import {MockToken} from "./mocks/MockToken.sol";
import {MockUniversalResolver} from "./mocks/MockUniversalResolver.sol";
import {Dns} from "../script/lib/Dns.sol";

contract GuardTest is Test {
    using EnsName for bytes;

    uint64 private constant WEEK = 7 days;
    uint64 private constant COOLDOWN = 2 days;
    uint128 private constant ROOT_LIMIT = 1000e6;
    uint128 private constant OPS_LIMIT = 500e6;
    uint128 private constant OPS_AUTO = 100e6;
    uint128 private constant RESEARCH_LIMIT = 50e6;

    address private owner = makeAddr("owner");
    address private ops = makeAddr("ops");
    address private research = makeAddr("research");
    address private dataco = makeAddr("dataco");
    address private attacker = makeAddr("attacker");
    address private feeVault = makeAddr("feeVault");

    bytes private rootName = Dns.encode("acme", "eth");
    bytes private opsName = Dns.encode("ops", "acme", "eth");
    bytes private researchName = Dns.encode("research", "ops", "acme", "eth");
    bytes private datacoName = Dns.encode("dataco", "eth");
    bytes private attackerName = Dns.encode("evil", "eth");

    MockUniversalResolver private resolver;
    MockToken private token;
    Guard private guard;

    function setUp() public {
        resolver = new MockUniversalResolver();
        token = new MockToken();
        guard = new Guard(owner, resolver, token, rootName, ROOT_LIMIT, WEEK, COOLDOWN);
        token.mint(address(guard), 10_000e6);

        _setAddress(rootName, owner);
        _setAddress(opsName, ops);
        _setAddress(researchName, research);
        _setAddress(datacoName, dataco);
        _setAddress(attackerName, attacker);

        vm.startPrank(owner);
        guard.allocate(rootName, opsName, OPS_LIMIT, WEEK, OPS_AUTO);
        guard.setPayeeAllowed(datacoName, true);
        vm.stopPrank();

        vm.prank(ops);
        guard.allocate(opsName, researchName, RESEARCH_LIMIT, WEEK, RESEARCH_LIMIT);
    }

    // --- allocate ---------------------------------------------------------

    function test_Allocate_ParentControllerCreatesChildBudget() public view {
        IGuard.Budget memory budget = guard.budgetOf(researchName.namehash());
        assertTrue(budget.exists);
        assertEq(budget.limit, RESEARCH_LIMIT);
        assertEq(budget.period, WEEK);
    }

    function test_Allocate_RevertWhen_CallerIsNotParentController() public {
        vm.prank(research);
        vm.expectRevert(abi.encodeWithSelector(IGuard.NotController.selector, opsName.namehash()));
        guard.allocate(opsName, researchName, RESEARCH_LIMIT, WEEK, RESEARCH_LIMIT);
    }

    function test_Allocate_RevertWhen_ChildIsNotDirectSubname() public {
        vm.prank(owner);
        vm.expectRevert(IGuard.NotDirectChild.selector);
        guard.allocate(rootName, researchName, RESEARCH_LIMIT, WEEK, RESEARCH_LIMIT);
    }

    function test_Allocate_RevertWhen_LimitExceedsParent() public {
        vm.prank(ops);
        vm.expectRevert(
            abi.encodeWithSelector(IGuard.ExceedsParent.selector, OPS_LIMIT + 1, OPS_LIMIT)
        );
        guard.allocate(opsName, researchName, OPS_LIMIT + 1, WEEK, 0);
    }

    function test_Allocate_RevertWhen_AutoLimitExceedsParent() public {
        vm.prank(ops);
        vm.expectRevert(
            abi.encodeWithSelector(IGuard.AutoLimitExceedsParent.selector, OPS_AUTO + 1, OPS_AUTO)
        );
        guard.allocate(opsName, researchName, RESEARCH_LIMIT, WEEK, OPS_AUTO + 1);
    }

    function test_Allocate_RevertWhen_ParentHasNoBudget() public {
        bytes memory strangerName = Dns.encode("other", "eth");
        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(IGuard.UnknownName.selector, strangerName.namehash())
        );
        guard.allocate(strangerName, Dns.encode("x", "other", "eth"), 1, WEEK, 1);
    }

    // --- pay --------------------------------------------------------------

    function test_Pay_TransfersAndChargesEveryLevel() public {
        vm.prank(research);
        uint256 proposalId = guard.pay(researchName, datacoName, 30e6);

        assertEq(proposalId, 0);
        assertEq(token.balanceOf(dataco), 30e6);
        assertEq(guard.budgetOf(researchName.namehash()).spent, 30e6);
        assertEq(guard.budgetOf(opsName.namehash()).spent, 30e6);
        assertEq(guard.budgetOf(rootName.namehash()).spent, 30e6);
    }

    function test_Pay_TakesProtocolFee() public {
        vm.prank(owner);
        guard.setFee(50, feeVault);

        vm.prank(research);
        guard.pay(researchName, datacoName, 20e6);

        assertEq(token.balanceOf(feeVault), 0.1e6);
        assertEq(token.balanceOf(dataco), 19.9e6);
    }

    function test_Pay_RevertWhen_CallerIsNotAgent() public {
        vm.prank(attacker);
        vm.expectRevert(
            abi.encodeWithSelector(IGuard.NotController.selector, researchName.namehash())
        );
        guard.pay(researchName, datacoName, 1e6);
    }

    function test_Pay_RevertWhen_OverOwnBudget() public {
        vm.prank(research);
        vm.expectRevert(
            abi.encodeWithSelector(
                IGuard.OverBudget.selector, researchName.namehash(), RESEARCH_LIMIT
            )
        );
        guard.pay(researchName, datacoName, 80e6);
    }

    function test_Pay_RevertWhen_ParentBudgetIsExhausted() public {
        vm.prank(ops);
        guard.allocate(opsName, researchName, OPS_LIMIT, WEEK, OPS_AUTO);
        vm.prank(owner);
        guard.allocate(rootName, opsName, 40e6, WEEK, OPS_AUTO);

        vm.prank(research);
        vm.expectRevert(
            abi.encodeWithSelector(IGuard.OverBudget.selector, opsName.namehash(), 40e6)
        );
        guard.pay(researchName, datacoName, 41e6);
    }

    function test_Pay_BudgetResetsAfterPeriod() public {
        vm.startPrank(research);
        guard.pay(researchName, datacoName, RESEARCH_LIMIT);
        skip(WEEK);
        guard.pay(researchName, datacoName, RESEARCH_LIMIT);
        vm.stopPrank();

        assertEq(token.balanceOf(dataco), 2 * RESEARCH_LIMIT);
    }

    function test_Pay_RevertWhen_PayeeIsNotAllowed() public {
        vm.prank(research);
        vm.expectRevert(
            abi.encodeWithSelector(IGuard.PayeeNotAllowed.selector, attackerName.namehash())
        );
        guard.pay(researchName, attackerName, 1e6);
    }

    function test_Pay_RevertWhen_AncestorNoLongerResolves() public {
        _setAddress(opsName, address(0));

        vm.prank(research);
        vm.expectRevert(abi.encodeWithSelector(IGuard.AncestorRevoked.selector, opsName.namehash()));
        guard.pay(researchName, datacoName, 1e6);
    }

    function test_Pay_RevertWhen_Paused() public {
        vm.prank(owner);
        guard.pause();

        vm.prank(research);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        guard.pay(researchName, datacoName, 1e6);
    }

    function test_Pay_RevertWhen_AmountIsZero() public {
        vm.prank(research);
        vm.expectRevert(IGuard.ZeroAmount.selector);
        guard.pay(researchName, datacoName, 0);
    }

    // --- payee address changes ---------------------------------------------

    function test_Pay_RevertWhen_PayeeAddressChanged() public {
        _setAddress(datacoName, attacker);

        vm.prank(research);
        vm.expectRevert(
            abi.encodeWithSelector(
                IGuard.PayeeChanged.selector, datacoName.namehash(), dataco, attacker
            )
        );
        guard.pay(researchName, datacoName, 1e6);
    }

    function test_RefreshPayee_AcceptsChangeOnlyAfterCooldown() public {
        address newDataco = makeAddr("newDataco");
        _setAddress(datacoName, newDataco);

        guard.refreshPayee(datacoName);
        vm.expectRevert(
            abi.encodeWithSelector(
                IGuard.CooldownActive.selector, uint64(block.timestamp) + COOLDOWN
            )
        );
        guard.refreshPayee(datacoName);

        skip(COOLDOWN);
        guard.refreshPayee(datacoName);

        vm.prank(research);
        guard.pay(researchName, datacoName, 1e6);
        assertEq(token.balanceOf(newDataco), 1e6);
    }

    function test_RefreshPayee_RestartsCooldownWhenAddressChangesAgain() public {
        _setAddress(datacoName, attacker);
        guard.refreshPayee(datacoName);
        skip(COOLDOWN);

        address second = makeAddr("second");
        _setAddress(datacoName, second);
        guard.refreshPayee(datacoName);

        assertEq(guard.payeeOf(datacoName.namehash()).accepted, dataco);
        assertEq(guard.payeeOf(datacoName.namehash()).pending, second);
    }

    // --- proposals ----------------------------------------------------------

    function test_Pay_AboveAutoLimitBecomesProposal() public {
        vm.prank(ops);
        uint256 proposalId = guard.pay(opsName, datacoName, OPS_AUTO + 1);

        assertEq(proposalId, 1);
        assertEq(token.balanceOf(dataco), 0);
        assertEq(guard.budgetOf(opsName.namehash()).spent, 0);
    }

    function test_Approve_ParentControllerExecutesProposal() public {
        vm.prank(ops);
        uint256 proposalId = guard.pay(opsName, datacoName, 200e6);

        vm.prank(owner);
        guard.approve(proposalId);

        assertEq(token.balanceOf(dataco), 200e6);
        assertEq(guard.budgetOf(opsName.namehash()).spent, 200e6);
        assertEq(guard.proposalOf(proposalId).amount, 0);
    }

    function test_Approve_RevertWhen_CallerIsNotParentController() public {
        vm.prank(ops);
        uint256 proposalId = guard.pay(opsName, datacoName, 200e6);

        vm.prank(ops);
        vm.expectRevert(abi.encodeWithSelector(IGuard.NotController.selector, rootName.namehash()));
        guard.approve(proposalId);
    }

    function test_Approve_RevertWhen_AmountIsAboveApproversOwnAutoLimit() public {
        // Research may hold 300 but pay only 10 alone; ops may pay only 100 alone.
        vm.prank(ops);
        guard.allocate(opsName, researchName, 300e6, WEEK, 10e6);
        vm.prank(research);
        uint256 id = guard.pay(researchName, datacoName, 200e6);

        vm.prank(ops);
        vm.expectRevert(abi.encodeWithSelector(IGuard.NotController.selector, opsName.namehash()));
        guard.approve(id);

        // The root may pay 200 alone, so the owner's approval goes through.
        vm.prank(owner);
        guard.approve(id);
        assertEq(token.balanceOf(dataco), 200e6);
    }

    function test_Approve_StillEnforcesBudget() public {
        vm.prank(ops);
        uint256 proposalId = guard.pay(opsName, datacoName, 200e6);

        vm.startPrank(owner);
        guard.allocate(rootName, opsName, 150e6, WEEK, OPS_AUTO);
        vm.expectRevert(
            abi.encodeWithSelector(IGuard.OverBudget.selector, opsName.namehash(), 150e6)
        );
        guard.approve(proposalId);
        vm.stopPrank();
    }

    function test_Pay_RevertWhen_ProposalCouldNeverFit() public {
        vm.prank(ops);
        vm.expectRevert(
            abi.encodeWithSelector(IGuard.OverBudget.selector, opsName.namehash(), OPS_LIMIT)
        );
        guard.pay(opsName, datacoName, OPS_LIMIT + 1);
    }

    function test_Reject_DiscardsProposal() public {
        vm.prank(ops);
        uint256 proposalId = guard.pay(opsName, datacoName, 200e6);

        vm.prank(owner);
        guard.reject(proposalId);

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(IGuard.UnknownProposal.selector, proposalId));
        guard.approve(proposalId);
    }

    // --- owner --------------------------------------------------------------

    function test_SetFee_RevertWhen_AboveCap() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(IGuard.FeeTooHigh.selector, 101));
        guard.setFee(101, feeVault);
    }

    function test_Withdraw_OnlyOwner() public {
        vm.prank(attacker);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, attacker)
        );
        guard.withdraw(attacker, 1e6);

        vm.prank(owner);
        guard.withdraw(owner, 1e6);
        assertEq(token.balanceOf(owner), 1e6);
    }

    // --- invariant ----------------------------------------------------------

    /// An agent can never spend more than its own limit in one period, whatever it tries.
    function testFuzz_AgentNeverExceedsItsLimit(uint96[8] memory amounts) public {
        uint256 paid;
        for (uint256 i = 0; i < amounts.length; ++i) {
            uint256 amount = bound(amounts[i], 1, 2 * RESEARCH_LIMIT);
            vm.prank(research);
            try guard.pay(researchName, datacoName, amount) returns (uint256 proposalId) {
                if (proposalId == 0) paid += amount;
            } catch {}
        }
        assertLe(paid, RESEARCH_LIMIT);
        assertEq(token.balanceOf(dataco), paid);
    }

    // --- helpers ------------------------------------------------------------

    function _setAddress(bytes memory name, address account) private {
        resolver.setAddress(name.namehash(), account);
    }
}
