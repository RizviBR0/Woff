/* eslint-disable @next/next/no-img-element -- ephemeral, local JPEG previews */
import { useId, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import type { Design, Order, Shirt } from "@/lib/proof";

export const stateText = {
  sent: "Awaiting review",
  paused: "On hold",
  changes: "Changes requested",
  approved: "Approved",
};
export const date = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
export function ShirtPreview({ row }: { row: Shirt }) {
  const id = useId().replace(/:/g, "");
  const shape =
    "M145 34Q190 51 235 34L294 55 356 155Q337 181 294 190L276 158Q270 208 281 353Q190 375 99 353Q110 208 104 158L86 190Q43 181 24 155L86 55Z";
  return (
    <svg viewBox="0 0 380 390" className="pf-shirt" aria-hidden="true">
      <defs>
        <clipPath id={id}>
          <path d={shape} />
        </clipPath>
        <pattern
          id={id + "s"}
          width="28"
          height="12"
          patternUnits="userSpaceOnUse"
        >
          <rect fill="#084e4c" width="28" height="12" />
          <rect fill="#07363f" width="10" height="12" />
        </pattern>
      </defs>
      <g clipPath={"url(#" + id + ")"}>
        <path d={shape} fill={"url(#" + id + "s)"} />
        <path
          d="M76 57L116 205 12 164ZM304 57L264 205 368 164Z"
          fill="#072936"
        />
        <path
          d="M18 144Q52 172 99 182M281 182Q328 172 362 144M141 30Q190 76 239 30M80 53L146 32M300 53L234 32"
          stroke="#fff3d5"
          strokeWidth="12"
          fill="none"
        />
        <path
          d="M18 134Q52 162 99 172M281 172Q328 162 362 134M142 38Q190 84 238 38M172 308q9-8 18 0t18 0m-36 8q9-8 18 0t18 0"
          stroke="#ff7737"
          strokeWidth="4"
          fill="none"
        />
        <g fill="#fff3d5" fontWeight="800" textAnchor="middle">
          <text
            x="190"
            y="109"
            textLength={Math.min(149, Math.max(row.name.length * 18, 20))}
            lengthAdjust="spacingAndGlyphs"
            fontSize="27"
          >
            {row.name || "—"}
          </text>
          <text
            x="190"
            y="261"
            fontSize="158"
            fontFamily="Impact, sans-serif"
            textLength={Math.min(148, (row.number.length || 1) * 67)}
            lengthAdjust="spacingAndGlyphs"
          >
            {row.number || "–"}
          </text>
        </g>
      </g>
    </svg>
  );
}
export function Totals({ data }: { data: Design }) {
  return (
    <div className="pf-totals">
      {data.sizes.map((s) => {
        const n = data.rows.filter((r) => r.size === s).length;
        return n ? (
          <span key={s}>
            {s} <b>{n}</b>
          </span>
        ) : null;
      })}
    </div>
  );
}
export function Lineup({ rows }: { rows: Shirt[] }) {
  const [focus, select] = useState<Shirt | null>(null);
  return (
    <details className="pf-lineup">
      <summary>Preview all {rows.length} names and numbers</summary>
      <p className="pf-small">
        Sample jerseys show spelling and digits only. Use the shop artwork to
        check the actual design.
      </p>
      <div>
        {rows.map((row, i) => (
          <button type="button" key={i} onClick={() => select(row)}>
            <ShirtPreview row={row} />
            <span>
              {row.name} · {row.number} · {row.size}
            </span>
          </button>
        ))}
      </div>
      {focus && (
        <dialog
          className="pf-modal"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onClose={() => select(null)}
        >
          <ShirtPreview row={focus} />
          <p>
            {focus.name} · {focus.number} · {focus.size}
          </p>
          <button type="button" className="pf-btn" onClick={() => select(null)}>
            Done
          </button>
        </dialog>
      )}
    </details>
  );
}
export function Art({ src }: { src: string }) {
  const [big, setBig] = useState(false);
  return (
    <>
      <button
        className="pf-art"
        onClick={() => setBig(true)}
        type="button"
        aria-label="Enlarge artwork"
      >
        <img src={src} alt="Shop artwork for approval" />
      </button>
      {big && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onClose={() => setBig(false)}
          className="pf-modal"
        >
          <img src={src} alt="Full artwork" />
          <button onClick={() => setBig(false)} className="pf-btn">
            Done
          </button>
        </dialog>
      )}
    </>
  );
}
export function linkFor(job: Order, staff: boolean) {
  return (
    location.origin +
    "/pricing/proof/review#" +
    (staff ? "status/" + job.version + "/" + job.staff_key : job.review_key)
  );
}
export function CopyText({ label, value }: { label: string; value: string }) {
  const [copied, set] = useState(false),
    [manual, show] = useState(false);
  return (
    <>
      <button
        type="button"
        className="pf-btn light"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set(true);
            setTimeout(() => set(false), 2100);
          } catch {
            show(true);
            toast.info("Select and copy the text below.");
          }
        }}
      >
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : label}
      </button>
      {manual && (
        <textarea
          readOnly
          aria-label={label}
          onFocus={(e) => e.target.select()}
          value={value}
        />
      )}
    </>
  );
}
export function OrderTable({
  job,
  sorted = false,
}: {
  job: Order;
  sorted?: boolean;
}) {
  const { rows, sizes } = job.data;
  const ordered = rows.map((row, i) => ({ row, i }));
  if (sorted)
    ordered.sort(
      (a, b) => sizes.indexOf(a.row.size) - sizes.indexOf(b.row.size),
    );
  return (
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Number</th>
          <th>Size</th>
        </tr>
      </thead>
      <tbody>
        {ordered.map(({ row, i }) => {
          const prev = job.previous?.rows[i];
          return (
            <tr key={i}>
              {(["name", "number", "size"] as const).map((k) => (
                <td key={k}>
                  {prev && prev[k] !== row[k] && !sorted && (
                    <del>{prev[k]} </del>
                  )}
                  {row[k]}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
