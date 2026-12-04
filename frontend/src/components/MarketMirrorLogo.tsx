interface MarketMirrorLogoProps {
  active?: boolean;
  className?: string;
}

/** Crisp geometric Horizon "M" mark reflecting across an optical centerline. */
export function MarketMirrorLogo({ active = false, className = "h-8 w-8" }: MarketMirrorLogoProps) {
  return (
    <div
      className={`group relative flex items-center justify-center overflow-hidden rounded-[10px] border border-white/15 bg-gradient-to-b from-zinc-900 to-black shadow-[0_2px_12px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)] transition duration-300 group-hover:border-white/35 ${className}`}
    >
      <svg
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-5 w-5"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="mmTopArc" x1="4" y1="6" x2="24" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#D4D4D8" />
          </linearGradient>
          <linearGradient id="mmMirrorArc" x1="4" y1="14" x2="24" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.2" />
          </linearGradient>
        </defs>

        {/* Upper precision M-wave (market price action) */}
        <path
          d="M5 13.2L9.2 7.5L14 12L18.8 7.5L23 13.2"
          stroke="url(#mmTopArc)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Hairline optical horizon */}
        <line
          x1="3.5"
          y1="14"
          x2="24.5"
          y2="14"
          stroke={active ? "#34D399" : "#FFFFFF"}
          strokeOpacity={active ? "0.85" : "0.28"}
          strokeWidth="1"
          strokeLinecap="round"
          className={active ? "animate-pulse" : ""}
        />

        {/* Symmetrical reflection below horizon */}
        <path
          d="M5 14.8L9.2 20.5L14 16L18.8 20.5L23 14.8"
          stroke="url(#mmMirrorArc)"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
