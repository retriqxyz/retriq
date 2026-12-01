import Link from "next/link";
import { PageHead } from "@/components/site/PageHead";
import { ArrowUpRight } from "@/components/site/Icons";

export default function NotFound() {
  return (
    <>
      <PageHead kicker="404" title="Nothing was recorded at this address." />
      <div className="page-sheet">
        <div className="inner" style={{ textAlign: "center", padding: "40px 0" }}>
          <Link href="/run" className="btn dark">
            Run a task instead
            <span className="ic">
              <ArrowUpRight size={14} />
            </span>
          </Link>
        </div>
      </div>
    </>
  );
}
