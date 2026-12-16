import { jsonResponse, loadDataText } from "@/lib/data";

export async function GET() {
  return jsonResponse(await loadDataText("coins.json"), 60);
}
