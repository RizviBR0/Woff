"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, Check, Copy, Download, RefreshCcw, Share2 } from "lucide-react";
import { Button } from "./ui/button";
import { scenes } from "@/lib/scenes";

const steps = [
  {
    title: "Add your files",
    text: "Choose Start sharing to open a room. Drop in a photo or document, paste code, or write a note alongside it.",
  },
  {
    title: "Share the room",
    text: "Send the invitation link or four-digit code. If the other device is nearby, scan the room’s QR code.",
  },
  {
    title: "Save a copy",
    text: "Anyone with access can download the files. Keep your originals and save what you need before the room expires.",
  },
];

const example = scenes[1];

export function TransferExample() {
  const [step, setStep] = useState(0);
  const [qr, setQr] = useState("");
  const [copy, setCopy] = useState<"ready" | "copied" | "failed">("ready");
  const sample = useRef<HTMLDivElement>(null);

  function showSample(nextStep: number) {
    setStep(nextStep);
    // The previous action disappears, so keep keyboard focus in the example.
    requestAnimationFrame(() => {
      const card = sample.current;
      card?.querySelector<HTMLElement>("button, a[download]")?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: "nearest" });
    });
  }

  // A public photo lets visitors try the controls without creating a real room.
  useEffect(() => {
    if (step !== 1 || qr) return;
    let cancelled = false;
    import("qrcode")
      .then((code) => code.toDataURL(example.url, { width: 320, margin: 3 }))
      .then((data) => { if (!cancelled) setQr(data); })
      .catch(() => { if (!cancelled) setQr("unavailable"); });
    return () => { cancelled = true; };
  }, [step, qr]);

  useEffect(() => {
    if (copy === "ready") return;
    const timer = setTimeout(() => setCopy("ready"), 3000);
    return () => clearTimeout(timer);
  }, [copy]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(example.url);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  return (
    <div id="features" className="grid scroll-mt-28 items-center gap-8 md:grid-cols-2 lg:gap-24">
      <ol className="divide-y border-y">
        {steps.map(({ title, text }, i) => (
          <li key={title}>
            <h3>
              <button
                type="button"
                className="group flex w-full items-center gap-5 py-5 text-left text-lg font-medium tracking-tight sm:py-6 sm:text-xl"
                aria-expanded={step === i}
                aria-controls={`step-${i} sample-transfer`}
                onClick={() => setStep(i)}
              >
                <span aria-hidden className={`font-mono text-sm ${step === i ? "text-orange-700 dark:text-orange-400" : "text-muted-foreground"}`}>0{i + 1}</span>
                {title}
                <ArrowRight size={18} aria-hidden className={`ml-auto transition-transform group-hover:translate-x-1 ${step === i ? "text-[#ff5a00]" : "text-muted-foreground"}`} />
              </button>
            </h3>
            <p hidden={step !== i} id={`step-${i}`} className="-mt-2 pb-6 pl-9 text-[15px] leading-7 text-muted-foreground">{text}</p>
          </li>
        ))}
      </ol>

      <div ref={sample} id="sample-transfer" className="scroll-mt-24 overflow-hidden rounded-2xl border bg-card">
        <div className="relative aspect-[1.9] min-h-56 w-full bg-muted">
          <Image src={`/scenes/${example.id}.webp`} fill sizes="(max-width: 768px) 95vw, 510px" alt={example.name} className="object-cover" />
          {step === 1 && qr !== "unavailable" && (
            <div className="absolute inset-0 grid place-items-center bg-black/40 pb-6 backdrop-blur-sm">
              {qr ? <Image src={qr} unoptimized width={160} height={160} className="rounded-lg" alt="Scan to open the sample photo on Unsplash" /> :
                <span role="status" className="text-sm text-white">Preparing QR code…</span>}
            </div>
          )}
          <a href={`https://unsplash.com/photos/${example.source}`} target="_blank" rel="noreferrer" className="absolute bottom-3 left-4 text-xs font-medium text-white drop-shadow-md hover:underline">
            {example.artist} / Unsplash
          </a>
        </div>
        <div className="flex min-h-24 flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div aria-live="polite">
            <p className="font-semibold tracking-tight">{step === 0 ? "Try a sample transfer" : step === 1 ? "Share the sample photo" : "Download the sample"}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {step === 0 ? "No room will be created." : step === 1 ? "This link opens the public photo." : "forest.webp"}
            </p>
          </div>
          {step === 0 && (
            <Button variant="primary" className="h-11 px-5 text-sm" onClick={() => showSample(1)}>
              <Share2 size={16} aria-hidden /> Share sample
            </Button>
          )}
          {step === 1 && (
            <div className="flex items-center gap-4">
              <Button variant="outline" onClick={copyLink} className="gap-2">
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
                <a href={`/scenes/${example.id}.webp`} download>
                  <Download size={16} aria-hidden /> Download
                </a>
              </Button>
              <Button variant="ghost" size="icon" aria-label="Restart example" onClick={() => showSample(0)}>
                <RefreshCcw size={16} aria-hidden />
              </Button>
            </div>
          )}
          {step === 1 && copy === "failed" && (
            <input aria-label="Copy this photo link" readOnly className="w-full rounded-md border bg-background p-2 text-sm" value={example.url} onFocus={(e) => e.currentTarget.select()} />
          )}
        </div>
      </div>
    </div>
  );
}
