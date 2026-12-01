// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {RetriqReceiptBook} from "../src/RetriqReceiptBook.sol";

/// The receipt digest the site, the hosted runner and examples/runner.mjs compute (src/lib/run/receipt.test.ts) must equal
/// the contract's, for the same receipt, book address and chain.
contract RetriqVectorsTest is Test {
    function test_digestVector() public {
        vm.chainId(99901);
        address at = address(0xB00C);
        deployCodeTo("RetriqReceiptBook.sol:RetriqReceiptBook", at);
        RetriqReceiptBook.Receipt memory r = RetriqReceiptBook.Receipt({
            taskId: 7,
            attempt: 3,
            scriptHash: bytes32(uint256(0x1111111111111111111111111111111111111111111111111111111111111111)),
            inputHash: bytes32(uint256(0x2222222222222222222222222222222222222222222222222222222222222222)),
            computeUnits: 640,
            cost: 640_000_000_000,
            status: 1,
            outputHash: bytes32(uint256(0x3333333333333333333333333333333333333333333333333333333333333333)),
            durationMs: 1234,
            runner: address(0xA11CE)
        });
        assertEq(RetriqReceiptBook(at).receiptDigest(r), 0x20b2398526fabfb68054ac02a122ecc0efdc90043451505ee79d7738d828c657);
    }
}
