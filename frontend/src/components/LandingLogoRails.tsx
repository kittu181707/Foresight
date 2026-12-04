import { featuredCompanies } from "../../shared/companySymbols.js";

const rails = [
  featuredCompanies.filter((_, index) => index % 2 === 0),
  featuredCompanies.filter((_, index) => index % 2 !== 0),
];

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
