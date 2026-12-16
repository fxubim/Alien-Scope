import { jsonResponse, loadDataText } from "@/lib/data";

export async function GET() {
  return jsonResponse(await loadDataText("dex.json"), 60);
}
