# Baut die Web-App und liefert sie mit nginx aus. Ablauf: SERVER.md
FROM node:24-alpine AS build
WORKDIR /app
COPY . .
# Ohne Installationsskripte: Zum Bauen braucht es weder die Supabase-CLI noch Browser.
RUN npm ci --ignore-scripts --no-audit --no-fund

# Nur für den Online-Modus. Beide Werte sind öffentlich, nie den Secret Key eintragen.
ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_PUBLISHABLE_KEY=""
ARG VITE_LOGINS="email"
ARG VITE_APP_URL=""
RUN npm run build

FROM nginx:alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/packages/web/dist /usr/share/nginx/html
