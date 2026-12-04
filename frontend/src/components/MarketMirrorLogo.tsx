import { useId } from "react";

const monogram = "M1 1H25L65 60L105 1H131L171 60L211 1H235V117H211V41L177 88H165L131 41V117H105V41L71 88H59L25 41V117H1Z";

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
      <path d={monogram} fill={`url(#${id}-silver)`} stroke="#d9dde0" strokeOpacity="0.65" strokeLinejoin="round" />
    </svg>
  );
}
