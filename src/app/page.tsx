"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import ArrowLink from "@/components/ArrowLink";
import BlockCard from "@/components/BlockCard";
import SmartWallet from "@/components/SmartWallet";
import { Block, Blockchain, ContractData, NetworkEvent, ValidationResult } from "@/lib/blockchain";

const quickActions = [
  "Supplier: Raw Cotton Batch #001",
  "Factory: T-Shirt Manufactured",
  "Retailer: Received at Store"
];

const gpsLocations = [
  { label: "New York", value: "40.7128 N, 74.0060 W" },
  { label: "Paris", value: "48.8566 N, 2.3522 E" },
  { label: "Shanghai", value: "31.2304 N, 121.4737 E" }
];

const createId = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const defaultContractCode = `(data) => {
  // Rule: Cold Chain Compliance
  if (data.temperature > -5) {
    return "REJECT: Temperature too high!";
  }
  // Rule: Humidity Check
  if (data.humidity > 60) {
    return "REJECT: Too humid for electronics!";
  }
  return "APPROVE";
}`;

type WalletLog = {
  message: string;
  tone: "release" | "withhold";
};

type NetworkLog = NetworkEvent & { id: string };

type ToastTone = "success" | "info" | "warn";

type ToastMessage = {
  id: string;
  message: string;
  tone: ToastTone;
};

type ContractRunner = (data: ContractData) => string;

type ContractDecision =
  | { status: "approve"; message: string }
  | { status: "reject"; message: string }
  | { status: "error"; message: string };

const buildWalletLog = (block: Block): WalletLog =>
  block.metadata.isValid
    ? {
        message: `Payment Released to Logistics (Block #${block.index})`,
        tone: "release"
      }
    : {
        message: `Payment Withheld: Compliance Failed (Block #${block.index})`,
        tone: "withhold"
      };

