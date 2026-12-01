// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Vm} from "forge-std/Vm.sol";
import {RetriqBase} from "./RetriqBase.sol";
import {RetriqReceiptBook} from "../src/RetriqReceiptBook.sol";

/// A developer contract that tries to re-enter withdraw() when it is paid its refund.
contract ReentrantDeveloper {
    RetriqReceiptBook internal book;
    uint256 public reentered;

    constructor(RetriqReceiptBook b) {
        book = b;
    }

    function open(bytes calldata script, address runner) external payable returns (uint256) {
        return book.openTask{value: msg.value}(script, "", runner, 100, 100, 1, 1 gwei, uint64(block.timestamp + 1 days), 1);
    }

    function pull() external {
        book.withdraw();
    }

    receive() external payable {
        if (reentered == 0) {
            reentered = 1;
            book.withdraw(); // must revert (guard), which makes the outer transfer fail
        }
    }
}

/// A developer contract that refuses HYPE: only its own withdrawal can fail.
contract RefusingDeveloper {
    RetriqReceiptBook internal book;

    constructor(RetriqReceiptBook b) {
        book = b;
    }

    function open(bytes calldata script, address runner) external payable returns (uint256) {
        return book.openTask{value: msg.value}(script, "", runner, 100, 100, 1, 1 gwei, uint64(block.timestamp + 1 days), 1);
    }

    function pull() external {
        book.withdraw();
    }
}

