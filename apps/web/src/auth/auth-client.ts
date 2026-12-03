import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { authSessionSchema } from "@repo/schemas/auth-session";
import type { AuthSession } from "@repo/schemas/auth-session";

function firebaseAuth() {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;

  if (!apiKey || !authDomain || !projectId || !appId) {
    throw new Error("Firebase client configuration is missing");
  }
  const app = getApps().length ? getApp() : initializeApp({ apiKey, authDomain, projectId, appId });
  return getAuth(app);
}

export type AuthUser = { uid: string; getIdToken: () => Promise<string> };

export function observeAuth(onUser: (user: AuthUser | null) => void, onError: () => void) {
  try {
    return onAuthStateChanged(firebaseAuth(), (user) => onUser(user), onError);
  } catch {
    queueMicrotask(onError);
    return () => undefined;
  }
}

export async function signInWithGoogle() {
  await signInWithPopup(firebaseAuth(), new GoogleAuthProvider());
}

export async function signOutOfGoogle() {
  await signOut(firebaseAuth());
}

export async function verifySession(user: AuthUser, signal?: AbortSignal): Promise<AuthSession> {
  const token = await user.getIdToken();
  signal?.throwIfAborted();
  const response = await fetch("/api/auth/session", {
    headers: { Authorization: `Bearer ${token}` },
    ...(signal ? { signal } : {}),
  });
  if (response.status === 401 || response.status === 403) {
    throw new AuthAccessError(response.status);
  }
  if (!response.ok) throw new Error("Session service unavailable");
  const body: unknown = await response.json();
  return authSessionSchema.parse(body);
}

export class AuthAccessError extends Error {
  constructor(readonly status: 401 | 403) {
    super("Access denied");
  }
}
