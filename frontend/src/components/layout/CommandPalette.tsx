"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  Compass,
  FileText,
  Plus,
  Search,
  X,
} from "lucide-react";
import { WORKSPACE_NAV_GROUPS } from "@/components/layout/navigation";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/StateViews";
import { cn } from "@/lib/utils";

interface CommandItem {
  id: string;
  group: "Pages & Actions" | "Businesses" | "Assessments" | "Documents";
  title: string;
  subtitle: string;
  href: string;
  icon: React.ReactNode;
  badge?: string;
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;

  const lowerText = text.toLowerCase();
  const lowerQuery = q.toLowerCase();
  const idx = lowerText.indexOf(lowerQuery);
  if (idx === -1) return <>{text}</>;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);

  return (
    <>
      {before}
      <mark className="rounded bg-[#08BFA5]/20 px-0.5 font-semibold text-foreground">
        {match}
      </mark>
      {after}
    </>
  );
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { workspace } = useWorkspace();

  const [query, setQuery] = React.useState("");
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    const handleGlobalKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      } else if (event.key === "Escape" && open) {
        event.preventDefault();
        onOpenChange(false);
      }
    };

    document.addEventListener("keydown", handleGlobalKey);
    return () => document.removeEventListener("keydown", handleGlobalKey);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);

    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const allItems = React.useMemo<CommandItem[]>(() => {
    const navItems: CommandItem[] = [
      ...WORKSPACE_NAV_GROUPS.flatMap((group) =>
        group.items.map((item) => {
          const Icon = item.icon;
          return {
            id: `nav-${item.href}`,
            group: "Pages & Actions" as const,
            title: item.label,
            subtitle: item.description ?? item.href,
            href: item.href,
            icon: <Icon className="h-4 w-4 text-muted" aria-hidden="true" />,
          };
        })
      ),
      {
        id: "action-add-business",
        group: "Pages & Actions",
        title: "Add New Food Business",
        subtitle: "Register a new business entity profile",
        href: "/businesses/new",
        icon: <Plus className="h-4 w-4 text-[#078674]" aria-hidden="true" />,
        badge: "Quick Action",
      },
    ];

    const businessItems: CommandItem[] = workspace.businesses.map((biz) => ({
      id: `biz-${biz.id}`,
      group: "Businesses",
      title: biz.name,
      subtitle: `${biz.city}, ${biz.state} · ${biz.foodCategorySummary ?? "Food Business"}`,
      href: `/businesses/${biz.id}/edit`,
      icon: <Building2 className="h-4 w-4 text-[#078674]" aria-hidden="true" />,
    }));

    const assessmentItems: CommandItem[] = workspace.assessments.map((asm) => ({
      id: `asm-${asm.id}`,
      group: "Assessments",
      title: asm.title,
      subtitle: `${asm.businessName} · ${asm.recommendedTierLabel ?? asm.status}`,
      href:
        asm.status === "completed"
          ? `/assessments/${asm.id}/results`
          : `/assessments/${asm.id}/questions`,
      icon: <ClipboardCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />,
      badge: asm.status === "completed" ? "Results" : "Resume",
    }));

    const documentItems: CommandItem[] = workspace.documents.map((doc) => ({
      id: `doc-${doc.id}`,
      group: "Documents",
      title: doc.title,
      subtitle: `${doc.businessName} · ${doc.category}${doc.fileName ? ` · ${doc.fileName}` : ""}`,
      href: "/documents",
      icon: <FileText className="h-4 w-4 text-sky-600" aria-hidden="true" />,
      badge: doc.status.replace("_", " "),
    }));

    return [...navItems, ...businessItems, ...assessmentItems, ...documentItems];
  }, [workspace.businesses, workspace.assessments, workspace.documents]);

  const filteredItems = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allItems.slice(0, 12);
    }
    return allItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [allItems, query]);

  const safeSelectedIndex =
    filteredItems.length === 0
      ? 0
      : Math.min(selectedIndex, filteredItems.length - 1);

  function closeAndReset() {
    setQuery("");
    setSelectedIndex(0);
    onOpenChange(false);
  }

  function handleSelect(item: CommandItem) {
    closeAndReset();
    router.push(item.href);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (filteredItems.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filteredItems.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((prev) =>
        prev <= 0 ? filteredItems.length - 1 : prev - 1
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filteredItems[safeSelectedIndex];
      if (target) handleSelect(target);
    }
  }

  if (!open) return null;

  const groupedOrder: CommandItem["group"][] = [
    "Pages & Actions",
    "Businesses",
    "Assessments",
    "Documents",
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[10vh] sm:pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search"
    >
      <div
        className="fixed inset-0 bg-[#0B1220]/45 backdrop-blur-xs transition-opacity"
        onClick={closeAndReset}
        aria-hidden="true"
      />

      <div className="licentra-dropdown-glass animate-pop-in relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border">
        <div className="flex items-center gap-3 border-b border-slate-200/80 bg-white/60 px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[#078674]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Jump to pages or search businesses, assessments, documents..."
            aria-label="Search workspace"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="rounded-md p-1 text-muted hover:bg-slate-200/60 hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={closeAndReset}
            className="rounded-md border border-border bg-white/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted hover:text-foreground cursor-pointer"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2.5 space-y-3">
          {filteredItems.length === 0 ? (
            <EmptyState
              compact
              icon={<Compass className="h-5 w-5" />}
              title="No matching results found"
              description={`No pages, businesses, assessments, or documents matched "${query}".`}
            />
          ) : (
            groupedOrder.map((groupName) => {
              const items = filteredItems.filter((i) => i.group === groupName);
              if (items.length === 0) return null;

              return (
                <div key={groupName} className="space-y-1">
                  <p className="px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                    {groupName}
                  </p>
                  {items.map((item) => {
                    const globalIdx = filteredItems.findIndex(
                      (f) => f.id === item.id
                    );
                    const isSelected = globalIdx === safeSelectedIndex;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(globalIdx)}
                        onClick={() => handleSelect(item)}
                        className={cn(
                          "group flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-150 cursor-pointer",
                          isSelected
                            ? "bg-[#E8F2F2] ring-1 ring-[#08BFA5]/40 text-foreground"
                            : "hover:bg-white/70 text-foreground"
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-white/90 shadow-2xs">
                            {item.icon}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">
                              <HighlightMatch text={item.title} query={query} />
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              <HighlightMatch text={item.subtitle} query={query} />
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.badge && (
                            <Badge variant="neutral" className="text-[10px] capitalize">
                              {item.badge}
                            </Badge>
                          )}
                          <ArrowRight
                            className={cn(
                              "h-3.5 w-3.5 transition-transform duration-150",
                              isSelected
                                ? "text-[#078674] translate-x-0.5"
                                : "text-muted opacity-0 group-hover:opacity-100"
                            )}
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-white/55 px-4 py-2.5 text-[11px] text-muted">
          <div className="flex items-center gap-3 font-mono">
            <span>↑↓ Navigate</span>
            <span>↵ Open</span>
            <span>ESC Close</span>
          </div>
          <span>LICENTRA Quick Navigation</span>
        </div>
      </div>
    </div>
  );
}