export default function Home() {
  const blockchainRef = useRef<Blockchain | null>(null);
  const processedHashesRef = useRef<Set<string>>(new Set());
  const contractRunnerRef = useRef<ContractRunner | null>(null);
  const [chain, setChain] = useState<Block[]>([]);
  const [nodeId, setNodeId] = useState("");
  const [peersCount, setPeersCount] = useState(0);
  const [dataInput, setDataInput] = useState("");
  const [contractCode, setContractCode] = useState(defaultContractCode);
  const [temperature, setTemperature] = useState(-20);
  const [humidity, setHumidity] = useState(45);
  const [gps, setGps] = useState(gpsLocations[0].value);
  const [gpsLabel, setGpsLabel] = useState(gpsLocations[0].label);
  const [validation, setValidation] = useState<ValidationResult>({
    isValid: true,
    brokenIndex: null
  });
  const [tamperedIndex, setTamperedIndex] = useState<number | null>(null);
  const [highlightedHashIndex, setHighlightedHashIndex] = useState<number | null>(null);
  const [walletBalance, setWalletBalance] = useState(1000);
  const [walletLogs, setWalletLogs] = useState<WalletLog[]>([]);
  const [isJourneyOpen, setIsJourneyOpen] = useState(false);
  const [networkLogs, setNetworkLogs] = useState<NetworkLog[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const logEvent = useCallback((event: NetworkEvent) => {
    setNetworkLogs((prev) => {
      const next = [{ ...event, id: createId() }, ...prev];
      return next.slice(0, 30);
    });
  }, []);

  const pushToast = useCallback((message: string, tone: ToastTone = "success") => {
    const id = createId();
    setToasts((prev) => [{ id, message, tone }, ...prev].slice(0, 3));
    setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 3000);
  }, []);

  const compileContract = useCallback((code: string): ContractRunner | null => {
    try {
      return new Function("data", `return (${code})(data);`) as ContractRunner;
    } catch {
      return null;
    }
  }, []);

  const contractEvaluator = useCallback((data: ContractData) => {
    const runner = contractRunnerRef.current;
    if (!runner) {
      return false;
    }

    try {
      const result = runner(data);
      if (typeof result !== "string") {
        return false;
      }
      return result.trim().toUpperCase() === "APPROVE";
    } catch {
      return false;
    }
  }, []);

  const evaluateContract = useCallback((data: ContractData): ContractDecision => {
    const runner = contractRunnerRef.current;
    if (!runner) {
      return { status: "error", message: "Contract code is invalid." };
    }

    try {
      const result = runner(data);
      if (typeof result !== "string") {
        return { status: "error", message: "Contract must return a string." };
      }

      const normalized = result.trim();
      const upper = normalized.toUpperCase();
      if (upper.startsWith("REJECT")) {
        const reason = normalized.replace(/^REJECT:?\s*/i, "");
        return { status: "reject", message: reason || "Smart contract rejected." };
      }

      if (upper !== "APPROVE") {
        return {
          status: "error",
          message: "Contract must return APPROVE or REJECT: reason."
        };
      }

      return { status: "approve", message: normalized };
    } catch (error) {
      return {
        status: "error",
        message: error instanceof Error ? error.message : "Contract execution failed."
      };
    }
  }, []);

  useEffect(() => {
    contractRunnerRef.current = compileContract(contractCode);
  }, [compileContract, contractCode]);

  const applyWalletForBlock = useCallback((block: Block) => {
    if (processedHashesRef.current.has(block.hash)) {
      return false;
    }

    processedHashesRef.current.add(block.hash);
    const logEntry = buildWalletLog(block);
    if (block.metadata.isValid) {
      setWalletBalance((prev) => prev - 50);
    }
    setWalletLogs((prev) => [logEntry, ...prev]);
    return true;
  }, []);

  const rebuildWalletFromChain = useCallback((nextChain: Block[]) => {
    const nextLogs: WalletLog[] = [];
    let balance = 1000;
    const seenHashes = new Set<string>();

    nextChain.slice(1).forEach((block) => {
      seenHashes.add(block.hash);
      if (block.metadata.isValid) {
        balance -= 50;
      }
      nextLogs.unshift(buildWalletLog(block));
    });

    processedHashesRef.current = seenHashes;
    setWalletBalance(balance);
    setWalletLogs(nextLogs);
  }, []);

  useEffect(() => {
    const blockchain = new Blockchain(undefined, {
      onChainUpdated: (nextChain, source) => {
        setChain([...nextChain]);
        if (source === "remote-add") {
          const latest = nextChain[nextChain.length - 1];
          if (latest && applyWalletForBlock(latest)) {
            logEvent({
              tone: latest.metadata.isValid ? "success" : "warn",
              message: latest.metadata.isValid
                ? `Remote block #${latest.index} released payment (-50).`
                : `Remote block #${latest.index} withheld payment.`,
              ts: Date.now()
            });
          }
        }
        if (source === "replace-chain") {
          rebuildWalletFromChain(nextChain);
        }
        if (source === "reset") {
          processedHashesRef.current = new Set();
        }
      },
      onNetworkEvent: logEvent,
      onPeersUpdated: setPeersCount,
      onToast: (message) => pushToast(message, "success"),
      contractEvaluator
    });
    blockchainRef.current = blockchain;
    setChain([...blockchain.chain]);
    setNodeId(blockchain.getNodeId());
    setPeersCount(blockchain.getPeersCount());

    return () => {
      blockchain.dispose();
      blockchainRef.current = null;
    };
  }, [applyWalletForBlock, contractEvaluator, logEvent, pushToast, rebuildWalletFromChain]);

  useEffect(() => {
    const blockchain = blockchainRef.current;
    if (!blockchain) {
      return;
    }

    const result = blockchain.validate();
    setValidation(result);
    if (result.isValid) {
      setTamperedIndex(null);
    }
  }, [chain]);

  const handleContractResult = (block: Block) => {
    if (applyWalletForBlock(block)) {
      logEvent({
        tone: block.metadata.isValid ? "success" : "warn",
        message: block.metadata.isValid
          ? `Local block #${block.index} released payment (-50).`
          : `Local block #${block.index} withheld payment.`,
        ts: Date.now()
      });
    }
  };

  const handleGenerateGps = () => {
    const nextLocation = gpsLocations[Math.floor(Math.random() * gpsLocations.length)];
    setGps(nextLocation.value);
    setGpsLabel(nextLocation.label);
  };

  const handleAddBlock = () => {
    const trimmed = dataInput.trim();
    if (!trimmed) {
      return;
    }

    const blockchain = blockchainRef.current;
    if (!blockchain) {
      return;
    }

    const contractDecision = evaluateContract({ temperature, humidity });
    if (contractDecision.status === "reject") {
      pushToast(`Smart Contract Blocked: ${contractDecision.message}`, "warn");
      return;
    }
    if (contractDecision.status === "error") {
      pushToast(`Smart Contract Error: ${contractDecision.message}`, "warn");
      return;
    }

    blockchain.addBlock(
      trimmed,
      {
        temperature,
        humidity,
        gps
      },
      handleContractResult
    );
    setDataInput("");
  };

  const handleTamper = (
    index: number,
    newData: string,
    metadata: { temperature: number; humidity: number; gps: string }
  ) => {
    const blockchain = blockchainRef.current;
    if (!blockchain) {
      return;
    }

    blockchain.tamperBlock(index, newData, metadata);
    setTamperedIndex(index);
  };

  const handleReset = () => {
    blockchainRef.current?.resetChain();
    setDataInput("");
    setTemperature(-20);
    setHumidity(45);
    setGps(gpsLocations[0].value);
    setGpsLabel(gpsLocations[0].label);
    setTamperedIndex(null);
    setHighlightedHashIndex(null);
    setWalletBalance(1000);
    setWalletLogs([]);
    setIsJourneyOpen(false);
    processedHashesRef.current = new Set();
  };

  const handleResync = () => {
    blockchainRef.current?.requestChain("manual");
  };

  const journeyStops = chain.slice(1).map((block) => ({
    index: block.index,
    gps: block.metadata.gps,
    temperature: block.metadata.temperature,
    humidity: block.metadata.humidity,
    isValid: block.metadata.isValid
  }));

  const toneColor =
    (tone: ToastTone) =>
    tone === "success"
      ? "text-[color:var(--color-accent)]"
      : tone === "warn"
      ? "text-[color:var(--color-warm)]"
      : "text-white/70";

  const toastStyle =
    (tone: ToastTone) =>
    tone === "success"
      ? "border-[color:var(--color-accent)]/40 bg-[color:var(--color-accent)]/10 text-[color:var(--color-accent)]"
      : tone === "warn"
      ? "border-[color:var(--color-warm)]/50 bg-[color:var(--color-warm)]/10 text-[color:var(--color-warm)]"
      : "border-white/20 bg-white/10 text-white/80";

  const getNetworkIcon = (message: string) => {
    if (message.startsWith("Local block")) {
      return "🏠";
    }
    if (message.startsWith("Remote block")) {
      return "🌐";
    }
    if (message.startsWith("Broadcasted Block")) {
      return "📣";
    }
    if (message.startsWith("Received Block")) {
      return "📥";
    }
    if (message.startsWith("Shared chain")) {
      return "📤";
    }
    if (message.startsWith("Requested chain sync")) {
      return "🔄";
    }
    if (message.startsWith("Chain replaced")) {
      return "🔁";
    }
    if (message.startsWith("Peer online")) {
      return "🟢";
    }
    if (message.startsWith("Peer offline")) {
      return "🔴";
    }
    if (message.startsWith("Rejected")) {
      return "⚠️";
    }
    if (message.startsWith("BroadcastChannel is not available")) {
      return "⚠️";
    }
    return null;
  };

  const getToastIcon = (message: string, tone: ToastTone) => {
    if (message.startsWith("New Block Synced")) {
      return "📥";
    }
    if (message.startsWith("Chain synced")) {
      return "🔁";
    }
    if (tone === "warn") {
      return "⚠️";
    }
    if (tone === "info") {
      return "ℹ️";
    }
    return "✅";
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
            <p className="text-xs text-white/60">Blocks: {chain.length}</p>
            {nodeId ? (
              <p className="flex flex-wrap items-center gap-3 text-xs text-white/60">
                <span>🟢 Online</span>
                <span>🆔 Node ID: {nodeId}</span>
                <span>👥 Peers: {peersCount}</span>
              </p>
            ) : null}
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
            {chain.map((block, index) => (
              <Fragment key={block.index}>
                <BlockCard
                  block={block}
                  isTampered={!validation.isValid && tamperedIndex === block.index}
                  isHashHighlighted={highlightedHashIndex === block.index}
                  showJourneyCode={index === chain.length - 1 && chain.length > 1}
                  onShowJourney={() => setIsJourneyOpen(true)}
                  onTamper={handleTamper}
                  onHoverPreviousHash={setHighlightedHashIndex}
                />
                {index < chain.length - 1 ? (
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
            <div className="flex flex-col gap-6">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
                  IoT Control Panel
                </p>
                <p className="mt-2 text-sm text-white/70">
                  Simulate sensor readings, attach GPS coordinates, and mint the next block.
                </p>
              </div>

              <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr_1fr]">
                <div>
                  <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
                    Shipment Event
                  </p>
                  <input
                    type="text"
                    value={dataInput}
                    onChange={(event) => setDataInput(event.target.value)}
                    placeholder="e.g. Vaccine crate sealed at factory"
                    className="mt-3 w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-[color:var(--color-accent)]"
                  />
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
                      Temperature
                    </p>
                    <span className="text-sm font-semibold text-white/90">{temperature} C</span>
                  </div>
                  <input
                    type="range"
                    min={-30}
                    max={10}
                    step={1}
                    value={temperature}
                    onChange={(event) => setTemperature(Number(event.target.value))}
                    className="mt-4 w-full accent-[color:var(--color-accent)]"
                  />
                  <div className="mt-2 flex items-center justify-between text-[0.65rem] uppercase tracking-[0.3em] text-white/50">
                    <span>-30 C</span>
                    <span>+10 C</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
                      Humidity
                    </p>
                    <span className="text-sm font-semibold text-white/90">{humidity} %</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={humidity}
                    onChange={(event) => setHumidity(Number(event.target.value))}
                    className="mt-4 w-full accent-[color:var(--color-accent)]"
                  />
                  <div className="mt-2 flex items-center justify-between text-[0.65rem] uppercase tracking-[0.3em] text-white/50">
                    <span>0%</span>
                    <span>100%</span>
                  </div>
                </div>
              </div>

              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
                  GPS Coordinates
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    value={gps}
                    onChange={(event) => {
                      setGps(event.target.value);
                      setGpsLabel("Custom");
                    }}
                    className="min-w-[200px] flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-[color:var(--color-accent)]"
                  />
                  <button
                    type="button"
                    onClick={handleGenerateGps}
                    className="rounded-full border border-white/20 px-5 py-2 text-xs uppercase tracking-[0.3em] text-white/70 transition hover:border-[color:var(--color-accent-strong)] hover:text-white"
                  >
                    Generate GPS
                  </button>
                </div>
                <p className="mt-2 text-xs text-white/50">Source: {gpsLabel}</p>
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
                  onClick={handleResync}
                  className="rounded-full border border-white/20 px-6 py-2 text-xs uppercase tracking-[0.3em] text-white/70 hover:border-[color:var(--color-accent-strong)] hover:text-white"
                >
                  Resync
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

          <div className="flex flex-col gap-6">
            <SmartWallet balance={walletBalance} logs={walletLogs} />

            <div className="rounded-3xl border border-white/10 bg-[color:var(--color-surface)]/70 p-6">
              <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
                Smart Contract Rules
              </p>
              <p className="mt-2 text-sm text-white/70">
                Edit the JavaScript rule. Return &quot;APPROVE&quot; or &quot;REJECT: reason&quot;.
              </p>
              <textarea
                value={contractCode}
                onChange={(event) => setContractCode(event.target.value)}
                spellCheck={false}
                className="mt-4 min-h-[220px] w-full rounded-2xl border border-white/10 bg-black/50 px-4 py-3 font-mono text-xs text-[color:var(--color-accent)] outline-none focus:border-[color:var(--color-accent)]"
              />
              <p className="mt-3 text-[0.65rem] uppercase tracking-[0.2em] text-white/40">
                Data: temperature, humidity
              </p>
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
          </div>
        </section>

        <section className="mt-10 rounded-3xl border border-white/10 bg-[color:var(--color-surface)]/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
              Network Log
            </p>
            {networkLogs.length ? (
              <button
                type="button"
                onClick={() => setNetworkLogs([])}
                className="rounded-full border border-white/20 px-4 py-1 text-[0.65rem] uppercase tracking-[0.3em] text-white/60 hover:border-[color:var(--color-warm)] hover:text-[color:var(--color-warm)]"
              >
                Clear
              </button>
            ) : null}
          </div>
          <div className="mt-4 max-h-52 space-y-2 overflow-auto pr-2">
            {networkLogs.length === 0 ? (
              <p className="text-sm text-white/50">No network events yet.</p>
            ) : (
              networkLogs.map((entry) => {
                const icon = getNetworkIcon(entry.message);
                return (
                  <div
                    key={entry.id}
                    className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2"
                  >
                    <span className="flex w-5 items-center justify-center text-sm text-white/60">
                      {icon ?? ""}
                    </span>
                    <span className="w-24 shrink-0 text-[0.65rem] uppercase tracking-[0.2em] text-white/40">
                      {new Date(entry.ts).toLocaleTimeString()}
                    </span>
                    <span className={`text-xs ${toneColor(entry.tone)}`}>{entry.message}</span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {isJourneyOpen ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
            onClick={() => setIsJourneyOpen(false)}
          >
            <div
              className="w-full max-w-2xl rounded-3xl border border-white/10 bg-[color:var(--color-card)] p-6 shadow-[0_40px_120px_-60px_rgba(0,0,0,0.9)]"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.35em] text-[color:var(--color-muted)]">
                    Product Journey Map
                  </p>
                  <p className="mt-2 text-sm text-white/70">
                    A snapshot of every recorded GPS checkpoint.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsJourneyOpen(false)}
                  className="rounded-full border border-white/20 px-4 py-2 text-xs uppercase tracking-[0.3em] text-white/70 hover:border-[color:var(--color-accent)] hover:text-white"
                >
                  Close
                </button>
              </div>

              <div className="mt-6 max-h-[50vh] space-y-3 overflow-auto pr-2">
                {journeyStops.length === 0 ? (
                  <p className="text-sm text-white/60">No journey checkpoints yet.</p>
                ) : (
                  journeyStops.map((stop) => (
                    <div
                      key={stop.index}
                      className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3"
                    >
                      <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
                        Block {stop.index}
                      </p>
                      <p className="mt-2 text-sm text-white/90">{stop.gps}</p>
                      <p className="mt-1 text-xs text-white/60">
                        Temp {stop.temperature} C, Humidity {stop.humidity}% -{" "}
                        {stop.isValid ? "Contract OK" : "Contract Rejected"}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="fixed bottom-6 right-6 z-50 flex max-w-xs flex-col gap-3">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`rounded-xl border px-4 py-3 text-xs uppercase tracking-[0.3em] shadow-[0_20px_40px_-25px_rgba(0,0,0,0.8)] ${toastStyle(
              toast.tone
            )}`}
          >
            <span className="flex items-center gap-2">
              <span className="text-sm">{getToastIcon(toast.message, toast.tone)}</span>
              <span>{toast.message}</span>
            </span>
          </div>
        ))}
      </div>
    </main>
  );
}
