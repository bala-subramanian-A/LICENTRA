"use client";

import * as React from "react";
import { BookOpen, CheckCircle2, Search } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StateViews";
import { guidanceApi } from "@/lib/api/services";
import type { GuidanceArticle } from "@/types";

const CATEGORIES = [
  "All",
  "Licensing Tiers",
  "Premises & Hygiene",
  "Documentation",
  "Renewals & Filings",
] as const;

export default function GuidancePage() {
  const { session } = useAuth();
  const { isBackendConfigured } = useWorkspace();

  const [articles, setArticles] = React.useState<GuidanceArticle[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [category, setCategory] =
    React.useState<(typeof CATEGORIES)[number]>("All");

  React.useEffect(() => {
    if (!isBackendConfigured) return;

    let active = true;
    (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      setError(null);
      try {
        const data = await guidanceApi.list(session?.access_token);
        if (active) setArticles(data);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load regulatory guidance."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [isBackendConfigured, session?.access_token]);

  const filtered = articles.filter((article) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      article.title.toLowerCase().includes(q) ||
      article.summary.toLowerCase().includes(q) ||
      article.keyPoints.some((p) => p.toLowerCase().includes(q));
    const matchesCat = category === "All" || article.category === category;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
            Regulatory Guidance Library
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Structured FSSAI preparation guides, premises expectations, and
            documentation references.
          </p>
        </div>
      </div>

      <Card>
        <CardContent className="p-4 space-y-4">
          <Input
            placeholder="Search regulatory preparation guides..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftAdornment={<Search className="h-4 w-4" />}
          />

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  category === cat
                    ? "bg-primary text-white"
                    : "bg-surface-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? (
        <ErrorState title="Unable to load guidance" description={error} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title={
            !isBackendConfigured
              ? "Regulatory guidance awaiting backend integration"
              : "No guidance articles available"
          }
          description={
            !isBackendConfigured
              ? "Verified regulatory reference content will populate here once connected to the LICENTRA backend API."
              : "Try another search keyword or select All categories."
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {filtered.map((article) => (
            <Card key={article.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="info">{article.category}</Badge>
                  <span className="font-mono text-[10px] text-muted">
                    {article.updatedLabel}
                  </span>
                </div>
                <CardTitle className="pt-2 text-base">{article.title}</CardTitle>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {article.summary}
                </p>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-foreground">
                    Key Points
                  </p>
                  <ul className="space-y-1.5">
                    {article.keyPoints.map((pt) => (
                      <li
                        key={pt}
                        className="flex items-start gap-2 text-xs text-muted-foreground leading-relaxed"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-border bg-slate-50/70 p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold text-foreground">
                    Preparation Checklist
                  </p>
                  {article.checklist.map((item) => (
                    <p
                      key={item}
                      className="flex items-start gap-2 text-xs text-foreground"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>{item}</span>
                    </p>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
