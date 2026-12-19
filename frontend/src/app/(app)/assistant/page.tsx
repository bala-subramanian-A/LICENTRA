"use client";

import * as React from "react";
import {
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { EmptyState } from "@/components/ui/StateViews";
import { COMPLIANCE_DISCLAIMER } from "@/lib/mock/data";
import { cn, formatDate } from "@/lib/utils";

export default function AssistantPage() {
  const { user } = useAuth();
  const {
    workspace,
    isBackendConfigured,
    sendAssistantPrompt,
    clearAssistantChat,
  } = useWorkspace();
  const { notify } = useToast();

  const [selectedBusinessId, setSelectedBusinessId] = React.useState("");
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const endRef = React.useRef<HTMLDivElement | null>(null);

  const effectiveBusinessId =
    selectedBusinessId &&
    workspace.businesses.some((b) => b.id === selectedBusinessId)
      ? selectedBusinessId
      : workspace.businesses[0]?.id ?? "";

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [workspace.assistantMessages.length]);

  async function handleSend() {
    const prompt = input.trim();
    if (!prompt) return;

    setSending(true);
    const res = await sendAssistantPrompt(
      prompt,
      effectiveBusinessId || undefined
    );
    setSending(false);

    if (!res.ok) {
      notify({
        variant: "info",
        title: "Assistant service unavailable",
        description:
          res.error ?? "Connect the LICENTRA backend API to enable live Q&A.",
      });
      return;
    }

    setInput("");
  }

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Context & Controls Bar */}
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-midnight-atmosphere text-teal-300 border border-slate-800">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-semibold text-foreground">
                  LICENTRA AI Assistant
                </h2>
                <Badge variant={isBackendConfigured ? "info" : "neutral"}>
                  {isBackendConfigured ? "Connected" : "Backend Pending"}
                </Badge>
              </div>
              <p className="text-xs text-muted">
                Ask regulatory preparation questions grounded in your business
                profile.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-56">
              <Select
                aria-label="Business context"
                value={effectiveBusinessId}
                onChange={(e) => setSelectedBusinessId(e.target.value)}
                options={[
                  { value: "", label: "General Workspace Context" },
                  ...workspace.businesses.map((b) => ({
                    value: b.id,
                    label: b.name,
                  })),
                ]}
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={clearAssistantChat}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Clear Chat
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Enterprise Conversation Panel */}
      <Card className="flex flex-col overflow-hidden">
        <div className="h-[430px] overflow-y-auto p-5 space-y-4 bg-slate-50/40">
          {workspace.assistantMessages.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <EmptyState
                compact
                icon={<Sparkles className="h-5 w-5" />}
                title={
                  isBackendConfigured
                    ? "Start a regulatory guidance conversation"
                    : "AI Assistant backend not connected yet"
                }
                description={
                  isBackendConfigured
                    ? "Select a business context above and ask a question about FSSAI preparation or document checklists."
                    : "Once NEXT_PUBLIC_API_BASE_URL is configured and backend AI endpoints are ready, answers will stream here."
                }
              />
            </div>
          ) : (
            workspace.assistantMessages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col gap-1",
                    isUser ? "items-end" : "items-start"
                  )}
                >
                  <div className="flex items-center gap-2 text-[11px] text-muted px-1">
                    <span className="font-semibold text-foreground">
                      {isUser
                        ? user?.fullName || "You"
                        : "LICENTRA Assistant"}
                    </span>
                    {msg.businessContext && (
                      <span className="font-mono text-[10px] text-accent">
                        · {msg.businessContext}
                      </span>
                    )}
                    <span>· {formatDate(msg.timestamp)}</span>
                  </div>

                  <div
                    className={cn(
                      "max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line",
                      isUser
                        ? "bg-primary text-white shadow-xs"
                        : "border border-border bg-surface text-foreground shadow-2xs"
                    )}
                  >
                    {msg.content}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Input Composer */}
        <div className="border-t border-border bg-surface p-4 space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2.5"
          >
            <input
              type="text"
              placeholder={
                isBackendConfigured
                  ? "Ask about FSSAI preparation checklists or documentation..."
                  : "Connect backend API (NEXT_PUBLIC_API_BASE_URL) to send questions"
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="h-11 flex-1 rounded-xl border border-border bg-slate-50/60 px-4 text-sm text-foreground placeholder:text-slate-400 focus:border-teal-600 focus:bg-surface focus:outline-none focus:ring-3 focus:ring-teal-500/15"
            />
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={!input.trim() || sending}
              isLoading={sending}
              rightIcon={<Send className="h-4 w-4" />}
            >
              Send
            </Button>
          </form>

          <p className="flex items-center gap-1.5 text-[11px] text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-accent shrink-0" />
            <span>{COMPLIANCE_DISCLAIMER}</span>
          </p>
        </div>
      </Card>
    </div>
  );
}
