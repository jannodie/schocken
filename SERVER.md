# Schocken auf dem eigenen Server

Node baut das Spiel, nginx liefert es auf Port 2210 aus, ein Cloudflare Tunnel macht es erreichbar.
Gedacht für Ubuntu oder Debian. Alle Befehle laufen auf dem Server, `git` und `npm` immer ohne `sudo`.

## 1. Programme installieren

```bash
sudo apt update
sudo apt install -y git curl nginx
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
```

Ist Node ab Version 22.12 schon da (`node -v`), entfallen die letzten beiden Zeilen.

## 2. Lesezugriff auf GitHub

```bash
ssh-keygen -t ed25519 -f ~/.ssh/schocken -N ""
cat ~/.ssh/schocken.pub
```

Die ausgegebene Zeile im Repository unter [Settings, Deploy keys](https://github.com/jannodie/schocken/settings/keys) einfügen. „Allow write access“ bleibt aus.

## 3. Holen und bauen

```bash
sudo mkdir -p /opt/schocken
sudo chown "$USER": /opt/schocken
git clone -c core.sshCommand="ssh -i ~/.ssh/schocken -o IdentitiesOnly=yes" git@github.com:jannodie/schocken.git /opt/schocken
cd /opt/schocken
npm ci --ignore-scripts
npm run build
```

Bei der ersten Verbindung fragt SSH nach dem Fingerabdruck. Vergleiche ihn mit [GitHubs Liste](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints) und antworte mit `yes`.

## 4. Server starten

```bash
sudo cp deploy/nginx.conf /etc/nginx/conf.d/schocken.conf
sudo nginx -t
sudo systemctl enable nginx
sudo systemctl restart nginx
curl -I http://localhost:2210
```

`curl` soll `200 OK` zeigen. Anderer Ordner oder Port: in `/etc/nginx/conf.d/schocken.conf` ändern.
Startet nginx nicht, zeigt `sudo ss -ltnp`, welches Programm den Port belegt.

## 5. Cloudflare Tunnel

Im Cloudflare-Dashboard den Tunnel öffnen und eine Route für eine veröffentlichte Anwendung anlegen, z. B. `schocken.deine-domain.de`. Als Service:

- `http://localhost:2210`, wenn cloudflared auf demselben Server läuft
- `http://IP-DES-SERVERS:2210`, wenn cloudflared woanders läuft (die IP zeigt `hostname -I`)

## 6. Aufs iPhone

Die `https`-Adresse in Safari öffnen, dann wie in [HANDY.md](HANDY.md) „Zum Home-Bildschirm“.

## Neue Version einspielen

Am PC committen und `git push`, dann auf dem Server:

```bash
cd /opt/schocken
git pull
npm ci --ignore-scripts
npm run build
```

nginx muss dafür nicht neu starten.

## Später: Online-Modus

Nach [SUPABASE.md](SUPABASE.md) auf dem Server in `/opt/schocken/packages/web/.env.local` eintragen und neu bauen:

```
VITE_SUPABASE_URL=https://DEIN-PROJEKT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
VITE_LOGINS=email
```

Nie den Secret Key eintragen.
