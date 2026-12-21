"use client";

import * as React from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  FileBarChart2,
  Plus,
  Search,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StateViews";
import { reportsApi } from "@/lib/api/services";
import { COMPLIANCE_DISCLAIMER } from "@/lib/mock/data";
import { formatDate } from "@/lib/utils";
import type { ComplianceReport } from "@/types";

export default function ReportsPage() {
  const { session } = useAuth();
  const { workspace, isLoadingData, generateReportForAssessment } =
    useWorkspace();
  const { notify } = useToast();

  async function handleDownloadPdf(report: ComplianceReport) {
    try {
      const { blob, filename } = await reportsApi.downloadPdf(
        report.id,
        session?.access_token
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      notify({
        variant: "success",
        title: "FSSAI PDF downloaded",
        description: filename,
      });
    } catch (err) {
      notify({
        variant: "error",
        title: "PDF download failed",
        description: err instanceof Error ? err.message : "Unable to download PDF.",
      });
    }
  }

  const [search, setSearch] = React.useState("");
  const [businessFilter, setBusinessFilter] = React.useState("all");
  const [previewReport, setPreviewReport] =
    React.useState<ComplianceReport | null>(null);
  const [generateOpen, setGenerateOpen] = React.useState(false);
  const [isGenerating, setIsGenerating] = React.useState(false);

  const completedAssessments = workspace.assessments.filter(
    (a) => a.status === "completed"
  );
  const [selectedAssessmentId, setSelectedAssessmentId] = React.useState("");
  const effectiveAssessmentId =
    selectedAssessmentId || completedAssessments[0]?.id || "";

  const filtered = workspace.reports.filter((rep) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      rep.title.toLowerCase().includes(q) ||
      rep.businessName.toLowerCase().includes(q) ||
      rep.summary.toLowerCase().includes(q);
    const matchesBiz =
      businessFilter === "all" || rep.businessId === businessFilter;
    return matchesSearch && matchesBiz;
  });

  function handleDownloadText(report: ComplianceReport) {
    const lines = [
      "LICENTRA — COMPLIANCE PREPARATION REPORT",
      "==========================================",
      `Title: ${report.title}`,
      `Business: ${report.businessName}`,
      `Generated: ${formatDate(report.generatedAt)}`,
      "",
      "SUMMARY:",
      report.summary,
      "",
      "HIGHLIGHTS:",
      ...report.highlights.map((h) => `- ${h}`),
      "",
      "RECOMMENDED NEXT ACTIONS:",
      ...report.actionItems.map((a) => `- ${a}`),
      "",
      `DISCLAIMER: ${COMPLIANCE_DISCLAIMER}`,
    ].join("\n");

    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${report.id}-compliance-report.txt`;
    anchor.click();
    URL.revokeObjectURL(url);

    notify({
      variant: "success",
      title: "Report exported",
      description: "Downloaded compliance summary text file.",
    });
  }

  async function handleGenerate() {
    if (!effectiveAssessmentId) return;
    setIsGenerating(true);
    const res = await generateReportForAssessment(effectiveAssessmentId);
    setIsGenerating(false);
    setGenerateOpen(false);

    if (!res.ok || !res.data) {
      notify({
        variant: "error",
        title: "Unable to generate report",
        description: res.error,
      });
      return;
    }

    setPreviewReport(res.data);
    notify({
      variant: "success",
      title: "Report generated",
      description: res.data.title,
    });
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
              Compliance Reports
            </h2>
            <Badge variant="neutral">{workspace.reports.length}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Review and export readiness summaries generated from completed
            assessments.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          disabled={completedAssessments.length === 0}
          onClick={() => setGenerateOpen(true)}
          leftIcon={<Plus className="h-4 w-4" />}
        >
          Generate Report
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="md:col-span-7">
              <Input
                placeholder="Search reports by title, business, or summary..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftAdornment={<Search className="h-4 w-4" />}
              />
            </div>
            <div className="md:col-span-5">
              <Select
                aria-label="Filter by business"
                value={businessFilter}
                onChange={(e) => setBusinessFilter(e.target.value)}
                options={[
                  { value: "all", label: "All Businesses" },
                  ...workspace.businesses.map((b) => ({
                    value: b.id,
                    label: b.name,
                  })),
                ]}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {isLoadingData ? (
        <div className="grid gap-4 md:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<FileBarChart2 className="h-5 w-5" />}
          title="No reports available"
          description="Complete an FSSAI assessment and connect the backend API to generate compliance preparation reports."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((rep) => (
            <Card key={rep.id} className="flex flex-col justify-between">
              <CardContent className="p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <Badge variant="success">Ready</Badge>
                    <h3 className="pt-1 font-display text-base font-semibold text-foreground">
                      {rep.title}
                    </h3>
                    <p className="text-xs text-muted">
                      {rep.businessName} · {formatDate(rep.generatedAt)}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed">
                  {rep.summary}
                </p>

                <ul className="space-y-1.5 border-t border-border pt-3">
                  {rep.highlights.slice(0, 3).map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-xs text-foreground"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-slate-50/70 px-6 py-3 rounded-b-xl">
                {rep.hasPdf && (
                  <Button
                    variant="accent"
                    size="sm"
                    onClick={() => handleDownloadPdf(rep)}
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                  >
                    Download PDF
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownloadText(rep)}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                >
                  Export .txt
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setPreviewReport(rep)}
                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                >
                  Preview Report
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Preview Dialog */}
      <Dialog
        open={Boolean(previewReport)}
        onClose={() => setPreviewReport(null)}
        title={previewReport?.title ?? "Report Preview"}
        description={`${previewReport?.businessName ?? ""} · Generated ${formatDate(previewReport?.generatedAt)}`}
        className="max-w-2xl"
        footer={
          <>
            {previewReport?.hasPdf && (
              <Button
                variant="accent"
                size="sm"
                onClick={() => handleDownloadPdf(previewReport)}
                leftIcon={<Download className="h-3.5 w-3.5" />}
              >
                Download Official PDF
              </Button>
            )}
            {previewReport && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDownloadText(previewReport)}
                leftIcon={<Download className="h-3.5 w-3.5" />}
              >
                Export Summary
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={() => setPreviewReport(null)}
            >
              Done
            </Button>
          </>
        }
      >
        {previewReport && (
          <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
            <div className="rounded-xl border border-border bg-slate-50 px-4 py-3 text-xs text-muted-foreground">
              {COMPLIANCE_DISCLAIMER}
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Executive Summary
              </p>
              <p className="text-sm text-foreground leading-relaxed">
                {previewReport.summary}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Key Preparation Highlights
              </p>
              {previewReport.highlights.map((item) => (
                <div
                  key={item}
                  className="flex items-start gap-2 rounded-lg border border-border bg-slate-50 px-3.5 py-2.5 text-xs text-foreground"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Recommended Action Items
              </p>
              {previewReport.actionItems.map((item, idx) => (
                <div
                  key={item}
                  className="flex items-start gap-2.5 rounded-lg border border-border bg-surface px-3.5 py-2.5 text-xs text-foreground"
                >
                  <span className="font-mono font-semibold text-accent">
                    0{idx + 1}
                  </span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Dialog>

      {/* Generate Dialog */}
      <Dialog
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        title="Generate Compliance Report"
        description="Choose a completed assessment to compile a readiness summary."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setGenerateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isGenerating}
              onClick={handleGenerate}
            >
              Generate Report
            </Button>
          </>
        }
      >
        <Select
          label="Completed Assessment"
          value={effectiveAssessmentId}
          onChange={(e) => setSelectedAssessmentId(e.target.value)}
          options={completedAssessments.map((a) => ({
            value: a.id,
            label: `${a.title} (${a.businessName})`,
          }))}
        />
      </Dialog>
    </div>
  );
}
