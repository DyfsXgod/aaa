import i18n from '../i18n'
import { resolveApiBaseUrl } from './baseUrl'

export interface ApiEnvelope<T> {
  data: T;
}

export function getApiBaseUrl(): string {
  return resolveApiBaseUrl({
    VITE_API_URL: import.meta.env.VITE_API_URL as string | undefined,
    DEV: import.meta.env.DEV,
    DEV_API_URL: import.meta.env.DEV ? 'http://localhost:4000' : undefined,
  })
}

export class ApiClientError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
  }
}

async function parseJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  if (!text) {
    throw new ApiClientError(i18n.t('errors.emptyResponse'), response.status);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiClientError(i18n.t('errors.invalidResponse'), response.status);
  }
}

export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      method: "GET",
      headers: {
        Accept: "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiClientError(i18n.t('errors.network'));
  }

  const payload = await parseJson<ApiEnvelope<T> | { error?: { message?: string } }>(response);

  if (!response.ok) {
    const message =
      typeof payload === "object" && payload && "error" in payload
        ? payload.error?.message ?? i18n.t('errors.requestFailed', { status: response.status })
        : i18n.t('errors.requestFailed', { status: response.status });
    throw new ApiClientError(message, response.status);
  }

  if (!payload || typeof payload !== "object" || !("data" in payload)) {
    throw new ApiClientError(i18n.t('errors.unexpectedResponse'), response.status);
  }

  return (payload as ApiEnvelope<T>).data;
}
