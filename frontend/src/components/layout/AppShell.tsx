"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FloatingCopilot } from "@/components/assistant/FloatingCopilot";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { useAuth } from "@/components/providers/AuthProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Skeleton, SkeletonCard } from "@/components/ui/Skeleton";
import { InfoBanner } from "@/components/ui/StateViews";

const SIDEBAR_STORAGE_KEY = "licentra.sidebar.collapsed";
const SIDEBAR_EVENT = "licentra:sidebar-change";

function subscribeSidebarState(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SIDEBAR_EVENT, callback);
  };
}

function getSidebarSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, isConfigured } = useAuth();
  const { isBackendConfigured, apiError, refreshWorkspace } = useWorkspace();

  const collapsed = React.useSyncExternalStore(
    subscribeSidebarState,
    getSidebarSnapshot,
    getSidebarServerSnapshot
  );
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [commandOpen, setCommandOpen] = React.useState(false);

  React.useEffect(() => {
    if (!isLoading && isConfigured && !user) {
      const redirect = encodeURIComponent(pathname || "/dashboard");
      router.replace(`/login?redirect=${redirect}`);
    }
  }, [isLoading, isConfigured, user, pathname, router]);

  function handleToggleCollapse() {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(!collapsed));
      window.dispatchEvent(new Event(SIDEBAR_EVENT));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  const isReady = !isLoading && (!isConfigured || Boolean(user));

  if (!isReady) {
    return (
      <div className="min-h-screen flex bg-background">
        <div className="hidden lg:block w-64 border-r border-white/[0.08] bg-midnight-atmosphere p-5 space-y-6">
          <Skeleton className="h-8 w-36 bg-slate-800" />
          <div className="space-y-3 pt-4">
            <Skeleton className="h-9 w-full bg-slate-800" />
            <Skeleton className="h-9 w-full bg-slate-800" />
            <Skeleton className="h-9 w-full bg-slate-800" />
            <Skeleton className="h-9 w-full bg-slate-800" />
          </div>
        </div>
        <div className="flex-1 p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-9 w-32" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        </div>
        <div className="hidden" aria-hidden="true">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-workspace-atmosphere text-foreground">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={handleToggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          onOpenMobileNav={() => setMobileOpen(true)}
          onOpenCommandPalette={() => setCommandOpen(true)}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl space-y-6">
            {!isConfigured && (
              <InfoBanner
                variant="warning"
                title="Supabase Authentication Pending Configuration"
                description="Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in frontend/.env.local to activate live authentication."
                action={
                  <Link
                    href="/login"
                    className="text-xs font-semibold text-foreground underline underline-offset-4 whitespace-nowrap"
                  >
                    Sign In Page
                  </Link>
                }
              />
            )}

            {isConfigured && !isBackendConfigured && (
              <InfoBanner
                variant="info"
                title="Backend API Integration Pending"
                description="Set NEXT_PUBLIC_API_BASE_URL in frontend/.env.local once backend endpoints are deployed to load and persist workspace records."
              />
            )}

            {apiError && (
              <InfoBanner
                variant="error"
                title="Unable to reach backend service"
                description={apiError}
                action={
                  <button
                    type="button"
                    onClick={refreshWorkspace}
                    className="text-xs font-semibold text-foreground underline underline-offset-4 cursor-pointer"
                  >
                    Retry
                  </button>
                }
              />
            )}

            {children}
          </div>
        </main>
      </div>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />

      <FloatingCopilot />
    </div>
  );
}
