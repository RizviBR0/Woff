# Woff performance update · 13 December 2026

The measurements below describe the local release candidate. Supabase recorded the migration as `20261213134521_performance_paths` and the Vercel production flag was enabled before the release build. [The plan and production audit](performance-plan-2026-12-13.md) describe the starting point.

## Results

| Next.js First Load JS | Audited build | Local production build | Initial budget |
| --- | ---: | ---: | ---: |
| Home | 159 kB | 160 kB | 155 kB |
| New room launcher | 119 kB | 120 kB | 120 kB |
| Room | 331 kB | 283 kB | 300 kB |
| Note | 394 kB | 390 kB | 370 kB |
| Invitation route | 493 kB | 104 kB | Check both complete views |
| Dashboard | 183 kB | 184 kB | 185 kB |

The invitation number covers the common route. The selected room or editor loads separately. Measure the complete request waterfall through the first usable control before claiming a speedup. The room meets its initial JS budget. The homepage and editor remain 5 kB and 20 kB over budget respectively.

**Homepage lab check.** Three fresh Edge contexts per profile against a local production server. Mobile used a 390 × 844 viewport, 150 ms latency, 1 Mbps each way and 4× CPU slowdown. Desktop used a 1366 × 900 viewport. Other local tests were running. Each run loaded 100,156 bytes of fonts, made one session check, and decoded an 8,798-byte optimized example. The [earlier hosted audit](performance-audit-2026-12-13.json) observed 174,820 bytes of font transfer and a 133,742-byte original example transfer. The new sample size counts encoded body bytes. Downloads still use the originals.

| Lab profile | LCP samples in ms | Median | Maximum observed CLS |
| --- | --- | ---: | ---: |
| Desktop | 2168, 332, 356 | 356 ms | 0.0017 |
| Mobile | 2920, 2788, 2612 | 2788 ms | 0.0021 |

The mobile median still exceeds 2.5 seconds. These small local samples cannot establish field p75, p95 or production gains. No room latency, video playback or transfer throughput improvement has been quantified.

## Changes included in the app

- The landing page retains the plane, pencil, trail, scroll effects and reduced-motion preference. Layout measurements share an animation frame during resizing. Arabic font files remain available on demand. Public examples use responsive previews.
- Creating a room starts loading its code during the server action. File selection also warms the resumable uploader. Session bootstrap reuses the prior missing-session check within that request. Sharing controls, unread animation and Markdown conversion tools load on demand. Room and note invitations use separate client bundles.
- Subscription and replication readiness share one catch-up when both arrive promptly. A delayed replication signal triggers a final read after the fallback. Room sharing reuses pending invitation requests. Sidebar search reuses normalized names, sorting and date labels.
- Uploads overlap browser token acquisition, reservations and optional metadata. Two metadata workers have a single 150 ms grace period after transfer. A slow decoder can leave a preview without dimensions or a poster. File order, resumable transfer, one publication and retained uploads on retry remain intact. Progress updates reach the affected card and composer. The sender's local preview stays available until the remote image loads, fails or reaches its 30-second limit.
- Playback takes priority over adjacent poster captures. During drawing the canvas reuses the committed background for the active stroke up to six million pixels. Larger canvases replay the scene to bound memory. The PNG export retains its resolution.
- Notes warm on intent and reuse serialized content across draft and save timers. Inline images use File objects directly. Known oversized Markdown imports fail before download. Portable HTML and print exports fetch two images concurrently under one 64 MiB cap.
- Browser User Timing entries beginning with `woff:` cover room creation and synchronization, messages, note creation and saves, upload stages and drawing export. Successful private file responses expose session, asset, metadata and delivery preparation in `Server-Timing`. Delivery timing ends at response preparation, before body transfer. No new telemetry service is required.

## First production check

Vercel served `fe8123e` in Singapore with the new database calls enabled. The deployed build estimated 282 kB for a room and 104 kB for the common invitation route. Three fresh browser contexts per profile and version used the same live hostname and network settings as the lab check.

