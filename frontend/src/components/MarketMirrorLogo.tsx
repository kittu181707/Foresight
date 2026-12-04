interface MarketMirrorLogoProps {
  active?: boolean;
  className?: string;
}

/** Two mirrored, rising strokes form the Market Mirror monogram. */
export function MarketMirrorLogo({ active = false, className = "h-8 w-8" }: MarketMirrorLogoProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className} ${active ? "motion-safe:animate-pulse" : ""}`}
    >
      <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="11.25" fill="#0A0A0A" stroke="#363636" strokeWidth="1.5" />
      <path d="M9.5 26V13l10.5 9 10.5-9v13" stroke="#FAFAFA" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m14 27 6 5 6-5M14 11l6 5 6-5" stroke="#8B8B93" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
