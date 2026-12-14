import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import type { Metadata } from "next";
import { Shop } from "./shop";
import { getLaunchConfig } from "@/lib/launch-config";
import "./proof.css";

export const metadata: Metadata = {
  title: "Order approvals for jersey printers",
  description:
    "Check names, numbers and sizes, get the team’s approval in one link and export the approved print sheet.",
  alternates: { canonical: "/pricing/proof" },
};
export const dynamic = "force-dynamic";
export default function ProofPage() {
  const config = getLaunchConfig();
  return (
    <>
      <Navbar />
      <main id="main-content" className="proof">
        <Shop checkout={config.checkoutEnabled} test={config.testPayments} />
      </main>
      <Footer />
    </>
  );
}
