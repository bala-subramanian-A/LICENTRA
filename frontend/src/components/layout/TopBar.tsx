"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  ChevronDown,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  UserCircle2,
} from "lucide-react";
import { resolvePageMeta } from "@/components/layout/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { cn, formatDate, getInitials } from "@/lib/utils";

export function TopBar({
  onOpenMobileNav,
  onOpenCommandPalette,
}: {
  onOpenMobileNav: () => void;
  onOpenCommandPalette: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { workspace, markNotificationRead, markAllNotificationsRead } =
    useWorkspace();
  const { notify } = useToast();

  const [menuOpen, setMenuOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [confirmSignOut, setConfirmSignOut] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const notifRef = React.useRef<HTMLDivElement | null>(null);
  const meta = resolvePageMeta(pathname);

  const fullName =
    user?.fullName || user?.email?.split("@")[0] || "Workspace Account";
  const email = user?.email || "Not signed in";
  const initials = getInitials(fullName, "LC");
  const unreadCount = workspace.notifications.filter((n) => !n.read).length;

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  async function handleConfirmSignOut() {
    setSigningOut(true);
    const error = await signOut();
    setSigningOut(false);
    setConfirmSignOut(false);

    if (error) {
      notify({
        variant: "error",
        title: "Sign out failed",
        description: error,
      });
      return;
    }

    notify({
      variant: "info",
      title: "Signed out",
      description: "You have been safely signed out of LICENTRA.",
    });
    router.push("/login");
  }

  return (
    <>
      <header className="licentra-topbar-glass sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            className="lg:hidden rounded-lg border border-border p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            <h1 className="font-display text-base font-semibold tracking-tight text-foreground truncate">
              {meta.title}
            </h1>
            <p className="hidden sm:block text-xs text-muted truncate">
              {meta.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Global Ctrl+K Command Palette Trigger */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Search workspace (Ctrl + K)"
            className="licentra-btn-motion flex h-9 items-center gap-2 rounded-lg border border-border bg-white/80 px-2.5 sm:px-3 text-xs font-medium text-muted-foreground hover:border-teal-600/35 hover:bg-white hover:text-foreground cursor-pointer"
          >
            <Search className="h-3.5 w-3.5 text-[#078674]" aria-hidden="true" />
            <span className="hidden md:inline">Search...</span>
            <kbd className="hidden md:inline-flex items-center rounded border border-border bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted">
              Ctrl K
            </kbd>
          </button>

          <Link
            href="/assessments/new"
            className={buttonStyles({
              variant: "primary",
              size: "sm",
              className: "hidden sm:inline-flex",
            })}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Assessment</span>
          </Link>

          {/* Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Open notifications"
              aria-expanded={notifOpen}
              className="licentra-btn-motion relative flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground hover:border-teal-600/35 hover:bg-surface hover:text-foreground hover:shadow-xs cursor-pointer"
            >
              <Bell className="h-4 w-4 transition-transform duration-200" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="licentra-dropdown-glass animate-pop-in absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border overflow-hidden z-40">
                <div className="flex items-center justify-between border-b border-slate-200/70 px-4 py-3 bg-white/50">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Notifications
                    </p>
                    <p className="text-[11px] text-muted">
                      {unreadCount} unread
                    </p>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline cursor-pointer"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>Mark all read</span>
                    </button>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-border">
                  {workspace.notifications.length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-muted">
                      No notifications yet.
                    </p>
                  ) : (
                    workspace.notifications.map((item) => (
                      <div
                        key={item.id}
                        className={cn(
                          "px-4 py-3 transition-colors duration-150 hover:bg-teal-500/[0.07]",
                          !item.read && "bg-teal-500/[0.05]"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={item.href ?? "/dashboard"}
                            onClick={() => {
                              markNotificationRead(item.id);
                              setNotifOpen(false);
                            }}
                            className="text-xs font-semibold text-foreground hover:text-accent leading-snug"
                          >
                            {item.title}
                          </Link>
                          {!item.read && (
                            <span
                              className="mt-1 h-2 w-2 shrink-0 rounded-full bg-teal-500"
                              aria-label="Unread"
                            />
                          )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                          {item.description}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted">
                          <span>{formatDate(item.createdAt)}</span>
                          {!item.read && (
                            <button
                              type="button"
                              onClick={() => markNotificationRead(item.id)}
                              className="font-medium text-accent hover:underline cursor-pointer"
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* User dropdown */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="licentra-btn-motion flex items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-left hover:border-teal-600/35 hover:bg-surface hover:shadow-xs cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-xs font-semibold text-white">
                {initials}
              </span>
              <span className="hidden md:block max-w-36 truncate text-xs font-medium text-foreground">
                {fullName}
              </span>
              <ChevronDown
                className="h-3.5 w-3.5 text-muted"
                aria-hidden="true"
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="licentra-dropdown-glass animate-pop-in absolute right-0 mt-2 w-64 rounded-2xl border p-1.5 z-40"
              >
                <div className="border-b border-slate-200/70 px-3 py-2.5">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {fullName}
                  </p>
                  <p className="text-xs text-muted truncate">{email}</p>
                </div>

                <div className="py-1">
                  <Link
                    href="/profile"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-foreground transition-colors duration-150 hover:bg-teal-500/[0.08]"
                  >
                    <UserCircle2 className="h-4 w-4 text-muted" />
                    <span>Profile</span>
                  </Link>
                  <Link
                    href="/settings"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-foreground transition-colors duration-150 hover:bg-teal-500/[0.08]"
                  >
                    <Settings className="h-4 w-4 text-muted" />
                    <span>Settings</span>
                  </Link>
                </div>

                {user && (
                  <div className="border-t border-border pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmSignOut(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger-soft cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <ConfirmDialog
        open={confirmSignOut}
        onClose={() => setConfirmSignOut(false)}
        onConfirm={handleConfirmSignOut}
        title="Sign out of LICENTRA?"
        description="You will need to sign in again to access your saved business profiles and assessments."
        confirmLabel="Sign Out"
        isLoading={signingOut}
      />
    </>
  );
}
