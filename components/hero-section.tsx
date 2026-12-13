"use client";

import { useId } from "react";
import { ArrowDown } from "lucide-react";
import { HomeSharing } from "./home-client-shell";
import { JoinRoom } from "./join-room";
import { useLandingMotion } from "./use-landing-motion";
import styles from "./hero.module.css";
import desk from "./desk.module.css";

function FlightTrail() {
  const ink = useId();
  return (
    <svg className={desk.trail} viewBox="0 0 118 100" fill="none">
      <linearGradient id={ink} gradientUnits="userSpaceOnUse" x1="-78" y1="180" x2="28" y2="76">
        <stop stopColor="#848484" stopOpacity=".15" />
        <stop offset=".55" stopColor="#848484" />
      </linearGradient>
      <path
        d="M-78 180 C-70 141 -16 118 -15 144 C-14 166 -57 158 -39 128 C-26 107 9 116 28 76"
        stroke={`url(#${ink})`} strokeWidth="1.6" strokeLinecap="round" strokeDasharray="4 5"
      />
    </svg>
  );
}

function PaperPlane() {
  return (
    <div className={desk.plane}>
      <div className={desk.airframe} data-airframe>
        {[desk.port, desk.starboard].map(side => (
          <div key={side} className={side}>
            <span className={desk.keel} />
            <div className={desk.wing} data-wing>
              <span className={desk.paper} />
              <span className={desk.tip}>
                <span className={desk.sheen} />
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HeroSection() {
  const { flight, pencil } = useLandingMotion();

  return (
    <section className={styles.hero} aria-labelledby="share-title">
      <div className={styles.content}>
        <div className={styles.intro}>
          <div className={desk.flightPosition} aria-hidden="true">
            <FlightTrail />
            <div className={desk.flight} ref={flight}>
              <PaperPlane />
            </div>
          </div>
          <h1 id="share-title">Share files<br />instantly<span>.</span></h1>
          <p className={styles.description}>
            Send files, photos, and notes to any device with a link or room code. No sign-up needed.
          </p>
          <HomeSharing />
        </div>
        <div className={styles.notebook}>
          <JoinRoom />
          <div className={desk.pencilPosition} aria-hidden="true">
            <div className={desk.pencil} ref={pencil}>
              <span className={desk.eraser} />
              <span className={desk.ferrule} />
              <span className={desk.shaft} />
              <span className={desk.point} />
            </div>
          </div>
        </div>
      </div>
      <a href="#how-it-works" className={styles.learn}>
        How it works <ArrowDown aria-hidden size={18} />
      </a>
    </section>
  );
}
