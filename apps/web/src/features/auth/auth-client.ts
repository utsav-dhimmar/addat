import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import type { AuthUser } from "@/features/auth/auth.types";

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

/** Subscribes to Firebase identity changes. Missing configuration is reported as an error. */
export function observeAuth(onUser: (user: AuthUser | null) => void, onError: () => void) {
  try {
    return onAuthStateChanged(firebaseAuth(), (user) => onUser(user), onError);
  } catch {
    queueMicrotask(onError);
    return () => undefined;
  }
}

/** Starts the allowlisted Google sign-in popup. */
export async function signInWithGoogle(): Promise<AuthUser> {
  return (await signInWithPopup(firebaseAuth(), new GoogleAuthProvider())).user;
}

/** Ends the current Firebase session. */
export async function signOutOfGoogle() {
  await signOut(firebaseAuth());
}
