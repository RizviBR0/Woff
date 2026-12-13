"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Copy, Download, RefreshCcw, Share2 } from "lucide-react";
import { Button } from "./ui/button";
import styles from "./homepage.module.css";

const steps = [
  {
    title: "Add your files",
    text: "Choose Start sharing to open a room. Drop in a file or write a note. To try it first, share a sample screenshot here.",
  },
  {
    title: "Share the room",
    text: "Send the invitation link or four-digit code. If the other device is nearby, scan the room’s QR code.",
  },
  {
    title: "Save a copy",
    text: "Open the room on your other device and download the files you need before the room expires.",
  },
];

// Public screenshots from a local demo room. Sharing one never grants room access.
const samples = [
  { name: "Room composer", file: "woff-composer.png", alt: "Woff’s message box with a poster review request and file upload tools" },
  { name: "Note editor", file: "woff-checklist.png", alt: "A checklist for a Friday exhibition in Woff’s note editor" },
  { name: "Code snippet", file: "woff-code.png", alt: "A JavaScript snippet in Woff that converts bytes to MiB" },
];

export function TransferExample() {
  const [step, setStep] = useState(0);
  const [index, setIndex] = useState(0);
  const [qr, setQr] = useState("");
  const [copy, setCopy] = useState<"ready" | "copied" | "failed">("ready");
  const sample = useRef<HTMLDivElement>(null);

  const example = samples[index];
  const path = `/samples/${example.file}`;
  const link = typeof window === "undefined" ? path : new URL(path, window.location.origin).href;

  function changeSample(direction: number) {
    setIndex((current) => (current + direction + samples.length) % samples.length);
    setQr("");
    setCopy("ready");
  }

  function showSample(nextStep: number) {
    setStep(nextStep);
    // The previous action disappears, so keep keyboard focus in the example.
    requestAnimationFrame(() => {
      const card = sample.current;
      card?.querySelector<HTMLElement>("[data-sample-action]")?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: "nearest" });
    });
  }

  useEffect(() => {
    if (step !== 1 || qr) return;
    let cancelled = false;
    import("qrcode")
      .then((code) => code.toDataURL(link, { width: 320, margin: 4 }))
      .then((data) => { if (!cancelled) setQr(data); })
      .catch(() => { if (!cancelled) setQr("unavailable"); });
    return () => { cancelled = true; };
  }, [step, qr, link]);

  useEffect(() => {
    if (copy === "ready") return;
    const timer = setTimeout(() => setCopy("ready"), 3000);
    return () => clearTimeout(timer);
  }, [copy]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  return (
    <div id="features" className={styles.walkthrough}>
      <h2 id="how-title" className={styles.title}>
        How it works<span>.</span>
      </h2>
      <ol className={styles.steps} id="transfer-steps">
        {steps.map(({ title, text }, i) => (
          <li key={title}>
            <h3>
              <button
                type="button"
                className={styles.step}
                aria-expanded={step === i}
                aria-controls={`step-${i} sample-transfer`}
                onClick={() => setStep(i)}
              >
                <span id={step === i ? "current-step-number" : undefined} aria-hidden>{i + 1}</span>
                {title}
                <ArrowRight size={18} aria-hidden />
              </button>
            </h3>
            <p hidden={step !== i} id={`step-${i}`}>{text}</p>
          </li>
        ))}
      </ol>

      <div ref={sample} id="sample-transfer" className={styles.printPosition}>
        <div id="sample-preview" className={styles.print}>
          <div className={styles.picture}>
            <Image key={path} src={path} alt={example.alt} fill sizes="(max-width: 760px) 94vw, 540px" className="object-contain" />
            {step === 1 && qr !== "unavailable" && (
              <div className={styles.qr}>
                {qr ? <Image src={qr} unoptimized width={160} height={160} className="rounded-lg" alt="Scan to open the Woff screenshot" /> :
                  <span role="status" className="text-sm text-white">Preparing QR code…</span>}
              </div>
            )}
          </div>
          <div className={styles.caption}>
            <div className={styles.picker}>
              {step === 0 && (
                <button type="button" aria-label="Previous screenshot" onClick={() => changeSample(-1)}>
                  <ChevronLeft size={18} aria-hidden />
                </button>
              )}
              <div aria-live="polite" aria-atomic="true">
                <p className={styles.handwriting}>{step === 0 ? example.name : step === 1 ? "Share the screenshot" : "Save a copy"}</p>
                <p className="text-[13px] text-muted-foreground">
                  {step === 0 ? `Screenshot ${index + 1} of ${samples.length}` :
                    step === 1 ? (qr === "unavailable" ? "Copy the image link." : "Scan or copy the image link.") : example.file}
                </p>
              </div>
              {step === 0 && (
                <button type="button" aria-label="Next screenshot" onClick={() => changeSample(1)}>
                  <ChevronRight size={18} aria-hidden />
                </button>
              )}
            </div>
            {step === 0 && (
              <Button variant="primary" data-sample-action className="h-11 px-5 text-sm" onClick={() => showSample(1)}>
                <Share2 size={16} aria-hidden /> Share sample
              </Button>
            )}
            {step === 1 && (
              <div className="flex items-center gap-4">
                <Button variant="outline" data-sample-action onClick={copyLink} className="gap-2">
                  {copy === "copied" ? <Check aria-hidden size={16} /> : <Copy aria-hidden size={16} />}
                  {copy === "copied" ? "Copied" : "Copy link"}
                </Button>
                <button type="button" className="inline-flex items-center gap-2 py-3 text-sm font-medium" onClick={() => showSample(2)}>
                  Next <ArrowRight aria-hidden size={16} />
                </button>
              </div>
            )}
            {step === 2 && (
              <div className="flex items-center gap-2">
                <Button asChild variant="primary" className="h-11 px-5 text-sm">
                  <a href={path} download data-sample-action>
                    <Download size={16} aria-hidden /> Download
                  </a>
                </Button>
                <Button variant="ghost" size="icon" aria-label="Restart example" onClick={() => showSample(0)}>
                  <RefreshCcw size={16} aria-hidden />
                </Button>
              </div>
            )}
            {step === 1 && copy === "failed" && (
              <input aria-label="Copy this image link" readOnly className="w-full rounded-md border bg-background p-2 text-sm" value={link} onFocus={(e) => e.currentTarget.select()} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
