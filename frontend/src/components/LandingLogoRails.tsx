import { featuredCompanies } from "../../shared/companySymbols.js";

// Decorative brands only; additional logos do not affect autocomplete ranking.
const additionalUSLogos = [
  ["AVGO", "broadcom"],
  ["ORCL", "oracle"],
  ["V", "visa"],
  ["MA", "mastercard"],
  ["KO", "coca-cola"],
  ["PEP", "pepsico"],
  ["MCD", "mcdonalds"],
  ["WMT", "walmart"],
  ["COST", "costco-wholesale"],
  ["SBUX", "starbucks"],
  ["NKE", "nike"],
  ["IBM", "international-bus-mach"],
  ["AXP", "american-express"],
  ["AMGN", "amgen"],
  ["PLTR", "palantir"],
  ["GE", "ge-aerospace"],
  ["CAT", "caterpillar"],
  ["ABBV", "abbvie"],
  ["XOM", "exxon"],
  ["CVX", "chevron"],
  ["BAC", "bank-of-america"],
  ["CRWD", "crowdstrike"],
  ["PFE", "pfizer"],
  ["PG", "procter-and-gamble"],
].map(([symbol, logo]) => ({ symbol, logo_url: `https://s3-symbol-logo.tradingview.com/${logo}--big.svg` }));

// Largest Indian listed companies by market capitalization, 20 November 2026 (ATC/S&P Global).
const indiaLogos = [
  ["RELIANCE", "reliance-industrial-infrastructure"],
  ["BHARTIARTL", "airtel"],
  ["HDFCBANK", "hdfc-bank"],
  ["JPL", "jio-platforms"],
  ["ICICIBANK", "icici-bank"],
  ["SBIN", "state-bank"],
  ["TCS", "tata"],
  ["BAJFINANCE", "bajaj-finance"],
  ["LT", "larsen-and-toubro"],
  ["NSE", "nse"],
].map(([symbol, logo]) => ({
  symbol,
  logo_url: symbol === "NSE" ? "https://www.nseindia.com/assets/images/NSE_Logo.svg" : `https://s3-symbol-logo.tradingview.com/${logo}--big.svg`,
  market: "IN",
}));

const usLogos = [...featuredCompanies.filter(({ exchange }) => exchange === "NASDAQ" || exchange === "NYSE"), ...additionalUSLogos];
const logos = usLogos.flatMap(({ symbol, logo_url }, index) => {
  const logo = { symbol, logo_url, market: "US" };
  return index % 4 === 3 ? [logo, indiaLogos[Math.floor(index / 4)]] : [logo];
});
const rails = [logos.filter((_, index) => index % 2 === 0), logos.filter((_, index) => index % 2 !== 0)];

export function LandingLogoRails() {
  return (
    <div className="landing-rails" aria-hidden="true">
      {rails.map((companies, index) => (
        <div key={index} className={`landing-rail landing-rail--${index === 0 ? "left" : "right"}`}>
          <div className="landing-rail-track">
            {[0, 1].map((copy) => (
              <div className="landing-rail-group" key={copy}>
                {companies.map(({ symbol, logo_url, market }) => (
                  <div key={symbol} data-market={market} className="landing-logo-tile">
                    <img
                      src={logo_url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={(event) => { event.currentTarget.hidden = true; }}
                    />
                    <span>{symbol}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
