import { jsonResponse, loadDataText } from "@/lib/data";

/** Tiny file: when the robot last finished. The page polls this instead of the big files. */
export async function GET() {
  return jsonResponse(await loadDataText("meta.json"), 30);
}
