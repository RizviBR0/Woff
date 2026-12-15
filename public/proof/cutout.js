// Photo fallback. Runs in a dedicated module worker so inference doesn't
// block rotation. No uploaded pixel data leaves this worker's browser.
import { env, InferenceSession, Tensor } from "./runtime/ort.wasm.min.mjs";

self.onmessage = async ({ data }) => {
  try {
    env.wasm.numThreads = 1;
    env.wasm.wasmPaths = new URL("./runtime/", self.location.href).href;
    const session = await InferenceSession.create("/proof/u2netp.onnx", {
      executionProviders: ["wasm"],
    });
    const n = 320 * 320;
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      rgb[i] = (data[i * 4] / 255 - 0.485) / 0.229;
      rgb[n + i] = (data[i * 4 + 1] / 255 - 0.456) / 0.224;
      rgb[2 * n + i] = (data[i * 4 + 2] / 255 - 0.406) / 0.225;
    }
    const input = new Tensor("float32", rgb, [1, 3, 320, 320]);
    const result = await session.run({ [session.inputNames[0]]: input }, [
      session.outputNames[0],
    ]);
    const mask = result[session.outputNames[0]].data;
    let lo = 1,
      hi = 0;
    for (const score of mask) {
      lo = Math.min(lo, score);
      hi = Math.max(hi, score);
    }
    if (hi - lo < 0.1) throw Error();
    const alpha = new Uint8ClampedArray(n);
    for (let i = 0; i < n; i++)
      alpha[i] = (255 * ((mask[i] - lo) / (hi - lo) - 0.22)) / 0.56;
    self.postMessage(alpha, [alpha.buffer]);
  } catch {
    self.postMessage(null);
  }
};
