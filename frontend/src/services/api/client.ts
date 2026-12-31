import type { APIErrorDetail, ErrorResponse } from "@/types/contracts";

const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";
const DEFAULT_TIMEOUT_MS = 35000;

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === "string") {
    const trimmed = configured.trim();
    if (trimmed === "same-origin") {
      return "";
    }
    if (trimmed.length > 0) {
      return trimmed.replace(/\/+$/, "");
    }
  }
  return DEFAULT_API_BASE_URL;
}

export function getApiTimeoutMs(): number {
  const raw = Number(import.meta.env.VITE_API_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TIMEOUT_MS;
}

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly requestId?: string;
  public readonly retryable: boolean;

  constructor(params: {
    code: string;
    message: string;
    status: number;
    requestId?: string;
    retryable?: boolean;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.code = params.code;
    this.status = params.status;
    this.requestId = params.requestId;
    this.retryable = params.retryable ?? false;
  }
}

export interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

function isErrorResponse(value: unknown): value is ErrorResponse {
  if (typeof value !== "object" || value === null || !("error" in value)) {
    return false;
  }
  const err = (value as { error: unknown }).error;
  return (
    typeof err === "object" &&
    err !== null &&
    typeof (err as APIErrorDetail).code === "string" &&
    typeof (err as APIErrorDetail).message === "string"
  );
}

async function apiRequest<T>(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  options: RequestOptions = {},
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const timeoutMs = options.timeoutMs ?? getApiTimeoutMs();

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  const forwardAbort = () => controller.abort();
  options.signal?.addEventListener("abort", forwardAbort, { once: true });

  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    if (!response.ok) {
      let parsedBody: unknown = null;
      try {
        parsedBody = await response.json();
      } catch {
        parsedBody = null;
      }

      if (isErrorResponse(parsedBody)) {
        throw new ApiClientError({
          code: parsedBody.error.code,
          message: parsedBody.error.message,
          status: response.status,
          requestId: parsedBody.error.request_id,
          retryable: parsedBody.error.retryable,
        });
      }

      throw new ApiClientError({
        code: `HTTP_${response.status}`,
        message: `Backend returned HTTP ${response.status}.`,
        status: response.status,
        retryable: response.status >= 500 || response.status === 429,
      });
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiClientError({
        code: "REQUEST_ABORTED_OR_TIMEOUT",
        message: "The request was cancelled or timed out while contacting the backend.",
        status: 0,
        retryable: true,
      });
    }
    throw new ApiClientError({
      code: "NETWORK_ERROR",
      message: "Unable to reach the BriefReady backend service.",
      status: 0,
      retryable: true,
    });
  } finally {
    globalThis.clearTimeout(timeoutId);
    options.signal?.removeEventListener("abort", forwardAbort);
  }
}

export async function apiGet<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return apiRequest<T>("GET", path, undefined, options);
}

export async function apiPost<TReq, TRes>(
  path: string,
  body: TReq,
  options: RequestOptions = {},
): Promise<TRes> {
  return apiRequest<TRes>("POST", path, body, options);
}
