"use client";

import { useState } from "react";
import type { Hex } from "viem";
import { CHAIN, explorerAddress, explorerTx } from "@/config/brand";
import { CONTRACTS, bookLive } from "@/config/contracts";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { explain, waitForReceipt } from "@/lib/client";
import artifacts from "@/lib/contracts/artifacts.json";

/* Deploys RetriqReceiptBook from the owner's wallet (no constructor arguments). Then paste address, block and tx into
 * src/config/contracts.ts and run npm run verify-deployment. */
export function DeployPanel() {
  const wallet = useWallet();
  const { open } = useWalletModal();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState<{ address: string; tx: Hex; block: number } | null>(null);
  const creation = (artifacts as { contracts: { RetriqReceiptBook: { creation: Hex; sha256: string } } }).contracts.RetriqReceiptBook;

  async function deploy() {
    setBusy(true);
    setMsg(null);
    try {
      const tx = (await wallet.sendTransaction({ data: creation.creation })) as Hex;
      setMsg("Sent. Waiting for Elysium…");
      const r = await waitForReceipt(tx);
      if (!r.ok || !r.contractAddress) throw new Error("Included but no contract was created.");
      setDone({ address: r.contractAddress, tx, block: r.blockNumber });
      setMsg(null);
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 760 }}>
      <p style={{ marginTop: 0 }}>
        Network: {CHAIN.name} (chain {CHAIN.id}). Creation code {((creation.creation.length - 2) / 2).toLocaleString("en-US")} bytes, sha256 {creation.sha256.slice(0, 16)}…. No constructor arguments, no owner.
      </p>
      {bookLive() ? <p className="note">contracts.ts already names {CONTRACTS.book}. Deploying again creates a second, separate book.</p> : null}
      {!wallet.address ? (
        <button type="button" className="btn dark sm plain" onClick={open}>
          Connect the deployer wallet
        </button>
      ) : (
        <button type="button" className="btn dark sm plain" onClick={deploy} disabled={busy || !wallet.onChain} data-testid="deploy-book">
          {busy ? "Confirm in wallet…" : wallet.onChain ? "Deploy RetriqReceiptBook" : `Switch the wallet to ${CHAIN.name}`}
        </button>
      )}
      {msg ? <p className="note bad" style={{ marginTop: 12 }}>{msg}</p> : null}
      {done ? (
        <div className="note good" style={{ marginTop: 12 }} data-testid="deploy-result">
          <p style={{ margin: 0 }}>
            Deployed at <a className="link" href={explorerAddress(done.address)} target="_blank" rel="noreferrer">{done.address}</a> in block {done.block} (
            <a className="link" href={explorerTx(done.tx)} target="_blank" rel="noreferrer">tx</a>).
          </p>
          <pre className="codeblock">{`book: "${done.address}",\nblock: ${done.block},\ntx: "${done.tx}",`}</pre>
          <p style={{ margin: 0 }}>Paste into src/config/contracts.ts, then run npm run verify-deployment -- --index {done.address} --index-tx {done.tx}</p>
        </div>
      ) : null}
    </div>
  );
}
