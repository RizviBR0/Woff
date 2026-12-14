"use client";

import { useEffect, useState, type ComponentProps } from "react";
import styles from "./transfer.module.css";

type LocalPreview = { url: string; release: () => void };
const pending = new Map<string, LocalPreview>();

// Only hand off URLs created by the current uploader. Never persist a blob URL
// or send it back to the database. Unmounted/offscreen tiles also have a TTL.
export function holdLocalPreview(src: string, url: string, onRelease: () => void) {
  pending.get(src)?.release();
  const release = () => {
    if (pending.get(src)?.url !== url) return;
    clearTimeout(timer);
    onRelease();
    pending.delete(src);
    URL.revokeObjectURL(url);
  };
  const timer = setTimeout(release, 30000);
  pending.set(src, { url, release });
  return release;
}

export function TimelineImage({ src, onLoad, onError, className, alt, ...props }: ComponentProps<"img">) {
  const [ready, setReady] = useState<string>();
  const local = src && ready !== src ? pending.get(src) : undefined;
  const needsSize = local && (!props.width || !props.height);
  const waiting = src && !src.startsWith("blob:") && src !== ready;
  useEffect(() => {
    if (src && ready === src) pending.get(src)?.release();
  }, [src, ready]);
  return <>
    {waiting && !local && <span aria-hidden className={styles.preview} />}
    {/* eslint-disable-next-line @next/next/no-img-element -- browser-only object URL */}
    {local && <img alt="" aria-hidden src={local.url} className={needsSize ? "relative w-full max-h-[500px] object-contain" : "absolute inset-0 h-full w-full object-contain"} />}
    {/* eslint-disable-next-line @next/next/no-img-element -- private media requires the viewer session */}
    <img {...props} alt={alt} src={src} loading={src?.startsWith("blob:") ? "eager" : "lazy"}
      decoding="async"
      className={`${needsSize ? "absolute inset-0" : ""} ${className ?? ""} ${waiting ? styles.loading : styles.loaded}`}
      onLoad={event => { setReady(src); onLoad?.(event); }}
      onError={event => { local?.release(); setReady(src); onError?.(event); }}
    />
  </>;
}
