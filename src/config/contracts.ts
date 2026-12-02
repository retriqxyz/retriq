import { isAddress } from "@/config/brand";

/*
 * Retriq's own contract on Elysium (chain 99901).
 *   book  RetriqReceiptBook (+ internal library RetriqBudgetMath, inlined): tasks with one compute budget, EIP-712 receipts
 *         signed by the task's runner, optional HYPE escrow paid per recorded attempt with the rest refunded. No owner,
 *         admin, fee or upgrade.
 * Deployed on Elysium mainnet at block 15,195,132. Check it with:
 *   npm run verify-deployment -- --index <book> --index-tx <tx>
 */
const DEPLOYED = {
  book: "0x7225eb7dd7e50efe6d41aedea46287ce062e1414",
  /** Block of the deployment transaction (log scans start here). */
  block: 15195132,
  /** Creation transaction. */
  tx: "0x7b7a3c618333ddf17cdbc3b5ea9df08ae3d525a577429e71d9d1ae547ea69f48",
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
