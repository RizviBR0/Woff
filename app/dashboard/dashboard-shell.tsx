import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { Navbar } from "@/components/navbar";
import styles from "./dashboard.module.css";

export function DashboardShell({ children, profile }: { children: ReactNode; profile?: ReactNode }) {
  return <div className={styles.page}>
    {profile ? (
      <header className={styles.navbar}>
        <nav aria-label="Dashboard">
          <Link href="/" aria-label="Woff home"><Logo width={94} height={28} /></Link>
          <Link href="/help">Help</Link>
          <AnimatedThemeToggler aria-label="Toggle theme" className="grid size-10 place-items-center rounded-full hover:bg-muted [&>svg]:size-[18px]" />
          {profile}
        </nav>
      </header>
    ) : <Navbar />}
    <main id="main-content" className={styles.main}>{children}</main>
    <footer className={styles.footer}>
      <span>Woff</span>
      <div><Link href="/help">Help</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></div>
    </footer>
  </div>;
}
