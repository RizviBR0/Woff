"use client";
import { useEffect, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import {
  fitPrint,
  printBounds,
  type Garment,
  type Print,
  type Side,
} from "@/lib/proof";
import {
  scaleFor,
  ShirtRenderer,
  texture,
  type Textures,
  type View,
} from "./render";

const sides = ["front", "back"] as const;
const angle = (side: Side) => (side === "front" ? 0 : Math.PI);
const active = (yaw: number): Side => (Math.cos(yaw) >= 0 ? "front" : "back");
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const fit = (side: Side): View => ({ yaw: angle(side), tilt: 0.07, zoom: 1 });
type Props = {
  art: Garment;
  initialSide?: Side;
  onSide?: (side: Side) => void;
  move?: (side: Side, print: Print) => void;
  onReady?: (ready: boolean) => void;
  showcase?: boolean;
};
type Point = { x: number; y: number };

export function ShirtView(props: Props) {
  const {
    art,
    move,
    showcase,
    initialSide = art.front || !art.back ? "front" : "back",
  } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [side, setSide] = useState<Side>(initialSide);
  const [error, fail] = useState(false);
  const actions = useRef<{
    turn: (side: Side) => void;
    zoom: (by: number) => void;
    redraw: () => void;
  }>();
  const images = useRef<Textures>({});
  const current = useRef(props);
  current.current = props;
  const first = useRef(initialSide);
  useEffect(() => {
    let alive = true;
    const { front, back } = current.current.art;
    fail(false);
    current.current.onReady?.(false);
    images.current = {};
    actions.current?.redraw();
    Promise.all([front && texture(front.src), back && texture(back.src)])
      .then(([a, b]) => {
        if (!alive) return;
        images.current = { front: a ?? undefined, back: b ?? undefined };
        actions.current?.redraw();
        current.current.onReady?.(true);
      })
      .catch(() => {
        if (alive) fail(true);
      });
    return () => {
      alive = false;
    };
  }, [art.front?.src, art.back?.src]);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    const renderer = new ShirtRenderer();
    let view = fit(first.current);
    if (showcase) view.yaw -= 0.32;
    let shown = active(view.yaw);
    const pointers = new Map<number, Point>();
    let frame = 0,
      idle = 0,
      animation = 0,
      moving = false;
    function showSide(next: Side) {
      if (next !== shown) {
        shown = next;
        setSide(next);
        current.current.onSide?.(next);
      }
    }
    function paint(fast = false) {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      // Reduce the pixel budget only while dragging. Settle at supersampled
      // resolution without an always-running render loop.
      const ratio = Math.min(
        fast ? 1 : Math.max(1.6, devicePixelRatio),
        (fast ? 540 : 1280) / Math.max(w, h),
      );
      const width = Math.max(1, Math.round(w * ratio)),
        height = Math.max(1, Math.round(h * ratio));
      if (el.width !== width || el.height !== height) {
        el.width = width;
        el.height = height;
      }
      renderer.draw(ctx, view, current.current.art, images.current);
      if (!animation) showSide(active(view.yaw));
    }
    function redraw() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const fast = !!(pointers.size || animation || idle);
        paint(fast);
        clearTimeout(idle);
        idle = fast
          ? window.setTimeout(() => {
              idle = 0;
              paint();
            }, 125)
          : 0;
      });
    }
    function stop() {
      cancelAnimationFrame(animation);
      animation = 0;
    }
    function turn(to: Side) {
      stop();
      // Switch the file input with the tab, even during the turn animation.
      showSide(to);
      const start = view;
      const target = fit(to);
      const delta = target.yaw - view.yaw;
      const distance = Math.atan2(Math.sin(delta), Math.cos(delta));
      const begin = performance.now();
      function tick(now: number) {
        const t = clamp((now - begin) / 390, 0, 1);
        const ease = t * t * (3 - 2 * t);
        view =
          t === 1
            ? target
            : {
                yaw: start.yaw + distance * ease,
                tilt: start.tilt + (target.tilt - start.tilt) * ease,
                zoom: start.zoom + (1 - start.zoom) * ease,
              };
        animation = t < 1 ? requestAnimationFrame(tick) : 0;
        paint(t < 1);
      }
      if (matchMedia("(prefers-reduced-motion: reduce)").matches)
        tick(begin + 400);
      else animation = requestAnimationFrame(tick);
    }
    function zoom(by: number) {
      stop();
      view.zoom = clamp(view.zoom * by, 0.65, 2.8);
      if (!idle)
        idle = window.setTimeout(() => {
          idle = 0;
        }, 150);
      redraw();
    }
    actions.current = { turn, zoom, redraw };
    const observer = new ResizeObserver(redraw);
    observer.observe(el);
    function rotate(dx: number, dy: number) {
      view.yaw += dx;
      view.tilt = clamp(view.tilt + dy, -1.32, 1.32);
      redraw();
    }
    function hit(e: PointerEvent) {
      const p = current.current.art[shown];
      if (!current.current.move || !p || Math.abs(Math.cos(view.yaw)) < 0.25)
        return false;
      const rect = el.getBoundingClientRect();
      const at = renderer.pick(
        ((e.clientX - rect.left) * el.width) / rect.width,
        ((e.clientY - rect.top) * el.height) / rect.height,
        view,
        shown,
      );
      const { w, h } = printBounds(p);
      return (
        !!at && Math.abs(at.x - p.x) <= w / 2 && Math.abs(at.y - p.y) <= h / 2
      );
    }
    function start(e: PointerEvent) {
      if (e.button !== 0) return;
      stop();
      showSide(active(view.yaw));
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moving = pointers.size === 1 && hit(e);
      el.style.cursor = moving ? "move" : "grabbing";
    }
    function span() {
      const [a, b] = Array.from(pointers.values());
      return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    }
    function drag(e: PointerEvent) {
      const prev = pointers.get(e.pointerId);
      if (!prev) {
        if (!pointers.size) el.style.cursor = hit(e) ? "move" : "grab";
        return;
      }
      const distance = pointers.size > 1 ? span() : 0;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (distance) {
        zoom(span() / distance);
        return;
      }
      const dx = e.clientX - prev.x,
        dy = e.clientY - prev.y;
      const p = current.current.art[shown];
      if (moving && p) {
        const scale = scaleFor(el.clientWidth, el.clientHeight, view.zoom);
        const x = dx / scale / Math.max(0.35, Math.abs(Math.cos(view.yaw)));
        const y =
          (dy / scale +
            x *
              Math.sin(view.tilt) *
              Math.tan(view.yaw) *
              Math.abs(Math.cos(view.yaw))) /
          Math.cos(view.tilt);
        current.current.move?.(
          shown,
          fitPrint({ ...p, x: p.x + x, y: p.y + y }),
        );
      } else rotate((dx * 5) / el.clientWidth, (dy * 3) / el.clientHeight);
    }
    function end(e: PointerEvent) {
      pointers.delete(e.pointerId);
      moving = false;
      if (!pointers.size) el.style.cursor = "grab";
    }
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const delta =
        e.deltaY *
        (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1);
      zoom(Math.exp(-clamp(delta, -180, 180) * 0.0016));
    }
    function key(e: KeyboardEvent) {
      const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
      const dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
      const p = current.current.art[shown];
      if (dx || dy) {
        stop();
        if (e.shiftKey && current.current.move && p)
          current.current.move(
            shown,
            fitPrint({ ...p, x: p.x + dx * 0.025, y: p.y + dy * 0.025 }),
          );
        else rotate(dx * 0.19, dy * 0.12);
      } else if (e.key === "+" || e.key === "=") zoom(1.2);
      else if (e.key === "-") zoom(1 / 1.2);
      else if (e.key === "Home") turn(shown);
      else return;
      e.preventDefault();
    }
    el.addEventListener("pointerdown", start);
    el.addEventListener("pointermove", drag);
    el.addEventListener("lostpointercapture", end);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("keydown", key);
    return () => {
      observer.disconnect();
      stop();
      cancelAnimationFrame(frame);
      clearTimeout(idle);
      el.removeEventListener("pointerdown", start);
      el.removeEventListener("pointermove", drag);
      el.removeEventListener("lostpointercapture", end);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("keydown", key);
      actions.current = undefined;
    };
  }, [showcase]);
  useEffect(() => actions.current?.redraw(), [art]);
  return (
    <div className="tee-stage">
      <div className="tee-sides" role="group" aria-label="Shirt side">
        {sides.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={side === s}
            onClick={() => actions.current?.turn(s)}
          >
            {s === "front" ? "Front" : "Back"}
          </button>
        ))}
      </div>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="img"
        aria-label={
          "3D T-shirt, " +
          side +
          ". Drag or press arrow keys to rotate. Scroll or press plus and minus to zoom." +
          (move ? " Drag artwork or use Shift and arrow keys to move it." : "")
        }
      />
      <div className="tee-bar">
        <span>
          {error
            ? "Image unavailable"
            : move && art[side]
              ? "Drag print to move"
              : "Drag to rotate"}
          <span className="tee-wheel"> · Scroll to zoom</span>
          <span className="tee-touch"> · Pinch to zoom</span>
        </span>
        <div>
          <button
            type="button"
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() => actions.current?.zoom(1 / 1.23)}
          >
            <Minus />
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() => actions.current?.zoom(1.23)}
          >
            <Plus />
          </button>
          <button
            type="button"
            aria-label="Reset view"
            title="Reset view"
            onClick={() => actions.current?.turn(side)}
          >
            <RotateCcw />
          </button>
        </div>
      </div>
    </div>
  );
}

