"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { BrandMark } from "@/components/ui/BrandMark";
import { buttonStyles } from "@/components/ui/buttonStyles";

const navItems = [
  { href: "#capabilities", label: "Architecture" },
  { href: "#workflow", label: "Workflow" },
  { href: "#trust", label: "Scope & Trust" },
];

export function LandingNav() {
  const { user, isLoading } = useAuth();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#050912]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandMark href="/" dark />

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-8 text-[13px] font-medium text-slate-300"
        >
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="relative py-1 transition-colors duration-200 hover:text-white after:absolute after:bottom-0 after:left-0 after:h-[1.5px] after:w-0 after:bg-teal-400 after:transition-all after:duration-200 hover:after:w-full"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          {!isLoading && user ? (
            <Link
              href="/dashboard"
              className={buttonStyles({ variant: "accent", size: "sm" })}
            >
              <span>Open Workspace</span>
              <ArrowRight className="h-3.5 w-3.5 licentra-icon-arrow" aria-hidden="true" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className={buttonStyles({ variant: "outlineDark", size: "sm" })}
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className={buttonStyles({ variant: "accent", size: "sm" })}
              >
                <span>Get Started</span>
                <ArrowRight className="h-3.5 w-3.5 licentra-icon-arrow" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          className="md:hidden rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#070D1B] px-4 py-4 space-y-3">
          <div className="flex flex-col space-y-1">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5 hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </div>
          <div className="flex flex-col gap-2 pt-3 border-t border-white/10">
            {!isLoading && user ? (
              <Link
                href="/dashboard"
                onClick={() => setMobileOpen(false)}
                className={buttonStyles({ variant: "accent", className: "w-full" })}
              >
                Open Workspace
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className={buttonStyles({ variant: "outlineDark", className: "w-full" })}
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileOpen(false)}
                  className={buttonStyles({ variant: "accent", className: "w-full" })}
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
