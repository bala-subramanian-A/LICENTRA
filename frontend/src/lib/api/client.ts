import { getApiBaseUrl } from "@/lib/env";
import type { ApiErrorPayload } from "@/types";

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(payload: ApiErrorPayload) {
    super(payload.message);
    this.name = "ApiRequestError";
    this.status = payload.status;
    this.code = payload.code;
    this.details = payload.details;
  }
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  accessToken?: string | null;
}

/**
 * Reusable HTTP client for the LICENTRA backend API.
 * Configured solely via NEXT_PUBLIC_API_BASE_URL.
 */
export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiRequestError({
      status: 503,
      code: "API_NOT_CONFIGURED",
      message:
        "Backend API base URL is not configured. Set NEXT_PUBLIC_API_BASE_URL in frontend/.env.local.",
    });
  }

  const { body, accessToken, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (body !== undefined && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(`${baseUrl}${normalizedPath}`, {
    ...rest,
    headers,
    body:
      body !== undefined
        ? isFormData
          ? body
          : JSON.stringify(body)
        : undefined,
  });

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    let detailMessage: string | undefined;
    if (payload && typeof payload === "object") {
      if ("message" in payload && typeof payload.message === "string") {
        detailMessage = payload.message;
      } else if ("detail" in payload) {
        if (typeof payload.detail === "string") {
          detailMessage = payload.detail;
        } else if (Array.isArray(payload.detail)) {
          const msgs = payload.detail
            .map((item: unknown) =>
              item &&
              typeof item === "object" &&
              "msg" in item &&
              typeof (item as { msg?: unknown }).msg === "string"
                ? (item as { msg: string }).msg
                : null
            )
            .filter((msg: string | null): msg is string => Boolean(msg));
          if (msgs.length > 0) {
            detailMessage = msgs.join("; ");
          }
        }
      }
    }

    const message = detailMessage || `Request failed with status ${response.status}`;

    throw new ApiRequestError({
      status: response.status,
      code:
        payload &&
        typeof payload === "object" &&
        "code" in payload &&
        typeof payload.code === "string"
          ? payload.code
          : undefined,
      message,
      details: payload,
    });
  }

  return payload as T;
}

export async function apiDownloadBlob(
  path: string,
  accessToken?: string | null
): Promise<{ blob: Blob; filename: string }> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiRequestError({
      status: 503,
      code: "API_NOT_CONFIGURED",
      message:
        "Backend API base URL is not configured. Set NEXT_PUBLIC_API_BASE_URL in frontend/.env.local.",
    });
  }

  const headers = new Headers();
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(`${baseUrl}${normalizedPath}`, {
    method: "GET",
    headers,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const detail =
      payload &&
      typeof payload === "object" &&
      "detail" in payload &&
      typeof payload.detail === "string"
        ? payload.detail
        : `Download failed with status ${response.status}`;
    throw new ApiRequestError({ status: response.status, message: detail });
  }

  const disposition = response.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || "document.pdf";
  const blob = await response.blob();
  return { blob, filename };
}

