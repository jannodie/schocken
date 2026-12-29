# Schocken aufs Handy bringen

Zum Testen brauchst du keinen Apple-Developer-Account.

## 1. Schnell im WLAN (läuft nur, solange der PC an ist)

1. `npm run handy` starten. PC und iPhone müssen im selben WLAN sein, Windows fragt eventuell nach einer Firewall-Freigabe.
2. Die angezeigte Netzwerk-Adresse auf dem iPhone in Safari öffnen.
3. Weiter mit „Auf den Home-Bildschirm“.

Ohne `https` erlaubt Safari keinen Start ohne Internet. Dafür braucht es Weg 2.

## 2. Mit eigener Adresse (empfohlen)

1. `npm run build` erzeugt den Ordner `packages/web/dist`.
2. Bei einem Anbieter für statische Seiten ein kostenloses Konto anlegen, zum Beispiel <https://app.netlify.com/drop>, und den Ordner `dist` dort hineinziehen.
3. Die `https`-Adresse auf dem iPhone in Safari öffnen.

Wer die Adresse kennt, kann das Spiel öffnen. Nach einer Änderung neu bauen und den Ordner in dasselbe Projekt ziehen. Die App lädt die neue Version im Hintergrund und zeigt sie, sobald sie einmal ganz geschlossen und wieder geöffnet wurde.

Auf dem eigenen Server: [SERVER.md](SERVER.md).

## Auf den Home-Bildschirm

**iPhone (Safari):** Teilen, „Zum Home-Bildschirm“, „Als Web-App öffnen“ eingeschaltet lassen, „Hinzufügen“.
**Android (Chrome):** Menü, „App installieren“.

- Die App hat auf dem iPhone einen eigenen Speicher. Münzen und Partien aus Safari wandern nicht mit.
- Einladungslinks öffnen Safari. In der App den Raum-Code eintippen.
- Löschst du die App, sind Münzen und lokale Partien weg.

## 3. Als echte App

Die Projekte liegen in `packages/mobile`. Sie sind erzeugt, aber noch nie gebaut worden.

**iPhone:** Braucht einen Mac mit Xcode 27 oder neuer. Dort `npm install` und `npm run sync -w @schocken/mobile` ausführen, `packages/mobile/ios/App/App.xcodeproj` öffnen, unter Signing die eigene Apple-ID wählen und auf dem angeschlossenen iPhone starten. Mit einer kostenlosen Apple-ID läuft die App 7 Tage, danach muss man sie neu installieren ([Apple](https://developer.apple.com/support/compare-memberships/)). TestFlight und App Store brauchen den bezahlten Account.

**Android:** Braucht Android Studio. `npm run sync -w @schocken/mobile`, dann `packages/mobile/android` öffnen und starten.

**Vor dem Hochladen in einen Store:** Die Kennung `de.schocken.app` prüfen, sie lässt sich danach nicht mehr ändern. Für den Online-Modus `VITE_APP_URL` in `.env.local` setzen, damit Einladungslinks stimmen. Anmelden geht in der App vorerst nur mit dem Code aus der E-Mail.
