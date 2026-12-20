import { ImageResponse } from "next/og";

export const alt = "Alien Scope: crypto screener live dengan sinyal Buy/Sell";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const chip = (label: string, bg: string, fg: string) => (
  <div style={{ display: "flex", padding: "10px 22px", borderRadius: 12, background: bg, color: fg, fontSize: 30, fontWeight: 700 }}>{label}</div>
);

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "radial-gradient(circle at 80% 10%, #1a2e05 0%, #07080b 55%)", color: "#f4f4f5" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 40, color: "#a3e635", fontWeight: 700 }}>👽 Alien Scope</div>
        <div style={{ display: "flex", fontSize: 76, fontWeight: 800, marginTop: 20, lineHeight: 1.05 }}>Crypto Screener Live</div>
        <div style={{ display: "flex", fontSize: 34, color: "#a1a1aa", marginTop: 20 }}>13.000+ koin · 6 bursa · DEX 11 chain · update tiap 15 menit</div>
        <div style={{ display: "flex", gap: 16, marginTop: 44 }}>
          {chip("Strong Buy", "#10b981", "#000")}
          {chip("Buy", "#064e3b", "#6ee7b7")}
          {chip("Netral", "#27272a", "#d4d4d8")}
          {chip("Sell", "#4c0519", "#fda4af")}
          {chip("Strong Sell", "#f43f5e", "#000")}
        </div>
      </div>
    ),
    size,
  );
}
