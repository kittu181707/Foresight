interface MarketMirrorLogoProps {
  active?: boolean;
  animateCandles?: boolean;
  className?: string;
}

const mirrorHalf = "M0 0h22l35 59L92 0h17l9 13-55 77H51L22 41v77H0Z M92 41l26 64-9 13H92Z";

export function MarketMirrorLogo({ active = false, animateCandles = false, className = "h-8 w-8" }: MarketMirrorLogoProps) {
  return (
    <svg
      viewBox="0 0 236 118"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className} ${active ? "motion-safe:animate-pulse" : ""}`}
    >
      <path d={mirrorHalf} fill="#b91e46" />
      <path d={mirrorHalf} fill="#3064b5" transform="translate(236 0) scale(-1 1)" />
      <g fill="#4b86d9" className={animateCandles ? "market-candle market-candle--blue" : undefined}>
        <rect x="109" y="41" width="2" height="41" rx="1" />
        <rect x="105" y="49" width="10" height="25" rx="1" />
      </g>
      <g fill="#df3b5e" className={animateCandles ? "market-candle" : undefined}>
        <rect x="126" y="38" width="2" height="41" rx="1" />
        <rect x="122" y="46" width="10" height="25" rx="1" />
      </g>
    </svg>
  );
}
