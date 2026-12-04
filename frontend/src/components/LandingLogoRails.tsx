import { featuredCompanies } from "../../shared/companySymbols.js";

// Decorative brands only; additional logos do not affect autocomplete ranking.
const additionalLogos = [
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
  ["SBIN", "state-bank"],
  ["ITC", "itc"],
  ["ICICIBANK", "icici-bank"],
  ["BHARTIARTL", "airtel"],
  ["HINDUNILVR", "unilever"],
  ["MARUTI", "maruti-suzuki-india"],
  ["M&M", "mahindra"],
  ["ASIANPAINT", "asian-paints"],
  ["ULTRACEMCO", "ultratech-cement"],
  ["BAJFINANCE", "bajaj-finance"],
  ["SUNPHARMA", "sun-pharmaceutical"],
  ["TITAN", "titan-company"],
  ["KOTAKBANK", "kotak-mahindra-ast"],
  ["DMART", "avenue-supermarts"],
  ["ETERNAL", "zomato"],
].map(([symbol, logo]) => ({
  symbol,
  logo_url: `https://s3-symbol-logo.tradingview.com/${logo}--big.svg`,
}));

const logos = [...featuredCompanies.filter(({ exchange }) => exchange !== "BSE"), ...additionalLogos];
const rails = [logos.filter((_, index) => index % 2 === 0), logos.filter((_, index) => index % 2 !== 0)];

export function LandingLogoRails() {
  return (
    <div className="landing-rails" aria-hidden="true">
      {rails.map((companies, index) => (
        <div key={index} className={`landing-rail landing-rail--${index === 0 ? "left" : "right"}`}>
          <div className="landing-rail-track">
            {[0, 1].map((copy) => (
              <div className="landing-rail-group" key={copy}>
                {companies.map(({ symbol, logo_url }) => (
                  <div key={symbol} className="landing-logo-tile">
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
