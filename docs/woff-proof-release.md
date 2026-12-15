# Woff Proof release notes

## 3D shirt editor

The designer at `/pricing/proof` starts with a plain white shirt. Drag the fabric to rotate, use the wheel or pinch to zoom and select either side to upload a print. Drag the print to move it. When the preview has keyboard focus, use the arrow keys to turn, Shift and the arrows to move the artwork, plus or minus to zoom and Home to reset the view.

The editor accepts JPG, PNG, WebP, GIF and AVIF files up to 10 MiB. It takes a still preview and preserves transparency. Images stay in the browser until the shop sends a proof. Background removal uses a local color pass or the [U²-Net small model](https://github.com/xuebinqin/U-2-Net) in a worker. The [ONNX weights](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx) have MD5 `8e83ca70e441ab06c318d82300c84806`. The first photo cutout downloads the model and the WASM runtime from Woff. No customer image is sent to a model provider. Restore is available in the current edit session. Only the chosen result is saved.

Supabase recorded [the shirt artwork migration](../supabase/migrations/20261214172000_proof_shirt_art.sql) as `20261215030111_proof_shirt_art` in production. Do not replay it there. On a fresh database, apply it after the original Proof migration and before enabling the editor. It accepts both legacy flat JPEG previews and the new shirt color and print positions with embedded image data. It leaves existing orders unchanged. Previous revisions retain roster data only. An older app build cannot render new 3D orders.

The Next build copies ONNX Runtime Web assets from the locked npm package and bundles the same 3D viewer for the self-contained sample. The generated files live in `public/proof/runtime`. The model and licenses are under `public/proof`. Running the source HTML directly still provides the offline SVG fallback.

## Production release on 14 December 2026

[Woff Proof](https://woff-three.vercel.app/pricing/proof) went live in [Vercel deployment 9aUuDg2g5UecVMDgy6PYvhCR38K3](https://vercel.com/sabbir-hossain-rizvis-projects/woff/9aUuDg2g5UecVMDgy6PYvhCR38K3) as a direct workspace deployment based on `8f0627a` plus the Proof changes. The preceding deployment was `dpl_79ygSqmPg2L4fcsJJc47btiVmmnh`. The configured domain is `woff-three.vercel.app`. The old `woff.space` address returned NXDOMAIN.

Supabase recorded local `20261214163000_proof_orders.sql` as hosted `20261214164146_proof_orders`. This is the same migration. Do not replay it on this project. Both tables have RLS, the private functions are accessible to the application role, and the expiry job completed successfully. No new security advisor findings appeared. Billing remained in Test mode.

The live homepage, pricing, checkout, order page, sample and sign-in page returned HTTP 200. Chromium checks passed for roster validation, the interactive sample, account-free review of a disposable order, persistent approval and denial after revocation. A database export check preserved 07. The disposable order, usage record and identity were removed and verified absent. No payment or email was sent.

## Product

- The [order approval page](../app/pricing/proof/page.tsx) lives at `/pricing/proof`. Existing sharing rooms, four-digit joins and the old handoff guide keep their URLs. The public sample serves the [standalone demo](woff-proof-demo.html) at `/pricing/proof/sample`.
- Anyone can check 2–50 roster lines in the browser. A verified sender creates a link. Three first sends are free per account. Pro receives 20 new sends per subscription period. This uses the existing $8 monthly variant without changing the billing provider trial configuration. A Pro usage period follows the UTC date of the entitlement’s paid-through value, separate for Test and Live. Changing that date changes the usage bucket. Trial usage is independent of paid usage.
- The shop sends the review link through its own messaging app. Anyone with that link can view the order and the first decision wins. A self-reported name is not identity verification. Changing the order revokes the old link and clears approval immediately. Share the new link after every revision. A review does not issue a payment or place a merchandise order.
- The shop keeps its original production files. Reviewers see compressed proofs. The lineup illustrates spelling and digits separately. The print sheet includes both sides of a 3D order and its shirt color. Export the PDF through the browser print dialog. Excel includes a live status link and the PDF includes a status QR. Verify the status before production because downloaded files cannot be recalled.
- Ten active slots are shared between orders and active Pro rooms. The app counts each current order payload against owner storage, including the base64 preview. PostgreSQL stores these previews separately from Supabase Storage, so monitor database disk, backups, traffic and connection usage as well as file storage. Payloads are limited to 760,000 bytes each. The previous roster is kept for comparison. Order content expires 30 days from the initial send even after revisions, with cleanup scheduled every minute. Closing deletes the content immediately. Account-level usage counts survive closure and expiry.
- Existing orders can be revised and exported after downgrade until expiry. A replacement must fit available capacity or stay within the previous payload size. New Pro-only reuse actions copy sizes and artwork, leaving names blank. Revisions keep a fixed order ID, title and deadline. Do not put customer access links in telemetry.

## Rollout

Apply [the migration](../supabase/migrations/20261214163000_proof_orders.sql) after the existing Better Auth, entitlement, quota and room migrations, before releasing the new app. It installs two private tables, the expiry job, a slot trigger and restricted functions. It updates room upload accounting and the sender usage summary. No public API key or guest role can query the tables. The existing `WOFF_AUTH_DATABASE_URL` connection needs the `woff_auth_app` role. No new environment variable or third-party messaging integration is needed.

Check the deployed demo route can read the included HTML. Confirm that the expiry job is active, verify the owner, captain and staff flows with disposable data, and confirm production capacity before opening the paid pilot. [Checkout setup](pro-checkout-setup.md) and merchant, portal and hosting checks still apply. Do not treat a local entitlement fixture as a purchase.

If a rollback is needed, restore the previous application first. Keep the database migration and cleanup job in place to preserve usage limits and retention. A previous app cannot display outstanding orders. Arrange exports before withdrawing access.

## Repeat the checks locally

Run `npm run test:unit`, `npm run lint`, `node node_modules/typescript/bin/tsc --noEmit --incremental false` and `npm run build`. With [the loopback PostgreSQL fixture](../supabase/tests/README.md) running, `npm run test:db` includes the proof suite. It recreates the disposable database `woff_proof_test` at 127.0.0.1 port 55439.

For the optional browser suite, use an isolated source copy without production environment files. Build and start that copy with the same settings below and a disposable Better Auth secret of at least 32 random characters. Keep the database fixture running. Use the existing Playwright installation. Set `PROOF_CHROMIUM` if the locally installed Chromium executable is outside Playwright’s normal path.

```text
WOFF_AUTH_DATABASE_URL=postgresql://postgres@127.0.0.1:55439/woff_proof_test
BETTER_AUTH_URL=http://127.0.0.1:3469
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3469
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3499
NEXT_PUBLIC_SUPABASE_ANON_KEY=fixture
WOFF_ACCOUNTS_ENABLED=true
WOFF_BILLING_ENABLED=false
WOFF_PERFORMANCE_FIXTURE=woff-proof-test
```

Use `npm run start -- -H 127.0.0.1 -p 3469`. From the repository with an ignored `internal` directory, run `node scripts/proof-browser.mjs`. It verifies the loopback fixture marker, promotes a disposable guest only in the test database, and exercises the real server actions with independent shop, captain and staff sessions. It writes screenshots, an XLSX and a PDF under `internal`. It does not send sign-in emails or test live billing.
