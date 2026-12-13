"use client";

import { useEffect, useRef } from "react";
import Lenis from "lenis";

// Ease between two points in the scroll, in either direction.
function phase(value: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function animateDesk(plane: HTMLElement, pencil: HTMLElement) {
  const flightOrigin = plane.parentElement;
  const pencilOrigin = pencil.parentElement;
  const trail = plane.querySelector("canvas");
  const guide = document.getElementById("how-it-works");
  const title = document.getElementById("how-title");
  const sample = document.getElementById("sample-transfer");
  const preview = document.getElementById("sample-preview");
  const steps = document.getElementById("transfer-steps");
  if (!flightOrigin || !pencilOrigin || !trail || !guide || !title || !sample || !preview || !steps) return;

  const desktop = window.matchMedia("(min-width: 761px)");
  const pointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const lenis = new Lenis({ autoRaf: true, lerp: 0.12, anchors: true, stopInertiaOnNavigate: true });

  // Measure the static holders, never the moving objects. A step, font or
  // viewport change can shift both targets without any scroll input.
  let draw = () => {};
  const measure = () => {
    const marker = document.getElementById("current-step-number");
    if (!marker) return;

    const origin = flightOrigin.getBoundingClientRect();
    const holder = pencilOrigin.getBoundingClientRect();
    const number = marker.getBoundingClientRect();
    const print = sample.getBoundingClientRect();
    const heading = title.getBoundingClientRect();
    const boundary = guide.getBoundingClientRect().top;
    const start = Math.max(0, window.scrollY + boundary - window.innerHeight);
    const end = window.scrollY + boundary - 96;
    const wide = desktop.matches;

    // On narrow screens the preview follows the steps. Land beside the title
    // and point in from the right to keep both the text and the QR clear.
    const planeX = (wide ? print.left - 8 : heading.right - 26) - (origin.left + origin.width / 2);
    const planeY = (wide ? print.top - 20 : heading.top + 14) - (origin.top + origin.height / 2);
    const pencilX = (wide ? number.left - 4 : heading.right - 68) - (holder.left + holder.width / 2);
    const pencilY = number.top + number.height / 2 - holder.bottom;
    const crossing = boundary - holder.bottom + 10;
    const restAngle = parseFloat(getComputedStyle(pencil).getPropertyValue("--rest-angle"));
    const pencilScale = (wide ? 154 : 65) / holder.height;
    const endAngle = wide ? -24 : 70;
    const side = heading.right + 10 - (holder.left + holder.width / 2);
    let lastProgress = -1;

    draw = () => {
      const progress = Math.min(1, Math.max(0, (window.scrollY - start) / Math.max(1, end - start)));
      if (lastProgress === progress) return;
      lastProgress = progress;

      // Bank the plane across the page only after clearing the headline.
      const turn = Math.sin(progress * Math.PI);
      const flight = phase(progress, 0.22, 0.86);
      const drop = 1 - (1 - progress) ** 1.75;
      // On a phone the plane slips behind the notebook and comes back
      // into view below it, before the steps enter the viewport.
      const bank = phase(progress, 0, 0.14) - phase(progress, 0.32, 0.45);
      const x = wide ? planeX * flight + 20 * turn : planeX * progress + bank * origin.width - 15 * turn;
      const y = planeY * (wide ? drop : progress);
      const angle = wide ? 70 * flight + 160 * turn : 12 * progress + 96 * turn;
      plane.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${angle}deg) rotateX(${30 * turn}deg) scale(${1 - 0.22 * progress})`;
      trail.style.opacity = String(1 - phase(progress, 0, 0.18));

      // Move the pencil by its tip. Clear the form, turn over the paper edge,
      // then arrive on the selected step. Only step changes need a transition.
      // Follow the outer margin on phones so the pencil never masks a field.
      const glide = wide ? phase(progress, 0.36, 0.91) : phase(progress, 0.59, 0.9);
      const margin = wide ? 0 : phase(progress, 0, 0.13) - glide;
      const tipX = pencilX * glide + side * margin;
      const tipY = crossing * phase(progress, wide ? 0 : 0.11, wide ? 0.4 : 0.58) +
        (pencilY - crossing) * phase(progress, wide ? 0.55 : 0.58, 1);
      const tilt = restAngle + (endAngle - restAngle) * glide - 70 * margin;
      const scale = 1 + (pencilScale - 1) * phase(progress, 0, 0.65);
      pencil.toggleAttribute("data-landed", progress === 1);
      pencil.style.transform = `translate3d(${tipX}px, ${tipY}px, 0) rotate(${tilt}deg) scale(${scale})`;
      preview.style.transform = `translate3d(0, ${(1 - progress) * 48}px, 0) rotate(${(progress - 1) * 4}deg)`;
    };
    draw();
  };

  const tiltPlane = (event: PointerEvent) => {
    if (!pointer.matches || event.pointerType !== "mouse" || window.scrollY > window.innerHeight) return;
    const x = event.clientX / window.innerWidth - 0.5;
    const y = event.clientY / window.innerHeight - 0.5;
    plane.style.rotate = `${-y} ${x} 0 ${Math.hypot(x, y) * 24}deg`;
  };

  const observer = new ResizeObserver(measure);
  for (const element of [flightOrigin, pencilOrigin, guide, sample, ...steps.children]) {
    observer.observe(element);
  }
  window.addEventListener("resize", measure);
  window.addEventListener("pointermove", tiltPlane);
  lenis.on("scroll", () => draw());
  measure();

  return () => {
    lenis.destroy();
    observer.disconnect();
    window.removeEventListener("resize", measure);
    window.removeEventListener("pointermove", tiltPlane);
    pencil.removeAttribute("data-landed");
    plane.style.removeProperty("rotate");
    trail.style.removeProperty("opacity");
    for (const layer of [plane, pencil, preview]) layer.style.removeProperty("transform");
  };
}

export function useLandingMotion() {
  const flight = useRef<HTMLDivElement>(null);
  const pencil = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let stop: (() => void) | undefined;
    const applyPreference = () => {
      stop?.();
      if (motion.matches && flight.current && pencil.current) {
        stop = animateDesk(flight.current, pencil.current);
      } else {
        stop = undefined;
      }
    };

    applyPreference();
    motion.addEventListener("change", applyPreference);
    return () => {
      motion.removeEventListener("change", applyPreference);
      stop?.();
    };
  }, []);

  return { flight, pencil };
}
