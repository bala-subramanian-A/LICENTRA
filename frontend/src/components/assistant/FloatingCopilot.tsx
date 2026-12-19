"use client";

import * as React from "react";
import Link from "next/link";
import {
  Maximize2,
  MessageSquareText,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

export function FloatingCopilot() {
  const {
    workspace,
    isBackendConfigured,
    sendAssistantPrompt,
    clearAssistantChat,
  } = useWorkspace();
  const { notify } = useToast();

  const [open, setOpen] = React.useState(false);
  const [selectedBusinessId, setSelectedBusinessId] = React.useState("");
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const endRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  const effectiveBusinessId =
    selectedBusinessId &&
    workspace.businesses.some((b) => b.id === selectedBusinessId)
      ? selectedBusinessId
      : workspace.businesses[0]?.id ?? "";

  React.useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ behavior: "smooth" });
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, workspace.assistantMessages.length]);

  async function handleSend() {
    const prompt = input.trim();
    if (!prompt) return;

    setSending(true);
    const result = await sendAssistantPrompt(
      prompt,
      effectiveBusinessId || undefined
    );
    setSending(false);

    if (!result.ok) {
      notify({
        variant: "info",
        title: "Assistant backend unavailable",
        description:
          result.error ?? "Connect the LICENTRA backend API to enable live responses.",
      });
      return;
    }

    setInput("");
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 sm:bottom-6 sm:right-6">
      {open && (
        <section
          aria-label="LICENTRA AI Copilot"
          className="licentra-dropdown-glass animate-pop-in mb-3 flex w-[calc(100vw-2rem)] sm:w-[400px] max-h-[76vh] flex-col overflow-hidden rounded-2xl border"
        >
          {/* Midnight Frosted Header */}
          <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-midnight-atmosphere px-4 py-3.5 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-teal-400/35 bg-[#08BFA5]/15 text-[#2dd4bf]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-white truncate">
                  LICENTRA Copilot
                </h2>
                <p className="text-[11px] text-slate-300 truncate">
                  Regulatory preparation assistant
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={clearAssistantChat}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <Link
                href="/assistant"
                onClick={() => setOpen(false)}
                title="Open full Assistant page"
                aria-label="Open full Assistant page"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Copilot"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Business Context Strip */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/55 px-3.5 py-2">
            <label
              htmlFor="copilot-business-select"
              className="text-[11px] font-medium text-muted shrink-0"
            >
              Context:
            </label>
            <select
              id="copilot-business-select"
              value={effectiveBusinessId}
              onChange={(e) => setSelectedBusinessId(e.target.value)}
              className="h-7 flex-1 truncate rounded-lg border border-border bg-white/90 px-2 text-xs font-medium text-foreground focus:border-teal-600 focus:outline-none"
            >
              <option value="">General Workspace</option>
              {workspace.businesses.map((biz) => (
                <option key={biz.id} value={biz.id}>
                  {biz.name}
                </option>
              ))}
            </select>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3.5 min-h-[220px]">
            {workspace.assistantMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-white/60 px-4 py-8 text-center">
                <Sparkles className="h-5 w-5 text-[#078674] mb-2" />
                <p className="text-xs font-semibold text-foreground">
                  {isBackendConfigured
                    ? "Ask a regulatory preparation question"
                    : "AI Assistant awaiting backend connection"}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                  {isBackendConfigured
                    ? "Responses are grounded in your selected business profile and assessment context."
                    : "Once NEXT_PUBLIC_API_BASE_URL is configured and backend AI endpoints are live, guidance answers will appear here."}
                </p>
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
                    <div
                      className={cn(
                        "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line",
                        isUser
                          ? "bg-[#0B1220] text-white shadow-xs"
                          : "border border-slate-200/80 bg-white/90 text-foreground shadow-2xs"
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

          {/* Composer */}
          <div className="border-t border-slate-200/80 bg-white/70 p-3 space-y-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  isBackendConfigured
                    ? "Ask about FSSAI preparation..."
                    : "Backend API required to send messages"
                }
                className="h-9 flex-1 rounded-xl border border-border bg-white/90 px-3 text-xs text-foreground placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-3 focus:ring-teal-500/15"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="h-9 px-3"
                disabled={!input.trim() || sending}
                isLoading={sending}
                aria-label="Send message"
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </form>

            <p className="flex items-center gap-1.5 text-[10px] text-muted">
              <ShieldCheck className="h-3 w-3 shrink-0 text-[#078674]" />
              <span>
                Guidance only — official licensing eligibility is determined by
                FSSAI.
              </span>
            </p>
          </div>
        </section>
      )}

      {/* Floating Launcher Pill */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label={open ? "Close LICENTRA AI Copilot" : "Open LICENTRA AI Copilot"}
          className="licentra-btn-motion group inline-flex items-center gap-2.5 rounded-full border border-teal-400/40 bg-[#0B1220] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_14px_34px_-8px_rgba(11,18,32,0.55),0_0_20px_rgba(8,191,165,0.22)] hover:border-teal-300/65 hover:bg-[#14243A] cursor-pointer"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#08BFA5] text-[#0B1220] transition-transform duration-200 group-hover:scale-105">
            {open ? (
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
          <span className="hidden sm:inline">
            {open ? "Close Copilot" : "LICENTRA Copilot"}
          </span>
        </button>
      </div>
    </div>
  );
}
