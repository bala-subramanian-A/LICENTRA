"use client";

import * as React from "react";
import Link from "next/link";
import {
  Building2,
  ClipboardCheck,
  Edit3,
  MapPin,
  Mic,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card, CardContent } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StateViews";
import { ENTITY_TYPE_LABELS, FOOD_CATEGORY_LABELS } from "@/lib/constants/business";
import { formatDate } from "@/lib/utils";
import type { BusinessProfile } from "@/types";

export default function BusinessesPage() {
  const { workspace, isLoadingData, deleteBusiness } = useWorkspace();
  const { notify } = useToast();

  const [search, setSearch] = React.useState("");
  const [entityFilter, setEntityFilter] = React.useState("all");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [deleteTarget, setDeleteTarget] =
    React.useState<BusinessProfile | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const filtered = workspace.businesses.filter((biz) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      biz.name.toLowerCase().includes(q) ||
      biz.city.toLowerCase().includes(q) ||
      biz.state.toLowerCase().includes(q) ||
      (biz.legalName ?? "").toLowerCase().includes(q) ||
      (biz.foodCategorySummary ?? "").toLowerCase().includes(q);

    const matchesEntity =
      entityFilter === "all" || biz.entityType === entityFilter;
    const matchesCategory =
      categoryFilter === "all" || biz.foodCategory === categoryFilter;

    return matchesSearch && matchesEntity && matchesCategory;
  });

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const targetName = deleteTarget.name;
    setIsDeleting(true);
    const result = await deleteBusiness(deleteTarget.id);
    setIsDeleting(false);
    setDeleteTarget(null);

    if (!result.ok) {
      notify({
        variant: "error",
        title: "Unable to delete business",
        description: result.error,
      });
      return;
    }

    notify({
      variant: "info",
      title: "Business removed",
      description: `${targetName} was deleted.`,
    });
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
              Registered Food Businesses
            </h2>
            <Badge variant="neutral">{workspace.businesses.length}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage legal entities, premises addresses, and food categories tied
            to your FSSAI assessments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/businesses/new?mode=voice"
            className={buttonStyles({ variant: "outline", size: "md" })}
          >
            <Mic className="h-4 w-4 text-teal-600" aria-hidden="true" />
            <span>Add with Voice</span>
          </Link>
          <Link
            href="/businesses/new"
            className={buttonStyles({ variant: "primary", size: "md" })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Business</span>
          </Link>
        </div>
      </div>

      {/* Filters Bar */}
      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="md:col-span-6">
              <Input
                placeholder="Search by business name, city, state, or activity..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftAdornment={<Search className="h-4 w-4" />}
              />
            </div>
            <div className="md:col-span-3">
              <Select
                aria-label="Filter by entity type"
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                options={[
                  { value: "all", label: "All Entity Types" },
                  ...Object.entries(ENTITY_TYPE_LABELS).map(([value, label]) => ({
                    value,
                    label,
                  })),
                ]}
              />
            </div>
            <div className="md:col-span-3">
              <Select
                aria-label="Filter by food category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                options={[
                  { value: "all", label: "All Food Categories" },
                  ...Object.entries(FOOD_CATEGORY_LABELS).map(
                    ([value, label]) => ({
                      value,
                      label,
                    })
                  ),
                ]}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Directory */}
      {isLoadingData ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title={
            workspace.businesses.length === 0
              ? "No businesses added yet"
              : "No matching businesses found"
          }
          description={
            workspace.businesses.length === 0
              ? "Add your first food business entity profile to begin preparing FSSAI assessments."
              : "Try clearing or adjusting your search and category filters."
          }
          action={
            workspace.businesses.length === 0 ? (
              <Link
                href="/businesses/new"
                className={buttonStyles({ variant: "primary", size: "sm" })}
              >
                Add Business
              </Link>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setEntityFilter("all");
                  setCategoryFilter("all");
                }}
              >
                Clear Filters
              </Button>
            )
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((biz) => {
            const linkedAssessments = workspace.assessments.filter(
              (a) => a.businessId === biz.id
            ).length;

            return (
              <Card key={biz.id} className="flex flex-col justify-between">
                <CardContent className="p-6 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <h3 className="font-display text-base font-semibold text-foreground truncate">
                        {biz.name}
                      </h3>
                      <p className="text-xs text-muted truncate">
                        {biz.legalName || biz.name}
                      </p>
                    </div>
                    <Badge variant="neutral">
                      {ENTITY_TYPE_LABELS[biz.entityType].split(" ")[0]}
                    </Badge>
                  </div>

                  <div className="space-y-2 text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">
                      {FOOD_CATEGORY_LABELS[biz.foodCategory]}
                    </p>
                    <p className="line-clamp-2 leading-relaxed">
                      {biz.foodCategorySummary}
                    </p>
                  </div>

                  <div className="space-y-1.5 border-t border-border pt-3 text-xs text-muted">
                    <p className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>
                        {biz.addressLine1}, {biz.city}, {biz.state} –{" "}
                        {biz.pincode}
                      </span>
                    </p>
                    <div className="flex items-center justify-between pt-1 font-mono text-[11px]">
                      <span>{linkedAssessments} assessment(s)</span>
                      <span>Updated {formatDate(biz.updatedAt)}</span>
                    </div>
                  </div>
                </CardContent>

                <div className="flex items-center justify-between gap-2 border-t border-border bg-slate-50/70 px-5 py-3 rounded-b-xl">
                  <div className="flex items-center gap-1.5">
                    <Link
                      href={`/businesses/${biz.id}/edit`}
                      className={buttonStyles({ variant: "outline", size: "sm" })}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-danger hover:bg-danger-soft hover:text-danger px-2.5"
                      onClick={() => setDeleteTarget(biz)}
                      aria-label={`Delete ${biz.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>

                  <Link
                    href={`/assessments/new?businessId=${biz.id}`}
                    className={buttonStyles({ variant: "primary", size: "sm" })}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Assess</span>
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={`Delete ${deleteTarget?.name ?? "business"}?`}
        description="This permanently removes the business profile and associated records from the backend."
        confirmLabel="Delete Business"
        isLoading={isDeleting}
        destructive
      />
    </div>
  );
}
