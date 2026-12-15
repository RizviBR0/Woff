import { printBounds, type Garment, type Print, type Side } from "@/lib/proof";
import { shirtMesh } from "./mesh";

export type View = { yaw: number; tilt: number; zoom: number };
export type Textures = Partial<Record<Side, ImageData[]>>;
export async function texture(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height || Math.max(width, height) > 1800)
    throw Error("Invalid texture");
  // Box-filter before minification so fine lettering doesn't shimmer on zoom.
  const levels: ImageData[] = [];
  let source: HTMLImageElement | HTMLCanvasElement = image;
  for (let factor = 1; ; factor *= 2) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width / factor));
    canvas.height = Math.max(1, Math.round(height / factor));
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    levels.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (Math.max(canvas.width, canvas.height) <= 48) break;
    source = canvas;
  }
  return levels;
}
function ink(p: Print | null, levels: ImageData[] | undefined, scale: number) {
  if (!p || !levels) return null;
  const density =
    Math.max(levels[0].width, levels[0].height) / (scale * p.size);
  const image =
    levels[
      Math.min(levels.length - 1, Math.max(0, Math.round(Math.log2(density))))
    ];
  const { w, h } = printBounds(p);
  return {
    x: p.x - w / 2,
    y: p.y - h / 2,
    sx: image.width / w,
    sy: image.height / h,
    image,
  };
}

