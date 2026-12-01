import { PageHead } from "@/components/site/PageHead";
import { RunConsole } from "@/components/run/RunConsole";
import { CHAIN } from "@/config/brand";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/run",
  title: "Run a task | Retriq",
  description: `Run an AI agent's script with retries under one compute budget, in a metered QuickJS sandbox in your browser, then open the task on ${CHAIN.name} and record a signed receipt for every attempt.`,
});

export default async function RunPage({ searchParams }: { searchParams: Promise<{ example?: string }> }) {
  const { example } = await searchParams;
  return (
    <>
      <PageHead kicker="Run console" title="Run a task with one budget for every retry.">
        <p>Pick an example or paste your agent&apos;s script, run it here for free, then put it on {CHAIN.name} with a signed receipt per attempt.</p>
      </PageHead>
      <div className="page-sheet">
        <div className="inner">
          <RunConsole initialExample={typeof example === "string" ? example : undefined} />
        </div>
      </div>
    </>
  );
}
