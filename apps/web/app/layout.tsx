import "@fontsource-variable/inter/index.css";
import "./style.css";
import "./intelligence.css";
import "./dashboard.css";
import "./launch.css";
import "./product.css";
import "./signal.css";
import "./suite.css";

export const metadata = {
  title: "Foresight · Market decisions",
  description:
    "Build a company profile, simulate the market and check the prediction before you launch.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
