import Link from "next/link";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, bookLive } from "@/config/contracts";
import { ArrowUpRight } from "@/components/site/Icons";
import { Mark } from "@/components/site/Mark";
import { StippleField } from "@/components/site/StippleField";

export function SiteFooter() {
  return (
    <footer className="ftr on-sky">
      <StippleField variant="band" />
      <div className="ftr-grid">
        <div>
          <h2>
            Give the next task
            <br />
            one budget.
          </h2>
          <Link href="/run" className="btn">
            Run a task
            <span className="ic">
              <ArrowUpRight size={14} />
            </span>
          </Link>
          <p className="muted" style={{ marginTop: 18, fontSize: 13, maxWidth: 360 }}>
            Prototype on {CHAIN.name}. Runs, receipts and checks work without the token. Not financial advice.
          </p>
        </div>
        <div>
          <h3>Product</h3>
          <ul>
            <li>
              <Link className="link" href="/run">Run a task</Link>
            </li>
            <li>
              <Link className="link" href="/tasks">Tasks on chain</Link>
            </li>
            <li>
              <Link className="link" href="/verify">Verify a receipt</Link>
            </li>
            <li>
              <Link className="link" href="/credits">Compute credits</Link>
            </li>
          </ul>
        </div>
        <div>
          <h3>Proof</h3>
          <ul>
            <li>
              <a className="link" href="/api/proof">/api/proof</a>
            </li>
            <li>
              <a className="link" href="/api/health">/api/health</a>
            </li>
            <li>
              <a className="link" href="/llms.txt">llms.txt</a>
            </li>
            <li>
              <Link className="link" href="/method">Method</Link>
            </li>
            {hasGithub ? (
              <li>
                <a className="link" href={BRAND.github} target="_blank" rel="noreferrer">Source</a>
              </li>
            ) : null}
          </ul>
        </div>
        <div>
          <h3>Network</h3>
          <ul>
            <li>
              {CHAIN.name} · chain {CHAIN.id}
            </li>
            <li>Gas: {CHAIN.nativeSymbol}</li>
            <li>
              {bookLive() ? (
                <a className="link" href={`${CHAIN.explorer}/address/${CONTRACTS.book}`} target="_blank" rel="noreferrer">
                  {CONTRACT_NAME}
                </a>
              ) : (
                <span>{CONTRACT_NAME}: not deployed yet</span>
              )}
            </li>
            <li>
              <Link className="link" href="/token">{BRAND.symbol}</Link>
            </li>
            {BRAND.hasX ? (
              <li>
                <a className="link" href={BRAND.x} target="_blank" rel="noreferrer">X {BRAND.xHandle}</a>
              </li>
            ) : null}
          </ul>
        </div>
      </div>
      <div className="ftr-bottom">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Mark size={16} /> © 2026 {BRAND.name}
        </span>
        <span>Security: {BRAND.securityEmail}</span>
      </div>
    </footer>
  );
}
