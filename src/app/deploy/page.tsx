import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/site/PageHead";
import { DeployPanel } from "@/components/deploy/DeployPanel";

export const metadata = { title: "Deploy (local)", robots: { index: false, follow: false } };

// Owner tool, local only: on any public host this route is a 404.
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export default async function DeployPage() {
  const host = (await headers()).get("host") ?? "";
  if (!LOCAL_HOST.test(host)) notFound();
  return (
    <>
      <PageHead kicker="Owner tool · localhost only" title="Deploy RetriqReceiptBook." />
      <div className="page-sheet">
        <div className="inner">
          <DeployPanel />
        </div>
      </div>
    </>
  );
}
