/* eslint-disable @next/next/no-img-element -- ephemeral, local previews */
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import type { Design, Order, Shirt } from "@/lib/proof";

import { ShirtView } from "./shirt/view";
import { SampleShirt } from "./shirt/sample";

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
export function Lineup({ rows, color }: { rows: Shirt[]; color?: string }) {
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
          <SampleShirt row={focus} color={color} />
          <p>
            {focus.name} · {focus.number} · {focus.size}
          </p>
          <Button
            type="button"
            variant="primary"
            className="pf-btn"
            onClick={() => select(null)}
          >
            Done
          </Button>
        </dialog>
      )}
    </details>
  );
}
export function Art({
  src,
  onReady,
}: {
  src: Design["art"];
  onReady?: (v: boolean) => void;
}) {
  const [big, setBig] = useState(false);
  if (typeof src !== "string") return <ShirtView art={src} onReady={onReady} />;
  return (
    <>
      <button
        className="pf-art"
        onClick={() => setBig(true)}
        type="button"
        aria-label="Enlarge artwork"
      >
        <img
          src={src}
          alt="Shop artwork for approval"
          onLoad={() => onReady?.(true)}
        />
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
          <Button
            variant="primary"
            onClick={() => setBig(false)}
            className="pf-btn"
          >
            Done
          </Button>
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
      <Button
        type="button"
        variant="secondary"
        className="pf-btn"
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
      </Button>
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
