# Retriq

Retriq is for developers of AI agents who want to cap what one task may cost and read the whole bill after it ran. When an agent retries a failing task, one request becomes several runs; Retriq puts all of them under one compute budget, stops the run the moment that budget is spent, and leaves a receipt signed by the runner for every attempt, the failed ones included, which can be recorded on Elysium once the task is opened there.

Building AI agent runs for Elysium. One budget per task, signed receipts for every retry.

## Read this before anything else

This repository is the working code behind https://retriq.xyz.

- **What runs today.** A developer's JavaScript task (`function main(input, ctx)`) really runs in a QuickJS sandbox compiled to WebAssembly, in the visitor's browser (a Web Worker), on the site's server (the optional hosted runner) or in `examples/runner.mjs`. All three use the same metering file, `src/lib/run/meter.mjs`.
- **What the meter counts.** Compute units (CU): one CU is one QuickJS interrupt check, which the engine makes about every 5,000 loop iterations or calls. The count depends only on the script, its input and the attempt, so anyone can run a task again and get the same units, status and output hash. CU are not seconds; the site measures how long they take on your device.
- **What the contract does.** `RetriqReceiptBook` stores each task (script and input hashes, runner, budget, cap per attempt, number of attempts, price, deadline) and publishes the script and input in an event. It accepts one EIP-712 receipt per attempt, only signed by the task's runner and only in order and within the budget, keeps failed attempts with their cost, marks the attempt that produced the final output, and can hold a HYPE escrow that pays the runner per receipt and refunds the rest. It has no owner, admin, fee or upgrade. It is live on Elysium mainnet at `0x7225eb7dd7e50efe6d41aedea46287ce062e1414` (block 15,195,132), with its source verified on the Elysium explorer and on Sourcify (exact match).
- **What is planned, not built.** Paying compute credits in $RETRIQ. Nothing on the site needs the token.
- **What nothing here claims.** A receipt proves who signed it; whether its numbers are true is checked by running the published script again, which the verifier does. No promised value for $RETRIQ.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages (`/`, `/run`, `/tasks`, `/tasks/[id]`, `/verify`, `/credits`, `/method`, `/token`) and API routes (`/api/chain`, `/api/tasks`, `/api/task/[id]`, `/api/runner`, `/api/run`, `/api/rpc`, `/api/proof`, `/api/health`, `/llms.txt`). |
| `src/components/` | Interface components: the run console, task report, verifier, wallet dialog. |
| `src/config/` | `brand.ts` (name, ticker, token address, chain, links) and `contracts.ts` (deployed contract address). Every brand value is read from here. |
| `src/lib/run/` | The metering rules (`meter.mjs`), example scripts, EIP-712 receipt types, the browser worker and calldata builders. |
| `src/lib/server/` | Chain reads of the book, the hosted runner and its admission gate. |
| `contracts/` | Solidity sources (`src/`) and Foundry tests (`test/`). |
| `examples/` | `runner.mjs`: a Node runner that reads a task from the chain, runs it, signs receipts and can record them. |
| `scripts/` | `verify-deployment`, the contract artifact builder and the step that copies the QuickJS `.wasm` into `public/sandbox/`. |
| `public/` | The QuickJS WebAssembly build, wallet logos and brand images. |

## Run the tests

Node.js 20 or newer.

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/):

```
cd contracts
bash setup.sh
forge test
```

### What was checked for this snapshot

Checked on 2 December 2026 (UTC), Node.js 25.8.2, forge 1.5.1:

- `npm run typecheck`: exit 0. `npm test`: 57 pass, 0 fail (metering rules and examples, EIP-712 receipts, the live contract check on `/run`, run admission gate, relay rules, rate limits, fees, deployment verification).
- `npm run build`: 26 routes.
- `forge test`: 43 passed — 38 in `RetriqReceiptBook.t.sol` (unit and hostile cases plus 3 fuzz tests at 1,024 runs), 3 invariants (64 runs × 64 calls with hostile receipts mixed in), 1 Elysium fork test, 1 EIP-712 digest vector shared with the TypeScript code.
- Browser end-to-end run on a local chain with chain id 99901: 11 passed, 0 failed (wallet dialog and network add, layout at 360–1440 px, self-signed and hosted-runner tasks recorded, task report with re-run matches, refund withdrawn, verifier match and tampered-receipt mismatch, task list and `/api/proof` equal to the chain); `examples/runner.mjs` signed and recorded a task; `verify-deployment` printed MATCH for the deployed book and failed for a wrong address. Deploy gas there: 2,249,651.
- Against Elysium mainnet on 2 Dec 2026: `verify-deployment` printed MATCH for `0x7225eb7dd7e50efe6d41aedea46287ce062e1414` (runtime byte for byte, creation input exact, EIP-712 domain for chain 99901, `taskCount() = 0`). Not run yet: a task opened on mainnet from a real wallet.

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:4970. With no configuration the run console, the examples, the verifier's re-run, the credits calibration and the live Elysium facts all work. Without a deployed contract, every chain write is shown as a dry run. Optional variables: `RETRIQ_RUNNER_KEY` (`0x` + 64 hex, enables the hosted runner; without it the site says "runner not configured on this site yet"), `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (32 hex characters), `ELYSIUM_RPC_URL` / `NEXT_PUBLIC_ELYSIUM_RPC_URL` (`https://` URL).

