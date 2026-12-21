"use client";

import * as React from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  assessmentsApi,
  assistantApi,
  businessesApi,
  documentsApi,
  reportsApi,
  type BusinessInput,
  type BusinessUpdateInput,
} from "@/lib/api/services";
import { ApiRequestError } from "@/lib/api/client";
import { getApiBaseUrl } from "@/lib/env";
import type {
  AssessmentSummary,
  BusinessProfile,
  ComplianceReport,
  DocumentItem,
  DocumentStatus,
  FssaiFormPacket,
  UserProfile,
  WorkspaceSettings,
  WorkspaceState,
} from "@/types";

export type { BusinessInput, BusinessUpdateInput };

export interface ActionFeedback<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

const BACKEND_UNAVAILABLE_ERROR =
  "Backend API is not connected yet. Configure NEXT_PUBLIC_API_BASE_URL in frontend/.env.local once backend endpoints are ready.";

const EMPTY_WORKSPACE: WorkspaceState = {
  businesses: [],
  assessments: [],
  results: {},
  documents: [],
  reports: [],
  notifications: [],
  activities: [],
  assistantMessages: [],
  profile: null,
  settings: {
    emailAlerts: true,
    documentReminders: true,
    compactTables: false,
  },
};

interface WorkspaceContextValue {
  workspace: WorkspaceState;
  isBackendConfigured: boolean;
  isLoadingData: boolean;
  apiError: string | null;
  refreshWorkspace: () => Promise<void>;
  createBusiness: (input: BusinessInput) => Promise<ActionFeedback<BusinessProfile>>;
  updateBusiness: (
    id: string,
    input: BusinessUpdateInput
  ) => Promise<ActionFeedback<BusinessProfile>>;
  deleteBusiness: (id: string) => Promise<ActionFeedback>;
  createAssessment: (
    businessId: string,
    title?: string
  ) => Promise<ActionFeedback<AssessmentSummary>>;
  saveAssessmentAnswers: (
    assessmentId: string,
    answers: Record<string, string | string[]>
  ) => Promise<ActionFeedback>;
  submitAssessment: (
    assessmentId: string,
    answers: Record<string, string | string[]>
  ) => Promise<ActionFeedback>;
  verifyAssessmentPacket: (
    assessmentId: string
  ) => Promise<ActionFeedback<FssaiFormPacket>>;
  uploadDocument: (input: {
    businessId: string;
    title: string;
    category: string;
    documentId?: string;
    notes?: string;
    file: File;
  }) => Promise<ActionFeedback<DocumentItem>>;
  updateDocumentStatus: (
    docId: string,
    status: DocumentStatus
  ) => Promise<ActionFeedback>;
  deleteDocument: (docId: string) => Promise<ActionFeedback>;
  generateReportForAssessment: (
    assessmentId: string
  ) => Promise<ActionFeedback<ComplianceReport>>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  sendAssistantPrompt: (
    prompt: string,
    businessId?: string
  ) => Promise<ActionFeedback>;
  clearAssistantChat: () => void;
  updateProfile: (patch: Partial<UserProfile>) => Promise<ActionFeedback>;
  updateSettings: (patch: Partial<WorkspaceSettings>) => void;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user, session, updateLocalUser } = useAuth();
  const isBackendConfigured = Boolean(getApiBaseUrl());
  const accessToken = session?.access_token ?? null;

  const [state, setState] = React.useState<WorkspaceState>(EMPTY_WORKSPACE);
  const [isLoadingData, setIsLoadingData] = React.useState<boolean>(false);
  const [apiError, setApiError] = React.useState<string | null>(null);

  const refreshWorkspace = React.useCallback(async () => {
    await Promise.resolve();
    if (!isBackendConfigured || !accessToken) {
      setState((prev) => ({
        ...EMPTY_WORKSPACE,
        settings: prev.settings,
        profile: user ?? null,
      }));
      setApiError(null);
      setIsLoadingData(false);
      return;
    }

    setIsLoadingData(true);
    setApiError(null);

    try {
      const [businessesRes, assessmentsRes, documentsRes, reportsRes] =
        await Promise.allSettled([
          businessesApi.list(accessToken),
          assessmentsApi.list(accessToken),
          documentsApi.list(accessToken),
          reportsApi.list(accessToken),
        ]);

      if (businessesRes.status === "rejected") {
        throw businessesRes.reason;
      }

      const unwrapOptionalList = <T,>(
        result: PromiseSettledResult<T[]>,
        fallback: T[]
      ): T[] => {
        if (result.status === "fulfilled") {
          return result.value;
        }
        if (
          result.reason instanceof ApiRequestError &&
          result.reason.status === 404
        ) {
          return fallback;
        }
        return fallback;
      };

      setState((prev) => ({
        ...prev,
        businesses: businessesRes.value,
        assessments: unwrapOptionalList(assessmentsRes, prev.assessments),
        documents: unwrapOptionalList(documentsRes, prev.documents),
        reports: unwrapOptionalList(reportsRes, prev.reports),
        profile: user ?? prev.profile,
      }));
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : "Unable to load workspace data from backend."
      );
    } finally {
      setIsLoadingData(false);
    }
  }, [isBackendConfigured, accessToken, user]);

  React.useEffect(() => {
    if (!isBackendConfigured || !accessToken) return;
    let active = true;
    (async () => {
      await Promise.resolve();
      if (active) {
        await refreshWorkspace();
      }
    })();
    return () => {
      active = false;
    };
  }, [isBackendConfigured, accessToken, refreshWorkspace]);

  const workspace = React.useMemo<WorkspaceState>(
    () => ({
      ...state,
      profile: user ?? state.profile,
    }),
    [state, user]
  );

  const createBusiness = React.useCallback(
    async (input: BusinessInput): Promise<ActionFeedback<BusinessProfile>> => {
      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      try {
        const created = await businessesApi.create(input, accessToken);
        setState((prev) => ({
          ...prev,
          businesses: [created, ...prev.businesses],
        }));
        return { ok: true, data: created };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to save business.",
        };
      }
    },
    [isBackendConfigured, accessToken]
  );

  const updateBusiness = React.useCallback(
    async (
      id: string,
      input: BusinessUpdateInput
    ): Promise<ActionFeedback<BusinessProfile>> => {
      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      try {
        const updated = await businessesApi.update(id, input, accessToken);
        setState((prev) => ({
          ...prev,
          businesses: prev.businesses.map((b) => (b.id === id ? updated : b)),
        }));
        return { ok: true, data: updated };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to update business.",
        };
      }
    },
    [isBackendConfigured, accessToken]
  );

  const deleteBusiness = React.useCallback(
    async (id: string): Promise<ActionFeedback> => {
      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      try {
        await businessesApi.remove(id, accessToken);
        setState((prev) => ({
          ...prev,
          businesses: prev.businesses.filter((b) => b.id !== id),
        }));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to delete business.",
        };
      }
    },
    [isBackendConfigured, accessToken]
  );

  const createAssessment = React.useCallback(
    async (
      businessId: string,
      title?: string
    ): Promise<ActionFeedback<AssessmentSummary>> => {
      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      try {
        const created = await assessmentsApi.create(
          { businessId, title },
          accessToken
        );
        setState((prev) => ({
          ...prev,
          assessments: [created, ...prev.assessments],
        }));
        return { ok: true, data: created };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Failed to start assessment.",
        };
      }
    },
    [isBackendConfigured, accessToken]
  );

  const saveAssessmentAnswers = React.useCallback(
    async (
      assessmentId: string,
      answers: Record<string, string | string[]>
    ): Promise<ActionFeedback> => {
      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      try {
        const updated = await assessmentsApi.saveDraft(
          assessmentId,
          answers,
          accessToken
        );
        setState((prev) => ({
          ...prev,
          assessments: prev.assessments.map((a) =>
            a.id === assessmentId ? updated : a
          ),
        }));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to save draft.",
        };
      }
    },
    [isBackendConfigured, accessToken]
  );

  const submitAssessment = React.useCallback(
    async (
      assessmentId: string,
      answers: Record<string, string | string[]>
    ): Promise<ActionFeedback> => {
      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      try {
        const result = await assessmentsApi.submit(
          assessmentId,
          answers,
          accessToken
        );
        const refreshedDocs = await documentsApi
          .list(accessToken)
          .catch(() => null);
        setState((prev) => ({
          ...prev,
          results: { ...prev.results, [assessmentId]: result },
          assessments: prev.assessments.map((a) =>
            a.id === assessmentId
              ? {
                  ...a,
                  status: "completed",
                  recommendedTierLabel: result.tierTitle,
                  progressPercent: 100,
                }
              : a
          ),
          documents: refreshedDocs ?? prev.documents,
        }));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Failed to submit assessment.",
        };
      }
    },
    [isBackendConfigured, accessToken]
  );

  const verifyAssessmentPacket = React.useCallback(
    async (assessmentId: string): Promise<ActionFeedback<FssaiFormPacket>> => {
      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      try {
        const verifiedPacket = await assessmentsApi.verifyPacket(
          assessmentId,
          accessToken
        );
        setState((prev) => {
          const existingResult = prev.results[assessmentId];
          if (!existingResult) return prev;
          return {
            ...prev,
            results: {
              ...prev.results,
              [assessmentId]: {
                ...existingResult,
                fssaiPacket: verifiedPacket,
              },
            },
          };
        });
        return { ok: true, data: verifiedPacket };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Failed to verify pre-filled FSSAI packet.",
        };
      }
    },
    [isBackendConfigured, accessToken]
  );

  const uploadDocument = React.useCallback(
    async (input: {
      businessId: string;
      title: string;
      category: string;
      documentId?: string;
      notes?: string;
      file: File;
    }): Promise<ActionFeedback<DocumentItem>> => {
      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      try {
        const saved = await documentsApi.upload(input, accessToken);
        setState((prev) => {
          const exists = prev.documents.some((d) => d.id === saved.id);
          return {
            ...prev,
            documents: exists
              ? prev.documents.map((d) => (d.id === saved.id ? saved : d))
              : [saved, ...prev.documents],
          };
        });
        return { ok: true, data: saved };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Failed to upload document.",
        };
      }
    },
    [isBackendConfigured, accessToken]
  );

  const updateDocumentStatus = React.useCallback(
    async (docId: string, status: DocumentStatus): Promise<ActionFeedback> => {
      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      try {
        const updated = await documentsApi.updateStatus(docId, status, accessToken);
        setState((prev) => ({
          ...prev,
          documents: prev.documents.map((d) => (d.id === docId ? updated : d)),
        }));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Failed to update document status.",
        };
      }
    },
    [isBackendConfigured, accessToken]
  );

  const deleteDocument = React.useCallback(
    async (docId: string): Promise<ActionFeedback> => {
      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      try {
        await documentsApi.remove(docId, accessToken);
        setState((prev) => ({
          ...prev,
          documents: prev.documents.filter((d) => d.id !== docId),
        }));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to delete document.",
        };
      }
    },
    [isBackendConfigured, accessToken]
  );

  const generateReportForAssessment = React.useCallback(
    async (
      assessmentId: string
    ): Promise<ActionFeedback<ComplianceReport>> => {
      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      try {
        const report = await reportsApi.generate(assessmentId, accessToken);
        setState((prev) => ({
          ...prev,
          reports: [report, ...prev.reports],
        }));
        return { ok: true, data: report };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Failed to generate report.",
        };
      }
    },
    [isBackendConfigured, accessToken]
  );

  const markNotificationRead = React.useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }));
  }, []);

  const markAllNotificationsRead = React.useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const sendAssistantPrompt = React.useCallback(
    async (prompt: string, businessId?: string): Promise<ActionFeedback> => {
      const trimmed = prompt.trim();
      if (!trimmed) return { ok: false, error: "Message cannot be empty." };

      if (!isBackendConfigured) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }

      const now = new Date().toISOString();
      const biz = state.businesses.find((b) => b.id === businessId);
      const history = state.assistantMessages.slice(-8).map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

      try {
        const reply = await assistantApi.sendMessage(
          { prompt: trimmed, businessId, history },
          accessToken
        );
        setState((prev) => ({
          ...prev,
          assistantMessages: [
            ...prev.assistantMessages,
            {
              id: `msg-${Date.now()}`,
              role: "user",
              content: trimmed,
              businessContext: biz?.name,
              timestamp: now,
            },
            reply,
          ],
        }));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Unable to reach AI Assistant service.",
        };
      }
    },
    [isBackendConfigured, accessToken, state.businesses, state.assistantMessages]
  );

  const clearAssistantChat = React.useCallback(() => {
    setState((prev) => ({ ...prev, assistantMessages: [] }));
  }, []);

  const updateProfile = React.useCallback(
    async (patch: Partial<UserProfile>): Promise<ActionFeedback> => {
      if (!isBackendConfigured && !user) {
        return { ok: false, error: BACKEND_UNAVAILABLE_ERROR };
      }
      updateLocalUser(patch);
      return { ok: true };
    },
    [isBackendConfigured, user, updateLocalUser]
  );

  const updateSettings = React.useCallback((patch: Partial<WorkspaceSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const value = React.useMemo<WorkspaceContextValue>(
    () => ({
      workspace,
      isBackendConfigured,
      isLoadingData,
      apiError,
      refreshWorkspace,
      createBusiness,
      updateBusiness,
      deleteBusiness,
      createAssessment,
      saveAssessmentAnswers,
      submitAssessment,
      verifyAssessmentPacket,
      uploadDocument,
      updateDocumentStatus,
      deleteDocument,
      generateReportForAssessment,
      markNotificationRead,
      markAllNotificationsRead,
      sendAssistantPrompt,
      clearAssistantChat,
      updateProfile,
      updateSettings,
    }),
    [
      workspace,
      isBackendConfigured,
      isLoadingData,
      apiError,
      refreshWorkspace,
      createBusiness,
      updateBusiness,
      deleteBusiness,
      createAssessment,
      saveAssessmentAnswers,
      submitAssessment,
      verifyAssessmentPacket,
      uploadDocument,
      updateDocumentStatus,
      deleteDocument,
      generateReportForAssessment,
      markNotificationRead,
      markAllNotificationsRead,
      sendAssistantPrompt,
      clearAssistantChat,
      updateProfile,
      updateSettings,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return ctx;
}
