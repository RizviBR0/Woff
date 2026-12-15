"use client";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { guestProof } from "@/lib/proof-actions";
import { type Order } from "@/lib/proof";
import { Art, date, OrderTable, Totals, stateText, Lineup } from "./components";

type View = {
  job?: Order;
  error?: string;
  staff?: {
    ready: boolean;
    version: number | null;
    id: string | null;
    expected: number;
  };
  key: string;
};
export function Review() {
  const [ready, setReady] = useState(false);
  const [view, set] = useState<View>({ key: "" });
  const [busy, wait] = useState(false),
    [changes, request] = useState(false),
    [error, warn] = useState("");
  useEffect(() => {
    let sequence = 0;
    function load() {
      const seq = ++sequence;
      const [key, number, secret] = location.hash.slice(1).split("/");
      const staff = key === "status";
      setReady(false);
      set({ key: "" });
      warn("");
      request(false);
      guestProof(
        staff ? secret : key,
        staff ? "status" : "review",
        staff ? Number(number) : undefined,
      )
        .then((result) => {
          if (seq !== sequence) return;
          if (!result.ok) set({ key, error: result.error });
          else if ("ready" in result.value)
            set({ key, staff: { ...result.value, expected: Number(number) } });
          else set({ key, job: result.value });
        })
        .catch(() => {
          if (seq === sequence)
            set({ key, error: "Unable to check this order. Try again." });
        });
    }
    load();
    const timer = location.hash.startsWith("#status/")
      ? setInterval(load, 30000)
      : undefined;
    window.addEventListener("hashchange", load);
    window.addEventListener("pageshow", load);
    return () => {
      sequence++;
      window.removeEventListener("hashchange", load);
      window.removeEventListener("pageshow", load);
      clearInterval(timer);
    };
  }, []);
  const { job, staff } = view;
  if (staff)
    return (
      <section className="pf-card pf-narrow">
        <h1>{staff.ready ? "Ready to print" : "Hold printing"}</h1>
        <p>
          {staff.id
            ? "Order " +
              staff.id.slice(0, 8) +
              " · Sheet v" +
              staff.expected +
              " · Current v" +
              staff.version
            : "No active approval found."}
        </p>
        <p>Check again before starting a print run.</p>
        <Button
          variant="primary"
          className="pf-btn"
          onClick={() => location.reload()}
        >
          Check again
        </Button>
      </section>
    );
  if (!job)
    return (
      <section className="pf-card pf-narrow" role="status">
        {view.error || "Checking this review link…"}
        {view.error && (
          <Button
            variant="primary"
            className="pf-btn"
            onClick={() => location.reload()}
          >
            Retry
          </Button>
        )}
      </section>
    );
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!job || busy || (!changes && !ready)) return;
    wait(true);
    warn("");
    try {
      const r = await guestProof(
        view.key,
        changes ? "changes" : "approve",
        job.version,
        String(new FormData(e.currentTarget).get("response")),
      );
      if (!r.ok) {
        warn(r.error);
        return;
      }
      if ("data" in r.value && location.hash.slice(1) === view.key) {
        set({ ...view, job: r.value });
        window.scrollTo(0, 0);
      }
    } catch {
      warn("Could not confirm the decision. Refresh before trying again.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="pf-title">
        <div>
          <h1>{job.data.title}</h1>
          <p>
            Order {job.id.slice(0, 8)} · Version {job.version} ·{" "}
            {stateText[job.state]}
          </p>
        </div>
      </div>
      <div className="pf-grid">
        <section className="pf-card">
          <h2>Artwork and {job.data.rows.length} shirts</h2>
          <Art src={job.data.art} onReady={setReady} />
          {job.previous && (
            <p className="pf-notice">
              Review the artwork again. Previous values for changed rows are
              crossed out. Previous total was {job.previous.rows.length}.
            </p>
          )}
          <OrderTable job={job} />
          <Totals data={job.data} />
          <Lineup
            rows={job.data.rows}
            color={
              typeof job.data.art === "string" ? undefined : job.data.art.color
            }
          />
        </section>
        <aside className="pf-card">
          {job.state === "sent" ? (
            <form onSubmit={submit} className="pf-stack">
              <h2>
                {changes ? "What needs to change?" : "Check before printing"}
              </h2>
              <p>
                Check the design and every player’s spelling, number and size.
                The shop will print from this version.
              </p>
              {job.data.duplicates && (
                <p className="pf-notice">
                  Some numbers are repeated. Check that this is intentional.
                </p>
              )}
              {changes ? (
                <label>
                  Message to the shop
                  <textarea name="response" required rows={4} maxLength={500} />
                </label>
              ) : (
                <>
                  <label>
                    Your name
                    <input
                      name="response"
                      required
                      maxLength={64}
                      autoComplete="name"
                    />
                  </label>
                  <label className="pf-check">
                    <input type="checkbox" required />I approve this artwork and
                    all {job.data.rows.length} shirts for printing.
                  </label>
                </>
              )}
              <p className="pf-small">
                Your response, name if entered, and decision time will be
                visible to the shop and anyone with this link. The name is
                self-reported. Link expires {date(job.expires)}.
              </p>
              {error && <p role="alert">{error}</p>}
              <Button
                variant="primary"
                className="pf-btn"
                disabled={busy || (!changes && !ready)}
              >
                {busy
                  ? "Saving…"
                  : changes
                    ? "Send changes"
                    : "Approve version " + job.version}
              </Button>
              <Button
                variant="secondary"
                className="pf-btn"
                type="button"
                disabled={busy}
                onClick={() => {
                  request(!changes);
                  warn("");
                }}
              >
                {changes ? "Back to review" : "Request changes"}
              </Button>
            </form>
          ) : (
            <div role="status">
              <h2>{stateText[job.state]}</h2>
              <p>{job.feedback || "Approved by " + job.reviewer}</p>
              <p>{date(job.decided!)} · The shop can now see your decision.</p>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
