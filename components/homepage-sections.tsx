import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { getLaunchConfig, MIB } from "@/lib/launch-config";
import { TransferExample } from "@/components/transfer-example";
import { ShareSamples } from "@/components/share-samples";
import { SharingFaq } from "@/components/sharing-faq";
import styles from "./homepage.module.css";

const guides = [
  {
    title: "Phone to laptop",
    text: "Move text or a link by scanning a QR code on the other device.",
    href: "/share-text-between-devices",
  },
  {
    title: "Class notes",
    text: "Share a lecture summary, reading list and slides with classmates.",
    href: "/blog/share-class-notes-online",
  },
  {
    title: "Client handoffs",
    text: "Deliver files with a project brief and a checklist for review.",
    href: "/for-freelancers",
  },
];

export function HomepageSections() {
  const { maxBatchFiles, maxFileBytes, freeRoomBytes } = getLaunchConfig();
  return (
    <div className={styles.sections}>
      <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-16 sm:scroll-mt-20">
        <TransferExample />
      </section>
      <ShareSamples limits={`Up to ${maxBatchFiles} files per upload, ${maxFileBytes / MIB} MiB per file and ${freeRoomBytes / MIB} MiB per free room.`} />
      <section className={styles.roomControls} aria-labelledby="controls-title">
        <div className={styles.calendar} aria-hidden="true">
          <span>48</span>
          <span>hours</span>
        </div>
        <div>
          <h2 id="controls-title" className={styles.title}>Room access<span>.</span></h2>
          <dl>
            <dt>When does a room close?</dt>
            <dd>Free rooms close 48 hours after creation. Download what you need before then. Pro owners can set a deadline or leave a room open.</dd>
            <dt>Who can join?</dt>
            <dd>Anyone with the code can join while it’s active. To invite new guests by link only, open Share and turn off <strong>Join by code</strong>.</dd>
            <dt>Who can post?</dt>
            <dd>Guests in a collaborative room can add files and notes. Pro owners can choose <strong>Read-only</strong> in Share so guests can only view and download.</dd>
          </dl>
          <Link href="/pricing" className={styles.more}>Compare plans and limits <ArrowRight size={16} aria-hidden /></Link>
        </div>
      </section>
      <section className={styles.guides} aria-labelledby="guides-title">
        <h2 id="guides-title" className={styles.title}>Ways to use Woff<span>.</span></h2>
        <div>
          {guides.map(({ title, text, href }) => (
            <Link key={href} href={href}>
              <h3>{title}</h3>
              <p>{text}</p>
              <ArrowUpRight size={20} aria-hidden />
            </Link>
          ))}
        </div>
      </section>
      <SharingFaq />
    </div>
  );
}
