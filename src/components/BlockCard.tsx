"use client";

import { useEffect, useState } from "react";
import type { Block } from "@/lib/blockchain";

interface BlockCardProps {
  block: Block;
  isTampered: boolean;
  isHashHighlighted: boolean;
  onTamper: (index: number, newData: string) => void;
  onHoverPreviousHash: (index: number | null) => void;
}

const formatData = (data: Block["data"]): string => {
  if (typeof data === "string") {
    return data;
  }

  return JSON.stringify(data);
};

const truncateHash = (hash: string): string => {
  if (hash.length <= 16) {
    return hash;
  }

  return `${hash.slice(0, 8)}...${hash.slice(-6)}`;
};

export default function BlockCard({
  block,
  isTampered,
  isHashHighlighted,
  onTamper,
  onHoverPreviousHash
}: BlockCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(formatData(block.data));

  useEffect(() => {
    if (!isEditing) {
      setDraft(formatData(block.data));
    }
  }, [block.data, isEditing]);

  const handleSave = () => {
    const nextValue = draft.trim();
    onTamper(block.index, nextValue);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setDraft(formatData(block.data));
    setIsEditing(false);
  };

  const handlePrevHashEnter = () => {
    if (block.index > 0) {
      onHoverPreviousHash(block.index - 1);
    }
  };

  const handlePrevHashLeave = () => {
    onHoverPreviousHash(null);
  };

  return (
    <div
      className={`min-w-[260px] max-w-[280px] rounded-2xl border p-5 shadow-[0_30px_60px_-45px_rgba(0,0,0,0.8)] transition-colors ${
        isTampered
          ? "border-[color:var(--color-alert)] bg-[color:var(--color-alert)]/10"
          : "border-white/10 bg-[color:var(--color-card)]/90"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[color:var(--color-muted)]">
            Block {block.index}
          </p>
          <p className="text-[0.7rem] text-white/70">{block.timestamp}</p>
        </div>
        <div className="flex items-center gap-2">
          {isEditing ? (
            <>
              <button
                type="button"
                onClick={handleSave}
                className="rounded-full border border-[color:var(--color-accent)] px-3 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-[color:var(--color-accent)]"
              >
                Save
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="rounded-full border border-white/20 px-3 py-1 text-[0.65rem] uppercase tracking-[0.2em] text-white/70"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="rounded-full border border-white/20 px-3 py-1 text-[0.65rem] uppercase tracking-[0.2em] text-white/70 hover:border-[color:var(--color-warm)] hover:text-[color:var(--color-warm)]"
            >
              Edit/Tamper
            </button>
          )}
        </div>
      </div>

      <div className="mt-5">
        <p className="text-[0.65rem] uppercase tracking-[0.25em] text-[color:var(--color-muted)]">
          Data
        </p>
        {isEditing ? (
          <input
            type="text"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="mt-2 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[color:var(--color-accent)]"
          />
        ) : (
          <p className="mt-2 text-sm font-medium text-white/90 break-words">
            {formatData(block.data)}
          </p>
        )}
      </div>

      <div className="mt-5">
        <p className="text-[0.65rem] uppercase tracking-[0.25em] text-[color:var(--color-muted)]">
          Hash
        </p>
        <p
          className={`hash-text mt-2 text-xs ${
            isHashHighlighted ? "text-[color:var(--color-accent)]" : "text-white/80"
          }`}
          title={block.hash}
        >
          {truncateHash(block.hash)}
        </p>
      </div>

      <div className="mt-4">
        <p className="text-[0.65rem] uppercase tracking-[0.25em] text-[color:var(--color-muted)]">
          Previous Hash
        </p>
        <p
          className="hash-text mt-2 text-xs text-white/70 hover:text-[color:var(--color-accent)]"
          title={block.previousHash}
          onMouseEnter={handlePrevHashEnter}
          onMouseLeave={handlePrevHashLeave}
        >
          {truncateHash(block.previousHash)}
        </p>
      </div>
    </div>
  );
}
