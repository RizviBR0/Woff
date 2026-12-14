# What could earn Woff $8 a month?

**Product proposal · 14 December 2026 · No change to live plans**

> Implementation update. The local application now includes the order workflow. See [release notes and verification steps](./woff-proof-release.md) for the implemented limits and setup. The experiments and demand thresholds below remain proposals.

Keep Woff free for quick transfers. Test **Woff Proof** with small custom sportswear printers who take team orders in chat. The shop pays to get the artwork and the entire team list approved together, then give production the exact version the captain approved. Captains pay nothing and need no account.

[Try the offline demo](./woff-proof-demo.html) in a browser. Use the captain’s reply to fix the order, send it for review, approve the sample and download the print list. Revise one size and check what happens to the approval. All names and orders are fictional. Nothing is sent or saved online.

![The captain checks each sample jersey and can approve version one or request a correction.](./woff-proof-review.png)

## The sale

Imagine a team orders twelve shirts. Someone has left out a size, two players have claimed number 11 and the captain wants 07 printed with both digits. The shop receives an updated list after the artwork has been approved. Which version goes to the press?

**Give the shop one rule.** Only the current approved order can generate a production sheet. If a name, number, size, quantity or design changes, the order goes back for review. An old download stays out in the world, so every sheet carries the job number and version. Staff check the live status before printing.

Start with **owner-operated jersey shops doing at least eight personalized team orders a month**, typically taking orders through WhatsApp, Messenger or email and retyping lists into a spreadsheet. The owner or production lead makes the buying decision. Start with adult club teams. Skip shops that sell mostly single shirts, use an integrated team store or require production design software.

The current [pricing page](../app/pricing/page.tsx) offers longer availability, custom addresses, read-only sharing and a saved template. Those are helpful once a job exists. A shop has a stronger reason to renew if every new order needs a fresh review, staff can see which jobs are blocked and the operator reuses the approved data without retyping. We have no purchase data by occupation.

Keep the first test narrow and the underlying product useful across industries. Most of Woff Proof is a room with an attachment, a list of details to check, a decision and an export. Jersey sizes and printed numbers belong to one template. A sign maker could use dimensions, material and quantity in the same flow. Only build that second template after finding shops that want it.

## Why start here?

