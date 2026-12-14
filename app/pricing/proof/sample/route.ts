import { readFile } from "node:fs/promises";
import path from "node:path";
export async function GET() {
  const demo = await readFile(
    path.join(process.cwd(), "docs/woff-proof-demo.html"),
    "utf8",
  );
  return new Response(demo, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  });
}
