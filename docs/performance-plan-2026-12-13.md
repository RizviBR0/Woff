# Woff site performance plan

**13 December 2026 · Production revision `21f7c54` · Planning and read-only audit**

[Local implementation, test results and rollout](performance-release-2026-12-13.md)

Start by deferring four font preloads, separating the room invitation code from the note editor, and reducing the work between room creation and a usable message box. Measure file sharing through to the **first visible preview on the receiving device**, even after the sender sees 100% progress.

In five pairs of mobile browser tests, removing the four preload hints reduced median time to display the main heading by **632 ms (19%)**. The room and media changes address waits identified in the code. Their savings still need to be measured.

[Measurements and sample sizes](performance-audit-2026-12-13.json) · [Prior work and October measurements](performance-implementation.md) · [Active site](https://woff-three.vercel.app/)

**Jump to** [Audit](#what-the-audit-found) · [Targets](#0-performance-targets) · [First screen](#1-make-the-first-screen-lighter) · [Rooms](#2-get-people-into-rooms-faster) · [Files and media](#3-send-files-and-show-previews-sooner) · [Notes and other features](#4-notes-messages-and-the-rest-of-the-site) · [Release checks](#5-infrastructure-and-release-checks)

## Delivery order

Estimates are engineering days for one developer familiar with Woff, including tests. Each row can ship independently after its checks pass. The team can start frontend work while collecting the private-flow baseline.

| Order | Work and owner | Estimate | Decision to ship |
| --- | --- | ---: | --- |
| 0 | Web and backend · measure the critical flows and refresh the test harness | 1–2 days | Separate browser, application, database and transfer time on two devices |
| 1 | Web · fonts, homepage work, invitation bundles and navigation | 2–3 days | Faster mobile heading and usable controls, with the unused editor absent from room invites |
| 2 | Full stack · guest setup, create, join, invitation and realtime refresh | 3–5 days | Fewer sequential requests, faster composer, correct catch-up after missed events |
| 3 | Web and storage · file sending, image, video, drawing and download paths | 4–6 days | Transfer progress stays accurate, sender sees no blank flash, recipient sees a preview sooner |
| 4 | Full stack · note creation, editing, text, sharing, dashboard and exports | 3–5 days | Faster first edit, save acknowledgement and common actions, with offline recovery intact |
| 5 | Database and web · conditional thumbnail storage, quota redesign or pagination | Estimate after profiling | Implement only the changes that meet the triggers below |

The **first release candidate** includes instrumentation, font loading, lighter example images and the invitation bundle split. Keep changes to guest identity, database functions and file delivery in separate releases so regressions are easy to isolate. The first five rows total **13–21 engineering days** before optional work.

## What the audit found

### Vercel and the public site

- The linked `woff` project served the same `main` commit as this checkout. Production was **READY**, running Next.js on Node 22.x in **`sin1`**. Supabase is in **`ap-southeast-1`**. Both are Singapore. Keep the current [function region](https://vercel.com/docs/functions/configuring-functions/region). The October note about `iad1` is historical.
- The production page declares [woff-three.vercel.app](https://woff-three.vercel.app/) as canonical. The older `woff.space` address returned NXDOMAIN from Google and Cloudflare DNS. Vercel marked it misconfigured, consistent with [the auth setup guide](better-auth-setup.md). Use the active origin for timings and links. Correct the README badge, room URL label and help examples. Preserve legacy pasted-link parsing. Treat old-domain failures as availability issues.
- Vercel build output reports the following **First Load JS** estimates. These are route bundle sizes. Browser transfers also include fonts, images, CSS and speculative requests.

| Route | Current | Initial budget |
| --- | ---: | ---: |
| Home | 159 kB | ≤155 kB |
| New room launcher | 119 kB | ≤120 kB |
| Room | 331 kB | ≤300 kB |
| Room note and legacy note route | 394 kB | ≤370 kB for the editor |
| Invitation, sharing one route for rooms and notes | 493 kB | Room invite within 15 kB of room, note invite within 15 kB of editor |
| Dashboard | 183 kB | ≤185 kB |
| Sign-in / account / blog / help / online notepad | 128 / 140 / 141 / 142 / 143 kB | No growth without a measured benefit |

- The project-wide 24-hour error summary showed 11 account-linking errors, 4 invalid recovery key or expired room errors, and 3 unmatched transfer approvals. Track these separately from timeouts. The recent production runtime log check returned no grouped application messages. Neither check measures request duration. The connector returned HTTP 402 for function percentile and Speed Insights queries. No plan change is needed for the proposed lab checks.

### Homepage measurements

I measured the public homepage in headless Edge 159 on one workstation. Each navigation used a fresh browser context. All six direct responses were Vercel cache hits. Mobile emulation used a 390 × 844 touch viewport, 131,072 bytes/s each way, 150 ms configured latency and 4× CPU slowdown. Desktop used 1366 × 900 and the native connection.

| Three direct runs per profile | Median first byte | Median largest contentful paint (LCP) | Requests | Observed transfer |
| --- | ---: | ---: | ---: | ---: |
| Desktop | 154 ms | 444 ms | 40 | 596,019 bytes |
| Throttled mobile | 266 ms | 3,536 ms | 31 | 551,228 bytes |

The main heading was the largest paint in every run. Six fonts transferred **174,820 bytes**. The example image `woff-composer.png` transferred another **133,742 bytes** during the observation. Its arrival can affect other work even if it paints below the fold.

**Controlled check.** In five alternating pairs of mobile loads I intercepted the homepage HTML in both arms. The variant removed only the Almarai HTML and Next.js font preload hints. The font definitions and files remained available. Font transfer fell from 174,820 to 100,156 bytes and median heading LCP fell from **3,320 to 2,688 ms**. The variant was faster in all five pairs. HTML interception changes delivery, so compare the paired arms only. These are small lab samples. Retest an actual build with Arabic and mixed-language text before release.

### Supabase

The linked **WoffNote Share** project reported `ACTIVE_HEALTHY` on Postgres 17.6. The private `files` bucket had a 50 MiB object limit. The table covers **12 Dec 12:30 to 13 Dec 12:30 UTC** (18:30 to 18:30 in Dhaka). It shows the [Supabase log field](https://supabase.com/docs/guides/observability/log-field-reference) `response.origin_time` for successful requests. These are service measurements. They exclude browser work and other requests in a user action.

| Request | Count | Median | High observation |
| --- | ---: | ---: | ---: |
| `open_space`, Node client | 39 | 67 ms | p95 790 ms |
| `open_space`, web client | 46 | 77 ms | p95 165 ms |
| `spaces` reads, multiple uses | 46 | 108 ms | p95 607 ms |
| `create_space` | 5 | 268 ms | max 1,197 ms |
| `reserve_upload_batch` / `create_file_entry` | 3 each | 229 / 142 ms | max 238 / 171 ms |
| `assets` reads | 10 | 255 ms | max 749 ms |
| Storage signing POST / signed GET 200 | 105 / 40 | 20 / 305 ms | p95 129 / 673 ms |
| `create_note_entry` / `save_note_snapshot` | 1 each | 68 / 37 ms | single samples |
| `ensure_sender_account` / `get_sender_dashboard` | 20 / 16 | 110 / 45 ms | max 1,034 / 146 ms |

The 24-hour window spans builds and may include tests. Only five standard creations and one note creation were observed, so neither has a reliable end-to-end baseline. Counts cannot be matched one-to-one to people or page views. The p95s are directional, especially with small samples. Do not add endpoint percentiles. Separately, 18 `open_space` POSTs returned HTTP 400. Postgres recorded 18 “Room not found or expired” messages in that window. The counts are consistent, though they lack a per-request match. Count rejected joins separately from service failures.

The live snapshot had three active rooms and at most one unexpired entry per room. Both deletion queues were empty. The three scheduled database jobs recorded 3,168 runs and zero failed runs over the preceding 24 hours. These counts do not prove every Storage deletion completed. The database checks and plan for larger rooms appear below.

## 0. Performance targets

Treat these as **proposed budgets**, to be adjusted after collecting a baseline. For app actions use p75 on a midrange phone with a 10 Mbps down, 5 Mbps up, 80 ms latency test profile, a small room and a valid connection. Report p50, p75, p95 and failures separately by device, guest state and network. Use the stricter throttled profile above to detect regressions. For slow flows that remain above budget, aim for a 20% p75 improvement per release.

| Experience | Timer start → stop | Initial goal |
| --- | --- | ---: |
| Public pages | Navigation → LCP, interaction → next paint, layout shift | Field p75 LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 |
| Visible feedback | Click, paste, drop or send → pending state painted | ≤100 ms |
| Create empty room | Click → confirmed room and working composer | New guest ≤2.0 s, returning ≤1.2 s |
| Join by code, QR or link | Submit or decoded scan → first entries and correct permissions | Code ≤1.2 s, invitation ≤1.5 s |
| Send text or code | Send → durable acknowledgement / second client paint | ≤500 ms / ≤900 ms |
| File already in an open room | Selection → first upload request / final byte confirmed → published | ≤500 ms / ≤400 ms |
| File from home | Selection → first upload request including creation | ≤2.2 s for a new guest |
| Photos and drawings | Selection or Save → sender preview / publish → visible recipient thumbnail | ≤250 ms / ≤1 s |
| Video | Entry visible → stored poster / Play → first moving frame | ≤250 ms / ≤1.5 s for a streamable MP4 |
| Drawing | Pointer movement → paint / Save → PNG ready | p95 input-to-paint ≤33 ms while drawing, export ≤500 ms for 200 strokes at 800 × 600 CSS pixels |
| New note | Click → first typed character visible and retained | ≤1.2 s from a warm room, ≤2 s cold |
| Note editing | Keystroke → paint / save dispatch → confirmed version | ≤100 ms / ≤500 ms for a small note |
| Share, search and download | Click → link ready / filter → results / click → first file byte | ≤500 ms / ≤100 ms / ≤800 ms |
| Dashboard and account | Navigation → interactive data, excluding external provider time | ≤1.5 s |

Use the standard [Core Web Vitals definitions](https://web.dev/articles/vitals) for field reporting. Do not infer INP from page loads without interactions. Count read-only rooms ready when the timeline and access state are usable. A skeleton, spinner or local placeholder never counts as a completed operation.

### Measurement work

1. Extend [the browser harness](../scripts/performance-browser.mjs) and [smoke test](../scripts/performance-smoke.mjs). Give each run an explicit test origin, verify the database belongs to the disposable fixture environment and stop on a mismatch. These scripts load `.env.local` and can create and delete data. A localhost web server alone does not isolate the database. Use synthetic files, two independent sessions and cleanup by captured fixture IDs. Put automated measurements in separate outputs so historical samples stay intact.
2. Add browser performance marks at input, first painted feedback, server acknowledgement, interactive render and recipient paint. Measure cross-device delivery with one test runner observing two browser contexts. Separate upload reservation, first byte, last acknowledged byte, metadata wait, publish and realtime arrival. Report bytes per second, retransmitted bytes and simultaneous requests. At 5 Mbps upstream, 50 MiB alone needs about 84 seconds before overhead.
3. Add sampled server timings for middleware, session lookup or creation, database pool wait, JWT signing, individual RPCs, Storage metadata, signing and server render. Use `Server-Timing` on controlled responses and aggregated duration buckets for actions. Compare first invocation with subsequent requests. Keep diagnostics outside the critical path. Use deployment version, operation allowlist, device class, size bucket and outcome only. Exclude raw paths, tokens, room or account identifiers, filenames, content and request bodies. Keep [the existing analytics isolation](../components/privacy-safe-analytics.tsx).
4. Start with 10 paired runs per changed flow in development, then at least 30 per important profile for medians and p75. Collect 100+ per priority cohort before using p95 as a release gate. Pace runs within existing limits. Use the same fixtures and alternate build order. Record timeout and cancellation counts alongside successful durations. Use the [October samples](performance-results-mobile-throttled.json) only as history because the current app uses Better Auth.

## 1. Make the first screen lighter

- **Fonts.** In [the root layout](../app/layout.tsx), try `preload: false` on Almarai and keep its CSS fallback. Keep Inter for the heading. Inspect the two remaining homepage fonts and test whether Caveat needs early loading. Check network requests, heading metrics, layout shift, Arabic notes, RTL text and mixed filenames. [Next.js font preload options](https://nextjs.org/docs/15/app/api-reference/components/font) apply to every route under the importing layout.
- **Homepage and public content.** [TransferExample](../components/transfer-example.tsx) already loads QR code generation only at the sharing step. Keep that behavior. Replace its unoptimized sample image with a responsive preview and keep the original download. Aim for ≤45 KiB on mobile, down from 133,742 bytes. Keep start, join, paste, file picker and scanner controls ready first. Profile [the landing animation](../components/use-landing-motion.ts) during scroll, batch resize measurements, and pause offscreen work. Preserve reduced motion and native keyboard behavior. Apply the same checks to help, blog, pricing, notepad and sharing guides. Keep static pages and existing blog revalidation.
- **Invitations.** [The invitation route](../app/s/%5Btoken%5D/page.tsx) imports the room and dynamically imports the editor from a Server Component. The local route manifest includes both sets of chunks. Put the choice behind a small client boundary with separate dynamic imports, or equivalent split routes that preserve existing links. Keep token validation and authorized data loading on the server. Inspect the network on both branches. Room invites should fetch zero editor chunks, and note invites should avoid the room composer and timeline. Check cold note readiness so splitting does not introduce an extra wait. [Next.js lazy loading guidance](https://nextjs.org/docs/15/app/guides/lazy-loading) explains the Server Component limitation.
- **Room bundles.** Profile [SpaceContainer](../components/space-container.tsx) with its static motion, settings and modal imports. Split infrequently opened controls and warm them on focus or pointer intent. Preserve the lazy sidebar, canvas, viewers and ZIP library. Measure first use as well as initial bytes. Defer speculative navigation on the dashboard or footer only if it competes with a user action. Never prefetch a mutating action.

## 2. Get people into rooms faster

**Current path** — [Start sharing](../lib/hooks/use-create-space.ts) → [createSpace](../lib/actions.ts) → browser ownership storage → navigation → [authorized room read](../app/%5Bslug%5D/page.tsx) → composer → realtime catch-up. Metadata and page rendering already share a request-scoped result. Code, paste and QR already use one guarded navigation path.

1. **Guest and returning sessions.** Trace [middleware](../middleware.ts), [session bootstrap](../lib/auth/request.ts) and [the server client](../lib/supabase.ts) separately. A fresh public action can read the session, bootstrap with another lookup and read the new session again. Private navigation runs middleware and a server read. Reuse a verified result within the same request where possible. Measure each boundary before changing middleware. Keep legacy adoption, rotated cookies, origin checks, logout and anonymous-to-account transfer. Never trust a browser-supplied identity or reuse one user's result for another.
2. **Standard creation.** Warm room UI chunks on clear user intent and overlap that work with the action. Keep one in-flight action and persist the returned recovery key and invitation before navigation. First try the regular authorized destination with less JS and fewer session waits. If navigation still dominates, prototype rendering a server-confirmed empty owner room from the create result during transition. Revalidate by room ID and identity, merge intervening changes, and discard stale state on navigation or error. No speculative room creation on page load. Keep room creation in an explicit server action on [the `/new` route](../app/new/page.tsx). A GET or a prefetch must never create a room.
3. **Handoff template.** The app currently creates a room, creates a note and saves the template sequentially, then attempts to delete the room on failure. Use one atomic database operation for this path if the trace confirms the cost. Preserve the existing Pro settings and fallback, server-sanitized template, note version, counters, rate limits and recovery response. Inject failure after each write and verify that no incomplete room remains.
4. **Invitations and direct notes.** A room invite runs `join_room_invitation` then `open_space`. A note invite also calls `getNote` after retrieving the full room. Return the authorized room snapshot or the selected note plus minimal room identity in the grant operation. Reuse existing permission checks for room match, expiry, locked notes, revoked grants and delivery mode. Keep canonical URLs and old links working. Avoid loading entries when only one note is needed.
5. **Realtime.** [The room hook](../lib/hooks/use-space-realtime.ts) responds to both channel subscription and database readiness. Each refresh can read the slug and then call `open_space`, which calls the rate-limited `join_space` again. Replace this pair with one authorized, read-only snapshot by immutable room UUID for existing members. Coalesce readiness events for the same connection. If replication starts late, run the final catch-up after readiness. Retain a bounded fallback for missing readiness signals. Buffer and replay inserts, edits and deletions during the read, preserve local pending and failed entries, and clear inaccessible data on confirmed revocation. Test code rotation and reuse. Never silently rejoin by a retired code.
6. **Long timelines.** Preserve memoized cards. Keep upload percentage updates local to the affected entry so every progress tick need not deduplicate, filter and sort the room. Check scroll position, unread counts, presence, notification sounds and pinned-to-bottom behavior. Test 0, 25, 250 and 1,000 entries. Add cursor paging by `(created_at, id)` only if a representative initial snapshot exceeds 250 KiB compressed or sustained rendering misses the frame goal. Preserve access to full-history search, sidebar filters, downloads, scroll anchors and realtime deletions.

## 3. Send files and show previews sooner

### Transfer and publication

The main [composer](../components/composer.tsx) already reserves a batch, sends directly to Storage using three TUS workers and 6 MiB chunks, shows local placeholders, reuses completed transfers on retry and publishes once. Keep these properties. Track “uploading”, “finishing” and “published” separately.

1. **Start work sooner.** The [home selection](../lib/pending-upload.ts) waits for the composer to mount. Warm the transfer module on selection while the room is created. Once the room and session are confirmed, start reservation and browser token acquisition together. Reuse the [existing token request](../lib/supabase-browser.ts). If navigation still delays the first byte, make one in-memory upload controller own the confirmed batch across navigation. Bind it to room ID, session and batch ID, handle a double mount exactly once, and cancel on abandonment. Never stage file bytes in URLs or persistent browser storage.
2. **Separate transfer from metadata.** `uploadOne` awaits dimensions or a video poster after the byte transfer finishes. That occupies a worker. Release the transfer slot immediately, collect optional metadata in a separate bounded queue and publish available metadata after a short batch-wide grace period, initially 150 ms. Measure missing posters and extra receiver downloads. Abort unused work, handle failed decodes and never delay a successful upload indefinitely. Preserve input order, one atomic publish and retry of publication without retransferring files.
3. **Test small files.** Compare the current TUS setup with one direct [standard upload](https://supabase.com/docs/guides/storage/uploads/standard-uploads) for single files up to 1 MiB. Use the same reservation, private object policy, byte progress, cancellation, retry and immutable key rules. Require ≥20% better p75 from selection to publication and no reliability loss to justify two transports. Keep [resumable uploads](https://supabase.com/docs/guides/storage/uploads/resumable-uploads) for larger files and unreliable connections. Test 1, 2 and 3 active workers on slow links before changing concurrency.
4. **Measure database work per batch.** The production `reserve_upload_batch` loops through files. The live row trigger `guard_upload_reservation` checks owner and service capacity, takes transaction locks and sums usage. [The migration](../supabase/migrations/20261123230000_optimize_queries_and_indexes.sql) shows why a single network call can still repeat database work. Benchmark 1, 5 and 20 files and concurrent senders for the same and different owners. If 20-file reservation p75 exceeds 400 ms or lock waits dominate, prototype set-based validation under the same lock order. Compute quota once for **new** paths, preserve valid retry intents, expiry, key tombstones, write permission and the hard cap under races. Validate every write path, including extension uploads. Never bypass the guard to reduce time.

### Photos, drawings and video

| Surface | Current cost | Change and check |
| --- | --- | --- |
| Sender photos and drawings | Local object URLs are cleared immediately after replacement. The remote image may still be loading. | Transfer ownership of the local preview to the confirmed card until the remote preview decodes. Revoke URLs on replacement, error, removal, room exit or timeout. Test an instant upload and a delayed image response. |
| Receiving timeline, file grid and sidebar | [Media cards](../components/entries/media-entry-card.tsx) use original URLs with a 300 ms fade. The [mixed file grid](../components/entries/file-entry-card.tsx) already lazy-loads, but the media card does not. | Reserve aspect ratios from validated dimensions. Prioritize the first visible tile, lazy-load others, decode asynchronously and shorten the fade. Reuse the same preview between visible surfaces within the authorized view. Confirm offscreen originals are never requested just to display a grid. |
| Full-screen image and markup | Opening a gallery or [marking up](../components/image-markup-editor.tsx) can fetch the original again. Markup also decodes before reserving and uses its own uploader. | Keep a sharp placeholder until the original decodes. Fetch only the selected original. Warm one neighbor only with spare bandwidth. Use the shared upload path and overlap dimensions with transfer. Verify zoom, orientation, transparency, edit and download use the original. |
| Drawing canvas | [The drawing hook](../lib/hooks/use-canvas-drawing.ts) schedules frames but repaints the grid, images and strokes. Default PNG export doubles both dimensions. | Cache the static grid and completed strokes, draw active input on a separate layer and rebuild on resize, undo, erase, selection or theme change. Show a reduced preview immediately while encoding the full PNG. If traces show >50 ms main-thread tasks, test a worker with OffscreenCanvas and a browser fallback. Verify identical strokes, transparency, undo and export resolution. |
| Video tiles | [Poster capture](../lib/video-thumbnail.ts) uses two decoders, a 4.5 s local timeout and repeated synchronous encoding attempts. Stored posters can add up to 160,000 characters to one entry. | Keep stored posters first, prioritize visible videos, bound encoding attempts, and profile asynchronous encoding. Use a play tile for unsupported codecs. Measure poster hit rate, poster bytes and total snapshot size. Avoid a video-body request when a stored poster exists. |
| Video playback | [The viewer](../components/global-video-viewer.tsx) requests missing posters for the full filmstrip. Competing fallback decodes can slow the active stream. | Load the selected video first, then visible neighbors. Cancel stale jobs on close and switches. Track time to first moving frame, seek latency and stalls separately. Test MP4, WebM, MOV, missing duration, slow metadata, long playback and seek after signed-link expiry. |

**When to add thumbnails.** If a six-photo viewport downloads more than 500 KiB before interaction or misses the 1 s recipient goal, prototype private, versioned 320–640 px previews, initially aiming for ≤60 KiB each. Start with a local resize during upload and a nonblocking authorized attachment to the original. Compare optional preview storage and egress with bytes saved. Bind each derivative to the parent permissions, expiry, quota and deletion queue. Support older items and failed generation. Keep the original for downloads, animation and markup. Do not place private files in a public image cache.

### Private delivery and downloads

[The file route](../app/api/files/%5B...path%5D/route.ts) performs session checks, one joined asset and permission lookup, Storage `.info()`, then signs or streams. [Individual downloads](../lib/download.ts) already hand off to the browser. Measure time to actual response bytes and distinguish redirects, range reads and legacy streams.

- First remove redundant image requests. Then test returning server-verified cache eligibility with the authorized asset lookup. Skip `.info()` only for immutable objects whose metadata is guaranteed at publication. Keep the current path for unknown and legacy records. For galleries, consider authorizing just the visible thumbnails together if multiple checks still dominate.
- Preserve the [cache-control allowlist](../lib/storage-cache.ts), private/no-store responses, MIME restrictions, safe filenames and the earlier of 60 seconds or the applicable deadline for signed links. Reauthorize retries. A [signed URL](https://supabase.com/docs/guides/storage/serving/downloads) can remain usable until it expires. Do not extend that window. Verify unauthorized, locked, expired and revoked access, Unicode names, PDF and audio downloads, and Range 206/416 on both delivery paths.

## 4. Notes, messages and the rest of the site

### Create and edit notes

1. **First keystroke.** The composer starts importing [the editor](../components/note-editor.tsx) while `create_note_entry` runs, then prefetches and immediately pushes the note route. Measure duplicate requests and compare push alone. Warm the editor on note-button intent, with data-saver and touch behavior in mind. Defer Markdown conversion tools, export UI and optional panels until needed. Keep accessible input focus, paste handling and first-keystroke retention as the acceptance test.
2. **Confirmed new notes.** The creation response contains IDs and codes. [The note page](../app/%5Bslug%5D/%5Bnote_slug%5D/page.tsx) then loads the note via `open_note`. If that wait dominates, test returning a minimal authorized versioned blank document from creation. Use it only for that creator and navigation, recheck access before saving, and protect unsaved input during reconciliation. For existing or legacy links, preserve authorization and measure whether [the legacy route](../app/n/%5Bnote_slug%5D/page.tsx) can resolve the destination without reading the full document twice.
3. **Typing and autosave.** Keep the existing 300 ms draft debounce, 1 s autosave, one in-flight save plus the latest pending revision, server sanitization and version-checked `save_note_snapshot`. Profile HTML, JSON and Markdown serialization. Reuse one serialized snapshot per unchanged revision for draft and save. Test larger drafts in asynchronous storage only if synchronous writes visibly block typing. Flush on explicit save, hide and navigation. Test blocked storage, offline edits, two tabs, privacy changes, failed saves and delayed acknowledgements. A stale acknowledgement must never clear a newer draft.
4. **Images and Markdown.** The editor batches reservations but copies each file via `arrayBuffer()` and registers each asset separately. Test sending the File directly within existing Storage rules and registering successful items in one bounded transaction. Retain ordered placeholders, cursor mappings, per-file retry and cleanup. For Markdown attachments, reject known oversize files before download, enforce the 500,000-byte server limit and avoid retransferring a file for an already resolved note. Verify ownership, locked notes, duplicate filenames and mode changes.
5. **Share and read.** [Note sharing](../lib/note-sharing-actions.ts) currently gets the full note, reads the room and may join or mint an invitation. Return only authorized share metadata and a validated link in one operation. Load QR generation on demand. Read-only notes can use a lighter sanitized renderer if they maintain equivalent layout and asset restrictions. Coalesce redundant identity refreshes without losing rename or revocation events. The online notepad uses the room flow. Measure its whole journey to first edit before considering a separate create-room-with-note action.

### Other interactions

| Area | Implementation step | Verification |
| --- | --- | --- |
| Text, code, paste, copy and edits | Keep optimistic send. Combine the current rate check and insert, or rate check, ownership lookup and edit, in one authorized mutation per action. Match retries by client operation ID instead of text alone. Profile code detection on long pastes. | Two identical messages remain distinct. Reconnect, delayed acknowledgement, rejection and retry produce no missing or duplicate entry. Copy and selection stay responsive. |
| Search, filters and notifications | Memoize normalized search text and date groups in [the sidebar](../components/activity-sidebar.tsx). Exclude progress-only changes from regrouping. Defer costly filters on large lists. | Verify filter accuracy, keyboard navigation, unread divider, focus restoration, one notification per incoming item and no scroll jumps. |
| Room share, QR, settings, recovery and deletion | Reuse valid version-bound invitation state and coalesce duplicate in-flight creation in the mount and Share handlers. Keep QR and camera startup on intent. Apply confirmed settings locally. Keep deletion and abuse reports acknowledged separately from physical cleanup. | Test code change, disabled code, guest links, read-only access, owner key replacement, expired links and transfer approval. Clear stale local state. No automatic retries for invalid credentials. |
| Dashboard, account, template and billing | [Dashboard](../lib/dashboard-actions.ts) and [account](../lib/account.ts) call `ensure_sender_account` before a read. Combine verified initialization and read. Return changed rows after edits instead of refreshing all rooms. Let checkout status fetch only needed entitlement fields. | Reconcile usage and plan changes, test a large room list, preserve explicit account linking, payment confirmation, webhook checks and [bounded polling](../lib/billing/poll-checkout-status.ts). Separate provider delays from app time. |
| Sign-in, sign-up, recovery and account transfer | Deduplicate overlapping focus, pageshow and visibility checks in [the navbar session hook](../lib/hooks/use-verified-sender.ts). Refresh on real identity changes. Trace guest conversion, callback and verified transfer stages separately. | Test magic links, Google sign-in, logout in another tab, owner retention and recovery. Verify no signed-in data appears after logout. |
| ZIP, print, PDF and portable HTML | Keep [three download workers and the 128 MiB archive guard](../lib/archive.ts). Profile copies, compression and [sequential note image embedding](../lib/portable-note.ts). Use a small shared fetch queue with a single byte budget. Consider worker compression for long tasks and streaming only if memory tests justify it. | Preserve the 64 MiB note image boundary, duplicate-name handling, cancellation, embedded images after expiry and explicit failure on missing files. Test all download entry points and memory near permitted limits. |

## 5. Infrastructure and release checks

### Supabase and Vercel decisions

- **Keep the current regions and collect the baseline on the existing plan.** The [Better Auth pool](../lib/auth.ts) allows one connection per instance. Track wait time, concurrent requests, reconnects and connection headroom before adjusting it. Only trial two connections if queueing is measurable and the total across instances fits the pooler budget. Keep server clients and tokens scoped to the right identity.
- **Profile SQL with realistic data.** Cumulative [statement statistics](https://supabase.com/docs/guides/observability/inspect) show mean SQL times of 84.87 ms for `create_space` (288 calls), 38.57 ms for `reserve_upload_batch` (330), 18.23 ms for `open_space` (2,252) and 5.51 ms for `save_note_snapshot` (144). The observation windows differ and span older versions. Compare fresh deltas and use `EXPLAIN (ANALYZE, BUFFERS)` on isolated fixtures. Profile room-code retries, writes from triggers, quota locks, row-level checks and bytes serialized before adding indexes.
- **Advisor follow-up.** Existing indexes cover room slug, entries by room and creation time, asset key and note slug. Supabase reported [one unindexed foreign key](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys) on `woff_private.room_recovery_admin.user_id` and [nine unused indexes](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index). Review the admin path on its own merits. Retain rarely used legacy, expiry, session and billing indexes until representative traffic and query plans support removal. Health checks returned no issues. Review [anonymous policies](https://supabase.com/docs/guides/database/database-advisors?queryGroups=lint&lint=0012_auth_allow_anonymous_sign_ins), [privileged functions](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [RLS tables without policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) and [password protection applicability](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) separately. Retain authorization on all optimized paths.
- **Background operations.** Monitor oldest queued deletion, failed attempts, actual object removal and orphaned uploads. Keep the Singapore deployment's [daily cleanup fallback](../vercel.json) and database schedules while measuring overlap. Alert if a queue continues to grow or a job repeatedly fails. Check migration history by function definition and name before database work. Several recent hosted migration timestamps differ from the local filenames.

### Test matrix and rollout

| Test group | Fixtures and conditions |
| --- | --- |
| Identity and rooms | Fresh and returning guests, verified owner, Pro template, recipient and read-only guest. Code, custom URL, QR, invitation, direct note, legacy address, expiry, revocation and reconnect. |
| Media | 100 KiB, 1 MiB, 6 MiB boundary and 50 MiB files. Batches of 1, 5 and 20 within room allowance. Six large photos, mixed files, portrait video, legacy media without posters, 200 and 2,000 strokes, markup and undo. |
| Notes and messaging | Blank, 10 KB, 100 KB and near-limit notes. Checklists, long code, three pasted images, offline drafts, conflict, autosave, recipient read, ZIP, print and PDF. |
| Devices and faults | Desktop Chromium, physical Android and iOS Safari. Normal and throttled networks, dropped socket, hidden tab, delayed storage, failed publish, expired reservation, cancelled transfer and slow device CPU. |

1. Run `npm run test:unit` on every change. The audit run passed **110 of 110 tests**. For implementation releases add lint, typecheck, a production build with route budgets, [isolated database tests](../supabase/tests/README.md), and the two-client browser checks above. This audit did not run private write fixtures against production.
2. Compare baseline and candidate by cohort. Require the relevant budget or a measured p75 improvement of ≥20% on a flow above budget, no p95 regression over 10% with sufficient samples, and no new access, data-loss, retry or expiry failures. For transport changes, keep goodput within 5% of baseline or better. Record bytes, request counts, error rates and native memory alongside elapsed time.
3. Release one change group at a time. Keep new RPCs additive and maintain old clients until verified. Start with internal test rooms, then a small production cohort using an application flag where available. Use monitored synthetic checks when traffic is sparse. Review after 24 hours and again after seven days, extending observation when sample counts are low.
4. Disable the affected path or restore the previous verified deployment on a reliability or permission regression. Keep compatible database functions in place during rollback. Reconcile pending uploads, drafts and queues before resuming. Record actual before/after p50, p75, p95, sample size, failure rate and the ship or revert decision beside the [audit data](performance-audit-2026-12-13.json).
