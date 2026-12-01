import { notFound } from "next/navigation";
import { CHAIN } from "@/config/brand";
import { CONTRACT_NAME } from "@/config/contracts";
import { PageHead } from "@/components/site/PageHead";
import { TaskReport } from "@/components/tasks/TaskReport";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return pageMeta({ path: `/tasks/${id}`, title: `Task ${id} | Retriq`, description: `Task ${id} in ${CONTRACT_NAME} on ${CHAIN.name}: every attempt with its compute units, cost, status, output hash and receipt.` });
}

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id) || Number(id) < 1) notFound();
  return (
    <>
      <PageHead kicker={`Task #${id}`} title="The whole bill, attempt by attempt.">
        <p>Read live from {CONTRACT_NAME} on {CHAIN.name}. Failed attempts keep their cost; the attempt that produced the final output is marked.</p>
      </PageHead>
      <div className="page-sheet">
        <div className="inner">
          <TaskReport id={Number(id)} />
        </div>
      </div>
    </>
  );
}
