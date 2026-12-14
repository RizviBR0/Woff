import type { Shirt } from "./proof";
import JSZip from "jszip";
type Export = {
  job: string;
  version: string;
  approvedBy: string;
  approvedAt: string;
  design: string;
  statusUrl?: string;
  rows: Shirt[];
};
// A small, self-contained Open XML export. Every supplied value is literal text.
export async function rosterWorkbook({
  job,
  version,
  approvedBy,
  approvedAt,
  design,
  statusUrl,
  rows,
}: Export) {
  const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const ns = "http://schemas.openxmlformats.org/";
  const main = ns + "spreadsheetml/2006/main";
  const rel = ns + "officeDocument/2006/relationships";
  const xml = (value: unknown) =>
    String(value ?? "")
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "\ufffd")
      .replace(/_(?=x[0-9a-f]{4}_)/gi, "_x005F_")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\r/g, "&#13;");
  const widths = [2.83203125, 18, 50, 20, 16];
  function row(n: number, values: (string | number)[], styles: number[]) {
    const cells = values.map((value, i) => {
      const ref = "BCDE"[i] + n;
      if (n === 2 && i) return `<c r="${ref}" s="1"/>`;
      const content =
        typeof value === "number"
          ? `t="n"><v>${value}</v>`
          : `t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is>`;
      return `<c r="${ref}" s="${styles[i]}" ${content}</c>`;
    });
    return `<row r="${n}" ht="${n === 2 ? 22 : n === 5 || n === 7 ? 36 : 18}" customHeight="1">${cells.join("")}</row>`;
  }
  const sheet = `<worksheet xmlns="${main}">
    <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
    <sheetViews><sheetView showGridLines="0" workbookViewId="0">
      <pane ySplit="9" topLeftCell="A10" activePane="bottomLeft" state="frozen"/>
    </sheetView></sheetViews>
    <cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>
    <sheetData>
      ${row(2, ["Approved jersey roster", "", "", ""], [1, 1, 1, 1])}
      ${row(3, ["Check live status before printing"], [0])}
      ${statusUrl ? row(4, ["Print status", "Open version check"], [2, 0]) : ""}
      ${row(5, ["Job", job, "Version", version], [2, 0, 2, 4])}
      ${row(6, ["Design", design, "Shirts", rows.length], [2, 0, 2, 5])}
      ${row(7, ["Approved by", approvedBy], [2, 0])}
      ${row(8, ["Approved at", approvedAt], [2, 0])}
      ${row(9, ["Item", "Name to print", "Number to print", "Size"], [3, 3, 3, 3])}
      ${rows.map(({ name, number, size }, i) => row(10 + i, [i + 1, name, number, size], [5, 4, 4, 4])).join("")}
    </sheetData>
    ${statusUrl ? '<hyperlinks><hyperlink ref="C4" xmlns:r="' + rel + '" r:id="rId1"/></hyperlinks>' : ""}
    <printOptions horizontalCentered="1"/>
    <pageMargins left="0.25" right="0.25" top="0.25" bottom="0.25" header="0.1" footer="0.1"/>
    <pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
  </worksheet>`;
  const format = (
    font: number,
    fill: number,
    border: number,
    align: string,
    num = 0,
  ) =>
    `<xf fontId="${font}" fillId="${fill}" borderId="${border}" numFmtId="${num}" xfId="0" applyAlignment="1" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"><alignment horizontal="${align}" vertical="center" wrapText="1"/></xf>`;
  const styles = `<styleSheet xmlns="${main}">
    <fonts count="4">${[10, 14, 10, 11].map((pt, i) => `<font><name val="Helvetica Neue"/><sz val="${pt}"/>${i === 1 || i === 2 ? "<b/>" : ""}</font>`).join("")}</fonts>
    <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/></patternFill></fill></fills>
    <borders count="2"><border/><border><bottom style="thin"><color rgb="FFFF5A00"/></bottom></border></borders>
    <cellStyleXfs count="1"><xf fontId="3" fillId="0" borderId="0" numFmtId="0"/></cellStyleXfs>
    <cellXfs count="6">${format(0, 0, 0, "left")}${format(1, 0, 1, "left")}${format(2, 0, 0, "left")}
      ${format(2, 2, 0, "center")}${format(0, 0, 0, "center", 49)}${format(0, 0, 0, "center")}</cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  </styleSheet>`;
  const links = (parts: string[][]) =>
    `<Relationships xmlns="${ns}package/2006/relationships">${parts
      .map(
        ([type, path], i) =>
          `<Relationship Id="r${i + 1}" Type="${rel}/${type}" Target="${path}"/>`,
      )
      .join("")}</Relationships>`;
  const files = {
    "[Content_Types].xml": `<Types xmlns="${ns}package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="${mime}.styles+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}.worksheet+xml"/>
    </Types>`,
    "_rels/.rels": links([["officeDocument", "xl/workbook.xml"]]),
    "xl/workbook.xml": `<workbook xmlns="${main}" xmlns:r="${rel}">
      <sheets><sheet name="Roster" sheetId="1" r:id="r1"/></sheets>
      <definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">'Roster'!$1:$9</definedName></definedNames>
      <calcPr calcMode="autoNoTable" iterate="1" iterateCount="100" iterateDelta="0.001"/>
    </workbook>`,
    "xl/_rels/workbook.xml.rels": links([
      ["worksheet", "worksheets/sheet1.xml"],
      ["styles", "styles.xml"],
    ]),
    "xl/styles.xml": styles,
    "xl/worksheets/sheet1.xml": sheet,
  };

  const zip = new JSZip();
  if (statusUrl) {
    if (!/^https?:\/\/[^"<>\s]+$/.test(statusUrl))
      throw Error("Invalid status URL");
    zip.file(
      "xl/worksheets/_rels/sheet1.xml.rels",
      `<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/hyperlink" TargetMode="External" Target="${xml(statusUrl)}"/></Relationships>`,
    );
  }
  for (const [path, xml] of Object.entries(files)) zip.file(path, xml);
  return zip.generateAsync({ type: "blob", mimeType: mime + ".sheet" });
}
