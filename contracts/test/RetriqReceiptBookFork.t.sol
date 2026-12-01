// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {RetriqBase} from "./RetriqBase.sol";
import {RetriqReceiptBook} from "../src/RetriqReceiptBook.sol";

/// Runs the whole flow on a fork of Elysium (chain 99901): deploy, open with HYPE escrow, three signed attempts, withdraw.
/// Skipped when the RPC is unreachable. Run with: forge test --match-contract Fork --fork-url https://rpc.elysium.kinetiq.xyz
contract RetriqReceiptBookForkTest is RetriqBase {
    bool internal forked;

    function setUp() public override {
        try vm.createSelectFork("elysium") {
            forked = true;
        } catch {
            forked = false;
        }
        super.setUp();
    }

    function test_fork_elysiumFlow() public {
        if (!forked) return;
        assertEq(block.chainid, 99901);
        uint256 g0 = gasleft();
        RetriqReceiptBook b = new RetriqReceiptBook();
        emit log_named_uint("deploy gas (in-test, excl. intrinsic)", g0 - gasleft());
        book = b;
        uint256 g1 = gasleft();
        uint256 id = _open(2_000, 800, 5, 1 gwei);
        emit log_named_uint("openTask gas", g1 - gasleft());
        RetriqReceiptBook.Receipt[] memory rs = new RetriqReceiptBook.Receipt[](3);
        bytes[] memory sigs = new bytes[](3);
        rs[0] = _receipt(id, 1, 300, 2);
        rs[1] = _receipt(id, 2, 800, 3);
        rs[2] = _receipt(id, 3, 120, 1);
        for (uint256 i; i < 3; i++) sigs[i] = _sign(runnerKey, rs[i]);
        uint256 g2 = gasleft();
        book.submitReceipts(id, rs, sigs);
        emit log_named_uint("submitReceipts x3 gas", g2 - gasleft());
        assertEq(book.getTask(id).finalAttempt, 3);
        assertEq(book.owed(runner), 1_220 gwei);
        assertEq(book.owed(dev), 780 gwei);
        vm.prank(dev);
        book.withdraw();
        vm.prank(runner);
        book.withdraw();
        assertEq(address(book).balance, 0);
    }
}
