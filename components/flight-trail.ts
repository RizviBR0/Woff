interface Point {
  x: number;
  y: number;
}

interface Pose extends Point {
  angle: number;
  size: number;
}

const samples = 192;

function between(a: Point, b: Point, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function coords({ x, y }: Point) {
  return `${x.toFixed(1)} ${y.toFixed(1)}`;
}

export function createFlightTrail(svg: SVGSVGElement, canvas: HTMLCanvasElement) {
  const path = svg.querySelector("path")!;
  const ink = svg.querySelector("linearGradient")!;
  const original = path.getAttribute("d")!;
  const ctx = typeof Path2D === "function" ? canvas.getContext("2d") : null;
  // Carry the CSS dash phase through hydration. Scroll changes the shape,
  // but the dashes keep moving at nine SVG units every 1.6 seconds.
  const epoch = Number(path.getAnimations()[0]?.startTime ?? performance.now());
  let stroke: Path2D;
  let offset = 0;
  let pixels = 1;
  let left = 0;
  let top = 0;

  function paint(now: number) {
    if (!ctx || canvas.hidden) return false;
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(pixels, 0, 0, pixels, -left, -top);
    ctx.lineDashOffset = offset - ((now - epoch) % 1600) * 9 / 1600;
    ctx.stroke(stroke);
    return true;
  }

  const length = path.getTotalLength();
  const segments = Math.ceil(length / 4);
  const loop = Array.from({ length: segments + 1 }, (_, i) => path.getPointAtLength(i * length / segments));
  const { width, height } = svg.viewBox.baseVal;
  const tail = loop[segments];
  const dx = tail.x - width / 2;
  const dy = tail.y - height / 2;

  // Sample the same flight used by the plane, in the stationary SVG's units.
  // A position on the way back is identical even after a fling or a jump.
  function measure(planeWidth: number, poseAt: (progress: number) => Pose) {
    const scale = width / planeWidth;
    const points: Point[] = [...loop];
    for (let i = 1; i <= samples; i++) {
      const { x, y, angle, size } = poseAt(i / samples);
      const a = angle * Math.PI / 180;
      points.push({
        x: width / 2 + x * scale + size * (dx * Math.cos(a) - dy * Math.sin(a)),
        y: height / 2 + y * scale + size * (dx * Math.sin(a) + dy * Math.cos(a)),
      });
    }

    // Round the turn where the upward sweep of the loop meets the descent.
    // Use distance here so the bend keeps its shape on short and tall screens.
    const from = segments - 10;
    const to = points.findIndex((pt, i) => i > segments && pt.y > tail.y + 42);
    const control = { x: tail.x + 10, y: tail.y - 34 };
    for (let i = from + 1; i < to; i++) {
      // Keep the tip of the resting loop on the rising side of the curve.
      const t = i <= segments
        ? .4 * (i - from) / (segments - from)
        : .4 + .6 * (i - segments) / (to - segments);
      points[i] = between(between(points[from], control, t), between(control, points[to], t), t);
    }

    // Keep the visible length consistent through both slow bends and fast straights.
    const distances = [0];
    for (let i = 1; i < points.length; i++) {
      distances.push(distances[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
    }
    const vertices = points.map(coords);

    // A square the length of the visible line fits every turn. Allocate
    // once per size, never a full-screen surface or a canvas per scroll.
    const dpr = window.devicePixelRatio;
    pixels = dpr / scale;
    if (ctx) {
      const lineWidth = parseFloat(getComputedStyle(path).strokeWidth);
      const side = Math.ceil((distances[segments] + 8) * pixels);
      if (canvas.width !== side) canvas.width = canvas.height = side;
      canvas.style.width = canvas.style.height = `${side / dpr}px`;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "round";
      ctx.miterLimit = 4;
      ctx.setLineDash([4, 5]);
      svg.style.display = "none";
    }

    return (p: number, opacity: number) => {
      if (p >= 1 || opacity < .005) {
        if (ctx) {
          canvas.hidden = true;
        } else {
          svg.style.opacity = "0";
          path.style.animationPlayState = "paused";
        }
        return;
      }
      const index = segments + p * samples;
      const last = Math.floor(index);
      const t = index - last;
      const head = between(points[last], points[last + 1], t);
      const distance = distances[last] + t * (distances[last + 1] - distances[last]);
      const start = Math.max(0, distance - distances[segments] * opacity);
      let first = last;
      while (first > 0 && distances[first] > start) first--;
      const fraction = (start - distances[first]) / (distances[first + 1] - distances[first] || 1);
      const end = between(points[first], points[first + 1], fraction);
      const d = `M${coords(end)} ${vertices.slice(first + 1, last + 1).join(" ")} ${coords(head)}`;
      if (!ctx) {
        // Preserve the SVG renderer when a browser disables canvas.
        path.style.removeProperty("animation-play-state");
        svg.style.opacity = String(opacity * .92);
        ink.setAttribute("x1", String(end.x));
        ink.setAttribute("y1", String(end.y));
        ink.setAttribute("x2", String(head.x));
        ink.setAttribute("y2", String(head.y));
        path.setAttribute("d", d);
        path.style.setProperty("--offset", `${start % 9}px`);
        return;
      }

      let x = Math.min(end.x, head.x);
      let y = Math.min(end.y, head.y);
      for (let i = first + 1; i <= last; i++) {
        x = Math.min(x, points[i].x);
        y = Math.min(y, points[i].y);
      }
      left = Math.floor((x - 3) * pixels);
      top = Math.floor((y - 3) * pixels);
      stroke = new Path2D(d);
      offset = start % 9;
      const gradient = ctx.createLinearGradient(end.x, end.y, head.x, head.y);
      gradient.addColorStop(0, "rgb(132 132 132 / 15%)");
      gradient.addColorStop(.55, "#848484");
      ctx.strokeStyle = gradient;
      ctx.globalAlpha = opacity * .92;
      canvas.style.transform = `translate3d(${left / dpr}px, ${top / dpr}px, 0)`;
      if (canvas.hidden) canvas.hidden = false;
    };
  }

  return {
    measure,
    paint,
    destroy() {
      canvas.hidden = true;
      svg.style.removeProperty("display");
      svg.style.removeProperty("opacity");
      path.style.removeProperty("animation-play-state");
      path.style.removeProperty("--offset");
      path.setAttribute("d", original);
      ink.setAttribute("x1", String(loop[0].x));
      ink.setAttribute("y1", String(loop[0].y));
      ink.setAttribute("x2", String(tail.x));
      ink.setAttribute("y2", String(tail.y));
    },
  };
}
