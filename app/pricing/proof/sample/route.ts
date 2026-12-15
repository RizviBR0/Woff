import { readFile } from "node:fs/promises";
import path from "node:path";
export const dynamic = "force-static";

export async function GET() {
  const [demo, viewer, css] = await Promise.all(
    [
      "docs/woff-proof-demo.html",
      "public/proof/runtime/sample.mjs",
      "app/pricing/proof/shirt/view.css",
    ].map((file) => readFile(path.join(process.cwd(), file), "utf8")),
  );
  const page = demo.replace(
    "<!-- hosted-shirt-view -->",
    () => `<style>${css}</style><script>${viewer}</script>`,
  );
  return new Response(page, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  });
}
