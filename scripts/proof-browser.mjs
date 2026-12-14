// Isolated app only. See docs/woff-proof-release.md for setup.
import { chromium } from "playwright";
import pg from "pg";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:3469";
const db = new pg.Client({
  connectionString: "postgresql://postgres@127.0.0.1:55439/woff_proof_test",
});
const fixture = await fetch(origin + "/pricing/proof");
assert.equal(
  fixture.headers.get("x-woff-fixture"),
  "woff-proof-test@http://127.0.0.1:3499",
);
await db.connect();
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PROOF_CHROMIUM || undefined,
});
const errors = [];
const page = async (width = 1280) => {
  const p = await browser.newPage({
    viewport: { width, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  return p;
};
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).click();
const fits = async (p) =>
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
const shot = async (p, name) =>
  p.screenshot({ path: "internal/proof-app-" + name + ".png", fullPage: true });
const shop = await page(),
  guest = await page(375);
let uid;
try {
  await shop.goto(origin + "/pricing/proof");
  await shop.getByText("Already have orders?", { exact: false }).waitFor();
  await shot(shop, "home");
  await shop.getByText("Try a sample order").click();
  await shop.getByText("Use captain’s reply").click();
  await button(shop, "Send for review");
  await shop.getByText("Review your jerseys").waitFor();
  await shop.goBack();
  console.log("PASS free landing and interactive sample");
  const free = await page(320);
  await free.emulateMedia({ colorScheme: "dark" });
  await free.goto(origin + "/pricing/proof");
  await button(free, "Check my roster");
  await free.getByText("Sign in and keep draft").waitFor();
  await free
    .locator("textarea")
    .first()
    .fill(
      Array.from(
        { length: 50 },
        (_, i) => "Player " + i + "," + String(i).padStart(2, "0") + ",M",
      ).join("\n"),
    );
  await button(free, "Import rows");
  assert.equal(
    await free.getByLabel("Number 1", { exact: true }).inputValue(),
    "00",
  );
  assert.ok(await free.getByText("Add player").isDisabled());
  await fits(free);
  await free
    .locator("input[type=file]")
    .setInputFiles({
      name: "wrong.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("sample"),
    });
  await free
    .getByText(/Choose a JPG or PNG/)
    .first()
    .waitFor();
  await free.close();
  console.log("PASS dark mobile free checker, 50 rows and unsupported file");
  // Let the isolated app create its own disposable guest, then promote just that fixture locally.
  const guestResponse = await shop.request.get(origin + "/new");
  assert.equal(guestResponse.status(), 200);
  const session = await (
    await shop.request.get(origin + "/api/auth/get-session")
  ).json();
  assert.ok(session?.user?.isAnonymous);
  uid = session.user.id;
  const promotion = await db.query(
    'update woff_auth."user" set "emailVerified"=true, "isAnonymous"=false where id=$1 and "isAnonymous"=true',
    [uid],
  );
  assert.equal(promotion.rowCount, 1);
  await shop.goto(origin + "/pricing/proof");
  await button(shop, "New order");
  await shop.getByLabel("Order name").fill("Northbank FC");
  await shop
    .locator("textarea")
    .first()
    .fill("Name,Number,Size\nসোহেল,07,M\nRafi,07,L");
  await button(shop, "Import rows");
  await shop
    .locator("input[type=file]")
    .setInputFiles("public/apple-touch-icon.png");
  await shop.getByLabel("Enlarge artwork").waitFor();
  assert.ok(await shop.getByText("Create review link").isDisabled());
  await shop.getByLabel("Number 2").fill("09");
  await shop.setViewportSize({ width: 320, height: 740 });
  await fits(shop);
  await shop.setViewportSize({ width: 1280, height: 900 });
  await shot(shop, "edit");
  await button(shop, "Create review link");
  const link = () =>
    shop.getByLabel("Review link", { exact: true }).inputValue();
  const first = await link();
  assert.ok(first.startsWith(origin + "/pricing/proof/review#"));
  await guest.goto(first);
  await guest.locator("td").getByText("সোহেল").waitFor();
  await guest.locator("summary").click();
  await guest.locator(".pf-lineup button").first().click();
  await button(guest, "Done");
  await fits(guest);
  await shot(guest, "review");
  await button(guest, "Request changes");
  await guest.locator("textarea").fill("Change Rafi to XL");
  await button(guest, "Send changes");
  await guest.getByText("Changes requested", { exact: true }).waitFor();
  await button(shop, "Refresh");
  await shop.getByText("Change Rafi to XL").waitFor();
  await button(shop, "Revoke link and revise");
  await shop.getByLabel("Size 2").selectOption("XL");
  await button(shop, "Create review link");
  const second = await link();
  assert.notEqual(first, second);
  const stale = await page(390);
  await stale.goto(second);
  await stale.getByLabel("Your name").fill("Other tab");
  await stale.getByRole("checkbox").check();
  await guest.reload();
  await guest.getByText(/This link is unavailable/).waitFor();
  await guest.goto(second);
  await guest.locator("del").getByText("L").waitFor();
  await guest.getByLabel("Your name").fill("Team captain");
  await guest.getByRole("checkbox").check();
  await button(guest, "Approve version 2");
  await guest.getByText("Approved", { exact: true }).waitFor();
  await button(stale, "Approve version 2");
  await stale.getByText(/already has a decision/).waitFor();
  await button(shop, "Refresh");
  await button(shop, "Open print sheet");
  const dl = shop.waitForEvent("download");
  await button(shop, "Download Excel");
  await (await dl).saveAs("internal/proof-app.xlsx");
  await shop.getByAltText("Check live print status").waitFor();
  await shot(shop, "export");
  await shop.emulateMedia({ media: "print" });
  assert.ok(await shop.getByAltText("Shop artwork for approval").isVisible());
  assert.ok(await shop.getByAltText("Check live print status").isVisible());
  await shop.pdf({ path: "internal/proof-app.pdf", format: "A4" });
  await shop.emulateMedia({ media: "screen" });
  await button(shop, "Copy status link");
  const status = await shop.evaluate(() => navigator.clipboard.readText());
  const staff = await page(320);
  await staff.goto(status);
  await staff.getByText("Ready to print", { exact: true }).waitFor();
  await fits(staff);
  await button(shop, "Orders");
  await shop.locator(".pf-job").first().click();
  await button(shop, "Revoke link and revise");
  await shop.getByText("Revise order", { exact: true }).waitFor();
  await staff.reload();
  await staff.getByText("Hold printing").waitFor();
  await button(shop, "Delete paused order");
  await shop.getByText(/1 of 3 free orders/).waitFor();
  await shop.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  for (const width of [320, 390, 768, 1024, 1280]) {
    await shop.setViewportSize({ width, height: 870 });
    await fits(shop);
    if (width === 390) await shot(shop, "mobile");
  }
  await db.query(
    "update woff_private.proof_usage set used=3 where owner_id=$1 and period='trial'",
    [uid],
  );
  await shop.reload();
  await shop.getByText(/3 of 3 free orders/).waitFor();
  await button(shop, "New order");
  await shop.getByText(/used all three/).waitFor();
  await shop.getByLabel("Order name").fill("Saved title");
  await button(shop, "Keep draft in this tab");
  await button(shop, "Resume draft");
  assert.equal(await shop.getByLabel("Order name").inputValue(), "Saved title");
  await db.query(
    "insert into public.sender_entitlements(user_id,plan,status,pro_until) values($1,'pro','active',now()+interval '1 month') on conflict(user_id) do update set plan='pro',status='active',pro_until=excluded.pro_until",
    [uid],
  );
  await shop.reload();
  await shop.getByText(/0 of 20 Pro orders/).waitFor();
  await button(shop, "New order");
  await shop.getByLabel("Order name").fill("Test club");
  await button(shop, "Try example");
  await button(shop, "Import rows");
  await shop
    .locator("input[type=file]")
    .setInputFiles("public/apple-touch-icon.png");
  await button(shop, "Create review link");
  await button(shop, "Reuse design and sizes");
  await shop.getByLabel("Enlarge artwork").waitFor();
  assert.equal(await shop.getByLabel("Name 1").inputValue(), "");
  console.log(
    "PASS trial paywall, saved draft, Pro entitlement and clean design reuse",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS verified shop, duplicate warning, version changes, no-account review, stale links, QR status, XLSX, PDF, hold and close",
  );
} catch (e) {
  for (const p of [shop, guest])
    console.log((await p.locator("body").innerText()).slice(0, 600));
  console.log(errors);
  throw e;
} finally {
  if (uid) await db.query('delete from woff_auth."user" where id=$1', [uid]);
  await db.end();
  await browser.close();
}
