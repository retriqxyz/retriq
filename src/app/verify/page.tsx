import { PageHead } from "@/components/site/PageHead";
import { Verifier } from "@/components/verify/Verifier";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/verify",
  title: "Verify a receipt | Retriq",
  description: "Check a Retriq receipt: recover the EIP-712 signer, compare it with the record in RetriqReceiptBook on Elysium, and run the published script again in your browser.",
});

export default function VerifyPage() {
  return (
    <>
      <PageHead kicker="Verifier" title="Check a receipt without trusting anyone.">
        <p>The signature says who reported the attempt. The book says it was accepted. Running the published script again says whether the numbers are true.</p>
      </PageHead>
      <div className="page-sheet">
        <div className="inner">
          <Verifier />
        </div>
      </div>
    </>
  );
}
