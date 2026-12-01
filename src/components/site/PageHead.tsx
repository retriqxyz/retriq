import { StippleField } from "@/components/site/StippleField";

/** The green band at the top of every app page, with the stipple clouds; the page's paper sheet slides over its bottom. */
export function PageHead({ kicker, title, children }: { kicker: string; title: string; children?: React.ReactNode }) {
  return (
    <section className="page-head on-sky">
      <StippleField variant="band" />
      <div className="grain" aria-hidden="true" />
      <div className="inner">
        <p className="kicker hero-in" style={{ margin: 0, color: "var(--mint)" }}>
          {kicker}
        </p>
        <h1 className="hero-in" style={{ "--i": 1 } as React.CSSProperties}>
          {title}
        </h1>
        {children ? (
          <div className="hero-in" style={{ "--i": 2 } as React.CSSProperties}>
            {children}
          </div>
        ) : null}
      </div>
    </section>
  );
}
