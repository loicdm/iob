"use client";

interface SmartWalletProps {
  balance: number;
  logs: Array<{
    message: string;
    tone: "release" | "withhold";
  }>;
}

export default function SmartWallet({ balance, logs }: SmartWalletProps) {
  return (
    <div className="rounded-3xl border border-white/10 bg-[color:var(--color-surface)]/70 p-6">
      <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
        Smart Wallet
      </p>
      <div className="mt-4 flex items-baseline gap-3">
        <p className="text-3xl font-semibold text-white">{balance}</p>
        <span className="text-xs uppercase tracking-[0.3em] text-white/60">Tokens</span>
      </div>

      <div className="mt-6">
        <p className="text-xs uppercase tracking-[0.3em] text-[color:var(--color-muted)]">
          Settlement Log
        </p>
        <div className="mt-3 flex max-h-48 flex-col gap-3 overflow-auto pr-2">
          {logs.length === 0 ? (
            <p className="text-sm text-white/50">Awaiting smart contract events.</p>
          ) : (
            logs.map((entry, index) => (
              <div
                key={`${entry.message}-${index}`}
                className={`rounded-xl border px-3 py-2 text-sm ${
                  entry.tone === "release"
                    ? "border-[color:var(--color-accent)]/40 text-[color:var(--color-accent)]"
                    : "border-[color:var(--color-warm)]/50 text-[color:var(--color-warm)]"
                }`}
              >
                {entry.message}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
