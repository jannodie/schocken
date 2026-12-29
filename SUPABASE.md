# Online-Modus einrichten

Ohne diese Schritte läuft die App wie bisher, nur ohne den Knopf „Online“. Befehle im Projektordner ausführen.

## 1. Projekt anlegen

1. Auf <https://supabase.com/dashboard> ein Konto und ein Projekt anlegen, Region am besten Frankfurt. Das Datenbank-Passwort gut aufheben.
2. `npx supabase login`
3. `npx supabase link --project-ref DEIN-PROJEKT` (die Kennung steht in der Adresse des Dashboards)
4. `npm run deploy:server` legt Tabellen und Rechte an und lädt den Spielserver hoch.

Das Projekt braucht asymmetrische JWT Signing Keys, sonst lehnt der Spielserver Anmeldungen mit `INVALID_JWT` ab. Nachsehen unter Project Settings, JWT Keys.

## 2. App verbinden

`packages/web/.env.example` nach `packages/web/.env.local` kopieren. Projektadresse und Publishable Key stehen im Dashboard unter Settings, API Keys. Der Secret Key gehört **nicht** in diese Datei.

Unter Authentication, URL Configuration die Adresse der App eintragen, beim Entwickeln `http://localhost:5173`, sonst deine `https`-Adresse aus [HANDY.md](HANDY.md).

## 3. Anmeldung

- **Code in der Mail:** Unter Authentication, Emails in den Vorlagen „Magic Link“ und „Confirm signup“ den Platzhalter `{{ .Token }}` einfügen, z. B. `<p>Dein Code: {{ .Token }}</p>`. Ohne ihn steht nur ein Link in der Mail, und der öffnet auf dem iPhone Safari statt der App vom Home-Bildschirm.
- **E-Mail:** Geht sofort, aber der eingebaute Versand schickt nur 2 Mails pro Stunde und nur an Mitglieder deines Supabase-Teams. Für Freunde braucht es einen eigenen Mail-Versand (Authentication, SMTP) oder Google.
- **Google:** In der Google Cloud einen OAuth-Client vom Typ „Web application“ anlegen, als Redirect-Adresse `https://DEIN-PROJEKT.supabase.co/auth/v1/callback`. Client ID und Secret im Dashboard unter Authentication, Providers, Google eintragen.
- **Apple:** Braucht einen Apple-Developer-Zugang. Das Secret muss alle 6 Monate erneuert werden.

Danach in `.env.local` bei `VITE_LOGINS` eintragen, was eingerichtet ist, z. B. `google,email`.

## 4. Abnahme

1. Auf zwei Geräten mit zwei Accounts eine komplette Partie spielen.
2. Gefälschte Anfragen prüft `npm test` (`packages/server/tests/server.test.ts`) mit demselben Schema und demselben Spielserver.

## Ohne Supabase ausprobieren

In zwei Terminals. Die Anmeldung glaubt hier jeder E-Mail-Adresse, und beim Beenden ist alles weg:

```
node packages/server/scripts/dev.ts
```

```
$env:VITE_DEV_ONLINE = 'http://127.0.0.1:5198'; npm run dev
```
