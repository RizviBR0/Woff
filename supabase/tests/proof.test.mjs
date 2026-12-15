// Recreates only an explicitly named disposable database on the loopback fixture.
// Exercises database authorization/accounting, not a provider or Storage HTTP API.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(
  path.resolve("internal/db-runtime/local-fixture.cjs"),
);
const { Client } = require("pg");
const base = "postgresql://postgres@127.0.0.1:55439/";
const database = "woff_proof_test";
const connectionString = base + database;
const admin = new Client({ connectionString: base + "postgres" });
await admin.connect();
await admin.query(`drop database if exists ${database} with (force)`);
await admin.query(`create database ${database}`);
await admin.end();
const db = new Client({ connectionString });
await db.connect();

try {
  await db.query(
    await readFile("supabase/tests/platform-bootstrap.sql", "utf8"),
  );
  for (const file of (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sql = (
      await readFile(path.join("supabase/migrations", file), "utf8")
    ).replace(
      /create extension if not exists pg_net with schema extensions;/i,
      "-- local no-network HTTP stub",
    );
    try {
      await db.query(sql);
    } catch (error) {
      error.message = `${file}: ${error.message}`;
      throw error;
    }
  }

  const a = randomUUID(),
    b = randomUUID(),
    c = randomUUID();
  for (const id of [a, b, c])
    await db.query(
      "insert into auth.users(id,email,email_confirmed_at,is_anonymous) values($1,$2,now(),false)",
      [id, id + "@example.invalid"],
    );
  const data = {
    title: "Riverside",
    rows: [
      { name: "T", number: "07", size: "M" },
      { name: "N", number: "04", size: "L" },
    ],
    sizes: ["M", "L"],
    art: "data:image/jpeg;base64,/9j/xA==",
  };
  const db2 = new Client({ connectionString });
  await db2.connect();
  try {
    for (const con of [db, db2]) await con.query("set role woff_auth_app");
    const owner = async (
      id,
      op,
      job = randomUUID(),
      v = 1,
      body = data,
      con = db,
    ) =>
      (
        await con.query("select woff_auth.proof_owner($1,$2,$3,$4,$5) result", [
          id,
          op,
          job,
          v,
          body,
        ])
      ).rows[0].result;
    const guest = async (
      key,
      op = "review",
      v = 1,
      msg = "Captain",
      con = db,
    ) =>
      (
        await con.query("select woff_auth.proof_guest($1,$2,$3,$4) result", [
          key,
          op,
          v,
          msg,
        ])
      ).rows[0].result;
    const admin = async (sql, args = []) => {
      await db.query("reset role");
      try {
        return await db.query(sql, args);
      } finally {
        await db.query("set role woff_auth_app");
      }
    };
    await assert.rejects(
      db.query("select * from woff_private.proofs"),
      /permission denied/,
    );
    for (const role of ["authenticated", "anon", "service_role"]) {
      await db.query("set role " + role);
      await assert.rejects(owner(a, "list"), /permission denied/);
      await assert.rejects(guest("test"), /permission denied/);
    }
    await db.query("set role woff_auth_app");
    await assert.rejects(owner(randomUUID(), "list"), /Verification/);
    await assert.rejects(
      owner(a, "create", randomUUID(), 1, { ...data, rows: [] }),
      /Invalid/,
    );
    const first = await owner(a, "create");
    for (const op of ["get", "pause", "send", "export", "close"])
      await assert.rejects(owner(b, op, first.id), /unavailable/);
    const review = await guest(first.review_key);
    for (const key of ["review_key", "staff_key", "owner_id"])
      assert.ok(!(key in review));
    await assert.rejects(guest(first.staff_key), /unavailable/);
    assert.equal((await guest(first.review_key, "status")).ready, false);
    await assert.rejects(owner(a, "export", first.id), /hold/);
    await assert.rejects(guest(first.review_key, "approve", 2), /closed/);
    await assert.rejects(
      guest(first.review_key, "approve", 1, "  "),
      /Invalid/,
    );
    await guest(first.review_key, "changes");
    await assert.rejects(guest(first.review_key, "approve"), /closed/);
    const paused = await owner(a, "pause", first.id);
    assert.equal(paused.version, 2);
    await assert.rejects(guest(first.review_key), /unavailable/);
    const print = {
      src: "data:image/webp;base64,UklGRg==",
      x: 0.12,
      y: -0.18,
      size: 0.72,
      ratio: 1,
    };
    const art = {
      color: "#fafafa",
      front: print,
      back: { ...print, x: -0.23 },
    };
    for (const bad of [
      null,
      {},
      { ...art, color: "red" },
      { ...art, front: null, back: null },
      { ...art, front: { ...print, src: "https://example.org" } },
      { ...art, back: { ...print, size: 3 } },
    ])
      await assert.rejects(
        owner(a, "send", first.id, 2, { ...data, art: bad }),
        /Invalid/,
      );
    const second = await owner(a, "send", first.id, 2, { ...data, art });
    assert.deepEqual((await guest(second.review_key)).data.art, art);
    assert.notEqual(second.review_key, first.review_key);
    const result = await Promise.allSettled(
      [db, db2].map((con) =>
        guest(second.review_key, "approve", 2, "Sami", con),
      ),
    );
    assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal((await guest(first.staff_key, "status", 2)).ready, true);
    assert.equal((await guest(first.staff_key, "status", 1)).ready, false);
    assert.equal(
      (await owner(a, "export", first.id, 2)).data.rows[0].number,
      "07",
    );
    assert.deepEqual((await owner(a, "export", first.id, 2)).data.art, art);
    assert.ok(!("art" in (await owner(a, "pause", first.id, 2)).previous));
    assert.equal((await guest(first.staff_key, "status", 2)).ready, false);
    await assert.rejects(owner(a, "export", first.id, 2), /Version/);
    await owner(a, "close", first.id, 3);
    assert.equal((await owner(a, "list")).used, 1);
    await owner(a, "create");
    const race = await Promise.allSettled(
      [db, db2].map((con) => owner(a, "create", randomUUID(), 1, data, con)),
    );
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
    await assert.rejects(owner(a, "create"), /allowance/);
    console.log(
      "PASS isolation, stale links, correction, concurrent review, holds, trial and last-slot race",
    );
    await admin(
      "insert into public.sender_entitlements(user_id,plan,status,pro_until) values($1,'pro','active',now()+interval '30 days')",
      [b],
    );
    for (let i = 0; i < 20; i++) {
      const j = await owner(b, "create");
      if (i < 10) await owner(b, "close", j.id);
    }
    assert.equal((await owner(b, "list")).used, 20);
    await assert.rejects(owner(b, "create"), /allowance/);
    await admin(
      "update public.sender_entitlements set pro_until=pro_until+interval '1 month' where user_id=$1",
      [b],
    );
    const queue = await owner(b, "list");
    assert.equal(queue.used, 0);
    await assert.rejects(owner(b, "create"), /Active order/);
    const id = queue.jobs[0].id,
      job = await owner(b, "get", id);
    await guest(job.review_key, "approve");
    await admin(
      "update public.sender_entitlements set pro_until=now()-interval '1 hour' where user_id=$1",
      [b],
    );
    assert.equal((await owner(b, "export", id)).state, "approved");
    await admin(
      "update woff_private.proofs set expires=now()-interval '1 minute' where id=$1",
      [id],
    );
    await assert.rejects(owner(b, "get", id), /unavailable/);
    await assert.rejects(guest(job.review_key), /unavailable/);
    assert.equal((await guest(job.staff_key, "status")).ready, false);
    await admin("delete from woff_private.proofs where expires <= now()");
    assert.equal((await owner(b, "list")).jobs.length, 9);
    await admin(
      "insert into public.spaces(slug,creator_device_id,is_pro) values('8132',$1,true)",
      [b],
    );
    await assert.rejects(
      admin(
        "insert into public.spaces(slug,creator_device_id,is_pro) values('8133',$1,true)",
        [b],
      ),
      /Active Pro room limit/,
    );
    await assert.rejects(owner(b, "create"), /Active order limit/);
    await admin(
      "insert into public.sender_entitlements(user_id,plan,status,pro_until,billing_test_mode) values($1,'pro','active',now()+interval '30 days',true)",
      [c],
    );
    assert.equal((await owner(c, "list")).pro, false);
    await admin(
      "update woff_private.pilot_capacity set billing_test_mode=true where id=1",
    );
    assert.equal((await owner(c, "list")).pro, true);
    const testOrder = await owner(c, "create");
    assert.equal((await owner(c, "list")).used, 1);
    await admin(
      "update woff_private.pilot_capacity set billing_test_mode=false where id=1",
    );
    const reverted = await owner(c, "list");
    assert.equal(reverted.pro, false);
    assert.equal(reverted.used, 0);
    assert.ok(reverted.bytes > 0);
    await owner(c, "close", testOrder.id);
    assert.equal((await owner(c, "list")).bytes, 0);
    console.log(
      "PASS shared room slots, separate payment modes and byte accounting",
    );
    console.log(
      "PASS paid cap, renewal, active slots, cancellation, expiry and cleanup",
    );
  } finally {
    await db2.end();
  }
} finally {
  await db.end();
}
