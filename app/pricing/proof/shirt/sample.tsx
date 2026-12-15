import { useEffect, useState } from "react";
import { blankShirt, type Garment, type Shirt } from "@/lib/proof";
import { ShirtView } from "./view";

export function lettering(row: Shirt, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 720;
  const ctx = canvas.getContext("2d")!;
  const c = parseInt(color.slice(1), 16);
  const light =
    (c >> 16) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11 > 142;
  ctx.fillStyle = ctx.strokeStyle = light ? "#143c38" : "#fffaf0";
  ctx.textAlign = "center";
  ctx.font = "900 104px Arial, sans-serif";
  ctx.fillText(row.name, 360, 100, 700);
  ctx.font = "900 680px Impact, Arial, sans-serif";
  ctx.lineWidth = 7;
  ctx.strokeText(row.number, 360, 688, 657);
  ctx.fillText(row.number, 360, 688, 657);
  return { src: canvas.toDataURL(), x: 0, y: -0.23, size: 1.14, ratio: 1 };
}

function badge() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 800;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(400, 400);
  ctx.fillStyle = "#153f3b";
  ctx.textAlign = "center";
  ctx.font = "900 100px Arial, sans-serif";
  const name = "NORTHBANK";
  for (let i = 0; i < name.length; i++) {
    ctx.save();
    ctx.rotate((i - 4) * 0.255);
    ctx.fillText(name[i], 0, -301);
    ctx.restore();
  }
  ctx.fillStyle = "#ff641d";
  ctx.beginPath();
  ctx.arc(0, -25, 198, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#153f3b";
  for (let i = 0; i < 4; i++) {
    const y = 8 + 46 * i;
    ctx.beginPath();
    ctx.moveTo(-285 + i * 12, y);
    ctx.bezierCurveTo(-95, y - 88, 60, y + 81, 285 - i * 12, y - 38);
    ctx.bezierCurveTo(90, y + 125, -36, y - 43, -285 + i * 12, y + 27);
    ctx.fill();
  }
  ctx.font = "900 67px Arial, sans-serif";
  ctx.fillText("F O O T B A L L", 0, 301);
  ctx.font = "bold 34px Arial, sans-serif";
  ctx.fillText("E S T.   1 9 9 8", 0, 371);
  return { src: canvas.toDataURL(), x: 0, y: -0.37, size: 0.88, ratio: 1 };
}

export function SampleShirt({
  row,
  color = "#fafafa",
  hero = false,
}: {
  row: Shirt;
  color?: string;
  hero?: boolean;
}) {
  const [art, set] = useState(blankShirt);
  const { name, number, size } = row;
  useEffect(() => {
    set({
      color,
      front: hero ? badge() : null,
      back: lettering({ name, number, size }, color),
    });
  }, [color, hero, name, number, size]);
  return (
    <ShirtView
      art={art}
      initialSide={hero ? "front" : "back"}
      showcase={hero}
    />
  );
}
