import type { HTMLAttributes } from "react";

interface ArrowLinkProps extends HTMLAttributes<HTMLDivElement> {
  isBroken: boolean;
}

export default function ArrowLink({ isBroken, className = "" }: ArrowLinkProps) {
  return (
    <div className={`flex items-center ${className}`}>
      <svg
        width="64"
        height="24"
        viewBox="0 0 64 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={isBroken ? "text-[color:var(--color-alert)]" : "text-[color:var(--color-accent)]"}
      >
        <path
          d="M2 12H54"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={isBroken ? "4 4" : "0"}
        />
        <path
          d="M46 4L54 12L46 20"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {isBroken ? (
          <line
            x1="28"
            y1="4"
            x2="36"
            y2="20"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        ) : null}
      </svg>
    </div>
  );
}
