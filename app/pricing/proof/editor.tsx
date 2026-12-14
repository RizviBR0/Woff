"use client";
import { useRef, useState } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { X, Plus } from "lucide-react";
import {
  defaultSizes,
  issues,
  parseRows,
  validateOrder,
  type Design,
  type Shirt,
  type Queue,
} from "@/lib/proof";
import { Art, CopyText, Totals, Lineup } from "./components";

const blank = (): Shirt => ({ name: "", number: "", size: "" });
export function emptyOrder(): Design {
  return {
    title: "",
    art: "",
    rows: [blank(), blank()],
    sizes: defaultSizes,
    duplicates: false,
  };
}
export const draftKey = "woff.proof.unsent.v1";
async function preview(file: File) {
  if (
    !["image/jpeg", "image/png"].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw Error("Choose a JPG or PNG up to 5 MiB.");
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    let scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    for (let step = 0; step < 6; step++) {
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", 0.9);
      if (url.length <= 700000 && url.startsWith("data:image/jpeg;"))
        return url;
      scale *= 0.8;
    }
    throw Error("Try a smaller image.");
  } finally {
    image.close();
  }
}
type Props = {
  initial: Design;
  revision: boolean;
  queue: Queue | null;
  checkout: boolean;
  test: boolean;
  submit: (data: Design) => void;
  back: () => void;
  save: (data: Design) => void;
};
export function Editor({
  initial,
  revision,
  queue,
  checkout,
  test,
  submit,
  back,
  save,
}: Props) {
  const [draft, set] = useState(initial);
  const [paste, write] = useState(""),
    [loading, load] = useState(false);
  const [sizeText, editSizes] = useState(initial.sizes.join(", "));
  const input = useRef<HTMLInputElement>(null);
  const { rows, art, sizes } = draft;
  const { errors, repeated } = issues(rows, sizes);
  const blocked = queue && !revision && queue.used >= queue.limit;
  const data = {
    ...draft,
    title: draft.title.trim(),
    rows: rows.map((r) => ({ ...r, name: r.name.trim() })),
  };
  const valid = !!validateOrder(data);
  const change = (rows: Shirt[]) =>
    set((s) => ({ ...s, rows, duplicates: false }));
  function patch(i: number, v: Partial<Shirt>) {
    change(rows.map((r, j) => (i === j ? { ...r, ...v } : r)));
  }
  function importRows() {
    try {
      const next = parseRows(paste);
      if (
        rows.some((r) => r.name || r.size || r.number) &&
        !confirm("Replace the current roster with the pasted rows?")
      )
        return;
      change(next);
      write("");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  async function upload(file?: File) {
    if (!file) return;
    load(true);
    try {
      const url = await preview(file);
      set((s) => ({ ...s, art: url }));
    } catch (e) {
      toast.error(
        e instanceof DOMException
          ? "This image could not be opened."
          : (e as Error).message,
      );
    } finally {
      load(false);
      if (input.current) input.current.value = "";
    }
  }
  function keep(next: string) {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(draft));
      if (next === "/pricing/proof") {
        toast.success(
          "Draft saved in this tab. Reopen Order approvals to resume.",
        );
        save(draft);
      } else location.assign(next);
    } catch {
      toast.error(
        "This browser could not keep a draft. Copy your list before leaving.",
      );
    }
  }
  return (
    <>
      <div className="pf-title">
        <div>
          <h1>{revision ? "Revise order" : "Check your roster"}</h1>
          <p>
            {revision
              ? "Printing and the previous link are on hold."
              : "Check a list free. Only sending for approval uses an order."}
          </p>
        </div>
        <button
          className="pf-btn light"
          onClick={() => {
            if (
              JSON.stringify(initial) === JSON.stringify(draft) ||
              confirm("Discard unsaved edits?")
            )
              back();
          }}
        >
          Back
        </button>
      </div>
      <div className="pf-grid">
        <section className="pf-card pf-stack">
          <h2>Team list</h2>
          <label>
            Paste a spreadsheet or a list in name, number, size order
            <textarea
              value={paste}
              onChange={(e) => write(e.target.value)}
              rows={3}
              placeholder={"Tanvir, 07, M\nNila, 04, L"}
            />
          </label>
          <p className="pf-small">
            Separate columns with commas, tabs or |. Include a header to change
            the column order. Use 2–50 rows.
          </p>
          <div className="pf-actions">
            <button
              className="pf-btn light"
              disabled={!paste.trim()}
              onClick={importRows}
            >
              Import rows
            </button>
            <button
              className="pf-link"
              onClick={() =>
                write(
                  "Name | Number | Size\nTanvir | 07 | M\nNila | 04 | L\nRafi | 11 | S",
                )
              }
            >
              Try example
            </button>
          </div>
          <label>
            Available sizes, separated by commas
            <input
              value={sizeText}
              maxLength={175}
              onChange={(e) => {
                const text = e.target.value;
                editSizes(text);
                const sizes = Array.from(
                  new Set(
                    text
                      .split(",")
                      .map((s) => s.trim().toUpperCase())
                      .filter(Boolean),
                  ),
                );
                set({ ...draft, sizes });
              }}
            />
          </label>
          {(!sizes.length ||
            sizes.length > 16 ||
            sizes.some((s) => s.length > 10)) && (
            <p role="alert">Use 1–16 sizes with up to 10 characters each.</p>
          )}
          <div className="pf-row pf-small">
            <span>Name</span>
            <span>Number</span>
            <span>Size</span>
          </div>
          {rows.map((r, i) => (
            <div className="pf-row" key={i}>
              <input
                aria-label={"Name " + (i + 1)}
                placeholder="Name"
                value={r.name}
                maxLength={40}
                onChange={(e) => patch(i, { name: e.target.value })}
              />
              <input
                aria-label={"Number " + (i + 1)}
                aria-invalid={
                  !!r.number &&
                  (repeated.includes(r.number) || !/^\d{1,3}$/.test(r.number))
                }
                placeholder="07"
                value={r.number}
                maxLength={3}
                inputMode="numeric"
                onChange={(e) => patch(i, { number: e.target.value })}
              />
              <select
                aria-label={"Size " + (i + 1)}
                value={r.size}
                onChange={(e) => patch(i, { size: e.target.value })}
              >
                <option value="">Size</option>
                {r.size && !sizes.includes(r.size) && (
                  <option value={r.size}>{r.size} ?</option>
                )}
                {sizes.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <button
                className="pf-remove"
                aria-label={"Remove row " + (i + 1)}
                disabled={rows.length <= 2}
                onClick={() => change(rows.filter((_, j) => i !== j))}
              >
                <X size={17} />
              </button>
            </div>
          ))}
          <div className="pf-actions">
            <button
              className="pf-btn light"
              disabled={rows.length >= 50}
              onClick={() => change([...rows, blank()])}
            >
              <Plus /> Add player
            </button>
            <CopyText
              label="Copy list"
              value={rows
                .map((r) => [r.name, r.number, r.size].join("\t"))
                .join("\n")}
            />
          </div>
          <Totals data={draft} />
          {!errors.length && <Lineup rows={rows} />}
          {errors.length > 0 && (
            <div role="status" className="pf-notice">
              {errors.slice(0, 3).map((s) => (
                <div key={s}>{s}</div>
              ))}
              {errors.length > 3
                ? "And " + (errors.length - 3) + " more rows to check."
                : ""}
            </div>
          )}
          {repeated.length > 0 && (
            <label className="pf-check pf-notice">
              <input
                type="checkbox"
                checked={draft.duplicates}
                onChange={(e) =>
                  set({ ...draft, duplicates: e.target.checked })
                }
              />
              I checked these repeated numbers and they’re intentional —{" "}
              {repeated.join(", ")}
            </label>
          )}
        </section>
        <section className="pf-card pf-stack">
          <h2>Get team approval</h2>
          <label>
            Order name
            <input
              readOnly={revision}
              placeholder="Northbank FC"
              value={draft.title}
              maxLength={80}
              onChange={(e) => set({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            Design proof · JPG or PNG up to 5 MiB
            <input
              ref={input}
              type="file"
              disabled={loading}
              accept="image/jpeg,image/png"
              onChange={(e) => upload(e.target.files?.[0])}
            />
          </label>
          {loading ? <p>Preparing preview…</p> : art && <Art src={art} />}
          <p className="pf-small">
            The captain sees this compressed preview on white and all{" "}
            {rows.length} rows. Check the preview before sending. Keep your
            production artwork separately.
          </p>
          {!revision && (
            <p>
              Orders expire 30 days after first send. Revisions are included.
            </p>
          )}
          {!queue ? (
            <>
              <p>
                Three orders free per verified shop account. Then $8/month for
                20 orders.
              </p>
              <button
                className="pf-btn"
                disabled={loading}
                onClick={() => keep("/sign-in?next=%2Fpricing%2Fproof")}
              >
                Sign in and keep draft
              </button>
              <p className="pf-small">
                Draft stays in this tab until restored. Return here in this tab
                after signing in.
              </p>
            </>
          ) : blocked ? (
            <>
              <p className="pf-notice">
                {queue.pro
                  ? "All 20 sends used this billing period."
                  : "You've used all three free orders. Pro includes 20 new orders per month for $8."}
              </p>
              {!queue.pro &&
                (checkout ? (
                  <button className="pf-btn" onClick={() => keep("/checkout")}>
                    {test ? "Try test checkout" : "Upgrade to Pro"}
                  </button>
                ) : (
                  <Link className="pf-link" href="/contact">
                    Ask about the pilot
                  </Link>
                ))}
              <button
                className="pf-btn light"
                onClick={() => keep("/pricing/proof")}
              >
                Keep draft in this tab
              </button>
            </>
          ) : (
            <>
              <p>
                {revision
                  ? "This revision uses no additional orders."
                  : queue.limit -
                    queue.used +
                    " " +
                    (queue.pro ? "Pro" : "free") +
                    " orders left. Creating the review link uses one."}
              </p>
              {!valid && (
                <p className="pf-small">
                  Add an order name and artwork, then check all names, 1–3 digit
                  numbers and sizes.
                </p>
              )}
              <button
                className="pf-btn"
                disabled={!valid || loading}
                onClick={() => submit(data)}
              >
                Create review link
              </button>
            </>
          )}
        </section>
      </div>
    </>
  );
}
