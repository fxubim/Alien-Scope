// Server kecil tanpa pustaka tambahan: node serve.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 4321;
const type = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".txt": "text/plain; charset=utf-8" };

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = normalize(join(root, path === "/" ? "index.html" : path));
    if (!file.startsWith(root + sep) || !type[extname(file)]) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { "content-type": type[extname(file)], "cache-control": "no-cache", "x-content-type-options": "nosniff" }).end(body);
  } catch {
    res.writeHead(404).end("Tidak ditemukan");
  }
}).listen(port, "127.0.0.1", () => console.log(`Alien Call terbuka di http://localhost:${port}`));
