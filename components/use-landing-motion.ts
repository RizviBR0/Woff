"use client";

import { useEffect, useRef } from "react";
import Lenis from "lenis";
import { createFlightTrail } from "./flight-trail";
import { createPlaneWind } from "./plane-wind";

// Ease between two points in the scroll, in either direction.
function phase(value: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function animateDesk(plane: HTMLElement, pencil: HTMLElement) {
  const flightOrigin = plane.parentElement;
  const pencilOrigin = pencil.parentElement;
  const trail = flightOrigin?.querySelector("svg");
  const ink = flightOrigin?.querySelector("canvas");
  const intro = flightOrigin?.parentElement;
  const notebook = document.getElementById("join-room-section");
  const guide = document.getElementById("how-it-works");
  const title = document.getElementById("how-title");
  const sample = document.getElementById("sample-transfer");
  const preview = document.getElementById("sample-preview");
  const steps = document.getElementById("transfer-steps");
  if (!flightOrigin || !intro || !notebook || !pencilOrigin || !trail || !ink || !guide || !title || !sample || !preview || !steps) return;

  const desktop = window.matchMedia("(min-width: 761px)");
  const lenis = new Lenis({ lerp: 0.12, anchors: { onStart: wake }, stopInertiaOnNavigate: true });
  const wind = createPlaneWind(plane, wake);
  const trace = createFlightTrail(trail, ink);

  // Measure the static holders, never the moving objects. A step, font or
  // viewport change can shift both targets without any scroll input.
  let draw: (scroll: number) => void = () => {};
  let lastMarker: HTMLElement | null = null;
  const measure = () => {
    const marker = document.getElementById("current-step-number");
    if (!marker) return;

    const origin = flightOrigin.getBoundingClientRect();
    const holder = pencilOrigin.getBoundingClientRect();
    const number = marker.getBoundingClientRect();
    const print = sample.getBoundingClientRect();
    const heading = title.getBoundingClientRect();
    const copy = intro.getBoundingClientRect();
    const book = notebook.getBoundingClientRect();
    const scrollY = window.scrollY;
    const boundary = guide.getBoundingClientRect().top;
    const wide = desktop.matches;
    // Use document positions on phones. Changes to the browser toolbar or
    // keyboard height must not skip the first part of the flight.
    const start = wide ? Math.max(0, scrollY + Math.min(boundary - window.innerHeight, origin.top - 108)) : 0;
    const end = scrollY + boundary - 96;
    const originX = origin.left + origin.width / 2;
    const originY = origin.top + origin.height / 2;
    const holderX = holder.left + holder.width / 2;
    const restAngle = parseFloat(getComputedStyle(pencil).getPropertyValue("--rest-angle"));
    const pencilLength = wide ? 154 : Math.min(65, heading.width * .19);
    const pencilX = (wide ? number.left - 8 : heading.right - pencilLength - 3) - holderX;
    const pencilY = number.top + number.height / 2 - holder.bottom;
    const crossing = Math.max(boundary + 10, book.bottom + pencilLength + 18) - holder.bottom;
    const gapHeight = book.top - 13 - copy.bottom;
    const gap = copy.bottom + gapHeight / 2;
    const gapScale = Math.min(.7, gapHeight / origin.width);
    // Leave room on either side for the projected tips when the plane rolls.
    const fieldInset = parseFloat(getComputedStyle(notebook).paddingInlineStart);
    const railWidth = Math.min(.78 * origin.width, .68 * (book.left + fieldInset));
    const railScale = railWidth / origin.width;
    const followStep = lastMarker !== null && lastMarker !== marker;
    lastMarker = marker;
    let lastProgress = -1;

    const poseAt = (p: number) => {
      if (wide) {
        const turn = Math.sin(p * Math.PI);
        const flight = phase(p, .27, .86);
        const takeoff = phase(p, 0, .14) * (1 - flight);
        const gutter = book.left - copy.right;
        return {
          x: (print.left - 8 - originX) * flight + (copy.right + gutter * .4 - originX) * takeoff,
          y: (print.top - 20 - originY) * (1 - (1 - p) ** 1.75),
          angle: 70 * flight + 160 * turn,
          bank: 28 * Math.sin(2 * Math.PI * p),
          size: 1 - .22 * p - Math.max(0, 1 - gutter / origin.width) * .65 * takeoff,
        };
      }

      // Cross in the gap above the binding, bank down the left margin,
      // then turn along the torn edge to land beside the guide heading.
      const right = book.right + Math.min(22, book.left - railWidth * .6);
      const left = Math.max(railWidth * .67 + 2, book.left - railWidth / 2);
      return {
        x: (right - originX) * phase(p, 0, .08)
          + (left - right) * phase(p, .185, .393)
          + (heading.right - 26 - left) * phase(p, .66, .965),
        y: (gap - originY) * (1 - (1 - Math.min(1, p / .245)) ** 1.35)
          + (boundary - gap) * phase(p, .345, .735)
          + (heading.top + 14 - boundary) * phase(p, .84, 1),
        angle: 124 * phase(p, 0, .13) + 90 * phase(p, .16, .25)
          - 90 * phase(p, .33, .42) - 95 * phase(p, .64, .76) - 18 * phase(p, .84, 1),
        bank: 25 * phase(p, 0, .15) - 49 * phase(p, .32, .48) + 24 * phase(p, .64, .87),
        size: 1 + (railScale - 1) * phase(p, 0, .08)
          + (gapScale - railScale) * (phase(p, .17, .24) - phase(p, .33, .4))
          + (.78 - railScale) * phase(p, .7, 1),
      };
    };
    const drawTrail = trace.measure(origin.width, poseAt);

    draw = scroll => {
      const p = Math.min(1, Math.max(0, (scroll - start) / Math.max(1, end - start)));
      if (lastProgress === p) return;
      pencil.toggleAttribute("data-landed", p === 1 && lastProgress === -1 && followStep);
      lastProgress = p;

      const { x, y, angle, bank, size } = poseAt(p);
      let tipX, tipY, tilt, scale;
      if (wide) {
        // Clear the bottom of the notebook, then reach the gutter before
        // descending alongside the heading, even with the last step open.
        const glide = phase(p, .42, .74);
        tipX = (pencilX - 16) * glide + 16 * phase(p, .74, 1);
        tipY = crossing * phase(p, 0, .42) + (pencilY - crossing) * phase(p, .67, 1);
        tilt = restAngle - (24 + restAngle) * glide;
        scale = 1 + (pencilLength / holder.height - 1) * phase(p, 0, .5);
      } else {
        // Swing upright before passing the inputs. The pencil follows the
        // opposite edge and turns in only after its eraser clears the book.
        const pivot = phase(p, .23, .4);
        const point = phase(p, .7, .9);
        tipX = (book.right + 6 - holderX) * (pivot - point) + pencilX * point;
        tipY = pencilY * phase(p, .38, .86);
        tilt = restAngle + (2 - restAngle) * pivot + 68 * point;
        scale = 1 + (pencilLength / holder.height - 1) * phase(p, .24, .68);
      }

      plane.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${angle}deg) scale(${size})`;
      wind.position(originX + x, originY + scrollY + y, origin.width * size, bank);
      drawTrail(p, 1 - phase(p, .8, .99));
      pencil.style.transform = `translate3d(${tipX}px, ${tipY}px, 0) rotate(${tilt}deg) scale(${scale})`;
      preview.style.transform = `translate3d(0, ${(1 - p) * 48}px, 0) rotate(${(p - 1) * 4}deg)`;
    };
  };

  // Use one clock so the ink and wing motion see the same scroll position
  // as the plane. Do all layout reads before writing any transforms.
  let frame = 0;
  let smoothing = false;
  let needsMeasure = true;
  function wake() {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function tick(now: number) {
    if (lenis.isScrolling === "smooth") {
      // Match Lenis' first wheel frame even after a long idle interval.
      if (!smoothing) lenis.time = now - 1000 / 60;
      lenis.raf(now);
    }
    smoothing = lenis.isScrolling === "smooth";
    if (needsMeasure) {
      needsMeasure = false;
      measure();
    }
    const scroll = lenis.scroll;
    draw(scroll);
    const turning = wind.tick(now, scroll);
    const flowing = trace.paint(now);
    frame = 0;
    if (smoothing || turning || flowing) wake();
  }

  const scheduleMeasurement = () => {
    needsMeasure = true;
    wake();
  };
  const observer = new ResizeObserver(scheduleMeasurement);
  for (const element of [flightOrigin, intro, notebook, pencilOrigin, guide, title, sample, ...steps.children]) {
    observer.observe(element);
  }
  // A phone's collapsing address bar only changes the viewport height.
  // The mobile path uses document coordinates and observed element sizes.
  let lastWidth = window.innerWidth;
  let lastDensity = window.devicePixelRatio;
  const resize = () => {
    if (!desktop.matches && lastWidth === window.innerWidth && lastDensity === window.devicePixelRatio) return;
    lastWidth = window.innerWidth;
    lastDensity = window.devicePixelRatio;
    scheduleMeasurement();
  };
  const visibility = new IntersectionObserver(([entry]) => {
    plane.toggleAttribute("data-offscreen", !entry.isIntersecting);
  }, { rootMargin: "160px" });
  visibility.observe(plane);
  // Lenis ignores the native event from its final wheel frame. A browser
  // jump in that same frame can replace the event and leave its offset stale.
  const syncJump = () => {
    if (!lenis.isScrolling && lenis.actualScroll !== lenis.scroll) lenis.resize();
  };
  window.addEventListener("scroll", syncJump, { passive: true });
  window.addEventListener("resize", resize);
  lenis.on("virtual-scroll", wake);
  lenis.on("scroll", wake);
  wake();

  return () => {
    lenis.destroy();
    observer.disconnect();
    visibility.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", syncJump);
    window.removeEventListener("resize", resize);
    wind.destroy();
    plane.removeAttribute("data-offscreen");
    pencil.removeAttribute("data-landed");
    trace.destroy();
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
