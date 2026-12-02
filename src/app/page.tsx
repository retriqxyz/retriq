import Link from "next/link";
import { BRAND, CHAIN } from "@/config/brand";
import { CONTRACT_NAME } from "@/config/contracts";
import { ArrowDown, ArrowUpRight, BookIcon, CodeIcon, PulseIcon, ShieldIcon } from "@/components/site/Icons";
import { StippleField } from "@/components/site/StippleField";
import { Reveal } from "@/components/site/Reveal";
import { CaBox } from "@/components/site/CaCopy";
import { LiveRunProvider } from "@/components/home/LiveRun";
import { Stages } from "@/components/home/Stages";
import { BlockRoll, CaseRun, HeroFacts, SlashFields, TrustFacts } from "@/components/home/HomeLive";
import { JsonLd } from "@/components/JsonLd";
import { appLd, pageMeta, HOME_DESCRIPTION, HOME_TITLE } from "@/lib/seo";

export const metadata = pageMeta({ path: "/", title: HOME_TITLE, description: HOME_DESCRIPTION });

const STATEMENT =
  "When an agent retries a task, one request turns into several runs. Retriq puts every one of them under a single budget, stops the moment it is spent, and leaves a signed receipt for each attempt, the failed ones included.";

function Words({ text }: { text: string }) {
  return (
    <>
      {text.split(" ").map((w, i) => (
        <span key={i}>
          <span className="w">{w}</span>{" "}
        </span>
      ))}
    </>
  );
}

const CARD_ART = {
  budget: (
    <svg viewBox="0 0 300 180" className="art" aria-hidden="true">
      <rect x="10" y="70" width="280" height="22" rx="11" fill="rgb(3 33 28 / .12)" />
      <rect x="10" y="70" width="170" height="22" rx="11" fill="#03211c">
        <animate attributeName="width" values="20;170;170;20" keyTimes="0;.45;.85;1" dur="6s" repeatCount="indefinite" />
      </rect>
      <line x1="236" y1="56" x2="236" y2="106" stroke="#03211c" strokeWidth="2" strokeDasharray="4 4" />
      <text x="236" y="46" textAnchor="middle" fontSize="12" fill="#03211c" fontFamily="var(--font-mono)">cap</text>
    </svg>
  ),
  retry: (
    <svg viewBox="0 0 300 180" className="art" aria-hidden="true">
      {[0, 1, 2].map((k) => (
        <g key={k} transform={`translate(${20 + k * 92} 60)`}>
          <rect width="76" height="58" rx="14" fill={k === 2 ? "#97fce3" : "rgb(239 253 249 / .12)"}>
            <animate attributeName="opacity" values="0;1;1" keyTimes={`0;${0.2 + k * 0.2};1`} dur="4.5s" repeatCount="indefinite" />
          </rect>
          <text x="38" y="35" textAnchor="middle" fontSize="13" fill={k === 2 ? "#03211c" : "#effdf9"} fontFamily="var(--font-mono)">
            {k === 2 ? "ok" : "retry"}
            <animate attributeName="opacity" values="0;1;1" keyTimes={`0;${0.2 + k * 0.2};1`} dur="4.5s" repeatCount="indefinite" />
          </text>
        </g>
      ))}
    </svg>
  ),
  receipt: (
    <svg viewBox="0 0 300 180" className="art" aria-hidden="true">
      <path d="M100 10h100v150l-12.5-9-12.5 9-12.5-9-12.5 9-12.5-9-12.5 9-12.5-9-12.5 9z" fill="#f1f5f3" stroke="rgb(3 33 28 / .2)" />
      {[34, 54, 74, 94].map((y, i) => (
        <rect key={y} x="116" y={y} width={i === 3 ? 40 : 68} height="7" rx="3.5" fill="#03211c" opacity=".7">
          <animate attributeName="width" values={`0;${i === 3 ? 40 : 68};${i === 3 ? 40 : 68}`} keyTimes={`0;${0.2 + i * 0.15};1`} dur="5s" repeatCount="indefinite" />
        </rect>
      ))}
      <circle cx="184" cy="126" r="11" fill="#50d2c1" />
      <path d="m179 126 4 4 7-8" stroke="#03211c" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  ),
};

