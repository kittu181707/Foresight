import { useEffect, useState } from "react";
import { listingTicker } from "../../shared/companySymbols.js";
import { searchSymbols } from "../api/client";

const resolvedLogoCache = new Map<string, string>();

interface CompanyLogoProps {
  companyName: string;
  ticker?: string | null;
  logoUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
}

const SIZE_CLASSES: Record<NonNullable<CompanyLogoProps["size"]>, string> = {
  xs: "size-4 text-[8px]",
  sm: "size-7 text-[10px]",
  md: "size-9 text-xs",
  lg: "size-12 text-sm",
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

  if (resolvedUrl && !imgFailed) {
    return (
      <img
        src={resolvedUrl}
        alt={companyName ? `${companyName} logo` : cleanTicker}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={`company-logo-image block shrink-0 object-contain ${SIZE_CLASSES[size]}`}
      />
    );
  }

  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-md bg-zinc-900 font-semibold text-zinc-200 ${SIZE_CLASSES[size]}`}>
      {initials || "CO"}
    </span>
  );
}
