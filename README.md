# Schocken

Plan: [PLAN.md](PLAN.md), Regeln: [RULES.md](RULES.md)

```
npm install
npm run dev         # Spiel starten
npm test            # Regeltests, Simulation mit 10.000 Partien, Ablauf der Oberfläche
npm run e2e         # Browser-Tests, brauchen Microsoft Edge
npm run typecheck
npm run simulate    # Simulation mit Statistik
npm run compare     # Stärke der Computergegner messen
```

## Stand

- **Phase 1 (Regel-Engine): fertig, 29.12.2026.** Code in `packages/engine`. Einstieg: `createGame`, `playerToAct`, `play`.
- **Offen:** die Annahmen am Ende von `RULES.md` beim Spieltest bestätigen.
- **Phase 2 (lokaler Modus): gebaut, 29.12.2026.** Code in `packages/web`. Der Ablauf der Oberfläche steht in `session.ts`, die Regeln kommen nur aus der Engine. Die Partie wird im Browser gespeichert und übersteht ein Neuladen.
- **Hauptmenü: fertig, 29.12.2026.** Jedes Öffnen beginnt dort (`Home.tsx`). Eine laufende Partie bleibt gespeichert und geht mit „Weiterspielen“ weiter. Der Balatro-Look kommt erst in Phase 5.
- **Spieltisch: umgebaut, 29.12.2026.** Alle sitzen am Tischrand, der Spieler am Zug ist groß in der Mitte. `Table` nimmt optional `viewer` entgegen: Wer nicht am Zug ist, sieht dann alles, aber keine Knöpfe. Im lokalen Modus bleibt es leer, gebraucht wird es ab Phase 4. Der Wurfstop läuft als Overlay über den ganzen Bildschirm (`StopCall.tsx`), und im Handy-Querformat stehen die Knöpfe rechts neben dem Tisch. Seit 30.12.2026: Ergebnisse kommen als Popup, das Menü sitzt hinter dem Zahnrad (Hände, Regeln, Größe), und Stehenlassen ist beim Startspieler der Wurfstop.
- **Offen für die Abnahme von Phase 2:** eine komplette Partie mit Freunden.
- **Phase 3 (Computergegner): fertig, 29.12.2026.** Code in `packages/ai`. Einstieg: `chooseAction(game, level, rng)`. „leicht“ spielt oft nach Gefühl, „mittel“ nach Faustregeln, „schwer“ rechnet alle Würfe exakt durch. Der Computer sieht nur, was offen am Tisch liegt (`view.ts`), und die Engine prüft jeden Zug. Bei „Neues Spiel“ lässt sich jeder Platz auf Mensch oder Computer stellen.
- **Gemessen, je 1.000 Partien zu zweit:** schwer gewinnt 88 % gegen leicht und 53 % gegen mittel, mittel 87 % gegen leicht. (Gemessen nach der Regeländerung vom 30.12.2026. Seit die Würfel der anderen verdeckt liegen, ist schwer gegen mittel kaum noch im Vorteil.)
- **Phase 4 (Accounts und Online-Räume): gebaut, 29.12.2026, noch nicht mit Supabase verbunden.** Schema und Rechte in `supabase/migrations`, Spielserver in `packages/server` (würfelt, prüft, entfernt verdeckte Würfel), Oberfläche in `packages/web/src/online`. Die Tests laufen gegen ein echtes Postgres (PGlite) statt gegen Supabase. Einrichtung: [SUPABASE.md](SUPABASE.md).
- **Offen für die Abnahme von Phase 4:** Projekt einrichten und auf zwei echten Geräten spielen. Nicht ohne Supabase prüfbar: die Anmeldung, die Echtzeit-Meldungen und die Edge Function `supabase/functions/play/index.ts`.
- **Phase 5 (Balatro-Look, Münzen, Shop): gebaut, 29.12.2026.** Würfel, Becher und Chips sind selbst gezeichnete Pixel-Grafik (`Dice.tsx`), dazu wirbelnder Hintergrund (`Backdrop.tsx`) und Effekte für gute Hände und Halbzeitende (`Effects.tsx`). Schrift: Jersey 15 (freie Lizenz OFL). Münzbeträge, Preise und Skins stehen oben in `wallet.ts`, die Farben in `skins.css`. Engine und Server kennen davon nichts, das prüft ein Test.
- **Offen bei den Münzen:** Beträge und Preise sind ein erster Vorschlag. Der Münzstand gehört zum Gerät, nicht zum Account, und online sieht nur man selbst den eigenen Skin.
- **Phase 2b (Kneipen-Tracking): gebaut, 29.12.2026.** Echte Würfel, die App führt Chips, Halbzeiten und Finale. Auf einem Gerät (`web/src/pub`) oder im Raum, dort trägt die Leitung ein und alle sehen denselben Stand. Gespeichert werden nur die eingetragenen Runden, `engine/src/tally.ts` rechnet den Stand daraus immer neu aus. So bleibt er auch nach Korrekturen richtig. Beitreten geht auch per QR-Code.
- **Look:** Tischplatte aus Walnuss (`wood.ts`), Hauptmenü als Theke mit Wirt (`barScene.ts`), alles selbst gezeichnet.
- **Ton: gebaut, 30.12.2026.** Code in `packages/web/src/audio`. Effekte (`sounds.ts`) und Musik (`music.ts`, 32 Takte Swing) rechnet der Browser selbst aus, es gibt keine Tondateien und keine fremden Rechte. `cues.ts` legt fest, was wann klingt; ein verdeckter Wurf klingt immer gleich. Lautstärken und Stumm stehen im Zahnrad-Menü. Im Kneipenmodus läuft keine Musik.
- **Handy-App: begonnen, 29.12.2026.** Als Web-App installierbar (Icon, Vollbild, startet ohne Internet), Anleitung in [HANDY.md](HANDY.md). `src/sw.js` hält die Dateien bereit, `vite.config.ts` setzt beim Bauen die Liste ein. Das Icon zeichnet `npm run icons -w @schocken/web`, auch für die Store-Projekte.
- **Store-Apps: vorbereitet, noch nie gebaut.** Capacitor-Projekte für iOS und Android in `packages/mobile`. Offen: Bau auf einem Mac bzw. mit Android Studio, Google- und Apple-Login in der App, Push-Nachrichten.
- **Als Nächstes:** Abnahme mit Freunden und mit Supabase (Phasen 2, 2b und 4).

## Auf dem Handy spielen

Siehe [HANDY.md](HANDY.md).
