// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {RetriqReceiptBook} from "../src/RetriqReceiptBook.sol";

/// Drives the book with random opens, signed receipts (valid and hostile), closes, settles, contests, withdrawals and time.
contract RetriqHandler is Test {
    RetriqReceiptBook public book;
    uint256[3] internal keys = [uint256(0xA1), uint256(0xB2), uint256(0xC3)];
    address[3] public devs;
    uint256[] public ids;
    mapping(uint256 => uint256) public runnerKeyOf;
    uint256 public withdrawnTotal;
    uint256 public depositedTotal;

    constructor(RetriqReceiptBook b) {
        book = b;
        for (uint256 i; i < 3; i++) {
            devs[i] = makeAddr(string(abi.encodePacked("dev", i)));
            vm.deal(devs[i], 1e30);
        }
    }

    function idCount() external view returns (uint256) {
        return ids.length;
    }

    function open(uint256 who, uint256 keyPick, uint64 budget, uint64 per, uint32 attempts, uint128 price) external {
        address dev = devs[who % 3];
        uint256 key = keys[keyPick % 3];
        budget = uint64(bound(budget, 1, 100_000));
        per = uint64(bound(per, 1, budget));
        attempts = uint32(bound(attempts, 1, 16));
        price = uint128(bound(price, 0, 1e12));
        uint256 value = uint256(budget) * price;
        vm.prank(dev);
        uint256 id = book.openTask{value: value}("function main(){return 1}", "", vm.addr(key), budget, per, attempts, price, uint64(block.timestamp + 1 hours), 1);
        ids.push(id);
        runnerKeyOf[id] = key;
        depositedTotal += value;
    }

    function receipt(uint256 pick, uint256 seed, bool hostile) external {
        if (ids.length == 0) return;
        uint256 id = ids[pick % ids.length];
        RetriqReceiptBook.Task memory t = book.getTask(id);
        if (t.state != 1) return;
        uint64 allow = book.nextAllowance(id);
        if (allow == 0) return;
        uint8 status = uint8(seed % 3) + 1;
        uint64 units = status == 3 ? allow : uint64(bound(seed >> 8, 1, allow));
        RetriqReceiptBook.Receipt memory r = RetriqReceiptBook.Receipt({
            taskId: id,
            attempt: t.attempts + 1,
            scriptHash: t.scriptHash,
            inputHash: t.inputHash,
            computeUnits: units,
            cost: uint128(uint256(units) * t.pricePerUnit),
            status: status,
            outputHash: bytes32(seed),
            durationMs: uint32(seed),
            runner: t.runner
        });
        uint256 key = runnerKeyOf[id];
        if (hostile) {
            uint256 mode = (seed >> 40) % 4;
            if (mode == 0) key = 0xDEAD; // wrong signer
            if (mode == 1) r.computeUnits = allow + 1; // over allowance
            if (mode == 2) r.cost = r.cost + 1; // inflated cost
            if (mode == 3) r.attempt = r.attempt + 1; // skipped attempt
        }
        (uint8 v, bytes32 rr, bytes32 s) = vm.sign(key, book.receiptDigest(r));
        RetriqReceiptBook.Receipt[] memory rs = new RetriqReceiptBook.Receipt[](1);
        bytes[] memory sigs = new bytes[](1);
        rs[0] = r;
        sigs[0] = abi.encodePacked(rr, s, v);
        try book.submitReceipts(id, rs, sigs) {
            assertFalse(hostile, "a hostile receipt was recorded");
        } catch {}
    }

    function close(uint256 pick) external {
        if (ids.length == 0) return;
        uint256 id = ids[pick % ids.length];
        vm.prank(book.getTask(id).developer);
        try book.close(id) {} catch {}
    }

    function settle(uint256 pick) external {
        if (ids.length == 0) return;
        try book.settle(ids[pick % ids.length]) {} catch {}
    }

    function warp(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 1, 2 hours));
    }

    function withdraw(uint256 who) external {
        address[6] memory all = [devs[0], devs[1], devs[2], vm.addr(keys[0]), vm.addr(keys[1]), vm.addr(keys[2])];
        address a = all[who % 6];
        uint256 amount = book.owed(a);
        vm.prank(a);
        try book.withdraw() {
            withdrawnTotal += amount;
        } catch {}
    }
}

contract RetriqReceiptBookInvariantTest is Test {
    RetriqReceiptBook internal book;
    RetriqHandler internal handler;

    function setUp() public {
        book = new RetriqReceiptBook();
        handler = new RetriqHandler(book);
        targetContract(address(handler));
    }

    /// The book holds exactly the open escrow plus what it owes.
    function invariant_solvent() public view {
        assertEq(address(book).balance, book.totalEscrow() + book.totalOwed());
    }

    /// Money in = money still held + money withdrawn.
    function invariant_conservation() public view {
        assertEq(handler.depositedTotal(), address(book).balance + handler.withdrawnTotal());
    }

    /// Per task: units never exceed the budget, escrow sums to the total, finished tasks hold no escrow, a success is final.
    function invariant_perTask() public view {
        uint256 sum;
        uint256 n = handler.idCount();
        for (uint256 i; i < n; i++) {
            uint256 id = handler.ids(i);
            RetriqReceiptBook.Task memory t = book.getTask(id);
            assertLe(t.unitsUsed, t.budgetUnits);
            assertLe(t.attempts, t.maxAttempts);
            assertEq(uint256(t.escrow), uint256(t.budgetUnits - t.unitsUsed) * t.pricePerUnit * (t.state == 1 ? 1 : 0));
            if (t.state == 2) assertGt(t.finalAttempt, 0);
            else assertEq(t.finalAttempt, 0);
            sum += t.escrow;
        }
        assertEq(sum, book.totalEscrow());
    }
}
