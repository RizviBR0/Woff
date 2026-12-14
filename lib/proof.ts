export type Shirt = { name: string; number: string; size: string };
export type Design = {
  title: string;
  art: string;
  rows: Shirt[];
  sizes: string[];
  duplicates: boolean;
};
export type Order = {
  id: string;
  version: number;
  state: "sent" | "changes" | "paused" | "approved";
  data: Design;
  previous?: Omit<Design, "art">;
  review_key?: string;
  staff_key?: string;
  reviewer?: string;
  feedback?: string;
  decided?: string;
  expires: string;
};
export type Queue = {
  pro: boolean;
  used: number;
  limit: number;
  active: number;
  bytes: number;
  until: string | null;
  jobs: (Pick<Order, "id" | "version" | "state" | "expires"> & {
    title: string;
    count: number;
  })[];
};
export const defaultSizes = ["XS", "S", "M", "L", "XL", "XXL"];
export function parseRows(input: string): Shirt[] {
  const lines = input.split(/\r?\n/).filter((s) => s.trim());
  if (!lines.length) throw Error("Paste at least two players.");
  const split = (line: string) => line.split(/\t|,|\||;/).map((s) => s.trim());
  const header = split(lines[0]).map((s) => s.toLowerCase());
  const hasHeader = ["name", "number", "size"].every((s) => header.includes(s));
  if (hasHeader && header.length !== 3)
    throw Error("Use exactly three columns in the header.");
  if (hasHeader) lines.shift();
  if (lines.length < 2 || lines.length > 50)
    throw Error("Include 2 to 50 players.");
  return lines.map((line, i) => {
    const cells = split(line);
    if (cells.length !== 3)
      throw Error(
        "Check row " +
          (i + 1) +
          ". Use three columns separated by tabs, commas or |.",
      );
    const [name, number, size] = hasHeader
      ? ["name", "number", "size"].map((k) => cells[header.indexOf(k)])
      : cells;
    return { name, number, size: size.toUpperCase() };
  });
}
export function issues(rows: Shirt[], sizes: string[]) {
  const repeated = rows
    .filter(
      (r, i) => r.number && rows.findIndex((a) => a.number === r.number) !== i,
    )
    .map((r) => r.number);
  const errors = rows.flatMap((r, i) => {
    const bad = [
      !r.name.trim() || r.name.length > 40 ? "name" : "",
      !/^\d{1,3}$/.test(r.number) ? "number" : "",
      !sizes.includes(r.size) ? "size" : "",
    ].filter(Boolean);
    return bad.length
      ? ["Row " + (i + 1) + " needs a valid " + bad.join(", ")]
      : [];
  });
  return { errors, repeated: [...new Set(repeated)] };
}
export function validateOrder(value: unknown): Design | null {
  if (!value || typeof value !== "object") return null;
  const { title, art, rows, sizes, duplicates } = value as Design;
  const clean = (v: unknown, n: number) =>
    typeof v === "string" &&
    v.trim() === v &&
    v.length > 0 &&
    v.length <= n &&
    !/[\u0000-\u001f]/.test(v);
  if (
    !clean(title, 80) ||
    typeof art !== "string" ||
    art.length > 700000 ||
    !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(art) ||
    !Array.isArray(sizes) ||
    !sizes.length ||
    sizes.length > 16 ||
    sizes.some((v) => !clean(v, 10)) ||
    new Set(sizes).size !== sizes.length ||
    !Array.isArray(rows) ||
    rows.length < 2 ||
    rows.length > 50 ||
    !rows.every(
      (r) => r && clean(r.name, 40) && clean(r.number, 3) && clean(r.size, 10),
    )
  )
    return null;
  const result = issues(rows, sizes);
  if (result.errors.length || (result.repeated.length && duplicates !== true))
    return null;
  return {
    title,
    art,
    rows: rows.map(({ name, number, size }) => ({ name, number, size })),
    sizes,
    duplicates: duplicates === true,
  };
}