contract RetriqReceiptBookTest is RetriqBase {
    // ------------------------------------------------------------------ happy paths

    function test_retryThenSucceed_paysEachAttemptAndRefundsRest() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        assertEq(address(book).balance, 1_000 gwei);

        _submitOne(id, 1, 150, 2); // failed
        _submitOne(id, 2, 400, 3); // halted at the per-attempt cap
        _submitOne(id, 3, 90, 1); // succeeded

        RetriqReceiptBook.Task memory t = book.getTask(id);
        assertEq(t.state, 2);
        assertEq(t.finalAttempt, 3);
        assertEq(t.unitsUsed, 640);
        assertEq(t.escrow, 0);
        assertEq(book.owed(runner), 640 gwei);
        assertEq(book.owed(dev), 360 gwei);

        // failed attempts stay visible with their cost
        RetriqReceiptBook.Attempt[] memory a = book.getAttempts(id);
        assertEq(a.length, 3);
        assertEq(a[0].status, 2);
        assertEq(a[0].cost, 150 gwei);
        assertEq(a[1].status, 3);
        assertEq(a[2].status, 1);

        vm.prank(runner);
        book.withdraw();
        assertEq(runner.balance, 640 gwei);
        vm.prank(dev);
        book.withdraw();
        assertEq(address(book).balance, 0);
        assertEq(book.totalOwed(), 0);
        assertEq(book.totalEscrow(), 0);
    }

    function test_batchSubmission_threeAttemptsInOneTx() public {
        uint256 id = _open(1_000, 400, 5, 0);
        RetriqReceiptBook.Receipt[] memory rs = new RetriqReceiptBook.Receipt[](3);
        bytes[] memory sigs = new bytes[](3);
        rs[0] = _receipt(id, 1, 100, 2);
        rs[1] = _receipt(id, 2, 100, 2);
        rs[2] = _receipt(id, 3, 100, 1);
        for (uint256 i; i < 3; i++) sigs[i] = _sign(runnerKey, rs[i]);
        vm.prank(stranger); // anyone may relay
        book.submitReceipts(id, rs, sigs);
        assertEq(book.getTask(id).finalAttempt, 3);
        assertEq(address(book).balance, 0);
    }

    function test_freeTask_locksNothing() public {
        uint256 id = _open(500, 500, 2, 0);
        assertEq(address(book).balance, 0);
        _submitOne(id, 1, 10, 1);
        assertEq(book.owed(runner), 0);
        assertEq(book.owed(dev), 0);
    }

    function test_exhaustedByAttempts_refunds() public {
        uint256 id = _open(1_000, 100, 2, 1 gwei);
        _submitOne(id, 1, 50, 2);
        _submitOne(id, 2, 50, 2);
        RetriqReceiptBook.Task memory t = book.getTask(id);
        assertEq(t.state, 3);
        assertEq(t.finalAttempt, 0);
        assertEq(book.owed(dev), 900 gwei);
    }

    function test_exhaustedByBudget_lastAttemptHaltedAtRemainder() public {
        uint256 id = _open(250, 100, 5, 1 gwei);
        _submitOne(id, 1, 100, 3);
        _submitOne(id, 2, 100, 3);
        assertEq(book.nextAllowance(id), 50);
        _submitOne(id, 3, 50, 3);
        assertEq(book.getTask(id).state, 3);
        assertEq(book.remainingUnits(id), 0);
        assertEq(book.owed(dev), 0);
        assertEq(book.owed(runner), 250 gwei);
    }

    function test_sourceEventCarriesScriptAndInput() public {
        vm.recordLogs();
        uint256 id = _open(100, 100, 1, 0);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bytes32 sourceTopic = keccak256("TaskSource(uint256,bytes,bytes)");
        bool seen;
        for (uint256 i; i < logs.length; i++) {
            if (logs[i].topics[0] == sourceTopic) {
                assertEq(uint256(logs[i].topics[1]), id);
                (bytes memory s, bytes memory inp) = abi.decode(logs[i].data, (bytes, bytes));
                assertEq(keccak256(s), keccak256(SCRIPT));
                assertEq(keccak256(inp), keccak256(INPUT));
                seen = true;
            }
        }
        assertTrue(seen);
    }

    // ------------------------------------------------------------------ hostile receipts

    function test_refuses_wrongSigner() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 100, 2);
        bytes memory sig = _sign(0xBAD, r);
        assertEq(book.checkReceipt(id, r, sig), 1 << 13);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.ReceiptRefused.selector, 0, 1 << 13));
        _submit(id, r, sig);
    }

    function test_refuses_runnerFieldChangedToSigner() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 100, 2);
        r.runner = vm.addr(0xBAD);
        uint256 reasons = book.checkReceipt(id, r, _sign(0xBAD, r));
        assertTrue(reasons & (1 << 7) != 0);
        assertTrue(reasons & (1 << 13) != 0);
    }

    function test_refuses_malleableHighS() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 100, 2);
        (uint8 v, bytes32 rr, bytes32 s) = vm.sign(runnerKey, book.receiptDigest(r));
        uint256 n = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
        bytes32 highS = bytes32(n - uint256(s));
        uint8 flipped = v == 27 ? 28 : 27;
        bytes memory twin = abi.encodePacked(rr, highS, flipped);
        assertEq(book.checkReceipt(id, r, twin), 1 << 13);
    }

    function test_refuses_shortSignature() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 100, 2);
        assertEq(book.checkReceipt(id, r, hex"1234"), 1 << 13);
    }

    function test_refuses_replayOfSameAttempt() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 100, 2);
        bytes memory sig = _sign(runnerKey, r);
        _submit(id, r, sig);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.ReceiptRefused.selector, 0, 1 << 4));
        _submit(id, r, sig);
    }

    function test_refuses_skippedAttempt() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 2, 100, 2);
        assertEq(book.checkReceipt(id, r, _sign(runnerKey, r)), 1 << 4);
    }

    function test_refuses_repeatedInsideBatch() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt[] memory rs = new RetriqReceiptBook.Receipt[](2);
        bytes[] memory sigs = new bytes[](2);
        rs[0] = _receipt(id, 1, 100, 2);
        rs[1] = rs[0];
        sigs[0] = _sign(runnerKey, rs[0]);
        sigs[1] = sigs[0];
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.ReceiptRefused.selector, 1, 1 << 4));
        book.submitReceipts(id, rs, sigs);
    }

    function test_refuses_crossTaskReplay() public {
        uint256 a = _open(1_000, 400, 5, 1 gwei);
        uint256 b = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(a, 1, 100, 2);
        bytes memory sig = _sign(runnerKey, r);
        assertEq(book.checkReceipt(b, r, sig), 1 << 3);
    }

    function test_refuses_crossChainReplay() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 100, 2);
        bytes memory sig = _sign(runnerKey, r);
        vm.chainId(4663);
        assertEq(book.checkReceipt(id, r, sig), 1 << 13);
    }

    function test_refuses_overAllowanceAndOverBudget() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 401, 2);
        assertEq(book.checkReceipt(id, r, _sign(runnerKey, r)), 1 << 8);
    }

    function test_refuses_zeroUnits() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 0, 2);
        assertEq(book.checkReceipt(id, r, _sign(runnerKey, r)), 1 << 9);
    }

    function test_refuses_inflatedCost() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 100, 2);
        r.cost += 1;
        assertEq(book.checkReceipt(id, r, _sign(runnerKey, r)), 1 << 10);
    }

    function test_refuses_badStatus() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r0 = _receipt(id, 1, 100, 0);
        assertEq(book.checkReceipt(id, r0, _sign(runnerKey, r0)), 1 << 11);
        RetriqReceiptBook.Receipt memory r4 = _receipt(id, 1, 100, 4);
        assertEq(book.checkReceipt(id, r4, _sign(runnerKey, r4)), 1 << 11);
    }

    function test_refuses_haltedBelowAllowance() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 399, 3);
        assertEq(book.checkReceipt(id, r, _sign(runnerKey, r)), 1 << 12);
    }

    function test_refuses_wrongScriptOrInput() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 100, 2);
        r.scriptHash = keccak256("other script");
        r.inputHash = keccak256("other input");
        assertEq(book.checkReceipt(id, r, _sign(runnerKey, r)), (1 << 5) | (1 << 6));
    }

    function test_refuses_afterSuccess() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        _submitOne(id, 1, 100, 1);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 2, 100, 2);
        assertTrue(book.checkReceipt(id, r, _sign(runnerKey, r)) & (1 << 1) != 0);
    }

    function test_refuses_unknownTask() public {
        RetriqReceiptBook.Receipt memory r;
        assertEq(book.checkReceipt(42, r, ""), 1);
        RetriqReceiptBook.Receipt[] memory rs = new RetriqReceiptBook.Receipt[](1);
        bytes[] memory sigs = new bytes[](1);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.ReceiptRefused.selector, 0, 1));
        book.submitReceipts(42, rs, sigs);
    }

    function test_refuses_badBatchShapes() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        vm.expectRevert(RetriqReceiptBook.BadBatch.selector);
        book.submitReceipts(id, new RetriqReceiptBook.Receipt[](0), new bytes[](0));
        vm.expectRevert(RetriqReceiptBook.BadBatch.selector);
        book.submitReceipts(id, new RetriqReceiptBook.Receipt[](2), new bytes[](1));
        vm.expectRevert(RetriqReceiptBook.BadBatch.selector);
        book.submitReceipts(id, new RetriqReceiptBook.Receipt[](17), new bytes[](17));
    }

    // ------------------------------------------------------------------ deadline, close, settle

    function test_closeKeepsGraceForRunner() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        vm.prank(stranger);
        vm.expectRevert(RetriqReceiptBook.NotDeveloper.selector);
        book.close(id);

        vm.prank(dev);
        book.close(id);
        vm.warp(block.timestamp + 14 minutes);
        _submitOne(id, 1, 100, 2); // still inside the grace
        vm.warp(block.timestamp + 2 minutes);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 2, 100, 2);
        assertEq(book.checkReceipt(id, r, _sign(runnerKey, r)), 1 << 2);

        book.settle(id);
        assertEq(book.getTask(id).state, 4);
        assertEq(book.owed(dev), 900 gwei);
        assertEq(book.owed(runner), 100 gwei);
    }

    function test_settleOnlyAfterDeadline() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        vm.expectRevert(RetriqReceiptBook.DeadlineNotPassed.selector);
        book.settle(id);
        vm.warp(block.timestamp + 1 days + 1);
        vm.prank(stranger);
        book.settle(id);
        vm.expectRevert(RetriqReceiptBook.NotOpen.selector);
        book.settle(id);
        assertEq(book.owed(dev), 1_000 gwei);
    }

    function test_closeAfterFinishRefused() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        _submitOne(id, 1, 10, 1);
        vm.prank(dev);
        vm.expectRevert(RetriqReceiptBook.NotOpen.selector);
        book.close(id);
    }

    // ------------------------------------------------------------------ contest

    function test_contest_developerOnlyOnceKnownAttempt() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        _submitOne(id, 1, 100, 2);
        vm.prank(stranger);
        vm.expectRevert(RetriqReceiptBook.NotDeveloper.selector);
        book.contest(id, 1, "rerun gave 80 units");
        vm.prank(dev);
        vm.expectRevert(RetriqReceiptBook.UnknownAttempt.selector);
        book.contest(id, 2, "x");
        vm.prank(dev);
        book.contest(id, 1, "rerun gave 80 units");
        assertTrue(book.getAttempt(id, 1).contested);
        vm.prank(dev);
        vm.expectRevert(RetriqReceiptBook.AlreadyContested.selector);
        book.contest(id, 1, "again");
        // funds untouched
        assertEq(book.owed(runner), 100 gwei);
    }

    function test_contest_noteLengthCapped() public {
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        _submitOne(id, 1, 100, 2);
        bytes memory longNote = new bytes(281);
        vm.prank(dev);
        vm.expectRevert(RetriqReceiptBook.NoteTooLong.selector);
        book.contest(id, 1, string(longNote));
    }

    // ------------------------------------------------------------------ open checks

    function test_open_refusals() public {
        uint64 dl = uint64(block.timestamp + 1 days);
        vm.startPrank(dev);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.OpenRefused.selector, 1 << 8));
        book.openTask{value: 1}(SCRIPT, INPUT, runner, 100, 100, 1, 1 gwei, dl, 1);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.OpenRefused.selector, 1 << 0));
        book.openTask(SCRIPT, INPUT, address(0), 100, 100, 1, 0, dl, 1);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.OpenRefused.selector, 1 << 1));
        book.openTask("", INPUT, runner, 100, 100, 1, 0, dl, 1);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.OpenRefused.selector, 1 << 1));
        book.openTask(new bytes(12_289), INPUT, runner, 100, 100, 1, 0, dl, 1);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.OpenRefused.selector, 1 << 2));
        book.openTask(SCRIPT, new bytes(4_097), runner, 100, 100, 1, 0, dl, 1);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.OpenRefused.selector, (1 << 3) | (1 << 4)));
        book.openTask(SCRIPT, INPUT, runner, 0, 1, 1, 0, dl, 1);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.OpenRefused.selector, 1 << 4));
        book.openTask(SCRIPT, INPUT, runner, 100, 101, 1, 0, dl, 1);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.OpenRefused.selector, 1 << 5));
        book.openTask(SCRIPT, INPUT, runner, 100, 100, 17, 0, dl, 1);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.OpenRefused.selector, 1 << 6));
        book.openTask(SCRIPT, INPUT, runner, 100, 100, 1, 0, uint64(block.timestamp + 5 minutes), 1);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.OpenRefused.selector, 1 << 6));
        book.openTask(SCRIPT, INPUT, runner, 100, 100, 1, 0, uint64(block.timestamp + 31 days), 1);
        vm.expectRevert(abi.encodeWithSelector(RetriqReceiptBook.OpenRefused.selector, 1 << 7));
        book.openTask(SCRIPT, INPUT, runner, 100, 100, 1, 1e24 + 1, dl, 1);
        vm.stopPrank();
        assertEq(book.taskCount(), 0);
    }

    // ------------------------------------------------------------------ withdraw hostility

    function test_withdraw_reentrantDeveloperGetsNothingTwice() public {
        ReentrantDeveloper bad = new ReentrantDeveloper(book);
        vm.deal(address(bad), 1 ether);
        uint256 id = bad.open{value: 100 gwei}(SCRIPT, runner);
        _submitOne(id, 1, 10, 1); // succeeds, 90 gwei refund owed to the contract
        assertEq(book.owed(address(bad)), 90 gwei);
        vm.expectRevert(RetriqReceiptBook.TransferFailed.selector);
        bad.pull();
        // nothing moved, still owed, solvency intact
        assertEq(book.owed(address(bad)), 90 gwei);
        assertEq(address(book).balance, book.totalEscrow() + book.totalOwed());
    }

    function test_withdraw_refusingDeveloperDoesNotBlockRunner() public {
        RefusingDeveloper bad = new RefusingDeveloper(book);
        vm.deal(address(bad), 1 ether);
        uint256 id = bad.open{value: 100 gwei}(SCRIPT, runner);
        _submitOne(id, 1, 10, 1);
        vm.expectRevert(RetriqReceiptBook.TransferFailed.selector);
        bad.pull();
        vm.prank(runner);
        book.withdraw();
        assertEq(runner.balance, 10 gwei);
    }

    function test_withdraw_nothingOwed() public {
        vm.prank(stranger);
        vm.expectRevert(RetriqReceiptBook.NothingOwed.selector);
        book.withdraw();
    }

    function test_noWayToSendHypeDirectly() public {
        vm.prank(stranger);
        (bool ok,) = address(book).call{value: 1 ether}("");
        assertFalse(ok);
    }

    // ------------------------------------------------------------------ domain

    function test_domain_matchesEip712() public view {
        bytes32 expected = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("RetriqReceiptBook"),
                keccak256("1"),
                block.chainid,
                address(book)
            )
        );
        assertEq(book.DOMAIN_SEPARATOR(), expected);
        (, string memory name, string memory version, uint256 chainId, address vc,,) = book.eip712Domain();
        assertEq(name, "RetriqReceiptBook");
        assertEq(version, "1");
        assertEq(chainId, block.chainid);
        assertEq(vc, address(book));
    }

    // ------------------------------------------------------------------ fuzz

    function testFuzz_accountingConserved(uint64 budget, uint64 per, uint8 nAttempts, uint64 priceSeed, uint256 seed) public {
        budget = uint64(bound(budget, 1, 1_000_000));
        per = uint64(bound(per, 1, budget));
        nAttempts = uint8(bound(nAttempts, 1, 16));
        uint128 price = uint128(bound(priceSeed, 0, 1e15));
        uint256 id = _open(budget, per, nAttempts, price);
        uint256 paid;
        for (uint32 k = 1; k <= nAttempts; k++) {
            if (book.getTask(id).state != 1) break;
            uint64 allow = book.nextAllowance(id);
            seed = uint256(keccak256(abi.encode(seed, k)));
            uint8 status = uint8(seed % 3) + 1;
            uint64 units = status == 3 ? allow : uint64(bound(seed >> 8, 1, allow));
            _submitOne(id, k, units, status);
            paid += uint256(units) * price;
            assertEq(address(book).balance, book.totalEscrow() + book.totalOwed());
        }
        RetriqReceiptBook.Task memory t = book.getTask(id);
        assertLe(t.unitsUsed, budget);
        assertEq(book.owed(runner), paid);
        if (t.state != 1) assertEq(book.owed(dev) + paid, uint256(budget) * price);
    }

    function testFuzz_onlyRunnerKeyRecords(uint256 key) public {
        key = bound(key, 1, 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364140);
        vm.assume(key != runnerKey);
        uint256 id = _open(1_000, 400, 5, 1 gwei);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 100, 2);
        assertEq(book.checkReceipt(id, r, _sign(key, r)), 1 << 13);
    }

    function testFuzz_tamperedFieldBreaksSignature(uint8 which, bytes32 noise) public {
        vm.assume(noise != bytes32(0));
        uint256 id = _open(1_000, 400, 5, 0);
        RetriqReceiptBook.Receipt memory r = _receipt(id, 1, 100, 2);
        bytes memory sig = _sign(runnerKey, r);
        which = uint8(bound(which, 0, 2));
        if (which == 0) r.outputHash = r.outputHash ^ noise;
        if (which == 1) r.durationMs = r.durationMs ^ uint32(uint256(noise));
        if (which == 2) r.computeUnits = 1 + (uint64(uint256(noise)) % 399);
        vm.assume(keccak256(abi.encode(r)) != keccak256(abi.encode(_receipt(id, 1, 100, 2))));
        assertTrue(book.checkReceipt(id, r, sig) & (1 << 13) != 0);
    }
}
