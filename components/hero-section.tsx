"use client";

import { ArrowDown } from "lucide-react";
import { HomeSharing } from "./home-client-shell";
import { JoinRoom } from "./join-room";
import { useLandingMotion } from "./use-landing-motion";
import styles from "./hero.module.css";
import desk from "./desk.module.css";

function PaperPlane() {
  return (
    <>
      <svg className={desk.trail} viewBox="0 0 480 210" fill="none">
        <path
          d="M4 185 C75 80 279 73 242 153 C208 219 96 130 198 64 C267 19 361 99 475 6"
          stroke="#848484" strokeWidth="4.8" strokeLinecap="round" strokeDasharray="14 16"
        />
      </svg>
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
    </>
  );
}

export default function HeroSection() {
  const { flight, pencil } = useLandingMotion();

  return (
    <section className={styles.hero} aria-labelledby="share-title">
      <div className={styles.content}>
        <div className={styles.intro}>
          <div className={desk.flightPosition} aria-hidden="true">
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
