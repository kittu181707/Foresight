import { useId } from "react";

const mirrorHalf = "M1 1h24l40 59L105 1h13v33L71 88H59L25 40v77H1Z";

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
        <linearGradient id={`${id}-silver`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#7b8187" />
          <stop offset="0.42" stopColor="#f1f3f1" />
          <stop offset="0.66" stopColor="#b6bdc3" />
          <stop offset="1" stopColor="#737980" />
        </linearGradient>
        <pattern id={`${id}-stripes`} width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(42)">
          <rect width="13" height="13" fill="#111315" />
          <rect width="6.5" height="13" fill={`url(#${id}-silver)`} />
        </pattern>
      </defs>
      <g fill={`url(#${id}-silver)`} stroke="#e3e6e8" strokeWidth="1" strokeLinejoin="round">
        <path d={mirrorHalf} />
        <path d={mirrorHalf} transform="translate(236 0) scale(-1 1)" />
      </g>
      <rect x="105" y="1" width="26" height="116" fill={`url(#${id}-stripes)`} stroke="#949ba1" />
    </svg>
  );
}
