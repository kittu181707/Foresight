import "@fontsource-variable/inter/index.css";
import "./style.css";
import "./intelligence.css";
export const metadata = {
  title: "Foresight · Market decisions",
  description:
    "Compare offers, simulate customer choices and check predictions against real outcomes.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
