const FIELD_LABELS: Record<string, string> = {
  return_7d_pct: "7-day return",
  return_30d_pct: "30-day return",
  return_90d_pct: "90-day return",
  return_1y_pct: "1-year return",
  current_price: "share price",
  market_cap: "market capitalization",
  pe_ratio: "price-to-earnings ratio",
  forward_pe: "forward price-to-earnings ratio",
  price_to_sales: "price-to-sales ratio",
  gross_margin: "gross margin",
  operating_margin: "operating margin",
  revenue_growth: "revenue growth",
  history_days: "days of price history",
  estimated_customer_churn_pct: "estimated customer churn",
};

export function plainReportText(text: string) {
  return text.replace(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/gi, (field) =>
    FIELD_LABELS[field.toLowerCase()] ?? field.replace(/_/g, " "),
  );
}
