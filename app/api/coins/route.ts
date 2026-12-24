import { lightCoins } from "@/lib/coins";
import { jsonResponse, loadDataText } from "@/lib/data";

/** Coins shown by default. `?full=1` = every coin, also the ones with too little data for a signal. */
export async function GET(req: Request) {
  const text = await loadDataText("coins.json");
  const full = new URL(req.url).searchParams.has("full");
  return jsonResponse(text && !full ? lightCoins(text) : text, 60);
}
