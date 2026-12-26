import {
  RequestAccessError,
  RequestError,
  type ApiPath,
  type EmptyRequest,
  type JsonRequest,
  type RequestAccess,
  type RequestBase,
  type TokenSupplier,
} from "@/shared/http/request.types";

/**
 * The only browser `fetch` entry point in the SPA.
 *
 * The transport owns URL restrictions, credentials, cancellation and status
 * mapping. Features own endpoints, parsers and what a failure means for their
 * view. No token or response body is ever logged or cached here.
 */

/**
 * Marks a constructed URL as an API path. The runtime guard below validates the
 * final string, so the assertion only bridges template-literal inference.
 */
export function apiPath(path: string): ApiPath {
  return path as ApiPath;
}

/** Rejects absolute, protocol-relative and escaping paths before any request starts. */
function assertSameOriginApi(path: string): void {
  const url = new URL(path, "https://request.invalid");
  if (
    url.origin !== "https://request.invalid" ||
    !path.startsWith("/api/") ||
    !url.pathname.startsWith("/api/") ||
    path.startsWith("//") ||
    path.includes("\\")
  ) {
    throw new Error("Requests are limited to same-origin /api/ paths");
  }
}

/** A failure message with the optional field the API says is at fault. */
type Failure = { message: string; field?: string };

/** Reads a safe, status-aware message, and the field it names, without trusting the rest of the body. */
async function readFailure(response: Response, fallback: string): Promise<Failure> {
  const body: unknown = await response.json().catch(() => undefined);
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    typeof body.error === "string" &&
    body.error
  ) {
    return {
      message: body.error,
      ...("field" in body && typeof body.field === "string" && body.field
        ? { field: body.field }
        : {}),
    };
  }
  return { message: fallback };
}

async function send(
  path: ApiPath,
  options: RequestBase & { parse?: (body: unknown) => unknown; empty?: true },
  credentials?: RequestAccess | TokenSupplier,
): Promise<unknown> {
  assertSameOriginApi(path);
  const lifetime = credentials && "signal" in credentials ? credentials.signal : undefined;
  const signal =
    lifetime && options.signal
      ? AbortSignal.any([lifetime, options.signal])
      : (lifetime ?? options.signal);
  signal?.throwIfAborted();

  const token = credentials ? await credentials.getIdToken() : undefined;
  signal?.throwIfAborted();

  const response = await fetch(path, {
    method: options.method ?? "GET",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    ...(signal ? { signal } : {}),
  });
  signal?.throwIfAborted();

  if (response.status === 401 || response.status === 403) {
    if (credentials && "onAccessFailure" in credentials) {
      credentials.onAccessFailure?.(response.status);
    }
    throw new RequestAccessError(response.status);
  }
  if (!response.ok) {
    const failure = await readFailure(
      response,
      options.method ? "Could not save the change. Try again." : "Could not load data.",
    );
    signal?.throwIfAborted();
    throw new RequestError(response.status, failure.message, failure.field);
  }
  if (options.empty && response.status === 204) return undefined;
  if (options.empty || response.status === 204) throw new Error("Unexpected API response");
  const body: unknown = await response.json();
  signal?.throwIfAborted();
  const parsed = options.parse ? options.parse(body) : body;
  signal?.throwIfAborted();
  return parsed;
}

/** Requests a public endpoint without credentials or a token. */
export function requestPublic<T>(path: ApiPath, options: JsonRequest<T>): Promise<T>;
export function requestPublic(path: ApiPath, options: EmptyRequest): Promise<void>;
export function requestPublic(
  path: ApiPath,
  options: JsonRequest<unknown> | EmptyRequest,
): Promise<unknown> {
  return send(path, options);
}

/** Requests with a fresh Firebase token, used to verify a session. */
export function requestWithToken<T>(
  user: TokenSupplier,
  path: ApiPath,
  options: JsonRequest<T>,
): Promise<T>;
export function requestWithToken(
  user: TokenSupplier,
  path: ApiPath,
  options: EmptyRequest,
): Promise<void>;
export function requestWithToken(
  user: TokenSupplier,
  path: ApiPath,
  options: JsonRequest<unknown> | EmptyRequest,
): Promise<unknown> {
  return send(path, options, user);
}

/**
 * Requests with verified access. The lifetime signal cancels pending work when
 * the observation ends, and a scoped callback reports a lost 401 or 403.
 */
export function requestWithAccess<T>(
  access: RequestAccess,
  path: ApiPath,
  options: JsonRequest<T>,
): Promise<T>;
export function requestWithAccess(
  access: RequestAccess,
  path: ApiPath,
  options: EmptyRequest,
): Promise<void>;
export function requestWithAccess(
  access: RequestAccess,
  path: ApiPath,
  options: JsonRequest<unknown> | EmptyRequest,
): Promise<unknown> {
  return send(path, options, access);
}
