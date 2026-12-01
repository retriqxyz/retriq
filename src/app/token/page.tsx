import { BRAND, CHAIN, TOKEN, buyUrl, chartUrl } from "@/config/brand";
import { PageHead } from "@/components/site/PageHead";
import { CaBox } from "@/components/site/CaCopy";
import { pageMeta } from "@/lib/seo";
import { TILE_SRC } from "@/config/brandAssets";

export const metadata = pageMeta({
  path: "/token",
  title: `${BRAND.symbol} | Retriq`,
  description: `${BRAND.symbol} is the Retriq token on ${CHAIN.name}. Contract address, launch status and Token features (Concept).`,
});

export default function TokenPage() {
  const chart = chartUrl(BRAND.ca);
  const buy = buyUrl();
  return (
    <>
      <PageHead kicker="Token" title={`${BRAND.symbol} on ${CHAIN.name}.`}>
        <p>A project token. Retriq works without it: running, recording and verifying need only HYPE for gas.</p>
      </PageHead>
      <div className="page-sheet">
        <div className="inner" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="card">
            <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={TILE_SRC} alt={`${BRAND.symbol} token logo`} width={56} height={56} style={{ borderRadius: 14, flex: "none" }} data-testid="token-logo" />
              <h2 className="h3">Contract address</h2>
            </div>
            <p className="muted" style={{ fontSize: 14, marginTop: 12 }}>The only address this site will ever show. {TOKEN.isLive ? "" : "Not launched yet: the launchpad is TBA. Any token using the name before this page shows an address is not ours."}</p>
            <CaBox testid="ca-token" />
            <div style={{ display: "flex", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
              {buy ? (
                <a className="btn dark sm plain" href={buy} target="_blank" rel="noreferrer">
                  Open on the launchpad
                </a>
              ) : (
                <span className="btn dark sm plain" aria-disabled="true">
                  At launch
                </span>
              )}
              {chart ? (
                <a className="btn sm outline plain" href={chart} target="_blank" rel="noreferrer">
                  Chart on DEXTools
                </a>
              ) : null}
            </div>
          </section>
          <section className="card">
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <h2 className="h3">Token features</h2>
              <span className="badge concept">Concept</span>
            </div>
            <ul className="prose" style={{ marginTop: 8 }}>
              <li>Compute credits: pay a task&apos;s budget in {BRAND.symbol} instead of HYPE. Not built.</li>
              <li>Until then budgets are free (self-run) or paid in HYPE from escrow, and every unit is on chain.</li>
            </ul>
            <p className="muted" style={{ fontSize: 13 }}>No price, return or listing is promised. Not financial advice. Not affiliated with any exchange or launchpad.</p>
          </section>
        </div>
      </div>
    </>
  );
}
