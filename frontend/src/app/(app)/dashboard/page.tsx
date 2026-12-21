"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Building2,
  ClipboardCheck,
  FileBarChart2,
  FolderOpen,
  MapPin,
  MessageSquareText,
  Mic,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Badge } from "@/components/ui/Badge";
import { buttonStyles } from "@/components/ui/buttonStyles";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { CountUpValue } from "@/components/ui/CountUpValue";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StateViews";
import { ENTITY_TYPE_LABELS, FOOD_CATEGORY_LABELS } from "@/lib/constants/business";
import { COMPLIANCE_DISCLAIMER } from "@/lib/mock/data";
import { formatDate } from "@/lib/utils";

export default function DashboardPage() {
  const { user } = useAuth();
  const { workspace, isLoadingData } = useWorkspace();

  const displayName =
    user?.fullName?.trim() ||
    user?.email?.split("@")[0] ||
    "there";

  const completedAssessments = workspace.assessments.filter(
    (a) => a.status === "completed"
  ).length;
  const pendingDocuments = workspace.documents.filter(
    (d) => d.status === "pending" || d.status === "needs_attention"
  ).length;

  const metrics = [
    {
      label: "Registered Businesses",
      value: workspace.businesses.length,
      hint:
        workspace.businesses.length === 0
          ? "No business entities added yet"
          : "Active food business profiles",
      icon: Building2,
      href: "/businesses",
      accent: "text-[#078674] bg-[#E8F2F2] border-teal-300/60 shadow-2xs",
    },
    {
      label: "FSSAI Assessments",
      value: workspace.assessments.length,
      hint:
        workspace.assessments.length === 0
          ? "Start an assessment after adding a business"
          : `${completedAssessments} completed`,
      icon: ClipboardCheck,
      href: "/assessments/new",
      accent: "text-emerald-700 bg-emerald-50 border-emerald-200/80 shadow-2xs",
    },
    {
      label: "Compliance Documents",
      value: workspace.documents.length,
      hint:
        workspace.documents.length === 0
          ? "Document checklists appear after assessment"
          : `${pendingDocuments} pending or needing review`,
      icon: FolderOpen,
      href: "/documents",
      accent: "text-sky-700 bg-sky-50 border-sky-200/80 shadow-2xs",
    },
    {
      label: "Prepared Reports",
      value: workspace.reports.length,
      hint:
        workspace.reports.length === 0
          ? "Generated from completed assessments"
          : "Available readiness summaries",
      icon: FileBarChart2,
      href: "/reports",
      accent: "text-[#14243A] bg-slate-100 border-slate-200/90 shadow-2xs",
    },
  ];

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Midnight Atmospheric Workspace Banner with Layered Glass Reflection */}
      <section className="licentra-hero-glass relative overflow-hidden rounded-2xl border bg-midnight-atmosphere p-6 sm:p-7 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-grid-dark opacity-35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.11] via-white/[0.02] to-teal-400/[0.09]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-8 h-60 w-80 rounded-full bg-teal-400/[0.18] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-12 h-48 w-64 rounded-full bg-emerald-400/[0.12] blur-3xl"
        />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/25 bg-teal-400/10 px-3 py-0.5 font-mono text-[11px] font-medium text-teal-300">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                <span>FSSAI WORKSPACE</span>
              </span>
              <span className="text-xs text-slate-400">
                {user?.organizationName || "India Regulatory Prep"}
              </span>
            </div>

            <h2 className="font-display text-2xl font-bold tracking-[-0.025em] text-white sm:text-[1.75rem]">
              Welcome back, {displayName}
            </h2>
            <p className="max-w-2xl text-sm text-slate-300 leading-relaxed">
              Manage your food business entities, complete structured FSSAI
              readiness assessments, and prepare compliance documentation from
              one workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/businesses/new?mode=voice"
              className={buttonStyles({ variant: "outlineDark", size: "md" })}
            >
              <Mic className="h-4 w-4 text-teal-300" aria-hidden="true" />
              <span>Voice Application</span>
            </Link>
            <Link
              href="/businesses/new"
              className={buttonStyles({ variant: "outlineDark", size: "md" })}
            >
              <Building2 className="h-4 w-4" aria-hidden="true" />
              <span>Add Business</span>
            </Link>
            <Link
              href="/assessments/new"
              className={buttonStyles({ variant: "accent", size: "md" })}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Assessment</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Modern Frosted-Glass Overview Cards */}
      <section
        aria-label="Workspace overview metrics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {isLoadingData
          ? Array.from({ length: 4 }).map((_, idx) => <SkeletonCard key={idx} />)
          : metrics.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.label} href={item.href} className="group block">
                  <Card
                    interactive={false}
                    className="licentra-stat-glass h-full"
                  >
                    <CardContent className="p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted-foreground">
                          {item.label}
                        </span>
                        <span
                          className={`licentra-icon-interactive flex h-9 w-9 items-center justify-center rounded-xl border ${item.accent}`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>

                      <div className="mt-3 flex items-baseline justify-between">
                        <p className="font-mono text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                          <CountUpValue value={item.value} />
                        </p>
                      </div>
                      <p className="mt-1.5 text-xs text-muted">{item.hint}</p>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
      </section>

      {/* Main Split: Assessments + Activity Timeline */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Assessment Records */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>FSSAI Assessment Records</CardTitle>
              <CardDescription>
                Structured readiness questionnaires evaluated by the LICENTRA
                backend.
              </CardDescription>
            </div>
            <Link
              href="/assessments/new"
              className={buttonStyles({ variant: "outline", size: "sm" })}
            >
              <span>Manage</span>
              <ArrowRight className="h-3.5 w-3.5 licentra-icon-arrow" aria-hidden="true" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {workspace.assessments.length === 0 ? (
              <EmptyState
                icon={<ClipboardCheck className="h-5 w-5" />}
                title="No assessments started yet"
                description="Add a business profile first, then start a guided FSSAI readiness assessment."
                action={
                  <Link
                    href="/assessments/new"
                    className={buttonStyles({ variant: "primary", size: "sm" })}
                  >
                    Start Assessment
                  </Link>
                }
              />
            ) : (
              workspace.assessments.map((asm) => {
                const isDone = asm.status === "completed";
                const targetHref = isDone
                  ? `/assessments/${asm.id}/results`
                  : `/assessments/${asm.id}/questions`;

                return (
                  <Link
                    key={asm.id}
                    href={targetHref}
                    className="licentra-card-interactive group relative flex flex-col gap-3 overflow-hidden rounded-xl border border-border bg-slate-50/55 p-4 pl-5 hover:bg-surface sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 top-3 bottom-3 w-1 rounded-r-full ${
                        isDone ? "bg-emerald-500" : "bg-amber-500"
                      }`}
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`h-2 w-2 rounded-full ${
                            isDone ? "bg-emerald-500" : "bg-amber-500"
                          }`}
                        />
                        <p className="text-sm font-semibold text-foreground truncate">
                          {asm.title}
                        </p>
                        <Badge variant={isDone ? "success" : "warning"}>
                          {isDone ? "Completed" : `${asm.progressPercent}% Complete`}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {asm.businessName}
                        {asm.recommendedTierLabel
                          ? ` · ${asm.recommendedTierLabel}`
                          : ""}
                        {" · "}Updated {formatDate(asm.updatedAt)}
                      </p>
                      {!isDone && (
                        <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-200/80">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-all duration-300"
                            style={{ width: `${Math.max(12, asm.progressPercent)}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600/25 bg-[#E8F2F2]/75 px-3 py-1.5 text-xs font-semibold text-[#078674] shrink-0 transition-colors group-hover:border-teal-600/45 group-hover:bg-[#E8F2F2]">
                      <span>{isDone ? "View Results" : "Continue"}</span>
                      <ArrowRight className="h-3.5 w-3.5 licentra-icon-arrow" aria-hidden="true" />
                    </span>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Connected Activity Timeline */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Activity Timeline</CardTitle>
              <CardDescription>
                Audit trail of your recent workspace activity.
              </CardDescription>
            </div>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted text-muted">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </span>
          </CardHeader>
          <CardContent>
            {workspace.activities.length === 0 ? (
              <EmptyState
                compact
                icon={<Activity className="h-5 w-5" />}
                title="No activity recorded yet"
                description="Workspace events appear here as you register businesses, upload documents, and complete assessments."
              />
            ) : (
              <ol className="relative space-y-1 pl-4 before:absolute before:left-[19px] before:top-3 before:bottom-3 before:w-px before:bg-slate-200">
                {workspace.activities.slice(0, 6).map((act) => {
                  const dotTone =
                    act.category === "business"
                      ? "bg-[#08BFA5] ring-teal-100"
                      : act.category === "assessment"
                        ? "bg-emerald-500 ring-emerald-100"
                        : act.category === "document"
                          ? "bg-sky-500 ring-sky-100"
                          : "bg-[#14243A] ring-slate-200";

                  return (
                    <li
                      key={act.id}
                      className="group relative flex items-start gap-3.5 rounded-xl px-2.5 py-2.5 transition-colors duration-150 hover:bg-slate-50/90"
                    >
                      <span
                        aria-hidden="true"
                        className={`relative z-10 mt-1.5 -ml-2.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ${dotTone} transition-transform duration-200 group-hover:scale-110`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-foreground leading-snug">
                          {act.action}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground truncate">
                          {act.target}
                        </p>
                      </div>
                      <time className="shrink-0 font-mono text-[10px] font-medium text-muted tabular-nums pt-0.5">
                        {formatDate(act.timestamp)}
                      </time>
                    </li>
                  );
                })}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Business Portfolio Snapshot */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>Food Business Portfolio</CardTitle>
            <CardDescription>
              Business entity profiles linked to your LICENTRA workspace.
            </CardDescription>
          </div>
          <Link
            href="/businesses"
            className={buttonStyles({ variant: "outline", size: "sm" })}
          >
            <span>All Businesses</span>
            <ArrowRight className="h-3.5 w-3.5 licentra-icon-arrow" aria-hidden="true" />
          </Link>
        </CardHeader>
        <CardContent>
          {workspace.businesses.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="No businesses added yet"
              description="Add a food business entity profile to begin preparing your FSSAI licensing checklist."
              action={
                <Link
                  href="/businesses/new"
                  className={buttonStyles({ variant: "primary", size: "sm" })}
                >
                  Add Business
                </Link>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {workspace.businesses.slice(0, 3).map((biz) => (
                <div
                  key={biz.id}
                  className="licentra-card-interactive rounded-xl border border-border bg-slate-50/50 p-4 flex flex-col justify-between gap-4 hover:bg-surface"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-semibold text-foreground leading-snug">
                        {biz.name}
                      </h4>
                      <Badge variant="neutral">
                        {ENTITY_TYPE_LABELS[biz.entityType].split(" ")[0]}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {FOOD_CATEGORY_LABELS[biz.foodCategory]}
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-xs text-muted">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {biz.city}, {biz.state}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
                    <Link
                      href={`/businesses/${biz.id}/edit`}
                      className="font-medium text-foreground hover:text-accent"
                    >
                      Edit profile
                    </Link>
                    <Link
                      href={`/assessments/new?businessId=${biz.id}`}
                      className="font-semibold text-accent hover:underline"
                    >
                      Assess →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Tools (Selective Frosted Glass Cards) */}
      <div className="grid gap-4 md:grid-cols-2">
        <Link href="/guidance" className="group block">
          <Card interactive={false} className="licentra-glass-card h-full">
            <CardContent className="p-5 flex items-start gap-4">
              <div className="licentra-icon-interactive flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-200/70 bg-white/80 text-foreground shadow-2xs">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Regulatory Guidance Library
                  </h3>
                  <ArrowRight className="h-4 w-4 text-muted licentra-icon-arrow" />
                </div>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  Review FSSAI licensing preparation standards, hygiene
                  checklists, and documentation terminology.
                </p>
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/assistant" className="group block">
          <Card interactive={false} className="licentra-glass-card h-full">
            <CardContent className="p-5 flex items-start gap-4">
              <div className="licentra-icon-interactive flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-200/70 bg-white/80 text-foreground shadow-2xs">
                <MessageSquareText className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    LICENTRA AI Assistant
                  </h3>
                  <ArrowRight className="h-4 w-4 text-muted licentra-icon-arrow" />
                </div>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  Ask compliance preparation questions grounded in your business
                  context and documentation checklist.
                </p>
              </div>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Compliance Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-border bg-surface px-5 py-4 text-xs text-muted-foreground">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-accent"
          aria-hidden="true"
        />
        <p className="leading-relaxed">{COMPLIANCE_DISCLAIMER}</p>
      </div>
    </div>
  );
}
