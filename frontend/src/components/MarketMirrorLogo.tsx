interface MarketMirrorLogoProps {
  active?: boolean;
  className?: string;
}

/** Custom geometric dual-prism brand mark symbolizing Main Street ↔ Wall Street reflection. */
export function MarketMirrorLogo({ active = false, className = "h-8 w-8" }: MarketMirrorLogoProps) {
  return (
    <div
      className={`group relative flex items-center justify-center rounded-xl border border-white/15 bg-gradient-to-br from-zinc-900 via-black to-zinc-950 shadow-inner transition duration-300 group-hover:border-white/35 ${className}`}
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-5 w-5 transition-transform duration-500 group-hover:scale-105"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="mmLeftPlane" x1="4" y1="6" x2="15" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#A1A1AA" />
          </linearGradient>
          <linearGradient id="mmRightPlane" x1="17" y1="6" x2="28" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#52525B" />
          </linearGradient>
        </defs>

        {/* Left blade (Main Street customer lens) */}
        <path
          d="M5.5 9.5L13.5 5.5V26.5L5.5 22.5V9.5Z"
          fill="url(#mmLeftPlane)"
          className="transition-transform duration-300 group-hover:-translate-x-[0.5px]"
        />

        {/* Center optical mirror axis */}
        <line
          x1="16"
          y1="4"
          x2="16"
          y2="28"
          stroke={active ? "#34D399" : "#FFFFFF"}
          strokeOpacity={active ? "0.9" : "0.45"}
          strokeWidth="1.25"
          strokeLinecap="round"
          className={active ? "animate-pulse" : ""}
        />

        {/* Right blade (Wall Street investor lens) */}
        <path
          d="M26.5 9.5L18.5 5.5V26.5L26.5 22.5V9.5Z"
          fill="url(#mmRightPlane)"
          fillOpacity="0.9"
          className="transition-transform duration-300 group-hover:translate-x-[0.5px]"
        />
      </svg>
    </div>
  );
}
