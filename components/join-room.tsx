"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, Clipboard, Copy, Hash, Link2, Loader2, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { extractRoomSlug, isLegacyRoomSlug } from "@/lib/room-slug";
import { extractInvitationPath } from "@/lib/room-links";
import { Button } from "./ui/button";
import { RoomScanner } from "./room-scanner";
import styles from "./hero.module.css";

function JoinFeedback({ onRejected }: { onRejected: () => void }) {
  const error = useSearchParams().get("joinError");
  useEffect(() => {
    if (!error) return;
    onRejected();
    const url = new URL(window.location.href);
    url.searchParams.delete("joinError");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  }, [error, onRejected]);
  return null;
}

const emptyPin = ["", "", "", ""];

export function JoinRoom() {
  const [digits, setDigits] = useState(emptyPin);
  const [byLink, setByLink] = useState(false);
  const [address, setAddress] = useState("");
  const [joining, setJoining] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [host, setHost] = useState("woff.space");
  const [issue, setIssue] = useState("");
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const addressInput = useRef<HTMLInputElement>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout>>();
  const inFlight = useRef(false);
  const router = useRouter();
  const value = byLink ? address : digits.join("");
  const invitation = byLink && extractInvitationPath(value);
  const slug = extractRoomSlug(value);
  const busy = joining || pasting || scanning;
  const ready = Boolean(invitation || slug);
  const stopScan = useCallback(() => setScanning(false), []);

  const showAddress = useCallback((room: string) => {
    const numeric = isLegacyRoomSlug(room);
    setByLink(!numeric);
    if (numeric) setDigits(room.split(""));
    else setAddress(room);
  }, []);

  useEffect(() => {
    setHost(window.location.host);
    const param = new URLSearchParams(window.location.search).get("room");
    const fromUrl = param && extractRoomSlug(param);
    let frame: number;
    if (fromUrl) {
      showAddress(fromUrl);
      frame = requestAnimationFrame(() => {
        (isLegacyRoomSlug(fromUrl) ? inputs.current[3] : addressInput.current)?.focus();
      });
    } else {
      try {
        const saved = localStorage.getItem("last_room") || localStorage.getItem("last_created_space");
        const room = saved && extractRoomSlug(saved);
        if (room) showAddress(room);
      } catch { /* Joining works without browser storage. */ }
    }

    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        inFlight.current = false;
        setJoining(false);
      }
    };
    window.addEventListener("pageshow", restore);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(copyTimer.current);
      window.removeEventListener("pageshow", restore);
    };
  }, [showAddress]);

  const reject = useCallback(() => {
    inFlight.current = false;
    setJoining(false);
    setIssue("Room not found or expired — please check the code");
  }, []);

  const join = useCallback((raw: string) => {
    const path = extractInvitationPath(raw);
    const code = extractRoomSlug(raw);
    if (!path && !code) return false;
    if (inFlight.current) return true;
    inFlight.current = true;
    setIssue("");
    setJoining(true);
    try {
      if (!path) {
        showAddress(code);
        try { localStorage.setItem("last_room", code); } catch { /* Optional. */ }
      }
      router.push(path || `/${code}?join=1`);
      return true;
    } catch {
      inFlight.current = false;
      setJoining(false);
      setIssue("Couldn’t open that room. Try again.");
      return false;
    }
  }, [router, showAddress]);

  const edit = () => {
    setCopied(false);
    setIssue("");
  };

  function changePin(index: number, text: string) {
    edit();
    const digit = text.replace(/\D/g, "").slice(-1);
    const next = digits.slice();
    next[index] = digit;
    setDigits(next);
    if (!digit) return;
    if (index < 3) inputs.current[index + 1]?.focus();
    else if (next.every(Boolean)) join(next.join(""));
  }

  function pastePin(text: string) {
    edit();
    const partial = text.trim();
    if (/^\d{1,3}$/.test(partial)) {
      setByLink(false);
      setDigits(emptyPin.map((_, i) => partial[i] || ""));
      requestAnimationFrame(() => inputs.current[partial.length]?.focus());
    } else if (!join(text)) {
      setIssue("Paste a room code, name, or invitation link.");
    }
  }

  async function paste() {
    setPasting(true);
    try {
      pastePin(await navigator.clipboard.readText());
    } catch {
      setIssue("Clipboard unavailable. Paste directly into the field.");
    } finally {
      setPasting(false);
    }
  }

  async function copy() {
    if (!slug) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${slug}`);
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn’t copy the room link.");
    }
  }

  return (
    <div className={styles.card} id="join-room-section">
      <div className={styles.binding} aria-hidden="true">
        {Array.from({ length: 11 }, (_, index) => <span key={index} />)}
      </div>
      <Suspense fallback={null}><JoinFeedback onRejected={reject} /></Suspense>
      <h2 id="join-room-heading">Join a room</h2>
      <div aria-label="Join method" role="group" className={styles.methods} data-link={byLink}>
        {[{ label: "Room code", icon: Hash }, { label: "Name or link", icon: Link2 }].map(({ label, icon: Icon }, index) => (
          <button
            key={label}
            type="button"
            aria-pressed={byLink === Boolean(index)}
            aria-controls="join-room-fields"
            disabled={busy}
            onClick={() => { edit(); setByLink(Boolean(index)); }}
          >
            <Icon aria-hidden size={16} />{label}
          </button>
        ))}
      </div>
      <form
        aria-labelledby="join-room-heading"
        onSubmit={(e) => { e.preventDefault(); if (ready && !busy) join(value); }}
      >
        <div key={byLink ? "address" : "code"} className={styles.fields} id="join-room-fields">
          {byLink ? (
            <input
              id="join-room-address"
              ref={addressInput}
              value={address}
              onChange={(e) => { edit(); setAddress(e.target.value); }}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={2048}
              disabled={busy}
              placeholder="Room name or invitation link"
              aria-label="Room name or link"
              aria-describedby="join-room-help"
              className={styles.address}
            />
          ) : digits.map((digit, i) => (
            <input
              key={i}
              ref={(element) => { inputs.current[i] = element; }}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={digit}
              maxLength={1}
              disabled={busy}
              aria-label={`Digit ${i + 1}`}
              aria-describedby="join-room-help"
              placeholder="–"
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => changePin(i, e.target.value)}
              onPaste={(e) => { e.preventDefault(); pastePin(e.clipboardData.getData("text")); }}
              onKeyDown={(e) => {
                const back = e.key === "Backspace" && !digit;
                if (back || e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  inputs.current[i + (e.key === "ArrowRight" ? 1 : -1)]?.focus();
                }
              }}
            />
          ))}
        </div>
        <div id="join-room-help" aria-live="polite" className={styles.hint}>
          {issue ? <span className={styles.error}>{issue}</span> :
            slug ? (
              <button type="button" onClick={copy} aria-label="Copy room link">
                <span className="truncate">{copied ? "Link copied" : `${host}/${slug}`}</span>
                {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
              </button>
            ) : byLink ? (invitation ? "Invitation link ready" : "Use the name or link shared with you.") : "Enter the 4-digit code shared with you."}
        </div>
        <Button variant="primary" type="submit" disabled={!ready || busy} className="hero-join-submit w-full disabled:opacity-100" aria-label={joining ? "Joining" : "Join Room"}>
          {joining ? <>Joining… <Loader2 size={18} className="animate-spin" aria-hidden /></> :
            <>Join room <ArrowRight size={18} aria-hidden /></>}
        </Button>
      </form>
      <div className={styles.other}>
        <button type="button" onClick={() => setScanning(true)} disabled={busy}>
          <ScanLine size={18} aria-hidden />Scan QR
        </button>
        <button type="button" onClick={paste} disabled={busy}>
          {pasting ? <Loader2 size={17} className="animate-spin" aria-hidden /> : <Clipboard size={17} aria-hidden />}
          Paste link
        </button>
      </div>
      {scanning && <RoomScanner onRead={join} onClose={stopScan} />}
    </div>
  );
}
