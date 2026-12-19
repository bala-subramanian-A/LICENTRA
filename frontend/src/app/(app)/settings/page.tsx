"use client";

import * as React from "react";
import { Settings as SettingsIcon } from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";

export default function SettingsPage() {
  const { workspace, updateSettings } = useWorkspace();
  const { notify } = useToast();

  const toggles = [
    {
      key: "emailAlerts" as const,
      title: "Compliance Status Alerts",
      description: "Receive workspace notifications for assessment updates.",
    },
    {
      key: "documentReminders" as const,
      title: "Document Checklist Reminders",
      description: "Highlight pending or needs-attention premises records.",
    },
    {
      key: "compactTables" as const,
      title: "Compact Workspace Density",
      description: "Prefer tighter vertical spacing in list views.",
    },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-fade-up">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-muted text-foreground">
              <SettingsIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <CardTitle>Workspace Preferences</CardTitle>
              <CardDescription>
                Configure notification alerts and interface density.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="divide-y divide-border">
          {toggles.map((item) => {
            const enabled = workspace.settings[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {item.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => {
                    updateSettings({ [item.key]: !enabled });
                    notify({
                      variant: "info",
                      title: "Preference updated",
                      description: `${item.title} ${!enabled ? "enabled" : "disabled"}.`,
                    });
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    enabled ? "bg-teal-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      enabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
