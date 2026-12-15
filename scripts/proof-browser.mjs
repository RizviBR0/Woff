// Isolated app only. See docs/woff-proof-release.md for setup.
import { chromium } from "playwright";
import pg from "pg";
import assert from "node:assert/strict";
const origin =
  "http://127.0.0.1:" + (process.env.PROOF_PORT === "3471" ? "3471" : "3469");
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
    hasTouch: width < 500,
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
  await shop.locator("#preview woff-shirt canvas").waitFor();
  await button(shop, "Front");
  await shop.getByRole("button", { name: "Front", pressed: true }).waitFor();
  await button(shop, "Back");
  await shop.waitForTimeout(500);
  await shot(shop, "sample");
  await shop.getByText("Use captain’s reply").click();
  await button(shop, "Send for review");
  await shop.getByText("Review your jerseys").waitFor();
  await shop.goBack();
  console.log("PASS free landing and interactive sample");
  const free = await page(320);
  await free.emulateMedia({ colorScheme: "dark" });
  await free.goto(origin + "/pricing/proof");
  await button(free, "Design a shirt");
  await fits(free);
  await free.getByLabel("Custom shirt color").fill("#aacc66");
  await free.getByText("#AACC66").waitFor();
  const touch = await free.context().newCDPSession(free);
  const mobileShirt = free.locator(".tee-stage canvas");
  const boxOnPhone = await mobileShirt.boundingBox();
  const pinch = async (type, spread) =>
    touch.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: spread
        ? [-1, 1].map((sign, id) => ({
            x: boxOnPhone.x + boxOnPhone.width / 2 + sign * spread,
            y: boxOnPhone.y + boxOnPhone.height / 2,
            id,
          }))
        : [],
    });
  const covered = (canvas) =>
    canvas.evaluate((c) => {
      const pixels = c
        .getContext("2d")
        .getImageData(0, 0, c.width, c.height).data;
      let count = 0;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) count++;
      return count / (c.width * c.height);
    });
  await free.waitForTimeout(400);
  const originalArea = await covered(mobileShirt);
  await pinch("touchStart", 45);
  await pinch("touchMove", 76);
  await pinch("touchEnd", 0);
  await free.waitForTimeout(400);
  assert.ok((await covered(mobileShirt)) > originalArea * 1.2);
  await button(free, "Reset view");
  await free.waitForTimeout(550);
  assert.ok(Math.abs((await covered(mobileShirt)) - originalArea) < 0.01);
  await touch.detach();
  await free.locator("input[type=file]").setInputFiles({
    name: "wrong.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("sample"),
  });
  await free
    .getByText(/Choose a JPG/)
    .first()
    .waitFor();
  await button(free, "Continue to team list");
  await free.getByText("Sign in and keep draft").waitFor();
  await free.getByText("Paste a team list").click();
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
  const canvas = shop.locator(".tee-stage canvas");
  const upload = shop.locator("input[type=file]");
  const pressSide = async (side) => {
    await button(shop, side);
    await shop
      .getByRole("button", { name: side, pressed: true, exact: true })
      .waitFor();
    await shop.waitForTimeout(450);
  };
  await shot(shop, "shirt");
  const box = await canvas.boundingBox();
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2;
  const drag = async (x, y, dx, dy) => {
    await shop.mouse.move(x, y);
    await shop.mouse.down();
    await shop.mouse.move(x + dx, y + dy, { steps: 8 });
    await shop.mouse.up();
    await shop.waitForTimeout(280);
  };
  const coverage = () => covered(canvas);
  const start = await coverage();
  assert.ok(start > 0.1);
  await shop.mouse.move(cx, cy);
  await shop.mouse.wheel(0, -150);
  await shop.waitForTimeout(350);
  assert.ok((await coverage()) > start * 1.16);
  await shop.mouse.wheel(0, 150);
  await shop.waitForTimeout(350);
  assert.ok(Math.abs((await coverage()) - start) < 0.01);
  await drag(cx - box.width * 0.23, cy, box.width * 0.5, 0);
  assert.equal(
    await shop
      .getByRole("button", { name: "Back", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  await pressSide("Front");
  await button(shop, "Pine");
  const graphic = async (gradient) => {
    const src = await shop.evaluate((gradient) => {
      const el = document.createElement("canvas");
      el.width = el.height = 320;
      const ctx = el.getContext("2d");
      const g = ctx.createLinearGradient(0, 0, 320, 320);
      g.addColorStop(0, "#38eaff");
      g.addColorStop(1, "#fffdbc");
      ctx.fillStyle = gradient ? g : "white";
      ctx.fillRect(0, 0, 320, 320);
      ctx.fillStyle = gradient ? "red" : "blue";
      ctx.beginPath();
      ctx.arc(160, 160, 95, 0, Math.PI * 2);
      ctx.fill();
      return el.toDataURL();
    }, gradient);
    return {
      name: "graphic.png",
      mimeType: "image/png",
      buffer: Buffer.from(src.split(",")[1], "base64"),
    };
  };
  const alpha = () =>
    shop.locator(".tee-file img").evaluate(async (img) => {
      await img.decode();
      const c = document.createElement("canvas");
      c.width = c.height = 100;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, 100, 100);
      return [
        ctx.getImageData(1, 1, 1, 1).data[3],
        ctx.getImageData(50, 50, 1, 1).data[3],
      ];
    });
  await upload.setInputFiles(await graphic(false));
  await button(shop, "Remove background");
  await shop.getByText("Restore background").waitFor();
  assert.deepEqual(await alpha(), [0, 255]);
  await button(shop, "Restore background");
  assert.deepEqual(await alpha(), [255, 255]);
  await button(shop, "Remove background");
  await shop.getByText("Restore background").waitFor();
  await shop.getByLabel("Print size").press("ArrowLeft");
  await drag(cx, cy - 24, 19, 65);
  await shop.getByText("Recenter").waitFor();
  await shot(shop, "shirt-front");
  await pressSide("Back");
  await upload.setInputFiles(await graphic(true));
  await button(shop, "Remove background");
  await shop.getByText("Restore background").waitFor({ timeout: 60000 });
  assert.deepEqual(await alpha(), [0, 255]);
  await drag(cx, cy - 24, -25, 18);
  await shop.getByText("Recenter").waitFor();
  await shot(shop, "shirt-back");
  await shop.setViewportSize({ width: 320, height: 740 });
  await fits(shop);
  await shop.setViewportSize({ width: 1280, height: 900 });
  await pressSide("Front");
  await shop.getByText("Recenter").waitFor();
  await button(shop, "Continue to team list");
  await shop.getByLabel("Order name").fill("Northbank FC");
  await shop.getByText("Paste a team list").click();
  console.log(
    "PASS 3D rotation, wheel zoom, two prints, solid & model cutouts, undo, resize and placement",
  );
  await shop
    .locator("textarea")
    .first()
    .fill("Name,Number,Size\nসোহেল,07,M\nRafi,07,L");
  await button(shop, "Import rows");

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
  const verifyArt = async () => {
    const {
      rows: [{ art }],
    } = await db.query(
      "select data->'art' art from woff_private.proofs where owner_id=$1",
      [uid],
    );
    assert.equal(art.color, "#155751");
    assert.ok(art.front.x > 0 && art.front.y > 0 && art.back.x < 0);
    assert.notEqual(art.front.src, art.back.src);
    return art;
  };
  const firstArt = await verifyArt();
  await button(guest, "Back");
  await guest.getByRole("button", { name: "Back", pressed: true }).waitFor();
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
  await button(shop, "Continue to team list");
  await shop.getByLabel("Size 2").selectOption("XL");
  await button(shop, "Create review link");
  const second = await link();
  assert.notEqual(first, second);
  assert.deepEqual(await verifyArt(), firstArt);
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
  assert.equal(await shop.locator(".tee-pair canvas:visible").count(), 2);
  await shop.getByText("Shirt color #155751").waitFor();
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
  await shop.getByText("Revise your shirt", { exact: true }).waitFor();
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
  await button(shop, "Continue to team list");
  await shop.getByText(/used all three/).waitFor();
  await shop.getByLabel("Order name").fill("Saved title");
  await button(shop, "Keep draft in this tab");
  await button(shop, "Resume draft");
  await button(shop, "Continue to team list");
  assert.equal(await shop.getByLabel("Order name").inputValue(), "Saved title");
  await db.query(
    "insert into public.sender_entitlements(user_id,plan,status,pro_until) values($1,'pro','active',now()+interval '1 month') on conflict(user_id) do update set plan='pro',status='active',pro_until=excluded.pro_until",
    [uid],
  );
  await shop.reload();
  await shop.getByText(/0 of 20 Pro orders/).waitFor();
  await button(shop, "New order");
  await upload.setInputFiles("public/apple-touch-icon.png");
  await shop.getByText("Replace image").waitFor();
  await button(shop, "Continue to team list");
  await shop.getByLabel("Order name").fill("Test club");
  await shop.getByText("Paste a team list").click();
  await button(shop, "Try example");
  await button(shop, "Import rows");

  await button(shop, "Create review link");
  await button(shop, "Reuse design and sizes");
  await shop.getByText("Replace image").waitFor();
  await button(shop, "Continue to team list");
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
