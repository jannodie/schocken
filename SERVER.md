# Schocken auf dem eigenen Server

Voraussetzungen: Linux-Server mit Docker (inklusive `docker compose`) und `git`, dazu eine Domain bei Cloudflare.
Auf dem Server braucht es weder Node noch Claude Code.

## 1. Auf GitHub hochladen (am PC)

1. Auf <https://github.com/new> ein Repository `schocken` anlegen: **Private**, ohne README, ohne .gitignore, ohne Lizenz.
2. Im Projektordner, mit deinem GitHub-Namen:

```powershell
git remote add origin https://github.com/DEIN-NAME/schocken.git
```

```powershell
git push -u origin main
```

Beim ersten Mal öffnet sich ein Fenster zur Anmeldung bei GitHub.

## 2. Dem Server Lesezugriff geben

Auf dem Server:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/schocken -N ""
cat ~/.ssh/schocken.pub
```

Die ausgegebene Zeile auf GitHub im Repository unter Settings, Deploy keys, „Add deploy key“ einfügen. „Allow write access“ bleibt aus.

## 3. Holen und starten

```bash
git clone -c core.sshCommand="ssh -i ~/.ssh/schocken -o IdentitiesOnly=yes" git@github.com:DEIN-NAME/schocken.git
cd schocken
docker compose up -d --build
curl -I http://localhost:8080
```

Bei der ersten Verbindung fragt SSH nach dem Fingerabdruck. Vergleiche ihn mit [GitHubs Liste](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints) und antworte mit `yes`.
`curl` soll `200 OK` zeigen. Ist Port 8080 belegt, vorher `echo "PORT=8090" >> .env` ausführen.

## 4. Cloudflare Tunnel

Im Cloudflare-Dashboard unter Networking, Tunnels (je nach Ansicht auch Zero Trust, Networks, Tunnels).

**Du hast schon einen Tunnel:** öffnen, „Add route“, „Published application“, Subdomain wählen, z. B. `schocken.deine-domain.de`. Als Service:

- `http://localhost:8080`, wenn cloudflared direkt auf dem Server läuft
- `http://IP-DES-SERVERS:8080`, wenn cloudflared selbst in einem Container läuft

**Noch kein Tunnel:** einen anlegen, den Token aus dem angezeigten Befehl kopieren und auf dem Server in `.env` eintragen (`TUNNEL_TOKEN=...`). Den Token nirgends sonst ablegen. Dann:

```bash
docker compose --profile tunnel up -d --build
```

Als Service im Dashboard: `http://web:80`.

## 5. Aufs iPhone

Die `https`-Adresse in Safari öffnen, dann wie in [HANDY.md](HANDY.md) „Zum Home-Bildschirm“.

## Neue Version einspielen

Am PC committen und `git push`, dann auf dem Server:

```bash
git pull
docker compose up -d --build
```

Mit eigenem Tunnel-Container: `docker compose --profile tunnel up -d --build`.

## Später: Online-Modus

Nach [SUPABASE.md](SUPABASE.md) auf dem Server in `.env` eintragen und neu bauen:

```
VITE_SUPABASE_URL=https://DEIN-PROJEKT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
VITE_LOGINS=email
```

Nie den Secret Key eintragen.
