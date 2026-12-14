import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { Review } from "../review-client";
import "../proof.css";
export const metadata: Metadata = {
  title: "Order review",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default function ReviewPage() {
  return (
    <main id="main-content" className="proof guest">
      <div className="pf-brand">
        <Logo width={78} />
        <span>Proof</span>
      </div>
      <Review />
    </main>
  );
}