type Projected = {
  x: number;
  y: number;
  z: number;
  light: number;
  u: number;
  v: number;
};
const { sin, cos, min, max, floor, ceil } = Math;
export function scaleFor(width: number, height: number, zoom: number) {
  return min(width / 2.96, height / 3.59) * zoom;
}
// Orthographic, depth-tested rasterization. Keeping the surface coordinates
// lets us pick the print on a rotated shirt, including on software-only devices.
export class ShirtRenderer {
  private depth = new Float32Array(0);
  private output?: ImageData;
  private projected: Projected[] = [];
  draw(
    ctx: CanvasRenderingContext2D,
    view: View,
    art: Garment,
    textures: Textures,
  ) {
    const { width, height } = ctx.canvas;
    const pixels = width * height;
    if (this.output?.width !== width || this.output.height !== height) {
      this.depth = new Float32Array(pixels);
      this.output = ctx.createImageData(width, height);
    }
    const data = this.output.data;
    data.fill(0);
    const depth = this.depth;
    depth.fill(-Infinity);
    const { yaw, tilt, zoom } = view;
    const cy = cos(yaw),
      sy = sin(yaw),
      ct = cos(tilt),
      st = sin(tilt);
    const scale = scaleFor(width, height, zoom);
    const color = parseInt(art.color.slice(1), 16);
    const red = color >> 16,
      green = (color >> 8) & 255,
      blue = color & 255;
    for (const { vertices, triangles, face, printable } of shirtMesh()) {
      const print = printable
        ? face > 0
          ? ink(art.front, textures.front, scale)
          : ink(art.back, textures.back, scale)
        : null;
      const pts = this.projected;
      for (let i = 0; i < vertices.length; i++) {
        const { x, y, z, nx, ny, nz, shade } = vertices[i];
        const d = cy * z - sy * x,
          nd = cy * nz - sy * nx;
        const a = cy * nx + sy * nz,
          b = ct * ny + st * nd,
          c = ct * nd - st * ny;
        const p = (pts[i] ??= { x: 0, y: 0, z: 0, light: 0, u: 0, v: 0 });
        p.x = width / 2 + scale * (cy * x + sy * z);
        p.y = height / 2 + scale * (ct * y + st * d);
        p.z = ct * d - st * y;
        p.u = x * face;
        p.v = y;
        // Diffuse key high on the left, broad bounce on the right and
        // a darker lining visible through the three openings.
        p.light =
          shade *
          (c < 0
            ? 0.7 - 0.1 * c
            : 0.61 +
              0.43 * max(0, -0.31 * a - 0.66 * b + 0.66 * c) +
              0.19 * max(0, 0.94 * a - 0.23 * b + 0.22 * c));
      }
      for (let i = 0; i < triangles.length; i += 3) {
        const a = pts[triangles[i]],
          b = pts[triangles[i + 1]],
          c = pts[triangles[i + 2]];
        const x0 = max(0, ceil(min(a.x, b.x, c.x))),
          x1 = min(width - 1, floor(max(a.x, b.x, c.x)));
        const y0 = max(0, ceil(min(a.y, b.y, c.y))),
          y1 = min(height - 1, floor(max(a.y, b.y, c.y)));
        if (x0 > x1 || y0 > y1) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          ex = c.x - a.x,
          ey = c.y - a.y;
        const area = dx * ey - dy * ex;
        if (!area) continue;
        const inv = 1 / area;
        const outside = area * face > 0;
        for (let y = y0; y <= y1; y++) {
          for (let x = x0, k = y * width + x; x <= x1; x++, k++) {
            const l = ((x - a.x) * ey - (y - a.y) * ex) * inv;
            const m = ((y - a.y) * dx - (x - a.x) * dy) * inv;
            const n = 1 - l - m;
            if (l < -1e-6 || m < -1e-6 || n < -1e-6) continue;
            const z = a.z * n + b.z * l + c.z * m;
            if (z <= depth[k]) continue;
            depth[k] = z;
            let r = red,
              g = green,
              bl = blue;
            if (print && outside) {
              const u = (a.u * n + b.u * l + c.u * m - print.x) * print.sx;
              const v = (a.v * n + b.v * l + c.v * m - print.y) * print.sy;
              const img = print.image;
              if (u >= 0 && v >= 0 && u < img.width && v < img.height) {
                // Bilinear filtering in premultiplied alpha keeps cut edges clean.
                const x = max(0, u - 0.5),
                  y = max(0, v - 0.5),
                  i = floor(x),
                  j = floor(y);
                const fx = x - i,
                  fy = y - j;
                for (let corner = 0; corner < 4; corner++) {
                  const right = corner & 1,
                    bottom = corner >> 1;
                  const index =
                    (min(j + bottom, img.height - 1) * img.width +
                      min(i + right, img.width - 1)) *
                    4;
                  const weight =
                    ((right ? fx : 1 - fx) *
                      (bottom ? fy : 1 - fy) *
                      img.data[index + 3]) /
                    255;
                  r += (img.data[index] - red) * weight;
                  g += (img.data[index + 1] - green) * weight;
                  bl += (img.data[index + 2] - blue) * weight;
                }
              }
            }
            const light = a.light * n + b.light * l + c.light * m;
            const grain =
              ((Math.imul(k ^ (k >>> 9), 0x45d9f3b) >>> 24) / 255 - 0.5) * 2;
            const sheen = (light - 0.75) * 13 + grain;
            data[k * 4] = r * light + sheen;
            data[k * 4 + 1] = g * light + sheen;
            data[k * 4 + 2] = bl * light + sheen;
            data[k * 4 + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(this.output, 0, 0);
  }
  pick(px: number, py: number, view: View, side: Side) {
    if (!this.output) return;
    const { width, height } = this.output;
    const z = this.depth[floor(py) * width + floor(px)];
    if (!Number.isFinite(z)) return;
    const scale = scaleFor(width, height, view.zoom);
    const x = (px - width / 2) / scale,
      y = (py - height / 2) / scale;
    const d = z * cos(view.tilt) + y * sin(view.tilt);
    const sign = side === "front" ? 1 : -1;
    if ((x * sin(view.yaw) + d * cos(view.yaw)) * sign < 0) return;
    return {
      x: sign * (x * cos(view.yaw) - d * sin(view.yaw)),
      y: y * cos(view.tilt) - z * sin(view.tilt),
    };
  }
}
