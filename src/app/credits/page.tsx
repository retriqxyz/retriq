import { BRAND, CHAIN } from "@/config/brand";
import { PageHead } from "@/components/site/PageHead";
import { Calibrate } from "@/components/credits/Calibrate";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/credits",
  title: "Compute credits | Retriq",
  description: `How Retriq prices compute today (compute units, optional HYPE escrow on ${CHAIN.name}), how long a unit takes on your device, and the ${BRAND.symbol} credit idea, which is a Concept.`,
});

export default function CreditsPage() {
  return (
    <>
      <PageHead kicker="Credits" title="What a budget buys, measured on your device.">
        <p>Today a budget is counted in compute units and, if the task has a price, paid in HYPE from escrow. Paying in {BRAND.symbol} credits is a Concept.</p>
      </PageHead>
      <div className="page-sheet">
        <div className="inner" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Calibrate />
          <section className="card">
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <h2 className="h3">{BRAND.symbol} compute credits</h2>
              <span className="badge concept">Concept, not built</span>
            </div>
            <div className="prose" style={{ marginTop: 8 }}>
              <p>The idea from the project brief: exchange {BRAND.symbol} for compute credits that pay a task&apos;s budget instead of HYPE. It is not built, and the token does not exist yet (contract address: TBA).</p>
              <p>What already exists and would stay the same: every attempt&apos;s compute units and cost are on chain, so the credits used by a task could be matched line by line with its receipts. The calculator above shows today&apos;s real units, measured in your browser.</p>
              <p>Nothing on this site needs the token. No price, return or value is promised for it.</p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
