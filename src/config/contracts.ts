import { isAddress } from "@/config/brand";

/*
 * Retriq's own contract on Elysium (chain 99901).
 *   book  RetriqReceiptBook (+ internal library RetriqBudgetMath, inlined): tasks with one compute budget, EIP-712 receipts
 *         signed by the task's runner, optional HYPE escrow paid per recorded attempt with the rest refunded. No owner,
 *         admin, fee or upgrade.
 * Not deployed yet: the owner deploys it from /deploy on localhost, then fills in address, block and tx here and runs
 * npm run verify-deployment. Until then every chain write says "not deployed yet" and offers a dry run.
 */
const DEPLOYED = {
  book: "",
  /** Block of the deployment transaction (log scans start here). */
  block: 0,
  /** Creation transaction. */
  tx: "",
};

/**
 * Local tests only: NEXT_PUBLIC_RETRIQ_TEST_CONTRACTS='{"book":"0x…","block":1}' at build time points a second build at a
 * contract on an anvil chain. Never set it on Vercel.
 */
function testOverride(): typeof DEPLOYED | null {
  const raw = process.env.NEXT_PUBLIC_RETRIQ_TEST_CONTRACTS;
  if (!raw) return null;
  try {
    const v = { ...DEPLOYED, ...(JSON.parse(raw) as Partial<typeof DEPLOYED>) };
    return isAddress(v.book) ? v : null;
  } catch {
    return null;
  }
}

export const CONTRACTS = testOverride() ?? DEPLOYED;
export const bookLive = () => isAddress(CONTRACTS.book);
export const CONTRACT_NAME = "RetriqReceiptBook" as const;
