import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { CONTRACTS, bookLive } from "@/config/contracts";

export const dynamic = "force-static";

export function GET() {
  const lines = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.slogan} ${BRAND.tagline} A developer gives an AI agent's JavaScript task one compute budget for all of its attempts. Each attempt runs in a QuickJS (WebAssembly) sandbox with a deterministic meter (compute units = QuickJS interrupt checks), receives the previous attempt's error, and stops at its allowance. The runner signs an EIP-712 receipt per attempt (task, attempt, script and input hashes, compute units, cost, status, output hash, duration, runner); RetriqReceiptBook on ${CHAIN.name} checks the signature, the order and the budget, keeps failed attempts with their cost, marks the attempt that produced the final output, and can hold an optional HYPE escrow paid per receipt with the rest refunded. Anyone can re-run the published script and compare. Prototype; the token is not needed for any of this. Token credits are a Concept.`,
    "",
    `Network: ${CHAIN.name} (chain ${CHAIN.id}), gas HYPE`,
    `Run console: ${BRAND.url}/run`,
    `Tasks (JSON): ${BRAND.url}/api/tasks and ${BRAND.url}/api/task/<id>`,
    `Verify a receipt: ${BRAND.url}/verify`,
    `Hosted runner status: ${BRAND.url}/api/runner (POST ${BRAND.url}/api/run {"taskId":n} returns signed receipts when configured)`,
    `Method: ${BRAND.url}/method`,
    `Proof of deployment: ${BRAND.url}/api/proof`,
    `Health: ${BRAND.url}/api/health`,
    `RetriqReceiptBook: ${bookLive() ? CONTRACTS.book : "not deployed yet"}`,
    ...(hasGithub ? [`Source: ${BRAND.github}`] : []),
    ...(BRAND.hasX ? [`X: ${BRAND.x}`] : []),
  ];
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
}
