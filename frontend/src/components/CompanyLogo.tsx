import { useEffect, useState } from "react";
import { listingTicker } from "../../shared/companySymbols.js";
import { searchSymbols } from "../api/client";

const resolvedLogoCache = new Map<string, string>();

interface CompanyLogoProps {
  companyName: string;
  ticker?: string | null;
  logoUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
}

const SIZE_CLASSES: Record<NonNullable<CompanyLogoProps["size"]>, string> = {
  xs: "h-4 w-4 rounded-full text-[8px]",
  sm: "h-7 w-7 rounded-lg text-[10px]",
  md: "h-9 w-9 rounded-xl text-xs",
  lg: "h-12 w-12 rounded-2xl text-sm",
  xl: "h-12 w-12 rounded-full text-sm sm:h-16 sm:w-16 sm:text-lg",
};

export function CompanyLogo({ companyName, ticker, logoUrl, size = "sm" }: CompanyLogoProps) {
  const cleanTicker = (ticker || "").trim().toUpperCase();
  const [resolvedUrl, setResolvedUrl] = useState<string>(() => {
    if (logoUrl) return logoUrl;
    if (cleanTicker && resolvedLogoCache.has(cleanTicker)) {
      return resolvedLogoCache.get(cleanTicker) || "";
    }
    return "";
  });
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    if (logoUrl) {
      setResolvedUrl(logoUrl);
      if (cleanTicker) resolvedLogoCache.set(cleanTicker, logoUrl);
      return;
    }
    if (!cleanTicker) {
      setResolvedUrl("");
      return;
    }
    const cached = resolvedLogoCache.get(cleanTicker);
    if (cached !== undefined) {
      setResolvedUrl(cached);
      return;
    }

    let cancelled = false;
    searchSymbols(cleanTicker).then((matches) => {
      if (cancelled) return;
      const exact = matches.find((m) => listingTicker(m).toUpperCase() === cleanTicker && m.logo_url);
      const url = exact?.logo_url || "";
      resolvedLogoCache.set(cleanTicker, url);
      setResolvedUrl(url);
    });

    return () => {
      cancelled = true;
    };
  }, [logoUrl, cleanTicker]);

  const initials = (cleanTicker || companyName || "CO")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 2)
    .toUpperCase();

  const frameClass = `inline-flex shrink-0 items-center justify-center overflow-hidden border border-white/15 bg-zinc-900 font-semibold text-zinc-200 ${SIZE_CLASSES[size]}`;

  if (resolvedUrl && !imgFailed) {
    return (
      <span className={frameClass}>
        <img
          src={resolvedUrl}
          alt={companyName ? `${companyName} logo` : cleanTicker}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain bg-black p-[2px]"
        />
      </span>
    );
  }

  return (
    <span aria-hidden="true" className={frameClass}>
      {initials || "CO"}
    </span>
  );
}
