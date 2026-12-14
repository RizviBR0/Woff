"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { ArrowRight, RefreshCw, Printer, Download } from "lucide-react";
import { ownerProof } from "@/lib/proof-actions";
import type { Design, Order, Queue } from "@/lib/proof";
import {
  Art,
  CopyText,
  date,
  linkFor,
  OrderTable,
  ShirtPreview,
  stateText,
  Totals,
} from "./components";
import { draftKey, Editor, emptyOrder } from "./editor";

function Production({
  job,
  back,
  run,
}: {
  job: Order;
  back: () => void;
  run: (fn: () => Promise<void>) => void;
}) {
  const [qr, setQr] = useState("");
  useEffect(() => {
    import("qrcode")
      .then((q) => q.toDataURL(linkFor(job, true), { width: 165, margin: 2 }))
      .then(setQr)
      .catch(() => toast.error("Status code unavailable. Try again."));
  }, [job]);
  async function exportProof(print: boolean) {
    const fresh = await ownerProof("export", job.id, job.version);
    if (!fresh.ok) {
      toast.error(fresh.error);
      back();
      return;
    }
    const order = fresh.value as Order;
    if (print) {
      window.print();
      return;
    }
    const { rosterWorkbook } = await import("@/lib/proof-export");
    const file = await rosterWorkbook({
      job: order.id.slice(0, 8) + " · " + order.data.title,
      version: String(order.version),
      design: "See matching PDF for artwork",
      statusUrl: linkFor(order, true),
      approvedBy: order.reviewer!,
      approvedAt: date(order.decided!),
      rows: [...order.data.rows].sort(
        (a, b) =>
          order.data.sizes.indexOf(a.size) - order.data.sizes.indexOf(b.size),
      ),
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = "woff-" + job.id.slice(0, 8) + "-v" + job.version + ".xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  }
  return (
    <div className="pf-production">
      <div className="pf-title">
        <div>
          <h1>{job.data.title}</h1>
          <p>
            Order {job.id.slice(0, 8)} · Version {job.version} ·{" "}
            {job.data.rows.length} shirts
          </p>
        </div>
        <div className="pf-actions">
          <button className="pf-btn light" onClick={back}>
            Orders
          </button>
          <button
            className="pf-btn light"
            disabled={!qr}
            onClick={() => run(() => exportProof(true))}
          >
            <Printer /> Print / PDF
          </button>
          <button
            className="pf-btn"
            onClick={() => run(() => exportProof(false))}
          >
            <Download /> Download Excel
          </button>
        </div>
      </div>
      <div className="pf-grid">
        <section className="pf-card">
          <h2>Approved print list</h2>
          <Totals data={job.data} />
          <OrderTable job={job} sorted />
        </section>
        <section className="pf-card pf-stack">
          <h2>Approved artwork</h2>
          <Art src={job.data.art} />
          <p>
            Approved by {job.reviewer} on {date(job.decided!)}. Name supplied by
            reviewer.
          </p>
          <p>
            Scan before printing. Stop if the version changed or the status is
            unavailable.
          </p>
          {qr && (
            // eslint-disable-next-line @next/next/no-img-element -- locally generated status QR
            <img
              width={165}
              height={165}
              src={qr}
              alt="Check live print status"
            />
          )}
          <CopyText label="Copy status link" value={linkFor(job, true)} />
        </section>
      </div>
    </div>
  );
}

export function Shop({ checkout, test }: { checkout: boolean; test: boolean }) {
  const [queue, setQueue] = useState<Queue | null>(null),
    [job, open] = useState<Order | null>(null),
    [draft, edit] = useState<Design | null>(null);
  const [loading, load] = useState(true),
    [failed, fail] = useState(false),
    [printing, print] = useState(false);
  const [busy, wait] = useState(false),
    lock = useRef(false),
    draftId = useRef("");
  const [filter, select] = useState("all");
  const [saved, remember] = useState<Design | null>(null);
  function start(data: Design) {
    draftId.current = crypto.randomUUID();
    edit(data);
    window.scrollTo(0, 0);
  }
  async function refresh() {
    try {
      const res = await ownerProof("list");
      if (!res.ok) throw Error(res.error);
      setQueue(res.value as Queue | null);
      fail(false);
    } catch {
      fail(true);
      setQueue(null);
    } finally {
      load(false);
    }
  }
  useEffect(() => {
    void refresh();
    try {
      const saved = sessionStorage.getItem(draftKey);
      if (saved) {
        start(JSON.parse(saved));
        sessionStorage.removeItem(draftKey);
      }
    } catch {
      toast.error("Could not resume the draft.");
    }
  }, []);
  useEffect(() => {
    // A shop can return from a second tab after the captain has responded.
    // Never overwrite an in-progress draft with a background refresh.
    let cancelled = false;
    async function check() {
      if (lock.current || document.hidden || cancelled) return;
      try {
        const res = await ownerProof("list");
        if (!res.ok || lock.current || cancelled) return;
        const list = res.value as Queue | null;
        setQueue(list);
        if (!job || draft) return;
        const current = list?.jobs.find((j) => j.id === job.id);
        if (!current || current.version !== job.version) {
          open(null);
          print(false);
          toast.info("The previous order is no longer current.");
        } else if (current.state !== job.state) {
          const updated = await ownerProof("get", current.id);
          if (updated.ok && !cancelled && !lock.current)
            open(updated.value as Order);
        }
      } catch {
        /* Keep the last view. Exports always recheck with the server. */
      }
    }
    window.addEventListener("focus", check);
    const timer = job && !draft ? setInterval(check, 30000) : undefined;
    return () => {
      cancelled = true;
      window.removeEventListener("focus", check);
      clearInterval(timer);
    };
  }, [job, draft]);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    try {
      await fn();
    } catch {
      toast.error(
        "Unable to confirm the result. Refresh the queue before retrying.",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function back() {
    edit(null);
    open(null);
    print(false);
    void refresh();
    window.scrollTo(0, 0);
  }
  function act(
    op: "get" | "create" | "send" | "pause" | "close" | "export",
    id: string,
    version?: number,
    data?: Design,
  ) {
    void run(async () => {
      const res = await ownerProof(op, id, version, data);
      if (!res.ok) {
        toast.error(res.error);
        await refresh();
        return;
      }
      if (op === "close") {
        back();
        return;
      }
      const result = res.value as Order;
      open(result);
      edit(result.state === "paused" ? result.data : null);
      print(op === "export");
      window.scrollTo(0, 0);
      if (op !== "get") await refresh();
    });
  }
  return (
    <fieldset disabled={busy} className="pf-workspace" aria-busy={busy}>
      {busy && (
        <div className="pf-busy" role="status">
          Working…
        </div>
      )}
      {draft ? (
        <>
          {job?.feedback && (
            <p className="pf-notice">Requested change · {job.feedback}</p>
          )}
          <Editor
            initial={draft}
            revision={!!job}
            back={back}
            save={(data) => {
              remember(data);
              back();
            }}
            queue={queue}
            checkout={checkout}
            test={test}
            submit={(data) =>
              act(
                job ? "send" : "create",
                job?.id || draftId.current,
                job?.version,
                data,
              )
            }
          />
          {job && (
            <button
              className="pf-link"
              onClick={() => {
                if (
                  confirm(
                    "Delete this order, all artwork and both links permanently?",
                  )
                )
                  act("close", job.id, job.version);
              }}
            >
              Delete paused order
            </button>
          )}
        </>
      ) : job ? (
        printing ? (
          <Production job={job} back={back} run={run} />
        ) : (
          <>
            <div className="pf-title">
              <div>
                <h1>{job.data.title}</h1>
                <p>
                  Order {job.id.slice(0, 8)} · Version {job.version} · Expires{" "}
                  {date(job.expires)}
                </p>
              </div>
              <div className="pf-actions">
                <button className="pf-btn light" onClick={back}>
                  Orders
                </button>
                <button
                  className="pf-btn light"
                  onClick={() => act("get", job.id)}
                >
                  <RefreshCw /> Refresh
                </button>
              </div>
            </div>
            <div className="pf-grid">
              <section className="pf-card">
                <Art src={job.data.art} />
                <Totals data={job.data} />
                <OrderTable job={job} />
              </section>
              <aside className="pf-card pf-stack">
                <h2>{stateText[job.state]}</h2>
                {job.state === "sent" ? (
                  <>
                    <p>
                      Share this link privately with one captain. Anyone with it
                      can see this order and submit the first decision without
                      signing in.
                    </p>
                    <input
                      aria-label="Review link"
                      readOnly
                      value={linkFor(job, false)}
                      onFocus={(e) => e.target.select()}
                    />
                    <CopyText
                      value={linkFor(job, false)}
                      label="Copy review link"
                    />
                    <a
                      className="pf-link"
                      href={linkFor(job, false)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View as captain
                    </a>
                  </>
                ) : job.feedback ? (
                  <p className="pf-notice">{job.feedback}</p>
                ) : (
                  <>
                    <p>
                      {job.reviewer} approved version {job.version} on{" "}
                      {date(job.decided!)}.
                    </p>
                    <button
                      className="pf-btn"
                      onClick={() => act("export", job.id, job.version)}
                    >
                      Open print sheet <ArrowRight />
                    </button>
                  </>
                )}
                <button
                  className="pf-btn light"
                  onClick={() => {
                    if (
                      confirm(
                        "Revoke this review link and put printing on hold? The new version will need approval.",
                      )
                    )
                      act("pause", job.id, job.version);
                  }}
                >
                  Revoke link and revise
                </button>
                {queue?.pro && (
                  <button
                    className="pf-btn light"
                    onClick={() => {
                      open(null);
                      start({
                        ...emptyOrder(),
                        art: job.data.art,
                        sizes: job.data.sizes,
                      });
                    }}
                  >
                    Reuse design and sizes
                  </button>
                )}
                <button
                  className="pf-link"
                  onClick={() => {
                    if (
                      confirm(
                        "Permanently delete this order and its links? Export your files first. Deleted orders still count toward usage.",
                      )
                    )
                      act("close", job.id, job.version);
                  }}
                >
                  Close and delete order
                </button>
              </aside>
            </div>
          </>
        )
      ) : (
        <>
          {(!queue || !queue.jobs.length) && (
            <section className="pf-hero">
              <div>
                <h1>
                  Know exactly
                  <br />
                  what to print<span>.</span>
                </h1>
                <p>
                  Send the jersey design and team list in one link. Your captain
                  checks every name, number and size. You get an approved print
                  sheet.
                </p>
                <div className="pf-actions">
                  <button
                    className="pf-btn"
                    onClick={() => start(emptyOrder())}
                  >
                    Check my roster <ArrowRight />
                  </button>
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- standalone HTML sample */}
                  <a className="pf-btn light" href="/pricing/proof/sample">
                    Try a sample order
                  </a>
                </div>
                <p className="pf-small">
                  Three orders free per shop. Then $8/month for 20 new orders.
                  <br />
                  Captains review free without an account.
                </p>
              </div>
              <div className="pf-sample">
                <ShirtPreview
                  row={{ name: "TANVIR", number: "07", size: "M" }}
                />
                <div>
                  <b>Northbank FC</b>
                  <span>Home jersey · 07 · M</span>
                </div>
              </div>
            </section>
          )}
          {loading ? (
            <p role="status">Loading orders…</p>
          ) : failed ? (
            <p role="alert">
              Orders unavailable.{" "}
              <button className="pf-link" onClick={refresh}>
                Try again
              </button>
            </p>
          ) : !queue ? (
            <p>
              Already have orders?{" "}
              <Link href="/sign-in?next=%2Fpricing%2Fproof" className="pf-link">
                Sign in to your shop
              </Link>
            </p>
          ) : (
            <>
              <div className="pf-title">
                <div>
                  <h1>Order approvals</h1>
                  <p>
                    {queue.used} of {queue.limit}{" "}
                    {queue.pro
                      ? "Pro orders used this billing period"
                      : "free orders used"}{" "}
                    · {queue.active} of 10 active slots
                  </p>
                </div>
                <div className="pf-actions">
                  {saved && (
                    <button
                      className="pf-btn light"
                      onClick={() => {
                        start(saved);
                        remember(null);
                        sessionStorage.removeItem(draftKey);
                      }}
                    >
                      Resume draft
                    </button>
                  )}
                  <button className="pf-btn light" onClick={refresh}>
                    <RefreshCw /> Refresh
                  </button>
                  <button
                    className="pf-btn"
                    onClick={() => start(emptyOrder())}
                  >
                    New order
                  </button>
                </div>
              </div>
              <section className="pf-card pf-stack">
                <div className="pf-actions">
                  <select
                    className="pf-filter"
                    aria-label="Order status"
                    onChange={(e) => select(e.target.value)}
                    value={filter}
                  >
                    <option value="all">All orders</option>
                    {Object.entries(stateText).map(([k, v]) => (
                      <option value={k} key={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <span className="pf-small">
                    {Math.ceil(queue.bytes / 1048576)} MiB used of{" "}
                    {queue.pro ? "1 GiB" : "400 MiB"} across rooms and orders
                  </span>
                </div>
                {queue.jobs
                  .filter((j) => filter === "all" || j.state === filter)
                  .map((j) => (
                    <button
                      className="pf-job"
                      onClick={() => act("get", j.id)}
                      key={j.id}
                    >
                      <span>
                        <b>{j.title}</b>
                        <small>
                          {j.id.slice(0, 8)} · v{j.version} · {j.count} shirts ·
                          Expires {date(j.expires)}
                        </small>
                      </span>
                      <span data-state={j.state}>{stateText[j.state]}</span>
                      <ArrowRight size={18} />
                    </button>
                  ))}
                {!queue.jobs.some(
                  (j) => filter === "all" || j.state === filter,
                ) && <p>No matching orders yet.</p>}
              </section>
              {!queue.pro && (
                <p className="pf-small">
                  Only the first send counts.{" "}
                  <Link className="pf-link" href="/pricing">
                    Compare plans
                  </Link>
                </p>
              )}
            </>
          )}
        </>
      )}
    </fieldset>
  );
}
