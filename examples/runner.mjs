// A runner outside the browser: reads a task from RetriqReceiptBook, runs its published script with the same metering
// rules as the site (src/lib/run/meter.mjs, same QuickJS build), signs one EIP-712 receipt per attempt not yet recorded,
// prints them as receipt files, and with --submit records them (the runner key pays gas).
//
//   RUNNER_PRIVATE_KEY=0x... node examples/runner.mjs --task 7 [--submit]
//   env: RUNNER_PRIVATE_KEY (required: the key named as runner when the task was opened; set it in your own shell)
//        RETRIQ_RPC_URL     (optional, default https://rpc.elysium.kinetiq.xyz)
//        RETRIQ_BOOK        (optional, default: the address in src/config/contracts.ts once deployed)
//        RETRIQ_CHAIN_ID    (optional, default 99901)
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, defineChain, http, keccak256, stringToBytes, hexToString, parseAbiItem } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { runTask, METER_VERSION, STATUS } from "../src/lib/run/meter.mjs";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const taskId = BigInt(opt("--task") ?? "0");
const submit = args.includes("--submit");
const key = process.env.RUNNER_PRIVATE_KEY;
if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key) || taskId < 1n) {
  console.error("usage: RUNNER_PRIVATE_KEY=0x<64 hex> node examples/runner.mjs --task <id> [--submit]");
  process.exit(2);
}
const configured = readFileSync(new URL("../src/config/contracts.ts", import.meta.url), "utf8").match(/book: "(0x[0-9a-fA-F]{40})"/)?.[1];
const BOOK = process.env.RETRIQ_BOOK || configured;
if (!BOOK) {
  console.error("RetriqReceiptBook is not deployed yet (set RETRIQ_BOOK for a test chain).");
  process.exit(2);
}
const CHAIN_ID = Number(process.env.RETRIQ_CHAIN_ID || 99901);
const RPC = process.env.RETRIQ_RPC_URL || "https://rpc.elysium.kinetiq.xyz";
const chain = defineChain({ id: CHAIN_ID, name: "Elysium", nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: { default: { http: [RPC] } } });
const ABI = JSON.parse(readFileSync(new URL("../src/lib/contracts/artifacts.json", import.meta.url), "utf8")).contracts.RetriqReceiptBook.abi;
const pub = createPublicClient({ chain, transport: http(RPC) });
const account = privateKeyToAccount(key);

const t = await pub.readContract({ address: BOOK, abi: ABI, functionName: "getTask", args: [taskId] });
if (t.state !== 1) throw new Error(`task ${taskId} is not open (state ${t.state})`);
if (t.runner.toLowerCase() !== account.address.toLowerCase()) throw new Error(`task ${taskId} names runner ${t.runner}, not ${account.address}`);
if (t.meterVersion !== METER_VERSION) throw new Error(`task asks for meter v${t.meterVersion}; this runner implements v${METER_VERSION}`);
const logs = await pub.getLogs({ address: BOOK, event: parseAbiItem("event TaskSource(uint256 indexed taskId, bytes script, bytes input)"), args: { taskId }, fromBlock: 0n });
if (!logs.length) throw new Error("TaskSource event not found");
const script = hexToString(logs[0].args.script);
const input = hexToString(logs[0].args.input);
const scriptHash = keccak256(stringToBytes(script));
const inputHash = keccak256(stringToBytes(input));
if (scriptHash !== t.scriptHash || inputHash !== t.inputHash) throw new Error("published script does not match the task hashes");

const { newQuickJSWASMModuleFromVariant } = require("quickjs-emscripten-core");
const QuickJS = await newQuickJSWASMModuleFromVariant(require("@jitl/quickjs-wasmfile-release-sync").default);
const result = runTask(QuickJS, { script, input, scriptHash, inputHash, budgetUnits: Number(t.budgetUnits), maxUnitsPerAttempt: Number(t.maxUnitsPerAttempt), maxAttempts: Number(t.maxAttempts), wallLimitMs: 120_000 });
if (result.aborted) throw new Error("wall clock limit hit: nothing signed");

const domain = { name: "RetriqReceiptBook", version: "1", chainId: CHAIN_ID, verifyingContract: BOOK };
const types = { Receipt: [{ name: "taskId", type: "uint256" }, { name: "attempt", type: "uint32" }, { name: "scriptHash", type: "bytes32" }, { name: "inputHash", type: "bytes32" }, { name: "computeUnits", type: "uint64" }, { name: "cost", type: "uint128" }, { name: "status", type: "uint8" }, { name: "outputHash", type: "bytes32" }, { name: "durationMs", type: "uint32" }, { name: "runner", type: "address" }] };
const receipts = [];
const sigs = [];
const files = [];
for (const a of result.attempts) {
  if (a.attempt <= t.attempts) continue;
  const r = { taskId, attempt: a.attempt, scriptHash, inputHash, computeUnits: BigInt(a.units), cost: BigInt(a.units) * t.pricePerUnit, status: a.status, outputHash: keccak256(stringToBytes(a.outputText)), durationMs: Math.min(a.ms, 2 ** 32 - 1), runner: account.address };
  const signature = await account.signTypedData({ domain, types, primaryType: "Receipt", message: r });
  receipts.push(r);
  sigs.push(signature);
  files.push({ kind: "retriq-receipt", version: 1, chainId: CHAIN_ID, book: BOOK, receipt: { ...r, taskId: r.taskId.toString(), computeUnits: r.computeUnits.toString(), cost: r.cost.toString() }, signature, output: a.outputText });
  if (a.status === STATUS.SUCCEEDED) break;
}
console.log(JSON.stringify(files, null, 2));
if (submit && receipts.length) {
  const wallet = createWalletClient({ account, chain, transport: http(RPC) });
  const hash = await wallet.writeContract({ address: BOOK, abi: ABI, functionName: "submitReceipts", args: [taskId, receipts, sigs] });
  const rc = await pub.waitForTransactionReceipt({ hash });
  console.error(`recorded ${receipts.length} receipts in ${hash} (status ${rc.status})`);
}
