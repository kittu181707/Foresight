import { useId } from "react";

const monogramHalf = "M1 1H24L54 54L84 1H114V23H103V95H114V117H84V47L54 101L24 47V117H1Z";

export function MarketMirrorLogo({ className = "h-8 w-8" }: { className?: string }) {
  const id = useId();
  return (
    <svg
      viewBox="0 0 236 118"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={`${id}-silver`} x1="0" y1="0" x2="0.16" y2="1">
          <stop stopColor="#90969b" />
          <stop offset="0.38" stopColor="#e3e7e9" />
          <stop offset="0.58" stopColor="#f0f2f3" />
          <stop offset="1" stopColor="#8a929a" />
        </linearGradient>
      </defs>
      <g className="market-mirror-candle" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5">
        <path d="M118 7V28M118 90V111" />
        <rect x="108" y="27" width="20" height="64" rx="1.5" fill="currentColor" />
      </g>
      <g fill={`url(#${id}-silver)`} stroke="#d9dde0" strokeOpacity="0.65" strokeLinejoin="round">
        <path d={monogramHalf} />
        <path d={monogramHalf} transform="translate(236 0) scale(-1 1)" />
      </g>
    </svg>
  );
}