export default function Home() {
  return (
    <LiveRunProvider>
      <JsonLd data={appLd} />
      <section className="hero on-sky">
        <StippleField variant="hero" />
        <div className="grain" aria-hidden="true" />
        <div className="hero-copy">
          <h1>
            <span className="line hero-in">Building AI agent runs</span>
            <span className="line hero-in" style={{ "--i": 1 } as React.CSSProperties}>
              for {CHAIN.name}.
            </span>
          </h1>
          <p className="sub hero-in" style={{ "--i": 2 } as React.CSSProperties}>
            {BRAND.tagline} Your agent&apos;s script runs in a metered sandbox, every retry draws on the same budget, and the bill can be checked by anyone.
          </p>
          <div className="ctas hero-in" style={{ "--i": 3 } as React.CSSProperties}>
            <Link href="/run" className="btn" data-testid="hero-run">
              Run a task
              <span className="ic">
                <ArrowUpRight size={14} />
              </span>
            </Link>
            <a href="#how" className="ghost-link">
              How a receipt works <ArrowDown size={15} />
            </a>
          </div>
        </div>
        <div className="hero-strip hero-in" style={{ "--i": 4 } as React.CSSProperties}>
          <p>Read live from {CHAIN.name} (chain {CHAIN.id})</p>
          <HeroFacts />
        </div>
      </section>

      <section className="statement-sec on-sky" aria-label="What Retriq does">
        <p className="statement">
          <Words text={STATEMENT} />
        </p>
      </section>

      <div className="sheet" data-reveal="">
        <div className="inner">
          <section id="how" style={{ scrollMarginTop: 90 }}>
            <h2 className="h2 xl">
              One budget.
              <br />
              Every retry.
              <br />A receipt for each.
            </h2>
            <p className="lead muted" style={{ maxWidth: 460, marginTop: 22 }}>
              Retriq has four parts that sit around your agent&apos;s script. Scroll through them; the numbers in the window come from a run in your browser.
            </p>
            <Stages />
          </section>

          <section style={{ marginTop: "var(--section-y)" }}>
            <Reveal>
              <h2 className="h2" style={{ maxWidth: 900 }}>
                You set the limit once. The agent may try again as often as the budget allows, and you read the whole bill afterwards.
              </h2>
            </Reveal>
            <div className="trio">
              <Reveal className="tcard mint">
                <span className="n">01.</span>
                {CARD_ART.budget}
                <h3>Set the budget</h3>
                <p>Compute units for the whole task, a cap per attempt and the number of tries. Free, or priced in HYPE and held in escrow.</p>
              </Reveal>
              <Reveal className="tcard deep" delay={120}>
                <span className="n">02.</span>
                {CARD_ART.retry}
                <h3>Let it retry</h3>
                <p>Each attempt starts clean and sees the last error. The run stops at the first success or when the budget is gone.</p>
              </Reveal>
              <Reveal className="tcard white" delay={240}>
                <span className="n">03.</span>
                {CARD_ART.receipt}
                <h3>Check the bill</h3>
                <p>One signed receipt per attempt in {CONTRACT_NAME}. Failed attempts keep their cost; the final one is marked.</p>
              </Reveal>
            </div>
          </section>

          <SlashFields />

          <section style={{ marginTop: "var(--section-y)" }}>
            <p style={{ margin: 0, fontSize: 22, letterSpacing: "-0.02em" }}>A real run</p>
            <CaseRun />
          </section>

          <section className="trust on-sky" aria-label="Live facts">
            <div>
              <h2 className="h2" style={{ color: "var(--cloud-dim)" }}>
                {CHAIN.name} is at block <span style={{ color: "var(--cloud)" }}><BlockRoll /></span> and every receipt lands there.
              </h2>
              <div style={{ marginTop: 28, display: "flex", gap: 12, flexWrap: "wrap" }}>
                <a href="/api/proof" className="btn sm">
                  Open /api/proof
                  <span className="ic">
                    <ArrowUpRight size={13} />
                  </span>
                </a>
              </div>
            </div>
            <TrustFacts />
          </section>

          <section style={{ marginTop: "var(--section-y)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 12 }}>
              <h2 className="h2" style={{ fontSize: "1.71rem" }}>
                Read it yourself
              </h2>
              <Link href="/method" className="link" style={{ fontSize: 14 }}>
                Method
              </Link>
            </div>
            <div className="cards4">
              <a className="rcard" href="/api/proof">
                <span className="top">
                  <span className="glyph">
                    <PulseIcon size={17} />
                  </span>
                  /api/proof
                </span>
                <span>Chain id, latest block, contract code, task and receipt counts, runner address and commit, in one JSON answer.</span>
                <ArrowUpRight size={14} className="arr" />
              </a>
              <Link className="rcard" href="/verify">
                <span className="top">
                  <span className="glyph">
                    <ShieldIcon size={17} />
                  </span>
                  Verify a receipt
                </span>
                <span>Recover the signer, compare with the book, and run the published script again in your browser.</span>
                <ArrowUpRight size={14} className="arr" />
              </Link>
              <Link className="rcard" href="/method">
                <span className="top">
                  <span className="glyph">
                    <BookIcon size={17} />
                  </span>
                  Metering rules
                </span>
                <span>What a compute unit is, what the sandbox allows, and every power each role has in the contract.</span>
                <ArrowUpRight size={14} className="arr" />
              </Link>
              <a className="rcard" href="/llms.txt">
                <span className="top">
                  <span className="glyph">
                    <CodeIcon size={17} />
                  </span>
                  llms.txt
                </span>
                <span>The short version for agents and crawlers, with every endpoint they can call.</span>
                <ArrowUpRight size={14} className="arr" />
              </a>
            </div>
          </section>

          <section className="closing">
            <Reveal>
              <h2>
                Give your agent
                <br />
                one budget.
              </h2>
              <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap", marginTop: 30 }}>
                <Link href="/run" className="btn dark">
                  Run a task
                  <span className="ic">
                    <ArrowUpRight size={14} />
                  </span>
                </Link>
              </div>
              <div style={{ maxWidth: 520, margin: "28px auto 0" }}>
                <CaBox testid="ca-home" />
              </div>
            </Reveal>
          </section>
        </div>
      </div>
    </LiveRunProvider>
  );
}
