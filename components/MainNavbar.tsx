"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";
import AuthNavButton from "@/components/auth/AuthNavButton";
import GlobalSearch from "@/components/GlobalSearch";
import LabDraftLogo from "@/components/LabDraftLogo";
import ThemeToggle from "@/components/ThemeToggle";
import { NAV_FROM_HOME_KEY, useHomeScroll } from "@/components/HomeScrollContext";

type Props = {
  homeMode?: boolean;
  onNavLinkClick?: (href: string, e: MouseEvent) => void;
};

export default function MainNavbar({ homeMode = false, onNavLinkClick }: Props) {
  const pathname = usePathname();
  const homeScroll = useHomeScroll();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [instantBrand, setInstantBrand] = useState(false);

  const onHome = homeMode || pathname === "/";
  const navBrandVisible = onHome ? homeScroll.navBrandVisible || instantBrand : true;

  useEffect(() => {
    if (sessionStorage.getItem(NAV_FROM_HOME_KEY)) {
      sessionStorage.removeItem(NAV_FROM_HOME_KEY);
      setInstantBrand(true);
    }
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleNav = (href: string, e: MouseEvent) => {
    setOpen(false);
    if (onHome && onNavLinkClick) {
      e.preventDefault();
      onNavLinkClick(href, e);
    }
  };

  // Escape closes the mobile menu wherever focus is — previously it could
  // only be dismissed by hitting the burger again.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const brandStyle = onHome && !navBrandVisible ? { opacity: 0 } : { opacity: 1 };

  return (
    <nav className={`nav-shell sticky top-0 z-[10001] ${scrolled ? "is-scrolled" : ""}`}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <Link
          href="/"
          className="nav-logo-wrap inline-flex min-w-0 items-center gap-3"
          onClick={() => setOpen(false)}
        >
          <span data-nav-brand-logo className="transition-opacity duration-300" style={brandStyle}>
            <LabDraftLogo
              className="nav-logo h-[38px] w-auto shrink-0 object-contain"
              width={38}
              height={38}
              priority
            />
          </span>
          <span
            data-nav-brand-text
            className="truncate text-base font-semibold tracking-tight text-ld-text transition-opacity duration-300"
            style={brandStyle}
          >
            LabDraft
          </span>
        </Link>

        {/* Exactly ONE GlobalSearch on the page: each instance owns the
            Ctrl/Cmd+K listener and renders its dialog into a body portal, so
            a second (CSS-hidden) copy for mobile would open a second, very
            much visible palette. It is therefore one element that changes
            shape — centred and labelled on desktop, an icon beside the burger
            on mobile — rather than two rendered per breakpoint. */}
        <div className="flex flex-1 justify-end px-2 md:justify-center md:px-4">
          <GlobalSearch />
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <button
            type="button"
            className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-ld-border"
          aria-expanded={open}
          aria-controls="labdraft-mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          <span
            className={`absolute h-0.5 w-5 rounded-full bg-ld-text transition-all duration-200 ${open ? "rotate-45" : "-translate-y-1.5"}`}
          />
          <span
            className={`absolute h-0.5 w-5 rounded-full bg-ld-text transition-opacity duration-200 ${open ? "opacity-0" : "opacity-100"}`}
          />
          <span
            className={`absolute h-0.5 w-5 rounded-full bg-ld-text transition-all duration-200 ${open ? "-rotate-45" : "translate-y-1.5"}`}
          />
          </button>
        </div>

        <div
          id="labdraft-mobile-nav"
          className={`nav-mobile-glass absolute left-0 right-0 top-full z-40 flex-col gap-1 px-6 py-4 md:static md:flex md:w-auto md:flex-row md:items-center md:gap-8 md:p-0 ${open ? "flex" : "hidden"}`}
        >
          <Link
            href="/practical"
            className="nav-link-underline py-2 md:py-0"
            onClick={(e) => handleNav("/practical", e)}
          >
            Lab Manual
          </Link>
          <Link
            href="/code-studio"
            className="nav-link-underline py-2 md:py-0"
            onClick={(e) => handleNav("/code-studio", e)}
          >
            Code Studio
          </Link>
          <AuthNavButton />
          <span className="hidden md:inline-flex">
            <ThemeToggle />
          </span>
        </div>
      </div>
    </nav>
  );
}
