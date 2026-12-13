"use client";

import { useEffect, useRef } from "react";
import { ArrowDown } from "lucide-react";
import { HomeSharing } from "./home-client-shell";
import { JoinRoom } from "./join-room";
import { useLandingMotion } from "./use-landing-motion";
import styles from "./hero.module.css";
import desk from "./desk.module.css";

function PaperPlane() {
  const trail = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const pen = trail.current?.getContext("2d");
    if (!pen) return;
    pen.clearRect(0, 0, 480, 210);
    pen.lineWidth = 4.8;
    pen.lineCap = "round";
    pen.strokeStyle = "#848484";
    pen.setLineDash([14, 16]);
    pen.beginPath();
    pen.moveTo(4, 185);
    pen.bezierCurveTo(75, 80, 279, 73, 242, 153);
    pen.bezierCurveTo(208, 219, 96, 130, 198, 64);
    pen.bezierCurveTo(267, 19, 361, 99, 475, 6);
    pen.stroke();
  }, []);

  return (
    <>
      <canvas ref={trail} width={480} height={210} className={desk.trail} />
      <div className={desk.plane}>
        <span className={desk.farWing} />
        <span className={desk.crease} />
        <span className={desk.fold} />
        <span className={desk.nearWing} />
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
