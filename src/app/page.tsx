"use client";

import { Fragment, useEffect, useState } from "react";
import ArrowLink from "@/components/ArrowLink";
import BlockCard from "@/components/BlockCard";
import { Blockchain, ValidationResult } from "@/lib/blockchain";

const quickActions = [
  "Supplier: Raw Cotton Batch #001",
  "Factory: T-Shirt Manufactured",
  "Retailer: Received at Store"
];

export default function Home() {
  const [blockchain, setBlockchain] = useState(() => new Blockchain());
  const [dataInput, setDataInput] = useState("");
  const [validation, setValidation] = useState<ValidationResult>({
    isValid: true,
    brokenIndex: null
  });
  const [tamperedIndex, setTamperedIndex] = useState<number | null>(null);
  const [highlightedHashIndex, setHighlightedHashIndex] = useState<number | null>(null);

  useEffect(() => {
    const result = blockchain.validate();
    setValidation(result);
    if (result.isValid) {
      setTamperedIndex(null);
    }
  }, [blockchain]);

  const handleAddBlock = () => {
    const trimmed = dataInput.trim();
    if (!trimmed) {
      return;
    }

    setBlockchain((prev) => {
      const next = new Blockchain(prev.chain);
      next.addBlock(trimmed);
      return next;
    });
    setDataInput("");
  };

  const handleTamper = (index: number, newData: string) => {
    setBlockchain((prev) => {
      const next = new Blockchain(prev.chain);
      next.tamperBlock(index, newData);
      return next;
    });
    setTamperedIndex(index);
  };

  const handleReset = () => {
    setBlockchain(new Blockchain());
    setDataInput("");
    setTamperedIndex(null);
    setHighlightedHashIndex(null);
  };

  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <header className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <p className="text-xs uppercase tracking-[0.4em] text-[color:var(--color-muted)]">
              Project TrustFlow
            </p>
            <h1 className="text-4xl font-semibold leading-tight text-white">
              Blockchain Supply Chain Integrity Simulator
            </h1>
            <p className="max-w-2xl text-sm text-white/70">
              Every event becomes a block linked by cryptographic hash. Tamper with one block and
              watch the chain expose the break.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div
              className={`rounded-full border px-4 py-2 text-xs uppercase tracking-[0.3em] ${
                validation.isValid
                  ? "border-[color:var(--color-accent)] text-[color:var(--color-accent)]"
                  : "border-[color:var(--color-alert)] text-[color:var(--color-alert)]"
              }`}
            >
              {validation.isValid ? "Integrity: Valid" : "Integrity: Compromised"}
            </div>
            <p className="text-xs text-white/60">
              Blocks: {blockchain.chain.length}
            </p>
          </div>
        </header>

        {!validation.isValid ? (
          <div className="mt-6 rounded-2xl border border-[color:var(--color-alert)] bg-[color:var(--color-alert)]/10 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[color:var(--color-alert)]">
              Security Alert: Tampering Detected
            </p>
            {validation.brokenIndex !== null ? (
              <p className="mt-2 text-sm text-white/80">
                Broken link detected at block #{validation.brokenIndex}. The chain no longer matches
                its stored hashes.
              </p>
            ) : null}
          </div>
        ) : null}

        <section className="mt-8 rounded-3xl border border-white/10 bg-white/5 p-6 shadow-[0_40px_90px_-60px_rgba(0,0,0,0.9)]">
          <div className="flex items-stretch gap-5 overflow-x-auto pb-4">
            {blockchain.chain.map((block, index) => (
              <Fragment key={block.index}>
                <BlockCard
                  block={block}
                  isTampered={!validation.isValid && tamperedIndex === block.index}
                  isHashHighlighted={highlightedHashIndex === block.index}
                  onTamper={handleTamper}
                  onHoverPreviousHash={setHighlightedHashIndex}
                />
                {index < blockchain.chain.length - 1 ? (
                  <ArrowLink
                    isBroken={!validation.isValid && validation.brokenIndex === index + 1}
                    className="self-center"
                  />
                ) : null}
              </Fragment>
            ))}
          </div>
        </section>

        <section className="mt-10 grid gap-6 lg:grid-cols-[2fr_1fr]">
          <div className="rounded-3xl border border-white/10 bg-[color:var(--color-surface)]/70 p-6">
            <div className="flex flex-col gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
                  Add Logistics Data
                </p>
                <input
                  type="text"
                  value={dataInput}
                  onChange={(event) => setDataInput(event.target.value)}
                  placeholder="e.g. Logistics: Temperature logged at 4C"
                  className="mt-3 w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-[color:var(--color-accent)]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleAddBlock}
                  className="rounded-full border border-[color:var(--color-accent)] px-6 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-[color:var(--color-accent)] transition hover:bg-[color:var(--color-accent)] hover:text-[color:var(--color-ink)]"
                >
                  Add Block
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="rounded-full border border-white/20 px-6 py-2 text-xs uppercase tracking-[0.3em] text-white/70 hover:border-[color:var(--color-warm)] hover:text-[color:var(--color-warm)]"
                >
                  Reset Simulation
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-[color:var(--color-surface)]/70 p-6">
            <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
              Quick Actions
            </p>
            <div className="mt-4 flex flex-col gap-3">
              {quickActions.map((action) => (
                <button
                  key={action}
                  type="button"
                  onClick={() => setDataInput(action)}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left text-sm text-white/80 transition hover:border-[color:var(--color-accent-strong)] hover:text-white"
                >
                  {action}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
