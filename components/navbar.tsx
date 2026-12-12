"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Loader2, Menu, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { useCreateSpace } from "@/lib/hooks/use-create-space";
import { useVerifiedSender } from "@/lib/hooks/use-verified-sender";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { Button } from "@/components/ui/button";
import styles from "./navbar.module.css";

const links = [
  ["How it works", "/#how-it-works"],
  ["For freelancers", "/for-freelancers"],
  ["Pricing", "/pricing"],
  ["Blog", "/blog"],
  ["Help", "/help"],
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [pastStart, setPastStart] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const { isCreating, createAndNavigate } = useCreateSpace();
  const signedIn = useVerifiedSender();
  const home = pathname === "/";
  const overPhoto = home && !scrolled && !open;
  const showStart = !home || pastStart;

  useEffect(() => {
    if (!home) return;
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    // Hand off to the navbar as the actual button slips behind it. On short
    // screens the hero button may start below the viewport, not above it.
    const start = document.getElementById("hero-start-sharing");
    const observer = new IntersectionObserver(([entry]) => {
      setPastStart(!entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0));
    }, { rootMargin: "-80px 0px 0px 0px" });
    if (start) observer.observe(start);
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [home]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: Event) => {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const close = () => setOpen(false);
    desktop.addEventListener("change", close);
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      desktop.removeEventListener("change", close);
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [open]);

  const navigation = links.map(([label, href]) => (
    <Link
      key={href}
      href={href}
      aria-current={pathname === href || pathname.startsWith(href + "/") ? "page" : undefined}
      onClick={() => setOpen(false)}
      className={`${styles.link} flex items-center whitespace-nowrap border-b py-3 font-medium lg:border-0 lg:py-2`}
    >
      {label}
    </Link>
  ));

  const createButton = (visible: boolean) => (
    <Button
      variant="primary"
      onClick={() => { setOpen(false); void createAndNavigate(); }}
      disabled={isCreating}
      tabIndex={visible ? undefined : -1}
      className="h-11 w-full rounded-xl px-5 text-sm"
    >
      {isCreating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {isCreating ? "Creating…" : "Start sharing"}
    </Button>
  );

  return (
    <header
      ref={header}
      className={`${styles.header} inset-x-0 top-0 z-50 ${home ? "fixed" : "sticky"}`}
      data-over-photo={overPhoto}
      data-menu-open={open}
    >
      <nav aria-label="Primary" className={`${styles.bar} mx-auto flex h-[68px] max-w-[1560px] items-center justify-between px-4 text-sm min-[380px]:px-5 sm:h-20 sm:px-[5%] lg:grid`}>
        <Link href="/" aria-label="Woff home" onClick={() => setOpen(false)} className="relative inline-flex w-[76px] shrink-0 items-center min-[380px]:w-[84px] sm:w-[100px]">
          <Logo width={105} height={30} className="w-full" />
          {home && <Image src="/logo_dark.svg" width={105} height={30} alt="" priority className={styles.photoLogo} />}
        </Link>
        <div className="hidden items-center gap-7 lg:flex xl:gap-9">{navigation}</div>
        <div className={`${styles.actions} flex shrink-0 items-center gap-1 min-[380px]:gap-2 sm:gap-3`}>
          {pathname !== "/dashboard" && (
            <div className={styles.start} data-visible={showStart} aria-hidden={!showStart}>
              {createButton(showStart)}
            </div>
          )}
          <Link href={signedIn ? "/dashboard" : "/sign-in"} onClick={() => setOpen(false)}
            className={`${styles.account} flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border px-3 font-medium min-[380px]:px-4 sm:px-5`}>
            {signedIn ? "Dashboard" : "Sign in"}
            <ArrowUpRight aria-hidden className="hidden size-4 min-[380px]:block" />
          </Link>
          <AnimatedThemeToggler
            aria-label="Toggle theme"
            className="grid size-10 place-items-center rounded-xl transition-colors hover:bg-zinc-400/20 [&>svg]:size-[19px]"
          />
          <button
            type="button"
            ref={menuButton}
            onClick={() => setOpen(!open)}
            className="-mr-2 grid size-10 place-items-center rounded-full lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="woff-mobile-navigation"
          >
            {open ? <X aria-hidden /> : <Menu aria-hidden />}
          </button>
        </div>
        <div hidden={!open} id="woff-mobile-navigation" className={`${styles.mobileMenu} absolute inset-x-0 top-full max-h-[calc(100dvh-80px)] overflow-auto border-b bg-background px-5 pb-6 pt-1 text-base text-foreground shadow-lg lg:hidden`}>
          {navigation}
          <div className="mt-6">{createButton(open)}</div>
        </div>
      </nav>
    </header>
  );
}
