"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  FileBarChart2,
  FolderOpen,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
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
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StateViews";
import { assessmentsApi } from "@/lib/api/services";
import { COMPLIANCE_DISCLAIMER } from "@/lib/mock/data";
import { formatDate } from "@/lib/utils";
import type { AssessmentResult } from "@/types";

export default function AssessmentResultsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const {
    workspace,
    isBackendConfigured,
    isLoadingData,
    generateReportForAssessment,
  } = useWorkspace();
  const { notify } = useToast();

  const cachedResult = workspace.results[params.id];
  const [fetchedResult, setFetchedResult] =
    React.useState<AssessmentResult | null>(null);
  const [loadingResult, setLoadingResult] = React.useState(false);
  const [resultError, setResultError] = React.useState<string | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = React.useState(false);

  const assessment = workspace.assessments.find((a) => a.id === params.id);
  const result = cachedResult ?? fetchedResult;

  React.useEffect(() => {
    if (cachedResult || !isBackendConfigured || !params.id) return;

    let active = true;
    (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoadingResult(true);
      setResultError(null);
      try {
        const data = await assessmentsApi.result(
          params.id,
          session?.access_token
        );
        if (active) setFetchedResult(data);
      } catch (err) {
        if (active) {
          setResultError(
            err instanceof Error
              ? err.message
              : "Unable to load assessment results."
          );
        }
      } finally {
        if (active) setLoadingResult(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [cachedResult, isBackendConfigured, params.id, session?.access_token]);

  if (isLoadingData || loadingResult) {
    return <SkeletonCard />;
  }

  if (!isBackendConfigured && !result) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" />}
          title="Assessment results awaiting backend integration"
          description="Regulatory licensing determinations and preparation results are computed and returned by the LICENTRA backend API."
          action={
            <Link
              href="/assessments/new"
              className={buttonStyles({ variant: "outline", size: "sm" })}
            >
              Back to Assessments
            </Link>
          }
        />
      </div>
    );
  }

  if (resultError || !result) {
    return (
      <div className="space-y-4">
        <ErrorState
          title="Assessment result unavailable"
          description={
            resultError ??
            "Complete the assessment questionnaire first to receive backend evaluation results."
          }
        />
        <div className="flex justify-center gap-2">
          <Link
            href="/assessments/new"
            className={buttonStyles({ variant: "outline", size: "sm" })}
          >
            Back to Assessments
          </Link>
        </div>
      </div>
    );
  }

  async function handleGenerateReport() {
    if (!assessment) return;
    setIsGeneratingReport(true);
    const created = await generateReportForAssessment(assessment.id);
    setIsGeneratingReport(false);

    if (!created.ok) {
      notify({
        variant: "error",
        title: "Unable to generate report",
        description: created.error,
      });
      return;
    }

    notify({
      variant: "success",
      title: "Report generated",
      description: "Saved to Compliance Reports.",
    });
    router.push("/reports");
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/assessments/new"
          className={buttonStyles({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Assessments</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {assessment && (
            <Link
              href={`/assessments/${assessment.id}/questions`}
              className={buttonStyles({ variant: "outline", size: "sm" })}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Review Answers</span>
            </Link>
          )}
          <Button
            variant="primary"
            size="sm"
            isLoading={isGeneratingReport}
            onClick={handleGenerateReport}
            leftIcon={<FileBarChart2 className="h-3.5 w-3.5" />}
          >
            Generate Compliance Report
          </Button>
        </div>
      </div>

      {/* Midnight Hero Result Card */}
      <Card className="overflow-hidden border-slate-800 bg-midnight-atmosphere text-white">
        <CardContent className="p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-400/10 px-3 py-1 font-mono text-[11px] font-medium text-teal-300">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>{result.framework} READINESS GUIDANCE</span>
            </span>
            <span className="font-mono text-xs text-slate-400">
              Generated {formatDate(result.generatedAt)}
            </span>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-300">
              {result.businessName}
            </p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">
              {result.tierTitle}
            </h2>
            <p className="max-w-3xl text-sm text-slate-300 leading-relaxed">
              {result.summary}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Details Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Assessment Rationale</CardTitle>
              <Badge variant="accent">Backend Result</Badge>
            </div>
            <CardDescription>
              Key operational factors evaluated by the LICENTRA backend.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {result.rationalePoints.map((point) => (
              <div
                key={point}
                className="flex items-start gap-2.5 rounded-xl border border-border bg-slate-50/60 px-4 py-3 text-sm text-foreground"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>{point}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Required Document Checklist</CardTitle>
              <Link
                href="/documents"
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Open Document Centre</span>
              </Link>
            </div>
            <CardDescription>
              Supporting records to prepare prior to portal submission.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {result.requiredDocuments.map((doc) => (
              <div
                key={doc}
                className="flex items-start gap-2.5 rounded-xl border border-border bg-slate-50/60 px-4 py-3 text-sm text-foreground"
              >
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-teal-500" />
                <span>{doc}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Actionable Next Steps */}
      <Card>
        <CardHeader>
          <CardTitle>Recommended Preparation Steps</CardTitle>
          <CardDescription>
            Next actions supplied for your business profile.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {result.nextSteps.map((step, index) => (
            <div
              key={step}
              className="flex items-start gap-3 rounded-xl border border-border bg-slate-50/40 px-4 py-3 text-sm text-foreground"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-surface font-mono text-xs font-semibold text-foreground">
                {index + 1}
              </span>
              <span className="leading-relaxed">{step}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex items-start gap-3 rounded-xl border border-border bg-surface px-5 py-4 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p className="leading-relaxed">
          {result.disclaimer || COMPLIANCE_DISCLAIMER}
        </p>
      </div>
    </div>
  );
}
