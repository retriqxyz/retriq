// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {RetriqReceiptBook} from "../src/RetriqReceiptBook.sol";

/// Shared helpers: a book, a runner key, a developer, and a way to build + sign receipts.
abstract contract RetriqBase is Test {
    RetriqReceiptBook internal book;
    uint256 internal runnerKey = 0xA11CE;
    address internal runner;
    address internal dev = makeAddr("developer");
    address internal stranger = makeAddr("stranger");

    bytes internal constant SCRIPT = bytes("function main(input, ctx) { if (ctx.attempt < 3) throw new Error('not yet'); return input.length; }");
    bytes internal constant INPUT = bytes("[1,2,3]");

    function setUp() public virtual {
        book = new RetriqReceiptBook();
        runner = vm.addr(runnerKey);
        vm.deal(dev, 1_000 ether);
        vm.deal(stranger, 1_000 ether);
    }

    function _open(uint64 budget, uint64 perAttempt, uint32 attempts, uint128 price) internal returns (uint256 id) {
        vm.prank(dev);
        id = book.openTask{value: uint256(budget) * price}(SCRIPT, INPUT, runner, budget, perAttempt, attempts, price, uint64(block.timestamp + 1 days), 1);
    }

    function _receipt(uint256 id, uint32 attempt, uint64 units, uint8 status) internal view returns (RetriqReceiptBook.Receipt memory r) {
        RetriqReceiptBook.Task memory t = book.getTask(id);
        r = RetriqReceiptBook.Receipt({
            taskId: id,
            attempt: attempt,
            scriptHash: t.scriptHash,
            inputHash: t.inputHash,
            computeUnits: units,
            cost: uint128(uint256(units) * t.pricePerUnit),
            status: status,
            outputHash: keccak256(abi.encode("out", id, attempt, status)),
            durationMs: 120,
            runner: t.runner
        });
    }

    function _sign(uint256 key, RetriqReceiptBook.Receipt memory r) internal view returns (bytes memory) {
        (uint8 v, bytes32 rr, bytes32 s) = vm.sign(key, book.receiptDigest(r));
        return abi.encodePacked(rr, s, v);
    }

    function _submit(uint256 id, RetriqReceiptBook.Receipt memory r, bytes memory sig) internal {
        RetriqReceiptBook.Receipt[] memory rs = new RetriqReceiptBook.Receipt[](1);
        bytes[] memory sigs = new bytes[](1);
        rs[0] = r;
        sigs[0] = sig;
        book.submitReceipts(id, rs, sigs);
    }

    function _submitOne(uint256 id, uint32 attempt, uint64 units, uint8 status) internal {
        RetriqReceiptBook.Receipt memory r = _receipt(id, attempt, units, status);
        _submit(id, r, _sign(runnerKey, r));
    }
}
