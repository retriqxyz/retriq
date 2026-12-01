import Link from "next/link";
import { CHAIN, explorerAddress, shortAddress } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, bookLive } from "@/config/contracts";
import { PageHead } from "@/components/site/PageHead";
import { ArrowUpRight } from "@/components/site/Icons";
import { listTasks, type TaskState } from "@/lib/server/book";
import { STATE_WORDS } from "@/lib/run/receipt";
import { weiToHype } from "@/lib/run/tx";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = pageMeta({
  path: "/tasks",
  title: "Tasks on Elysium | Retriq",
  description: `Every task recorded in ${CONTRACT_NAME} on ${CHAIN.name}: budget, compute units used, attempts and the attempt that produced the final output, read live from the chain.`,
});

export default async function TasksPage() {
  let data: { count: number; tasks: TaskState[] } | null = null;
  let failed = false;
  if (bookLive()) {
    try {
      data = await listTasks(40);
    } catch {
      failed = true;
    }
  }
  return (
    <>
      <PageHead kicker="Tasks" title={`Every task in ${CONTRACT_NAME}.`}>
        <p>Read live from {CHAIN.name} when this page loads. Newest first, up to 40.</p>
      </PageHead>
      <div className="page-sheet">
        <div className="inner">
          {!bookLive() ? (
            <div className="card" data-testid="tasks-not-deployed">
              <h2 className="h3">{CONTRACT_NAME} is not deployed yet.</h2>
              <p className="muted" style={{ maxWidth: 640 }}>
                There is nothing on chain to list. The run console works already: run a script in your browser and see the exact transactions a task would send.
              </p>
              <Link href="/run" className="btn dark sm">
                Open the run console
                <span className="ic">
                  <ArrowUpRight size={13} />
                </span>
              </Link>
            </div>
          ) : failed || !data ? (
            <p className="note bad">The chain could not be read right now. Try again in a moment.</p>
          ) : (
            <div className="card">
              <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>
                {data.count} task{data.count === 1 ? "" : "s"} in{" "}
                <a className="link" href={`${explorerAddress(CONTRACTS.book)}?tab=logs`} target="_blank" rel="noreferrer">
                  {shortAddress(CONTRACTS.book)}
                </a>
              </p>
              {data.tasks.length === 0 ? (
                <p>No task has been opened yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="tbl" data-testid="tasks-table">
                    <thead>
                      <tr>
                        <th>Task</th>
                        <th>State</th>
                        <th>Attempts</th>
                        <th>CU used / budget</th>
                        <th>Final</th>
                        <th>Price per CU</th>
                        <th>Developer</th>
                        <th>Runner</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.tasks.map((t) => (
                        <tr key={t.id}>
                          <td>
                            <Link className="link" href={`/tasks/${t.id}`}>
                              #{t.id}
                            </Link>
                          </td>
                          <td>{STATE_WORDS[t.state]}</td>
                          <td className="mono">
                            {t.attempts} / {t.maxAttempts}
                          </td>
                          <td className="mono">
                            {t.unitsUsed.toLocaleString("en-US")} / {t.budgetUnits.toLocaleString("en-US")}
                          </td>
                          <td className="mono">{t.finalAttempt ? `#${t.finalAttempt}` : "—"}</td>
                          <td className="mono">{t.pricePerUnit === "0" ? "free" : `${weiToHype(t.pricePerUnit, 18)} HYPE`}</td>
                          <td className="mono">{shortAddress(t.developer)}</td>
                          <td className="mono">{shortAddress(t.runner)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
