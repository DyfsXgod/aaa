export interface ApiEnvelope<T> {
  data: T;
}

const DEFAULT_API_URL = "http://localhost:4000";

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

export function getApiBaseUrl(): string {
  const envUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  return trimTrailingSlash(envUrl && envUrl.length > 0 ? envUrl : DEFAULT_API_URL);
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
    throw new ApiClientError("Empty response body", response.status);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiClientError("Invalid JSON response", response.status);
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
    const message = error instanceof Error ? error.message : "Network request failed";
    throw new ApiClientError(message);
  }

  const payload = await parseJson<ApiEnvelope<T> | { error?: { message?: string } }>(response);

  if (!response.ok) {
    const message =
      typeof payload === "object" && payload && "error" in payload
        ? payload.error?.message ?? `Request failed (${response.status})`
        : `Request failed (${response.status})`;
    throw new ApiClientError(message, response.status);
  }

  if (!payload || typeof payload !== "object" || !("data" in payload)) {
    throw new ApiClientError("Unexpected API response shape", response.status);
  }

  return (payload as ApiEnvelope<T>).data;
}
