import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import {
  parseRows,
  issues,
  defaultSizes,
  fitPrint,
  blankShirt,
  maxImageLength,
  validateOrder,
} from "../lib/proof.ts";
import { rosterWorkbook } from "../lib/proof-export.ts";
const rows = parseRows("Size | Name | Number\nM | সোহেল | 07\nL | Tom | 10");
const design = {
  rows,
  art: "data:image/jpeg;base64,/9j/xA==",
  title: "FC",
  sizes: defaultSizes,
};
const print = {
  src: "data:image/webp;base64,UklGRg==",
  x: 0.12,
  y: -0.22,
  size: 0.8,
  ratio: 2,
};
test("shirt proofs preserve only the two independent printable sides and color", () => {
  const blank = blankShirt();
  for (const art of [
    { ...blank, front: print },
    { ...blank, back: print },
    { color: "#123abc", front: print, back: { ...print, ratio: 0.75, y: 0.1 } },
  ]) {
    assert.deepEqual(validateOrder({ ...design, art })?.art, art);
  }
  const art = {
    ...blank,
    front: { ...print, original: "private" },
    extra: "hidden",
  };
  assert.deepEqual(validateOrder({ ...design, art }).art, {
    ...blank,
    front: print,
  });
  for (const invalid of [
    null,
    blank,
    { ...art, color: "red" },
    { ...art, back: 5 },
    { ...art, front: null },
    ...[
      { x: Infinity },
      { y: NaN },
      { x: 1 },
      { y: -1 },
      { ratio: -1 },
      { size: 1.9 },
      { size: 0.01 },
      { src: "data:image/svg+xml;base64,AAAA" },
      { src: "https://example.org" },
      { src: print.src.slice(0, -2) + "A".repeat(maxImageLength) },
    ].map((changes) => ({ ...blank, back: { ...print, ...changes } })),
  ])
    assert.equal(validateOrder({ ...design, art: invalid }), null);
});
test("resizing and moving art always keeps the whole print inside its side", () => {
  for (const ratio of [1 / 1800, 0.3, 1, 2, 1800]) {
    for (const size of [0.16, 0.6, 1.23]) {
      const bounded = fitPrint({ ...print, size, ratio, x: -5, y: 5 });
      assert.equal(bounded.x, -0.615 + (Math.min(1, ratio) * size) / 2);
      assert.equal(bounded.y, 1.3 - (Math.min(1, 1 / ratio) * size) / 2);
      assert.deepEqual(fitPrint(bounded), bounded);
      assert.ok(
        validateOrder({ ...design, art: { ...blankShirt(), front: bounded } }),
      );
    }
  }
});

test("import keeps Unicode, column mapping, case, blanks and zeroes", () => {
  assert.equal(rows[0].name, "সোহেল");
  assert.equal(rows[0].number, "07");
  for (const sep of [",", ";", "|", "\t"]) {
    const parsed = parseRows(
      ["Jane,00,s", "Bob,15,L"].join("\n").replaceAll(",", sep),
    );
    assert.deepEqual(parsed[0], { name: "Jane", number: "00", size: "S" });
  }
  assert.equal(
    issues(parseRows("X,,s\nY,12,m"), defaultSizes).errors.length,
    1,
  );
});
test("ambiguous imports, incomplete rows and oversized lists cannot silently replace a roster", () => {
  for (const text of [
    "",
    "Name",
    "a,b\nb,c",
    "a,b,c,d\nx,y,z",
    Array(51).fill("A,3,S").join("\n"),
  ])
    assert.throws(() => parseRows(text));
});
test("order input rejects unsupported images, malformed sizes, missing fields and invalid lengths", () => {
  assert.ok(validateOrder(design));
  for (const patch of [
    { rows: [] },
    { rows: [null, null] },
    { rows: [rows[0]] },
    { sizes: [] },
    { sizes: ["M", "L", "L"] },
    { sizes: [3] },
    { title: " " },
    { title: "X".repeat(81) },
    { art: "data:image/svg+xml,<svg/>" },
    { art: design.art.repeat(50000) },
  ])
    assert.equal(validateOrder({ ...design, ...patch }), null);
  for (const change of [
    { name: "" },
    { name: "X".repeat(41) },
    { number: 15 },
    { number: "1234" },
    { number: "abc" },
    { size: "4XL" },
    { size: null },
  ]) {
    assert.equal(
      validateOrder({ ...design, rows: [rows[0], { ...rows[1], ...change }] }),
      null,
    );
  }
});
test("intentional duplicate numbers require explicit confirmation, unexpected fields are stripped", () => {
  const repeat = { ...design, rows: [rows[0], rows[0]] };
  assert.equal(validateOrder(repeat), null);
  assert.deepEqual(issues(repeat.rows, defaultSizes).repeated, ["07"]);
  const result = validateOrder({
    ...repeat,
    duplicates: true,
    owner_id: "a",
    state: "approved",
  });
  assert.ok(result);
  assert.equal(result.owner_id, undefined);
  assert.equal(result.state, undefined);
});
test("workbook exports literal XML-safe text and preserves leading zeroes and Bengali", async () => {
  const blob = await rosterWorkbook({
    job: "A & B",
    design: "Jersey",
    approvedBy: "Captain",
    approvedAt: "Monday",
    version: "2",
    rows: [...rows, { name: "=4<5", number: "01", size: "L" }],
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer(), {
    checkCRC32: true,
  });
  const xml = await zip.file("xl/worksheets/sheet1.xml").async("string");
  for (const s of ["A &amp; B", "সোহেল", ">07<", "=4&lt;5", "inlineStr"])
    assert.ok(xml.includes(s));
  assert.ok(!xml.includes("<f>"));
});
