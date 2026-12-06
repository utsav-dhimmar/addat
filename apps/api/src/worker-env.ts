import type { ownerCalendar } from "@repo/domain/habit-tracking";
import type { AuthSession } from "@repo/schemas/auth-session";

export type WorkerEnv = {
  Bindings: {
    FIREBASE_PROJECT_ID?: string;
    ALLOWED_FIREBASE_UID?: string;
    APP_ENV?: string;
    API_DOCS_ENABLED?: string;
    FIRESTORE_SERVICE_ACCOUNT_EMAIL?: string;
    FIRESTORE_PRIVATE_KEY?: string;
    OWNER_TIME_ZONE?: string;
  };
  Variables: { authUser: AuthSession; habitCalendar: ReturnType<typeof ownerCalendar> };
};