export function PrintPair({
  art,
  onReady,
}: {
  art: Garment;
  onReady: (ready: boolean) => void;
}) {
  const front = useRef<HTMLCanvasElement>(null),
    back = useRef<HTMLCanvasElement>(null);
  const [error, fail] = useState(false);
  useEffect(() => {
    let alive = true;
    onReady(false);
    Promise.all([
      art.front && texture(art.front.src),
      art.back && texture(art.back.src),
    ])
      .then(([a, b]) => {
        if (!alive) return;
        const renderer = new ShirtRenderer();
        for (const side of sides) {
          const el = side === "front" ? front.current : back.current;
          renderer.draw(el!.getContext("2d")!, fit(side), art, {
            front: a ?? undefined,
            back: b ?? undefined,
          });
        }
        onReady(true);
      })
      .catch(() => {
        if (alive) fail(true);
      });
    return () => {
      alive = false;
    };
  }, [art, onReady]);
  return (
    <>
      <div className="tee-pair">
        <figure>
          <canvas ref={front} width={960} height={960} />
          Front
        </figure>
        <figure>
          <canvas ref={back} width={960} height={960} />
          Back
        </figure>
      </div>
      {error ? (
        <p role="alert">Unable to load both sides. Reload before printing.</p>
      ) : (
        <p>Shirt color {art.color.toUpperCase()}</p>
      )}
    </>
  );
}