| Evidence | What it changes |
| --- | --- |
| In Dhaka, [Uttara DTF](https://www.uttaradtf.com/custom-jersey-printing.html) asks for size, name and number by WhatsApp and confirmation before production. [STU Shops](https://stushops.com/custom-jerseys) accepts the player list later and waits for mockup approval. | Fit into the chat the buyer already uses. Let the design arrive before the list is finished. |
| [DYEWAVE](https://dyewave.com/free-design/) describes a new production run for post-approval corrections. [Printers discussing rosters](https://www.reddit.com/r/SCREENPRINTING/comments/1y8nv7t/team_jersey_orders_how_do_you_stop_coaches_from/) also describe cheap forms that work for them. | Ask to see the last correction and its actual cost. If forms solve it, disqualify that lead. The thread is anecdotal. |
| [DYEWAVE’s free builder](https://dyewave.com/tools/team-roster/) already totals sizes, warns on duplicates and exports CSV. [Dropbox](https://help.dropbox.com/share/create-file-request) already accepts files from people without accounts. | Give away the quick check. Charge for repeated approvals tied to artwork, revisions and production records. |
| [Team Order Form on Wix](https://www.wix.com/app-market/digital-shijil-apps-team-order-form?appIndex=2&referralSectionName=newest-apps-v2) requires Wix Stores and lists $9.99/month for its Pro tier with approver name and print file. [Proof Approve](https://proofapprove.com/pricing.php) offers 5 free sends each month and 50 for $12. | Test $8 with shops that have no storefront to integrate. Generic approval links have competition too. The listings show alternatives and asking prices, not paid demand for Woff. |

For comparison, **walk-in copy shops** use QR file intake every day, but [PrintWithQR](https://www.printwithqr.in/faq) lists a full intake and tracking service at ₹99 for 30 days in India. **General client collection** could use Woff’s notes and uploads, but a single upload is an easy substitute for a folder link. Start where the consequence of an incorrect file is visible and measure whether Woff changes that outcome.

## Offer and conversion

| Offer | What the user gets | When to ask for money |
| --- | --- | --- |
| **Woff Free** | Keep existing 48-hour rooms, creation and joining. Add a browser-only roster checker with size totals, missing fields and number warnings. Allow copying the cleaned list. | After the check, offer “Get the team’s approval” next to the result. No card or account for checking. |
| **Proof pilot** | The first three orders sent for review are free per shop, including corrections and export. Count each order on first send. Revisions and repeat exports count zero. | State the price and allowance before the first send. Show remaining jobs on the shop side. No automatic charge. |
| **Woff Pro with Proof · $8/month per shop** | One owner, reusable size and design settings, a queue of waiting, returned and approved jobs, and up to 20 newly sent orders per billing month. Keep existing Pro features. | Ask when the owner starts sending job four. Never block a captain, an in-flight correction or export of an already approved, unexpired order to force a sale. |

These are pilot assumptions. Keep the existing ceilings of 10 active Pro rooms and 1 GiB total per owner. Start with one compressed JPG/PNG design per version, up to 5 MiB, and 2–50 roster rows. Show capacity before sending. Keep jobs active through printing. Staff use a read-only status check for that job and version. Show **Hold** whenever the record is unavailable, expired or superseded. Once production ends, export and close completed jobs to free slots, with a deletion warning and explicit confirmation. Agree on the proof retention window with pilot shops before implementation. Keep existing room expiry promises.

**Make the price earn its place.** At eight orders per month the fee is $1 per job. If a shop values staff time at $6/hour, it needs 80 minutes saved per month, or 10 minutes per order, to break even on time alone. At $3/hour it needs 20 minutes per order. Replace those example rates with the owner's numbers. Count a remake only when there is a credible correction and use the incremental materials and labor cost. Avoid double-counting labor. If the shop gains little or needs help on every order, $8 is a poor offer.

## What the website should say

Keep **Share files instantly** and the creation and join controls on the homepage. Replace **For freelancers** in the navigation and footer with **Order approvals** when the demo is public. Show a sample order in place of the client handoff guide. Keep the old guide reachable for existing links. Start the experiment at `/pricing/proof` under an existing reserved path. [Standalone room slugs](../lib/room-slug.ts) can collide with new top-level pages.

> **Know exactly what to print.**
>
> Send the jersey design and team list in one link. The captain checks every name, number and size. Your shop gets a print sheet for the version they approved.
>
> **Try a sample order** · **Join the shop pilot**
>
> Three orders to try. Then $8 a month per shop. Captains always review free.

Label the sample as a preview until real reviews work. During recruitment, the second button goes to a short pilot request asking for shop contact, monthly team orders, current process and next order date. Later, switch to **Check my roster**. Show the approval and print sheet above custom links and storage on pricing. Keep Pro out of the recipient’s way.

**When the fourth order is ready**, show the owner the work already completed. For example, after three approved orders, “Your first three orders are approved. Send this one and up to 19 more this month for $8. Corrections are included.” Offer **Start Pro** and **Keep draft**. Change the wording for sent orders still waiting on approval. Never describe an order as approved until a reviewer has explicitly agreed.

## First sales experiment

1. **Days 1–3.** Identify 20 shops from public custom-order pages, local sportswear districts and introductions from adult clubs. Qualify ten with an owner, eight or more orders monthly and a recent correction or recurring manual reconciliation. Start in Dhaka where in-person observation is possible. Track local ability to pay in USD separately from product interest. Repeat with a separate international group before generalizing.
2. **Days 4–7.** Walk through the last two orders with each owner. Have them turn a redacted chat message into a roster without help and time that step. Record time spent chasing revisions, remake cost, the point where printing starts and who decides. Show the price up front. Demo one wrong number and a post-approval change. Ask for a scheduled trial on their next job. Continue if five show a recurring problem and at least three book an order. Otherwise revisit the buyer before building.
3. **Weeks 2–3.** Invite up to five shops. Rehearse with fictional or redacted lists. In an assisted trial the shop keeps its own customer channel and existing proof records. Manually prepare versioned sheets and compare with the old process. Record whether the shop brings a second order without prompting. Do not pass real rosters through the offline sample or a shared public room.
4. **After safe delivery and live billing are ready.** Offer the software trial to the same qualified shops. Recruit additional qualified shops if needed to reach five trial starts. Keep all five in the denominator, including any who drop out. Ask for $8 to send the fourth job. Track actual payments, a second billing cycle and use after renewal. A pilot request, verbal yes or test transaction is a separate count.

**Suggested outreach**

> When a captain changes one player’s number after the design is approved, how does your print team know which list to use? I’m testing Woff with jersey shops. It puts the design and list in one approval link and creates a matching print sheet. Could I show you a two-minute example and compare it with your last order? The first three orders would be free, then $8 a month.

**Decision record.** Use one row per consenting shop with a shop alias, market, baseline orders and minutes, first and second completed jobs, assisted minutes, trial usage, price objection, first payment, renewal and post-renewal job. Keep customer names, files and links out of analytics. Use all ten qualified conversations as the recruitment denominator. Report trials, payers and renewals with their own denominators.

- **Continue** if at least three of five trial shops pay and two of those renew and complete another order. Check that actual per-shop revenue covers fees, storage, transfer and support time. Five paying shops at $8 bring in only $40 gross monthly. This is a learning cohort.
- **Change the offer** if several shops return only for tournaments. Test a prepaid, bounded order pack separately before adding another subscription tier. If the spreadsheet is useful but nobody sends it to a captain, find out why before building reminders.
- **Stop this direction** if fewer than two of five use it twice, or nobody pays after a working trial and a usable payment method. If the link earns repeat use but jerseys are too seasonal, test the same approval mechanism for signs with dimensions and quantity. Run another small cohort for mixed results.

## What to build only if the interviews support it

| Priority | Scope | Acceptance test |
| --- | --- | --- |
| 1. Check an order | Paste tabular data, preserve numbers as text, use the shop’s sizes, identify blank rows and missing fields, flag repeated numbers, show exact name spelling and a total by size. Allow an intentional duplicate only with confirmation. | 07 stays 07 in the preview and spreadsheet. Corrections update totals. Bengali names survive a round trip. |
| 2. Request a decision | Create a separate proof per order with code joining off from creation, a revocable, scoped link and a single reviewer. Reuse Woff’s guest access and previews. Never expose shop notes, other jobs or the full collaborative room. | A forwarded link can reveal that order, so explain the limitation. Test expired, revoked and wrong-order access across files, realtime updates and exports. Never infer a decision from a view or download. |
| 3. Release for printing | Bind a server-side decision to a fixed snapshot of the design, roster, version, self-declared approver and time. Store corrections against that version. Generate the sheet from the approved snapshot. | Reject stale tabs and double submissions. An edit immediately puts the job on hold. The next version needs a new decision. Label it a review record without identity or signature guarantees. |
| 4. Earn renewal | Shop queue, reusable settings, usage counter and explicit upgrade on the next new order. Respect active-room, storage and expiry limits. | Closing a job preserves no hidden second archive. A prior revision cannot appear ready to print. Verify trial, upgrade, cancellation, expiry and refunds with isolated fixtures. |

The [demo](./woff-proof-demo.html) simulates these roles in one browser. It illustrates a fixed team and sample artwork. Shared links, permissions, hosted records, payment and multi-order management require production work. [Current room markup](../components/entries/media-entry-card.tsx) creates another image. A formal version and decision have to be built. Defer a jersey designer, automated messaging, payments for merchandise, inventory, printer drivers and extra seats.

**Before accepting money**, recheck [checkout setup](./pro-checkout-setup.md), [launch readiness](./launch-readiness.md) and [current limits](../lib/launch-config.ts). The last documented setup uses Test payments, a restricted portal and an 800 MiB shared physical budget, below one 1 GiB live commitment. Confirm merchant activation, real portal access, commercial hosting, verified billing and storage headroom including Free usage. The [price check](../lib/billing/helpers.ts) expects $8 monthly. A three-job allowance belongs in Woff, separate from the provider subscription. The code and historical setup notes do not establish current production status.
