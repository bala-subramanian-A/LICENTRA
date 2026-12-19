import * as React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Skeleton, SkeletonCard } from "@/components/ui/Skeleton";

function WorkspaceShellFallback() {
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
    </div>
  );
}

export default function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <React.Suspense fallback={<WorkspaceShellFallback />}>
      <AppShell>{children}</AppShell>
    </React.Suspense>
  );
}
