import type { Signal } from "./types";

export const SIGNAL_LABEL: Record<string, string> = {
  "2": "Strong Buy",
  "1": "Buy",
  "0": "Netral",
  "-1": "Sell",
  "-2": "Strong Sell",
  null: "Data kurang",
};

export const sigKey = (s: Signal) => String(s);

/** Turn a reason code from the robot into short Indonesian text. */
export function reasonText(code: string): string {
  const [k, v] = code.split(":");
  switch (k) {
    case "up":
      return "Tren naik (harga di atas EMA20 & EMA50)";
    case "down":
      return "Tren turun (harga di bawah EMA20 & EMA50)";
    case "rsi": {
      const r = Number(v);
      if (r < 30) return `RSI ${r}: oversold (sudah turun banyak)`;
      if (r < 40) return `RSI ${r}: mendekati oversold`;
      if (r > 70) return `RSI ${r}: overbought (sudah naik banyak)`;
      return `RSI ${r}: mendekati overbought`;
    }
    case "macd+":
      return "MACD positif & menguat";
    case "macd-":
      return "MACD negatif & melemah";
    case "volup":
      return `Volume ${v}x rata-rata, harga naik`;
    case "voldn":
      return `Volume ${v}x rata-rata, harga turun`;
    case "buys":
      return Number(v) >= 50 ? `${v}% transaksi 1 jam = beli` : `${100 - Number(v)}% transaksi 1 jam = jual`;
    case "mom+":
      return "Harga naik 1 jam & 6 jam";
    case "mom-":
      return "Harga turun 1 jam & 6 jam";
    case "turn":
      return `Volume 24j = ${v}x likuiditas (ramai)`;
    case "wal+":
    case "wal-": {
      const [b, j, min] = v.split("/");
      return `${b} dompet besar beli, ${j} jual (${min && min !== "60" ? `${min} menit` : "1 jam"})`;
    }
    case "usd+":
      return `${v}% uang dompet besar = beli`;
    case "usd-":
      return `${v}% uang dompet besar = jual`;
    case "smart+":
    case "smart-": {
      const [b, j] = v.split("/");
      return `Smart wallet: ${b} beli, ${j} jual`;
    }
    case "kol+":
    case "kol-": {
      const [b, j] = v.split("/");
      return `KOL: ${b} beli, ${j} jual`;
    }
    case "uniq+":
    case "uniq-": {
      const [b, j] = v.split("/");
      return `${b} pembeli unik, ${j} penjual unik (1 jam)`;
    }
    case "stable":
      return "Stablecoin (harga dipatok ~$1), tidak ada sinyal";
    case "data":
      return "Data transaksi terlalu sedikit untuk dianalisa";
    default:
      return code;
  }
}

export const RISK_TEXT: Record<string, string> = {
  liq: "Likuiditas < $10rb",
  new: "Token baru (< 24 jam)",
  dump: "Turun > 50% dalam 24 jam",
};

export const CHAIN_LABEL: Record<string, string> = {
  solana: "Solana",
  eth: "Ethereum",
  bsc: "BSC",
  base: "Base",
  arbitrum: "Arbitrum",
  polygon_pos: "Polygon",
  avax: "Avalanche",
  optimism: "Optimism",
  ton: "TON",
  "sui-network": "Sui",
  tron: "Tron",
};
