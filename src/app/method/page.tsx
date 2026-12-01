import { BRAND, CHAIN } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, bookLive } from "@/config/contracts";
import { PageHead } from "@/components/site/PageHead";
import { ENGINE, FROZEN_CLOCK_MS, MAX_LOG_LINES, MAX_OUTPUT_CHARS, METER_VERSION } from "@/lib/run/meter.mjs";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/method",
  title: "Method | Retriq",
  description: `How Retriq meters a script, what a receipt contains, what ${CONTRACT_NAME} enforces on ${CHAIN.name}, and every power each role has.`,
});

export default function MethodPage() {
  return (
    <>
      <PageHead kicker="Method" title="How a run is metered, signed and recorded.">
        <p>Everything here is enforced in code you can read: src/lib/run/meter.mjs and contracts/src/{CONTRACT_NAME}.sol.</p>
      </PageHead>
      <div className="page-sheet">
        <div className="inner">
          <article className="prose">
            <h2>Metering rules, version {METER_VERSION}</h2>
            <ul>
              <li>Engine: QuickJS compiled to WebAssembly ({ENGINE}). The browser, the hosted runner and examples/runner.mjs load the same build.</li>
              <li>One compute unit (CU) is one QuickJS interrupt check, which the engine makes about every 5,000 loop iterations or calls. The count depends on the script, the input and the attempt, not on the machine.</li>
              <li>Each attempt gets a fresh sandbox: 32 MiB memory, 512 KiB stack, no network, no files, no timers. Math.random is seeded from the script hash, input hash and attempt number; the clock is frozen at {new Date(FROZEN_CLOCK_MS).toISOString()}.</li>
              <li>The script defines <code>main(input, ctx)</code>; <code>ctx</code> = attempt, maxAttempts, allowance, lastError. Return values must be JSON, at most {MAX_OUTPUT_CHARS.toLocaleString("en-US")} characters; console.log keeps {MAX_LOG_LINES} lines.</li>
              <li>Allowance of an attempt = min(cap per attempt, budget left). Past it, the attempt is Halted and charged exactly the allowance (a script cannot catch the halt). A throw = Failed, charged what it used. A return = Succeeded. Minimum charge 1 CU.</li>
              <li>The task stops at the first success, when the budget is spent, or after the last allowed attempt.</li>
              <li>Output hash = keccak256 of canonical JSON {"{"}status, value or error, log{"}"}. Duration is wall time, signed but not deterministic, so it is never compared.</li>
            </ul>
            <h2>The receipt</h2>
            <pre className="codeblock dark">{`EIP-712 domain: name "RetriqReceiptBook", version "1", chainId ${CHAIN.id}, verifyingContract = the book
Receipt(uint256 taskId, uint32 attempt, bytes32 scriptHash, bytes32 inputHash,
        uint64 computeUnits, uint128 cost, uint8 status, bytes32 outputHash,
        uint32 durationMs, address runner)
status: 1 Succeeded, 2 Failed, 3 Halted     cost = computeUnits x pricePerUnit (wei of HYPE)`}</pre>
            <h2>What {CONTRACT_NAME} enforces</h2>
            <ul>
              <li>openTask publishes the script (up to 12,288 bytes) and input (up to 4,096) in the TaskSource event and stores their hashes, the runner, the budget (up to 10,000,000 CU), the cap per attempt, 1 to 16 attempts, the price and a deadline 10 minutes to 30 days away. The HYPE sent must equal budget x price.</li>
              <li>submitReceipts accepts up to 16 receipts, each the next attempt in order, signed by the task&apos;s runner (low-s ECDSA, no malleable twins), with matching hashes, units within the allowance, cost = units x price, and Halted only at exactly the allowance. Anyone may relay them.</li>
              <li>A success marks finalAttempt and ends the task. Running out of budget or attempts ends it as Exhausted. The unspent escrow becomes the developer&apos;s; each recorded cost becomes the runner&apos;s. Both withdraw it themselves.</li>
              <li>Refusals are explained before anything is sent: checkOpen and checkReceipt return the same reason bits the transaction would revert with.</li>
            </ul>
            <h2>Every power, by role</h2>
            <ul>
              <li><strong>Developer</strong>: opens the task; may close it early, which ends receipts after a 15 minute grace so the runner can still record work already done; may contest a recorded attempt (a public note, no funds move, cannot be undone); withdraws refunds.</li>
              <li><strong>Runner</strong>: fixed at open, cannot be changed. Its signature is the only way to record an attempt, within the rules above. Withdraws its pay.</li>
              <li><strong>Anyone</strong>: relays signed receipts, settles a task after its deadline, reads everything, re-runs the published script.</li>
              <li><strong>Nobody</strong>: no owner, admin, pause, fee or upgrade. A recorded attempt cannot be removed and its pay cannot be taken back; escrow leaves only as runner pay or developer refund.</li>
            </ul>
            <h2>What this does not claim</h2>
            <ul>
              <li>A receipt proves who signed it. Whether its numbers are true is checked by running the script again (the verifier does this); a self-signed receipt is only as honest as its signer until someone re-runs it.</li>
              <li>CU are not seconds. The credits page shows how long they take on your device.</li>
              <li>The contract is new: start with small budgets.</li>
              <li>{BRAND.symbol} credits are a Concept.</li>
            </ul>
            <h2>Run it outside the browser</h2>
            <pre className="codeblock dark">{`# your own runner key, in your shell only (never a funded treasury key)
export RUNNER_PRIVATE_KEY=0x...
node examples/runner.mjs --task 7            # run task 7, print signed receipts as JSON
node examples/runner.mjs --task 7 --submit   # also record them (the runner key pays gas)`}</pre>
            <p>
              Contract: {bookLive() ? <a href={`${CHAIN.explorer}/address/${CONTRACTS.book}?tab=logs`}>{CONTRACTS.book}</a> : "not deployed yet"} · Proof: <a href="/api/proof">/api/proof</a> · Health: <a href="/api/health">/api/health</a>
            </p>
          </article>
        </div>
      </div>
    </>
  );
}
