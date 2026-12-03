import type { AuthSession } from "@repo/schemas/auth-session";

export type WorkerEnv = {
  Bindings: {
    FIREBASE_PROJECT_ID?: string;
    ALLOWED_FIREBASE_UID?: string;
    APP_ENV?: string;
    API_DOCS_ENABLED?: string;
  };
  Variables: { authUser: AuthSession };
};
