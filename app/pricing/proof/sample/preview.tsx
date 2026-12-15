// The standalone sample swaps its roster markup on each edit. A custom
// element ties each viewer's lifetime to that piece of the document.
import { createRoot, type Root } from "react-dom/client";
import { blankShirt } from "@/lib/proof";
import { lettering, SampleShirt } from "../shirt/sample";
import { ShirtRenderer, texture } from "../shirt/render";

const still = new ShirtRenderer();
class SamplePreview extends HTMLElement {
  private root?: Root;
  connectedCallback() {
    const { name = "", number = "", mode } = this.dataset;
    const row = { name, number, size: "" };
    if (mode === "interactive") {
      this.root = createRoot(this);
      this.root.render(<SampleShirt row={row} />);
      return;
    }
    // Roster tiles and paper sheets only need a single back view.
    const canvas = document.createElement("canvas");
    canvas.className = "shirt";
    canvas.setAttribute("aria-label", name + " number " + number);
    canvas.width = canvas.height = mode === "print" ? 800 : 270;
    this.replaceChildren(canvas);
    const art = blankShirt();
    art.back = lettering(row, art.color);
    texture(art.back.src).then((back) => {
      if (this.isConnected)
        still.draw(
          canvas.getContext("2d")!,
          { yaw: Math.PI, tilt: 0.07, zoom: 1 },
          art,
          { back },
        );
    });
  }
  disconnectedCallback() {
    this.root?.unmount();
  }
}
customElements.define("woff-shirt", SamplePreview);
