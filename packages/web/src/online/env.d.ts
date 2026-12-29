interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** Eingerichtete Logins, z. B. `google,apple,email`. */
  readonly VITE_LOGINS?: string;
  /** Öffentliche Adresse der Web-App. Nur für die Store-App nötig. */
  readonly VITE_APP_URL?: string;
  /** Adresse des Test-Servers aus packages/server/scripts/dev.ts. Nur beim Entwickeln. */
  readonly VITE_DEV_ONLINE?: string;
}
