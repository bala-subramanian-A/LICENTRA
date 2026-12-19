"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  Play,
  ShieldCheck,
} from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StateViews";
import { COMPLIANCE_DISCLAIMER } from "@/lib/mock/data";
import { formatDate } from "@/lib/utils";

function NewAssessmentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedId = searchParams.get("businessId") || "";

  const { workspace, isBackendConfigured, createAssessment } = useWorkspace();
  const { notify } = useToast();

  const [selectedBusinessId, setSelectedBusinessId] = React.useState(
    preselectedId || ""
  );
  const [title, setTitle] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "in_progress" | "completed"
  >("all");
  const [isStarting, setIsStarting] = React.useState(false);

  const effectiveBusinessId = React.useMemo(() => {
    if (
      selectedBusinessId &&
      workspace.businesses.some((b) => b.id === selectedBusinessId)
    ) {
      return selectedBusinessId;
    }
    if (
      preselectedId &&
      workspace.businesses.some((b) => b.id === preselectedId)
    ) {
      return preselectedId;
    }
    return workspace.businesses[0]?.id ?? "";
  }, [selectedBusinessId, preselectedId, workspace.businesses]);

  async function handleStartAssessment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!effectiveBusinessId) {
      notify({
        variant: "error",
        title: "Select a business",
        description: "Add or choose a food business profile before starting.",
      });
      return;
    }

    setIsStarting(true);
    const result = await createAssessment(effectiveBusinessId, title);
    setIsStarting(false);

    if (!result.ok || !result.data) {
      notify({
        variant: "error",
        title: "Unable to start assessment",
        description:
          result.error ?? "Connect the LICENTRA backend API to start assessments.",
      });
      return;
    }

    notify({
      variant: "success",
      title: "Assessment started",
      description: "Answer the guided questions to submit for evaluation.",
    });
    router.push(`/assessments/${result.data.id}/questions`);
  }

  const filteredAssessments = workspace.assessments.filter((asm) => {
    if (statusFilter === "all") return true;
    return asm.status === statusFilter;
  });

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Start New Assessment Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-accent">
                <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <CardTitle>Launch Guided FSSAI Readiness Assessment</CardTitle>
                <CardDescription>
                  Select a business profile to start a backend-evaluated FSSAI
                  intake flow.
                </CardDescription>
              </div>
            </div>
            <Badge variant={isBackendConfigured ? "info" : "neutral"}>
              {isBackendConfigured ? "Backend Connected" : "Backend Pending"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          {workspace.businesses.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="No business profiles available"
              description="Add a food business entity profile first to launch an FSSAI readiness assessment."
              action={
                <Link
                  href="/businesses/new"
                  className={buttonStyles({ variant: "primary", size: "sm" })}
                >
                  Add Business Profile
                </Link>
              }
            />
          ) : (
            <form
              onSubmit={handleStartAssessment}
              className="grid gap-4 md:grid-cols-12 md:items-end"
            >
              <div className="md:col-span-5">
                <Select
                  label="Select Business Profile"
                  value={effectiveBusinessId}
                  onChange={(e) => setSelectedBusinessId(e.target.value)}
                  options={workspace.businesses.map((biz) => ({
                    value: biz.id,
                    label: `${biz.name} (${biz.city}, ${biz.state})`,
                  }))}
                  required
                />
              </div>

              <div className="md:col-span-5">
                <Input
                  label="Assessment Title (Optional)"
                  placeholder="e.g. Q1 Kitchen Expansion FSSAI Check"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="md:col-span-2">
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full h-11"
                  isLoading={isStarting}
                  leftIcon={<Play className="h-4 w-4" />}
                >
                  Start
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Existing Assessments List */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Saved &amp; Completed Assessments</CardTitle>
            <CardDescription>
              Resume in-progress questionnaires or review backend-supplied
              results.
            </CardDescription>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-border bg-slate-50 p-1">
            {(
              [
                { key: "all", label: "All" },
                { key: "in_progress", label: "In Progress" },
                { key: "completed", label: "Completed" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  statusFilter === tab.key
                    ? "bg-surface text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {filteredAssessments.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="h-5 w-5" />}
              title="No assessments started yet"
              description="Once a business profile is added and the backend API is connected, your FSSAI assessments will appear here."
            />
          ) : (
            filteredAssessments.map((asm) => {
              const isDone = asm.status === "completed";
              return (
                <div
                  key={asm.id}
                  className="flex flex-col gap-4 rounded-xl border border-border bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold text-foreground">
                        {asm.title}
                      </h4>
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
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/assessments/${asm.id}/questions`}
                      className={buttonStyles({ variant: "outline", size: "sm" })}
                    >
                      {isDone ? "Review Answers" : "Continue Questions"}
                    </Link>
                    {isDone && (
                      <Link
                        href={`/assessments/${asm.id}/results`}
                        className={buttonStyles({ variant: "primary", size: "sm" })}
                      >
                        <span>View Results</span>
                        <ArrowRight className="h-3.5 w-3.5 licentra-icon-arrow" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <div className="flex items-start gap-3 rounded-xl border border-border bg-surface px-5 py-4 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p className="leading-relaxed">{COMPLIANCE_DISCLAIMER}</p>
      </div>
    </div>
  );
}

export default function NewAssessmentPage() {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      }
    >
      <NewAssessmentContent />
    </React.Suspense>
  );
}
