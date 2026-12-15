"use client";
import { useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ImagePlus,
  Pipette,
  ScanLine,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  fitPrint,
  minPrint,
  maxPrint,
  type Garment,
  type Print,
  type Side,
} from "@/lib/proof";
import { ShirtView } from "./view";
import { cutout, uploadPrint } from "./image";

const palette = [
  ["White", "#fafafa"],
  ["Black", "#252528"],
  ["Navy", "#243556"],
  ["Pine", "#155751"],
  ["Clay", "#bd4838"],
  ["Sand", "#e5d4b7"],
];
type StudioProps = {
  art: Garment;
  onChange: (art: Garment) => void;
  revision: boolean;
  leave: () => void;
  next: () => void;
  originals: Partial<Record<Side, Print>>;
};
export function Studio({
  art,
  onChange,
  revision,
  leave,
  next,
  originals,
}: StudioProps) {
  const [side, select] = useState<Side>(
    art.front || !art.back ? "front" : "back",
  );
  const [busy, setBusy] = useState("");
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const active = art[side];
  const original = originals[side];
  const selected = palette.find(([, hex]) => hex === art.color);
  const replace = (target: Side, p: Print | null) =>
    onChange({ ...art, [target]: p });
  async function apply(file?: File) {
    if (busy || (!file && !active)) return;
    setBusy(file ? "Preparing image…" : "Removing background…");
    try {
      const updated = file
        ? await uploadPrint(file, active)
        : await cutout(active!);
      if (file) delete originals[side];
      else originals[side] = active!;
      replace(side, updated);
    } catch (e) {
      toast.error(
        e instanceof DOMException
          ? "Couldn’t open this image. Try a PNG or JPG."
          : (e as Error).message,
      );
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <button type="button" className="tee-return" onClick={leave}>
        <ChevronLeft size={17} /> Orders
      </button>
      <div
        className={"tee-studio" + (drag ? " dropping" : "")}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node))
            setDrag(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files[0]) void apply(e.dataTransfer.files[0]);
        }}
      >
        <ShirtView
          art={art}
          initialSide={side}
          onSide={select}
          move={busy ? undefined : replace}
        />
        <fieldset className="tee-tools" disabled={!!busy}>
          <h1>{revision ? "Revise your shirt" : "Design your shirt"}</h1>
          <div>
            <div className="tee-label">
              Shirt color{" "}
              <span>{selected?.[0] ?? art.color.toUpperCase()}</span>
            </div>
            <div className="tee-colors">
              {palette.map(([name, hex]) => (
                <button
                  key={hex}
                  type="button"
                  title={name}
                  aria-label={name}
                  aria-pressed={hex === art.color}
                  style={{ backgroundColor: hex }}
                  onClick={() => onChange({ ...art, color: hex })}
                >
                  {hex === art.color && (
                    <Check
                      color={
                        name === "White" || name === "Sand" ? "#161616" : "#fff"
                      }
                      size={17}
                    />
                  )}
                </button>
              ))}
              <label
                className="tee-custom"
                title="Custom color"
                style={{ backgroundColor: !selected ? art.color : undefined }}
              >
                <Pipette size={16} />
                <input
                  type="color"
                  value={art.color}
                  aria-label="Custom shirt color"
                  onChange={(e) => onChange({ ...art, color: e.target.value })}
                />
              </label>
            </div>
          </div>
          <div className="tee-print">
            <div className="tee-label">
              {side === "front" ? "Front" : "Back"} artwork
              {active && (active.x !== 0 || active.y !== -0.26) && (
                <button
                  type="button"
                  onClick={() =>
                    replace(side, fitPrint({ ...active, x: 0, y: -0.26 }))
                  }
                >
                  Recenter
                </button>
              )}
            </div>
            <input
              type="file"
              ref={input}
              className="tee-input"
              aria-label={"Upload " + side + " artwork"}
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void apply(file);
              }}
            />
            {active ? (
              <>
                <div className="tee-file">
                  <button type="button" onClick={() => input.current?.click()}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
                    <img src={active.src} alt="" />
                    Replace image
                  </button>
                  <button
                    type="button"
                    title="Remove image"
                    aria-label={"Remove " + side + " image"}
                    onClick={() => {
                      delete originals[side];
                      replace(side, null);
                    }}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
                <button
                  type="button"
                  className="tee-cut"
                  onClick={() => {
                    if (original) {
                      replace(
                        side,
                        fitPrint({
                          ...active,
                          src: original.src,
                          ratio: original.ratio,
                        }),
                      );
                      delete originals[side];
                    } else void apply();
                  }}
                >
                  {original ? (
                    <>
                      <Undo2 size={16} />
                      Restore background
                    </>
                  ) : (
                    <>
                      <ScanLine size={17} />
                      Remove background
                    </>
                  )}
                </button>
                <label className="tee-size">
                  Size
                  <input
                    type="range"
                    aria-label="Print size"
                    min={minPrint}
                    max={maxPrint}
                    step=".01"
                    value={active.size}
                    onChange={(e) =>
                      replace(
                        side,
                        fitPrint({ ...active, size: e.target.valueAsNumber }),
                      )
                    }
                  />
                </label>
              </>
            ) : (
              <button
                type="button"
                className="tee-add"
                onClick={() => input.current?.click()}
              >
                <ImagePlus size={22} />
                Upload image
                <small>Or drop a file here · Up to 10 MB</small>
              </button>
            )}
            {busy && (
              <p className="pf-small" role="status">
                {busy}
              </p>
            )}
          </div>
          <Button variant="primary" type="button" onClick={next}>
            Continue to team list <ArrowRight size={18} aria-hidden />
          </Button>
        </fieldset>
      </div>
    </>
  );
}