| Live homepage | Before | First release |
| --- | ---: | ---: |
| Throttled mobile median LCP | 3,260 ms | 2,768 ms |
| Throttled mobile median transfer | 551,228 bytes | 351,547 bytes |
| Desktop median LCP | 468 ms | 1,172 ms |
| Desktop median transfer | 596,019 bytes | 387,393 bytes |

Desktop paint was variable, with 2,404, 1,172 and 404 ms on the new build. These are short lab runs and do not establish a field trend.

Two independent sessions exposed a race. Presence connected before the database subscription had a user token. A write reached the database but the receiving tab missed it until reload. The follow-up change defers the browser client until use and prepares authenticated Realtime before subscribing. The fixture delays the signing response to check the first join. Live acceptance requires delivery without reloading either session.

## Database rollout

1. Keep `NEXT_PUBLIC_WOFF_FAST_RPC=false` on environments where the migration is absent. Review deployed definitions against the [additive migration](../supabase/migrations/20261213134521_performance_paths.sql). Some historical migration timestamps differ from the repository. Reconcile those before applying the new file to an isolated preview.
2. Apply the migration to the preview database first. Set `NEXT_PUBLIC_WOFF_FAST_RPC=true` for that preview build and rebuild. The flag changes both browser and server code. It opts into membership snapshots by room ID, combined invitation reads, note sharing metadata, atomic handoff creation, account/dashboard reads and message writes. New message retries reuse their operation UUID. Same-text sends use distinct IDs.
3. Verify the preview with two independent sessions, expired and revoked links, read-only rooms, privacy changes, lost acknowledgements and interrupted transfers. The migration keeps existing calls available. To roll back, rebuild with the flag disabled or restore the preceding deployment. Avoid replaying a failed write through the older path.
4. Keep Vercel and Supabase in Singapore. Compare the same devices, data and network profiles before promoting a preview. Use the [release checks](performance-plan-2026-12-13.md#5-infrastructure-and-release-checks) for sample sizes, rollback criteria and follow-up.

## Verification and remaining work

Lint, TypeScript, all 118 unit tests, 86 disposable PostgreSQL checks and the production build passed. The local browser fixture passed 18 checks with the new calls enabled. It also passed 17 checks on the default path before the drawing assertion was added. The browser checks include a simulated one-request TUS upload with real reservation and publication, delayed preview delivery, exact canvas pixel comparisons using a consistent software renderer, undo/redo, PNG download, identical messages, sharing, recovery, note conflicts, expiry and dashboard flows.

- Run `npm run build`, then `npm run start`. In another terminal run `npm run test:home`. This read-only check defaults to loopback port 3000 and installed Microsoft Edge. Set `PERFORMANCE_RUNS` for repetitions and `PERFORMANCE_URL` for another loopback origin.
- Follow the [database and browser fixture instructions](../supabase/tests/README.md) for disposable tests. Set the fast RPC flag in the launcher terminal before starting it to exercise the new schema. The fixture uses local PostgreSQL and a limited transport. Real Storage, signed links, network interruptions, Postgres event delivery, hosted authentication and payment providers need separate integration tests.
- The write-capable `scripts/performance-browser.mjs` and `scripts/performance-smoke.mjs` need a separate disposable local Supabase stack with Storage. Use an isolated app build with loopback `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL` and `WOFF_AUTH_DATABASE_URL`. Set `WOFF_PERFORMANCE_FIXTURE` to a unique non-secret lowercase identifier of 8–64 letters, digits or hyphens. Supply the same identifier, explicit `PERFORMANCE_URL`, local Supabase URL and local service role key to the runner via its environment or ignored `.env.performance.local`. The runner checks the app's fixture header before writing. Keep these variables out of hosted builds. The full Storage benchmark was not run.
- Still pending are matched production-like timing runs, larger mobile and Arabic font checks, multi-client realtime delivery, true slow and interrupted uploads, video codec and seeking tests, and profiling of large rooms and quota lock waits. Keep pagination, private thumbnail storage, a second upload transport, worker-based encoding, quota rewrites, pool resizing and index changes conditional on those measurements.
