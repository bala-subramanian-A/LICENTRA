"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, ShieldCheck, X } from "lucide-react";
import { WORKSPACE_NAV_GROUPS } from "@/components/layout/navigation";
import { BrandMark } from "@/components/ui/BrandMark";
import { cn } from "@/lib/utils";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function SidebarNavContent({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Workspace navigation"
      className="flex-1 overflow-y-auto px-3 py-4 space-y-6"
    >
      {WORKSPACE_NAV_GROUPS.map((group) => (
        <div key={group.title} className="space-y-1">
          {!collapsed && (
            <p className="px-3 pb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              {group.title}
            </p>
          )}
          <ul className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all duration-200 active:scale-[0.98]",
                      collapsed && "justify-center px-2",
                      isActive
                        ? "licentra-sidebar-active-glass border text-white"
                        : "border border-transparent text-slate-300 hover:border-white/[0.06] hover:bg-white/[0.05] hover:text-white"
                    )}
                  >
                    {isActive && !collapsed && (
                      <span
                        aria-hidden="true"
                        className="absolute left-1 top-2 bottom-2 w-1 rounded-full bg-[#08BFA5] shadow-[0_0_10px_rgba(8,191,165,0.85)]"
                      />
                    )}
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-all duration-200",
                        isActive
                          ? "text-teal-300"
                          : "text-slate-400 group-hover:text-teal-200 group-hover:scale-105"
                      )}
                      aria-hidden="true"
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  React.useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseMobile();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      {/* Desktop collapsible midnight sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col border-r border-white/[0.08] bg-midnight-atmosphere text-white transition-[width] duration-300 ease-out shrink-0",
          collapsed ? "w-[76px]" : "w-64"
        )}
      >
        <div
          className={cn(
            "flex h-16 items-center border-b border-white/[0.08] px-4",
            collapsed ? "justify-center" : "justify-between"
          )}
        >
          <BrandMark href="/dashboard" compact={collapsed} dark />
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        <SidebarNavContent collapsed={collapsed} />

        <div className="border-t border-white/[0.08] p-3">
          {collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="flex w-full items-center justify-center rounded-xl border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="licentra-sidebar-footer-glass rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed text-slate-200">
              <div className="flex items-center gap-1.5 font-semibold text-teal-300">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>FSSAI Workspace</span>
              </div>
              <p className="mt-1 text-slate-400">
                Preparation workspace. Official filing occurs on FoSCoS.
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile / tablet slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-midnight-atmosphere text-white shadow-2xl border-r border-white/10">
            <div className="flex h-16 items-center justify-between border-b border-white/[0.08] px-4">
              <BrandMark href="/dashboard" dark />
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <SidebarNavContent collapsed={false} onNavigate={onCloseMobile} />
          </aside>
        </div>
      )}
    </>
  );
}
