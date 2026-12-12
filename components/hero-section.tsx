"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowDown, Camera } from "lucide-react";
import { HomeSharing } from "./home-client-shell";
import { JoinRoom } from "./join-room";
import { scenes } from "@/lib/scenes";
import styles from "./hero.module.css";

export default function HeroSection() {
  const [scene, setScene] = useState(scenes[0]);
  const [requested, setRequested] = useState(scenes[0]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("woff-scene");
      const choice = scenes.find(({ id }) => id === saved);
      if (choice) setRequested(choice);
    } catch { /* Storage is optional. */ }
  }, []);

  return (
    <section data-scene={scene.id} className={styles.hero} aria-labelledby="share-title">
      {scenes.map((item) => item === scene || item === requested ? (
        <picture
          key={item.id}
          className={styles.photo}
          data-active={scene === item}
        >
          <source media="(max-width: 760px)" srcSet={`/scenes/${item.id}-mobile.webp`} />
          {/* The server already supplies a sized WebP for each crop. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt=""
            fetchPriority="high"
            src={`/scenes/${item.id}.webp`}
            onLoad={() => {
              if (requested !== item) return;
              setScene(item);
            }}
            onError={() => setRequested(scene)}
          />
        </picture>
      ) : null)}
      <div className={styles.content}>
        <div className={styles.intro}>
          <h1 id="share-title">Share files<br />instantly<span>.</span></h1>
          <p className={styles.description}>
            Send files, photos, and notes to any device with a link or room code. No sign-up needed.
          </p>
          <HomeSharing />
        </div>
        <JoinRoom />
      </div>
      <div className={styles.foot}>
        <a href="#how-it-works" className={styles.learn}>
          <ArrowDown aria-hidden size={16} /> How it works
        </a>
        <div className="flex items-center gap-5">
          <a
            href={`https://unsplash.com/photos/${scene.source}`}
            target="_blank"
            rel="noreferrer"
            className={styles.credit}
            aria-label={`Photo by ${scene.artist} on Unsplash`}
            title={`Photo by ${scene.artist} on Unsplash`}
          >
            <Camera aria-hidden size={15} />
            <span>{scene.artist}</span>
          </a>
          <div role="group" aria-label="Choose background" className="flex gap-1">
            {scenes.map((item) => (
              <button
                type="button"
                key={item.id}
                className={styles.choice}
                aria-label={item.name}
                title={item.name}
                aria-pressed={requested === item}
                onClick={() => {
                  setRequested(item);
                  try { localStorage.setItem("woff-scene", item.id); } catch { /* Session only. */ }
                }}
              >
                <Image src={`/scenes/${item.id}-thumb.webp`} alt="" width={48} height={34} unoptimized />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
