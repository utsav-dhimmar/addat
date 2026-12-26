/**
 * Types for the SPA's single browser-fetch transport.
 *
 * Every request targets a same-origin `/api/` path. Public calls carry no
 * credentials, verification obtains a fresh Firebase token, and verified calls
 * also carry the lifetime of one observation plus a way to report lost access.
 */

/** A same-origin API path. The transport rejects anything else before fetching. */
export type ApiPath = `/api/${string}`;

/** Fetch verbs used by the SPA. */
export type RequestMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Turns an untrusted JSON body into a validated success value. */
export type ResponseParser<T> = (body: unknown) => T;

/** Options common to every request. */
export interface RequestBase {
  method?: RequestMethod;
  body?: object;
  signal?: AbortSignal;
}

/** A JSON response validated by `parse` before it reaches a feature. */
export interface JsonRequest<T> extends RequestBase {
  parse: ResponseParser<T>;
}

/** An intentionally empty response, such as a successful `204` deletion. */
export interface EmptyRequest extends RequestBase {
  empty: true;
}

/** Supplies a fresh token for one Firebase identity. */
export interface TokenSupplier {
  getIdToken(): Promise<string>;
}

/** Credentials and lifetime of one verified owner session. */
export interface RequestAccess extends TokenSupplier {
  signal: AbortSignal;
  /** Called once for a 401 or 403 belonging to this observation. */
  onAccessFailure?(status: 401 | 403): void;
}

/** A 401 or 403 from the current session. Features map sign-in versus denial. */
export class RequestAccessError extends Error {
  constructor(readonly status: 401 | 403) {
    super("Access denied");
  }
}

/** A non-success response. The status is preserved for feature-specific mapping. */
export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** The request field the API names as the cause, such as `tagIds` for an unavailable tag. */
    readonly field?: string,
  ) {
    super(message);
  }
}
