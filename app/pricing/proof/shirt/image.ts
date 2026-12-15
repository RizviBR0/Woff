import { fitPrint, maxImageLength, type Print } from "@/lib/proof";

function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d", { willReadFrequently: true })!;
}
function encode(source: HTMLCanvasElement) {
  // Reserve half the order's artwork budget for each side. Browsers without
  // a WebP encoder automatically fall back to transparent PNG.
  let scale = 1;
  for (let i = 0; i < 10; i++) {
    const ctx = surface(
      Math.max(1, Math.round(source.width * scale)),
      Math.max(1, Math.round(source.height * scale)),
    );
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, ctx.canvas.width, ctx.canvas.height);
    const src = ctx.canvas.toDataURL("image/webp", 0.94);
    if (src.length <= maxImageLength && src.startsWith("data:image/"))
      return { src, ratio: ctx.canvas.width / ctx.canvas.height };
    scale *= 0.8;
  }
  throw Error("Try an image with a smaller file size.");
}

export async function uploadPrint(
  file: File,
  previous: Print | null,
): Promise<Print> {
  if (
    ![
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/avif",
      "image/gif",
    ].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error("Choose a JPG, PNG, WebP, GIF or AVIF up to 10 MB.");
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    const ctx = surface(
      Math.max(1, Math.round(image.width * scale)),
      Math.max(1, Math.round(image.height * scale)),
    );
    ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height);
    return fitPrint({
      ...(previous ?? { x: 0, y: -0.26, size: 0.85 }),
      ...encode(ctx.canvas),
    });
  } finally {
    image.close();
  }
}

// Detect consistent perimeter colors (including compressed JPEG backgrounds).
// Unmatting the edge pixels keeps a light fringe off dark shirts.
export function clearSolid({ width, height, data }: ImageData) {
  const border: number[] = [];
  for (let x = 0; x < width; x++)
    border.push(x * 4, ((height - 1) * width + x) * 4);
  for (let y = 0; y < height; y++)
    border.push(y * width * 4, ((y + 1) * width - 1) * 4);
  const median = (channel: number) =>
    border.map((i) => data[i + channel]).sort((a, b) => a - b)[
      border.length >> 1
    ];
  if (median(3) < 16) throw Error("The edges are already transparent.");
  const bg = [median(0), median(1), median(2)];
  const distance = (i: number) =>
    Math.max(
      Math.abs(data[i] - bg[0]),
      Math.abs(data[i + 1] - bg[1]),
      Math.abs(data[i + 2] - bg[2]),
    );
  if (border.filter((i) => distance(i) < 20).length < 0.9 * border.length)
    return false;
  let kept = 0;
  for (let i = 0; i < data.length; i += 4) {
    const d = distance(i);
    if (d < 16) data[i + 3] = 0;
    else {
      if (d < 68) {
        const a = (d - 16) / 52;
        for (let c = 0; c < 3; c++)
          data[i + c] = bg[c] + (data[i + c] - bg[c]) / a;
        data[i + 3] *= a;
      }
      if (data[i + 3] > 64) kept++;
    }
  }
  if (!kept) throw Error("No subject found. Try a different image.");
  return true;
}

async function photoMask(source: HTMLCanvasElement) {
  const small = surface(320, 320);
  small.drawImage(source, 0, 0, 320, 320);
  const worker = new Worker("/proof/cutout.js", { type: "module" });
  const failure = Error(
    "Couldn’t isolate the subject. Try a plain background.",
  );
  let timer: number | undefined;
  try {
    const mask = await new Promise<Uint8ClampedArray>((resolve, reject) => {
      timer = window.setTimeout(() => reject(failure), 60000);
      worker.onmessage = ({ data }) => (data ? resolve(data) : reject(failure));
      worker.onerror = () => reject(failure);
      const { data } = small.getImageData(0, 0, 320, 320);
      worker.postMessage(data, [data.buffer]);
    });
    const alpha = small.createImageData(320, 320);
    for (let i = 0; i < mask.length; i++) alpha.data[i * 4 + 3] = mask[i];
    small.putImageData(alpha, 0, 0);
    return small.canvas;
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
export async function cutout(print: Print) {
  const image = new Image();
  image.src = print.src;
  await image.decode();
  const w = image.naturalWidth,
    h = image.naturalHeight;
  const ctx = surface(w, h);
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, w, h);
  if (clearSolid(pixels)) ctx.putImageData(pixels, 0, 0);
  else {
    const mask = await photoMask(ctx.canvas);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, 0, 0, w, h);
  }
  return fitPrint({ ...print, ...encode(ctx.canvas) });
}
