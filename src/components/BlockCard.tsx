"use client";

import { useEffect, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import type { Block } from "@/lib/blockchain";

interface BlockCardProps {
  block: Block;
  isTampered: boolean;
  isHashHighlighted: boolean;
  showJourneyCode: boolean;
  onShowJourney: () => void;
  onTamper: (
    index: number,
    newData: string,
    metadata: { temperature: number; humidity: number; gps: string }
  ) => void;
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
  showJourneyCode,
  onShowJourney,
  onTamper,
  onHoverPreviousHash
}: BlockCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(formatData(block.data));
  const [temperatureDraft, setTemperatureDraft] = useState(block.metadata.temperature);
  const [humidityDraft, setHumidityDraft] = useState(block.metadata.humidity);
  const [gpsDraft, setGpsDraft] = useState(block.metadata.gps);

  useEffect(() => {
    if (!isEditing) {
      setDraft(formatData(block.data));
      setTemperatureDraft(block.metadata.temperature);
      setHumidityDraft(block.metadata.humidity);
      setGpsDraft(block.metadata.gps);
    }
  }, [block.data, block.metadata.gps, block.metadata.humidity, block.metadata.temperature, isEditing]);

  const handleSave = () => {
    const nextValue = draft.trim();
    onTamper(block.index, nextValue, {
      temperature: temperatureDraft,
      humidity: humidityDraft,
      gps: gpsDraft.trim()
    });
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

  const contractRejected = !block.metadata.isValid;

  return (
    <div
      className={`min-w-[260px] max-w-[280px] rounded-2xl border p-5 shadow-[0_30px_60px_-45px_rgba(0,0,0,0.8)] transition-colors ${
        isTampered
          ? "border-[color:var(--color-alert)] bg-[color:var(--color-alert)]/10"
          : contractRejected
          ? "border-[color:var(--color-warm)] bg-[color:var(--color-warm)]/10"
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
          {contractRejected ? (
            <span className="rounded-full border border-[color:var(--color-warm)] px-3 py-1 text-[0.55rem] font-semibold uppercase tracking-[0.25em] text-[color:var(--color-warm)]">
              {"\u26a0\ufe0f"} CONTRACT REJECTED
            </span>
          ) : null}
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

      <div className="mt-5 grid gap-3 text-xs">
        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
          <p className="text-[0.6rem] uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
            Temperature
          </p>
          {isEditing ? (
            <input
              type="number"
              min={-30}
              max={10}
              step={1}
              value={temperatureDraft}
              onChange={(event) => setTemperatureDraft(Number(event.target.value))}
              className="mt-2 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[color:var(--color-accent)]"
            />
          ) : (
            <p className="mt-2 text-base font-semibold text-white/90">
              {block.metadata.temperature} C
            </p>
          )}
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
          <p className="text-[0.6rem] uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
            Humidity
          </p>
          {isEditing ? (
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={humidityDraft}
              onChange={(event) => setHumidityDraft(Number(event.target.value))}
              className="mt-2 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[color:var(--color-accent)]"
            />
          ) : (
            <p className="mt-2 text-base font-semibold text-white/90">
              {block.metadata.humidity} %
            </p>
          )}
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
          <p className="text-[0.6rem] uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
            GPS
          </p>
          {isEditing ? (
            <input
              type="text"
              value={gpsDraft}
              onChange={(event) => setGpsDraft(event.target.value)}
              className="mt-2 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[color:var(--color-accent)]"
            />
          ) : (
            <p className="mt-2 text-sm text-white/80 break-words">{block.metadata.gps}</p>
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

      {showJourneyCode ? (
        <button
          type="button"
          onClick={onShowJourney}
          className="mt-5 flex w-full items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-3 py-3 text-left transition hover:border-[color:var(--color-accent-strong)]"
        >
          <span className="rounded-lg bg-white p-2">
            <QRCodeCanvas value={block.hash} size={56} />
          </span>
          <span>
            <span className="block text-xs uppercase tracking-[0.25em] text-[color:var(--color-muted)]">
              Journey QR
            </span>
            <span className="mt-1 block text-sm font-medium text-white/90">
              View product journey map
            </span>
          </span>
        </button>
      ) : null}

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