## Contracts

| Contract | Address | Explorer |
|---|---|---|
| RetriqReceiptBook | `0x7225eb7dd7e50efe6d41aedea46287ce062e1414` | [elysium.kinetiq.xyz](https://elysium.kinetiq.xyz/address/0x7225eb7dd7e50efe6d41aedea46287ce062e1414) |

`RetriqReceiptBook` (with the internal library `RetriqBudgetMath`) records tasks and signed receipts as described above. Powers: the developer may close a task early (receipts are still accepted for a 15 minute grace so the runner can record work already done), contest an attempt (a public note that moves no funds) and withdraw refunds; the runner, fixed when the task opens, is the only signer whose receipts count and withdraws its pay; anyone may relay receipts and settle a task after its deadline. Nobody can remove a recorded attempt or take back its pay. It holds HYPE only as task escrow and as balances owed, which each address withdraws itself. Compiled with solc 0.8.28 (optimizer 200 runs, via-IR, EVM Paris).

## Verify a deployment

```
npm run verify-deployment -- --index 0x7225eb7dd7e50efe6d41aedea46287ce062e1414 --index-tx 0x7b7a3c618333ddf17cdbc3b5ea9df08ae3d525a577429e71d9d1ae547ea69f48
```

The script checks the chain id (99901), compares the runtime bytecode and the creation input with the build in this repository, checks that `DOMAIN_SEPARATOR()` is the EIP-712 domain for that address on Elysium, and prints MATCH or every difference. `VERIFY_RPC_URL` points it at another RPC.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Elysium |
| Chain ID | 99901 |
| Currency | HYPE |
| RPC | https://rpc.elysium.kinetiq.xyz |
| Explorer | https://elysium.kinetiq.xyz |

The site offers to add it when you connect.

## Data sources and limits

- Elysium's public RPC for every chain read (head block, gas, the book's state and events); the server memoises answers for a few seconds and reads one request at a time per route. A read that fails is shown as unavailable, never guessed.
- Event history comes from `eth_getLogs` from the book's deploy block; Elysium's RPC returns up to 10,000 logs per query.
- The browser relay (`/api/rpc`) forwards only reads and gas estimates for the book and a few plain token reads, within per-network and site-wide budgets.
- No price feed: Elysium has no Chainlink, so nothing is priced in USD.
- The hosted runner runs a task only if it exists on chain, is open, names the runner, uses meter version 1 and fits its budget cap; it is limited per network, per /24 or /48, site-wide and to two runs at once, with a 25 second wall clock (a run stopped by it is never signed).

## Token

$RETRIQ is the Retriq token on Elysium. Contract address: announced on https://retriq.xyz/token at launch. It has no promised value. Paying compute credits in it is planned and not built.

## Deploy your own

1. Import the repository into a Next.js host (framework preset Next.js, root `./`), Node.js 20 or newer.
2. Optional environment variables (names and formats only):

| Variable | What it is for | Format |
|---|---|---|
| `RETRIQ_RUNNER_KEY` | the hosted runner's signing key | `0x` + 64 hex; a dedicated key |
| `RETRIQ_RUNNER_MIN_PRICE_WEI` | lowest price per CU the runner accepts | decimal wei, default `0` |
| `RETRIQ_RUNNER_MAX_UNITS` | largest budget the runner runs | decimal CU, default `40000`, at most `100000` |
| `ELYSIUM_RPC_URL`, `NEXT_PUBLIC_ELYSIUM_RPC_URL` | a private RPC for server / browser reads | `https://` URL |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect in the wallet dialog | 32 hex characters |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | shared rate-limit counters | REST URL + token of a Redis-compatible store |

3. Deploy `RetriqReceiptBook` (no constructor arguments), for example with `forge create` from `contracts/`, put its address, block and transaction into `src/config/contracts.ts`, run `npm run verify-deployment`, and redeploy the site.
4. After the deploy: `/` answers 200, `/api/health` says `"ok": true` with chain id 99901, `/api/proof` shows the contract with code.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. If that option is not available, write to security@retriq.xyz. The contract, the metering rules, the hosted runner, the API routes and transaction building are in scope; wallets, RPC providers, explorers and launchpads are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). Fonts shipped in `src/fonts/` are Rethink Sans and Geist Mono under the SIL Open Font License 1.1 (license texts next to them). `public/sandbox/quickjs-0.32.0.wasm` is the QuickJS build from quickjs-emscripten (MIT). Wallet logos in `public/wallets/` belong to their projects and are used only to identify the wallet. The Retriq name, logo and artwork belong to the project and are not licensed for reuse as a brand.
