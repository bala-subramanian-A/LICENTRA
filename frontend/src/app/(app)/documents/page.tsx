"use client";

import * as React from "react";
import {
  Eye,
  FileText,
  FolderOpen,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StateViews";
import { Textarea } from "@/components/ui/Textarea";
import { documentsApi } from "@/lib/api/services";
import { formatDate } from "@/lib/utils";
import type { DocumentItem, DocumentStatus } from "@/types";

const STATUS_BADGE_MAP: Record<
  DocumentStatus,
  { label: string; variant: BadgeVariant }
> = {
  pending: { label: "Pending", variant: "warning" },
  uploaded: { label: "Uploaded", variant: "info" },
  verified: { label: "Verified", variant: "success" },
  needs_attention: { label: "Needs Attention", variant: "danger" },
};

const CATEGORIES = [
  "Premises Proof",
  "Premises Layout",
  "Entity Identity",
  "Hygiene & Safety",
  "Food Category List",
];

function formatBytes(bytes?: number): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentsPage() {
  const { session } = useAuth();
  const {
    workspace,
    isBackendConfigured,
    isLoadingData,
    uploadDocument,
    updateDocumentStatus,
    deleteDocument,
  } = useWorkspace();
  const { notify } = useToast();

  const [search, setSearch] = React.useState("");
  const [businessFilter, setBusinessFilter] = React.useState("all");
  const [statusTab, setStatusTab] = React.useState<"all" | DocumentStatus>(
    "all"
  );

  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [previewDoc, setPreviewDoc] = React.useState<DocumentItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<DocumentItem | null>(
    null
  );

  const [docBusinessId, setDocBusinessId] = React.useState("");
  const [targetDocId, setTargetDocId] = React.useState<string | undefined>();
  const [docTitle, setDocTitle] = React.useState("");
  const [docCategory, setDocCategory] = React.useState(CATEGORIES[0]);
  const [docNotes, setDocNotes] = React.useState("");
  const [selectedRawFile, setSelectedRawFile] = React.useState<File | null>(null);
  const [selectedFile, setSelectedFile] = React.useState<{
    name: string;
    type: string;
    size: number;
    previewUrl?: string;
  } | null>(null);
  const [titleError, setTitleError] = React.useState<string | undefined>();
  const [isUploading, setIsUploading] = React.useState(false);

  const effectiveDocBusinessId =
    docBusinessId || workspace.businesses[0]?.id || "";

  function openUploadForDoc(doc?: DocumentItem) {
    setTitleError(undefined);
    setSelectedRawFile(null);
    setSelectedFile(null);
    if (doc) {
      setTargetDocId(doc.id);
      setDocBusinessId(doc.businessId);
      setDocTitle(doc.title);
      setDocCategory(doc.category);
      setDocNotes(doc.notes ?? "");
    } else {
      setTargetDocId(undefined);
      setDocTitle("");
      setDocCategory(CATEGORIES[0]);
      setDocNotes("");
    }
    setUploadOpen(true);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    setSelectedRawFile(file);
    setSelectedFile({
      name: file.name,
      type: file.type || "application/octet-stream",
      size: file.size,
      previewUrl: objectUrl,
    });
    if (!docTitle.trim()) {
      setDocTitle(file.name.replace(/\.[^/.]+$/, ""));
    }
  }

  async function handleUploadSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!docTitle.trim()) {
      setTitleError("Document title is required.");
      return;
    }
    if (!selectedRawFile || !effectiveDocBusinessId) {
      notify({
        variant: "error",
        title: "Missing file or business",
        description: "Choose a business profile and a PDF/JPG/PNG file to upload.",
      });
      return;
    }
    setTitleError(undefined);

    setIsUploading(true);
    const res = await uploadDocument({
      businessId: effectiveDocBusinessId,
      title: docTitle.trim(),
      category: docCategory,
      documentId: targetDocId,
      notes: docNotes,
      file: selectedRawFile,
    });
    setIsUploading(false);

    if (!res.ok) {
      notify({
        variant: "error",
        title: "Upload failed",
        description: res.error,
      });
      return;
    }

    notify({
      variant: "success",
      title: "Document uploaded",
      description: `${docTitle.trim()} was stored securely.`,
    });
    setUploadOpen(false);
  }

  const filtered = workspace.documents.filter((doc) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      doc.title.toLowerCase().includes(q) ||
      doc.businessName.toLowerCase().includes(q) ||
      doc.category.toLowerCase().includes(q) ||
      (doc.fileName ?? "").toLowerCase().includes(q);
    const matchesBiz =
      businessFilter === "all" || doc.businessId === businessFilter;
    const matchesStatus = statusTab === "all" || doc.status === statusTab;
    return matchesSearch && matchesBiz && matchesStatus;
  });

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
              Document Readiness Centre
            </h2>
            <Badge variant="neutral">{workspace.documents.length}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Track supporting premises records, entity proofs, and compliance
            verification statuses.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={() => openUploadForDoc()}
          leftIcon={<Upload className="h-4 w-4" />}
        >
          Upload Document
        </Button>
      </div>

      {/* Filters & Status Tabs */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="md:col-span-7">
              <Input
                placeholder="Search documents by title, business, filename, or category..."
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

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: "all", label: "All" },
                { key: "pending", label: "Pending" },
                { key: "uploaded", label: "Uploaded" },
                { key: "verified", label: "Verified" },
                { key: "needs_attention", label: "Needs Attention" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusTab(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  statusTab === tab.key
                    ? "bg-primary text-white"
                    : "bg-surface-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Document List */}
      {isLoadingData ? (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="h-5 w-5" />}
          title={
            workspace.documents.length === 0
              ? "No documents uploaded yet"
              : "No matching documents"
          }
          description={
            workspace.documents.length === 0
              ? "Required document checklists and uploaded files will appear here once assessments or backend records are synced."
              : "Try clearing or adjusting your filters."
          }
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => setUploadOpen(true)}
            >
              Upload Document
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((doc) => {
            const badge = STATUS_BADGE_MAP[doc.status];
            return (
              <Card key={doc.id}>
                <CardContent className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-muted text-foreground">
                      <FileText className="h-5 w-5" aria-hidden="true" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-foreground">
                          {doc.title}
                        </h3>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                        <Badge variant="neutral">{doc.category}</Badge>
                      </div>

                      <p className="text-xs text-muted-foreground">
                        {doc.businessName}
                        {doc.fileName
                          ? ` · ${doc.fileName} (${formatBytes(doc.fileSizeBytes)})`
                          : " · No file attached yet"}
                        {" · "}Updated {formatDate(doc.updatedAt)}
                      </p>

                      {doc.notes && (
                        <p className="text-xs text-slate-600">{doc.notes}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Change status for ${doc.title}`}
                      value={doc.status}
                      onChange={async (e) => {
                        const res = await updateDocumentStatus(
                          doc.id,
                          e.target.value as DocumentStatus
                        );
                        if (!res.ok) {
                          notify({
                            variant: "error",
                            title: "Update failed",
                            description: res.error,
                          });
                        } else {
                          notify({
                            variant: "info",
                            title: "Document status updated",
                            description: `${doc.title} updated.`,
                          });
                        }
                      }}
                      className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    >
                      <option value="pending">Pending</option>
                      <option value="uploaded">Uploaded</option>
                      <option value="verified">Verified</option>
                      <option value="needs_attention">Needs Attention</option>
                    </select>

                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => openUploadForDoc(doc)}
                      leftIcon={<Upload className="h-3.5 w-3.5" />}
                    >
                      {doc.fileName ? "Replace File" : "Upload File"}
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        if (doc.fileName && !doc.previewUrl) {
                          try {
                            const { blob } = await documentsApi.downloadBlob(
                              doc.id,
                              session?.access_token
                            );
                            const previewUrl = URL.createObjectURL(blob);
                            setPreviewDoc({ ...doc, previewUrl });
                            return;
                          } catch {
                            // Fall through to metadata preview
                          }
                        }
                        setPreviewDoc(doc);
                      }}
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                    >
                      Preview
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-danger hover:bg-danger-soft hover:text-danger px-2.5"
                      onClick={() => setDeleteTarget(doc)}
                      aria-label={`Delete ${doc.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Upload Dialog */}
      <Dialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Compliance Document"
        description={
          isBackendConfigured
            ? "Attach a file to your business document checklist."
            : "Backend storage API is not connected yet. You can preview local file selection here."
        }
        className="max-w-lg"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <Select
            label="Business Profile"
            value={effectiveDocBusinessId}
            onChange={(e) => setDocBusinessId(e.target.value)}
            options={
              workspace.businesses.length > 0
                ? workspace.businesses.map((b) => ({
                    value: b.id,
                    label: b.name,
                  }))
                : [{ value: "", label: "No business profiles available" }]
            }
          />

          <Input
            label="Document Title"
            placeholder="e.g. Municipal Trade NOC"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            error={titleError}
            required
          />

          <Select
            label="Category"
            value={docCategory}
            onChange={(e) => setDocCategory(e.target.value)}
            options={CATEGORIES.map((c) => ({ value: c, label: c }))}
          />

          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium text-foreground">
              Select File
            </label>
            <input
              type="file"
              accept="image/*,.pdf,.txt,.doc,.docx"
              onChange={handleFileChange}
              className="block w-full rounded-xl border border-dashed border-border-strong bg-slate-50 px-3 py-3 text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-primary-hover cursor-pointer"
            />
            {selectedFile && (
              <p className="text-xs text-accent font-medium">
                Selected: {selectedFile.name} ({formatBytes(selectedFile.size)})
              </p>
            )}
          </div>

          <Textarea
            label="Notes"
            placeholder="Optional reviewer notes..."
            value={docNotes}
            onChange={(e) => setDocNotes(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setUploadOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isUploading}
            >
              Upload Document
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title ?? "Document Preview"}
        description={`${previewDoc?.businessName ?? ""} · ${previewDoc?.category ?? ""}`}
        className="max-w-xl"
        footer={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPreviewDoc(null)}
          >
            Close Preview
          </Button>
        }
      >
        {previewDoc && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-slate-50 p-4 text-xs space-y-1.5">
              <p>
                <span className="font-semibold text-foreground">Status:</span>{" "}
                {STATUS_BADGE_MAP[previewDoc.status].label}
              </p>
              <p>
                <span className="font-semibold text-foreground">File:</span>{" "}
                {previewDoc.fileName || "No file attached yet"}
              </p>
              {previewDoc.notes && (
                <p>
                  <span className="font-semibold text-foreground">Notes:</span>{" "}
                  {previewDoc.notes}
                </p>
              )}
            </div>

            {previewDoc.previewUrl &&
            previewDoc.fileType?.startsWith("image/") ? (
              <div className="overflow-hidden rounded-xl border border-border bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewDoc.previewUrl}
                  alt={previewDoc.title}
                  className="max-h-72 w-full object-contain"
                />
              </div>
            ) : previewDoc.previewUrl &&
              previewDoc.fileType === "application/pdf" ? (
              <iframe
                src={previewDoc.previewUrl}
                title={previewDoc.title}
                className="h-72 w-full rounded-xl border border-border"
              />
            ) : (
              <div className="rounded-xl border border-dashed border-border-strong bg-slate-50/70 px-6 py-10 text-center text-xs text-muted-foreground">
                <p className="font-medium text-foreground">
                  No file preview available
                </p>
                <p className="mt-1">
                  Attach a file once document storage is connected to preview it
                  here.
                </p>
              </div>
            )}
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const title = deleteTarget.title;
          const res = await deleteDocument(deleteTarget.id);
          setDeleteTarget(null);
          if (!res.ok) {
            notify({
              variant: "error",
              title: "Unable to delete document",
              description: res.error,
            });
            return;
          }
          notify({
            variant: "info",
            title: "Document removed",
            description: `${title} deleted.`,
          });
        }}
        title="Remove document record?"
        description="This removes the document record from your business checklist."
        confirmLabel="Remove"
        destructive
      />
    </div>
  );
}
