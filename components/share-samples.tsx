"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, Code2, Copy, Download, FileText, ImageIcon, NotebookPen, Paperclip } from "lucide-react";
import { toast } from "sonner";
import home from "./homepage.module.css";
import styles from "./share-samples.module.css";

const examples = [
  {
    label: "Notes",
    icon: NotebookPen,
    title: "Send a checklist with your files",
    text: "Write a note in the room, add checkboxes and paste images. Everyone in the room can read it. Only the author can edit it.",
    href: "/online-notepad",
    link: "Open the notepad",
  },
  {
    label: "Photos",
    icon: ImageIcon,
    title: "Get photos onto your laptop",
    text: "Choose pictures from your camera roll and share them in a room. Enter the room code on your laptop and download the photos you want.",
    href: "/help",
    link: "Read the sharing guide",
  },
  {
    label: "Files",
    icon: Paperclip,
    title: "Send several files at once",
    text: "Drop in PDFs, documents or a ZIP. Everyone can download just the files they need.",
    href: "/pricing",
    link: "Check upload limits",
  },
  {
    label: "Code",
    icon: Code2,
    title: "Pair code with a screenshot",
    text: "Paste a code block and add a note about what you expect it to do. Attach a screenshot to show what happened when you ran it.",
    href: "/share-code-snippets-online",
    link: "See a code example",
  },
];

const checklist = ["Pick up the frames", "Print the labels", "Hang the posters"];
const documents = [
  { name: "Setup checklist.txt", content: checklist.join("\n") },
  { name: "Exhibition brief.md", content: "# Friday’s exhibition\n\nMeet at the east entrance at 4 pm.\n\n- Unpack the frames by the front desk.\n- Hang the posters in date order.\n- Place a label under each one." },
];
const code = `const formatSize = (bytes) => {
  const size = bytes / 1024 ** 2;
  return size.toFixed(1) + " MiB";
};

formatSize(1572864); // 1.5 MiB`;

export function ShareSamples({ limits }: { limits: string }) {
  const [selected, setSelected] = useState(0);
  const [completed, setCompleted] = useState(() => checklist.map((_, index) => index === 0));
  const example = examples[selected];

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Code copied");
    } catch {
      toast.error("Select the code and copy it manually.");
    }
  }

  return (
    <section className={styles.samples} aria-labelledby="samples-title">
      <h2 id="samples-title" className={home.title}>What you can share<span>.</span></h2>
      <div className={styles.tabs} role="group" aria-label="Choose a sharing example">
        {examples.map(({ label, icon: Icon }, index) => (
          <button
            type="button"
            key={label}
            aria-pressed={selected === index}
            aria-controls="sharing-example"
            onClick={() => setSelected(index)}
          >
            <Icon size={17} aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <div className={styles.folder} id="sharing-example">
        <div className={styles.explanation} aria-live="polite">
          <h3>{example.title}</h3>
          <p>{example.text}</p>
          {example.label === "Files" && <p>{limits}</p>}
          <Link href={example.href} className={home.more}>{example.link} <ArrowRight size={16} aria-hidden /></Link>
        </div>
        <div className={styles.preview} key={example.label}>
          {example.label === "Notes" && (
            <fieldset className={styles.note}>
              <legend className={home.handwriting}>Friday’s exhibition</legend>
              {checklist.map((item, index) => (
                <label key={item} className="relative">
                  <input
                    type="checkbox"
                    checked={completed[index]}
                    onChange={() => setCompleted((items) => items.map((value, i) => i === index ? !value : value))}
                    className="peer absolute size-5 cursor-pointer opacity-0"
                  />
                  <span className="pointer-events-none peer-focus-visible:ring-2 peer-focus-visible:ring-orange-600"><Check size={16} aria-hidden /></span>
                  {item}
                </label>
              ))}
            </fieldset>
          )}
          {example.label === "Photos" && (
            <a className={styles.snapshot} href="/samples/woff-notebook.png" download aria-label="Download Woff notebook screenshot">
              <Image src="/samples/woff-notebook.png" alt="Woff’s spiral notebook with a sample room code" width={1218} height={810} sizes="(max-width: 760px) 94vw, 540px" />
              <span>woff-notebook.png <Download size={17} aria-hidden /></span>
            </a>
          )}
          {example.label === "Files" && (
            <div className={styles.documents}>
              {documents.map((file) => (
                <a href={`data:text/plain;charset=utf-8,${encodeURIComponent(file.content)}`} key={file.name} download={file.name}>
                  <FileText size={19} aria-hidden />
                  {file.name}
                  <Download size={17} aria-hidden className="ml-auto" />
                </a>
              ))}
            </div>
          )}
          {example.label === "Code" && (
            <div className={styles.snippet}>
              <button type="button" onClick={copyCode}><Copy size={15} aria-hidden /> Copy code</button>
              <pre><code>{code}</code></pre>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
