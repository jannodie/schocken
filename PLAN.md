# Schocken: Projektplan

Dieses Dokument ist der Startpunkt für das Claude-Code-Projekt. Es beschreibt Ziel, Technik, Aufbau, Phasen mit Abnahmekriterien und die Regeln, die die Engine exakt umsetzen muss. Die Regeln stehen in der Datei `RULES.md` bzw. im Regeldokument „Schocken: Regeln (v2)“ und sind hier nur zusammengefasst.

---

## 1. Ziel

Eine Schocken-App im Stil von Balatro (pixeliger Look, bunte Effekte, Chips als Währung im Spiel). Sie soll später als Web-App und Handy-App laufen.

Spielmodi:

- **Lokal**: mehrere Spieler an einem Gerät (Hot-Seat).
- **Online**: feste Freundesräume, die jeder selbst erstellt. Man spielt mit Freunden über das Internet.
- **Gegen den Computer**: ein regelbasierter Gegner mit wählbarer Schwierigkeit. Kein externes KI-Modell.
- **Kneipen-Tracking**: Freunde spielen lokal in einer Kneipe, jeder mit eigenem Gerät oder zusammen an einem Tisch. Die App verfolgt nur den Spielfortschritt (Runden, Halbzeiten, Chips, Stand des Spiels) und lässt die Würfel real rollen. Alle Ergebnisse laufen über einen gemeinsamen Raum auf dem Server, sodass jeder denselben Stand sieht. Wird im Plan als eigene Phase geführt (siehe Phase 2b).

Weitere Funktionen:

- Accounts mit Login über Google, Apple und E-Mail.
- Räume mit eigenen Einstellungen (Regelwerk, Anzahl Chips usw.). Jeder Raum hat eine eigene Tabelle über alle Spiele.
- Münzen je nach Platzierung pro Spiel. Mit Münzen kauft man im Item-Shop kosmetische Würfel-Skins.
- Der Item-Shop ist rein kosmetisch. Skins bringen keinen Spielvorteil.

---

## 2. Technik-Stack (Empfehlung)

| Bereich | Wahl | Begründung |
|---|---|---|
| Sprache | TypeScript durchgehend | Ein Typ-System für Regeln, Server und UI |
| Regel-Engine | Reines TypeScript-Modul ohne UI und ohne Netzwerk | Gleicher Code für lokal, Online und Computer; gut testbar |
| Frontend | React mit Vite | Schnell, verbreitet, gut für Claude Code |
| Pixel-Look | Canvas oder CSS-Animationen, später Phaser optional | Balatro-Stil erst in Phase 5 |
| Backend | Supabase (Postgres, Auth, Realtime) | Login mit Google, Apple und Mail schon eingebaut |
| Echtzeit | Supabase Realtime oder WebSocket auf einem kleinen Node-Server | Würfelergebnisse werden serverseitig berechnet |
| Handy-App | Capacitor, verpackt dieselbe Web-App | Fast unverändert übernehmbar |
| Tests | Vitest für die Engine, Playwright für End-to-End | Regeln werden automatisch geprüft |
| Hosting | Vercel oder Netlify fürs Frontend, Supabase als Backend | Kostenlos bis zu einer kleinen Nutzerzahl |

### Wichtige Grundsätze

1. **Würfel werden nur auf dem Server gewürfelt.** Im Online-Modus berechnet der Server jedes Ergebnis. Ein Client darf nie entscheiden, was gewürfelt wurde. Sonst kann jeder schummeln.
2. **Die Engine kennt keine Oberfläche.** Sie bekommt Eingaben und liefert Zustände zurück. Sie hat keinen Zugriff auf Zufall außer über einen übergebenen Zufallsgenerator (damit Tests reproduzierbar sind).
3. **Der Computergegner nutzt dieselbe Engine.** Er trifft nur Entscheidungen und löst keine eigene Regellogik aus.
4. **Regeln sind Daten.** Regelwerke (Chips, Hände, Halbzeiten) stehen in einer Konfiguration. Presets und eigene Regeln sind dann nur andere Konfigurationen.

---

## 3. Projektstruktur (Vorschlag)

```
schocken/
├── packages/
│   ├── engine/          # Regeln, Würfel, Hände, Chips, Halbzeiten, Finale (ohne UI)
│   │   ├── src/
│   │   │   ├── types.ts
│   │   │   ├── dice.ts          # Würfeln mit injizierbarem Zufall
│   │   │   ├── hands.ts         # Hand-Erkennung und Rangfolge
│   │   │   ├── turn.ts          # Wurfablauf: Würfe, Beiseitelegen, Umdrehen, Aufdecken
│   │   │   ├── round.ts         # Rundenauswertung, Verlierer, Chips
│   │   │   ├── half.ts          # Halbzeit- und Finale-Logik
│   │   │   ├── config.ts        # Regelwerk-Konfiguration und Presets
│   │   │   └── index.ts
│   │   └── tests/
│   ├── server/          # Räume, Spielstand, Echtzeit, Auth-Anbindung
│   ├── web/             # React-Frontend (Lokal, Online, Gegner)
│   └── ai/              # Regelbasierter Computergegner
├── supabase/            # Schema, Row-Level-Security, Migrationen
├── CLAUDE.md            # Anweisungen für Claude Code (siehe Abschnitt 10)
└── PLAN.md              # dieses Dokument
```

Zu Beginn reicht ein Repository mit `packages/engine` und `packages/web`. Der Server kommt in Phase 4.

---

## 4. Die Regel-Engine im Detail

Dieser Abschnitt ist die Grundlage für die Tests. Jede Regel wird als Testfall umgesetzt.

### 4.1 Datentypen (Vorschlag)

- `Die`: Wert 1 bis 6.
- `Hand`: eine erkannte Hand mit Rang und Wert (Schock aus, Jule, Schock 6 bis 2, General, Straße, Hausnummer).
- `Turn`: Zustand eines Spielers in einer Runde. Enthält die 3 Würfel, die Anzahl Würfe, beiseitegelegte Würfel und umgedrehte Würfel.
- `Round`: Ergebnis einer Runde. Enthält Gewinner, Verlierer und die verschobenen Chips.
- `Half`: Zustand einer Halbzeit. Enthält den Chip-Stand, den Halbzeit-Chip und den aktuellen Beginner.
- `Config`: Regelwerk mit Anzahl der Chips (Standard 13), Halbzeit-Chip (ja/nein), Wurfzahl (Standard 3), Sperr-Option des Startspielers, Erlaubnis für das Umdrehen von Sechsen und die **Lückenregel** (Option A „nur Mitte“ oder Option B „auffüllen“, Standard A). Regeln werden pro Raum gesetzt. Jeder Spieler kann zusätzlich eigene Anpassungen in seinen persönlichen Einstellungen wählen.

### 4.2 Hand-Rangfolge (von oben nach unten)

1. **Schock aus** (drei Einsen). Verliert man damit, ist die ganze Halbzeit verloren.
2. **Jule** (1, 2 und 4 direkt im selben Wurf). 7 Chips.
3. **Schock 6 bis Schock 2** (zwei Einsen plus ein Würfel mit Wert 2 bis 6, z. B. 1-1-5 = Schock 5; darf zusammengewürfelt werden). Chips entsprechen dem Wert: Schock 6 = 6 Chips, Schock 2 = 2 Chips.
4. **General** (drei gleiche Würfel mit Wert 2 bis 6, z. B. 3-3-3, direkt im selben Wurf). 3 Chips.
5. **Straße** (drei aufeinanderfolgende Zahlen, z. B. 1-2-3, 2-3-4, 3-4-5, 4-5-6, direkt im selben Wurf). 2 Chips.
6. **Hausnummer** (alles andere). Höchster Wert gewinnt. 1 Chip an den Verlierer.

### 4.3 Wichtige Sonderfälle

- **General, Straße und Jule zählen nur, wenn alle drei Würfel im selben Wurf fallen.** Wer eine 1 beiseitelegt und danach eine 2 und eine 3 würfelt, hat eine Hausnummer, keine Straße.
- **Beiseitelegen ist erlaubt**, aber keine Hand darf aus beiseitegelegten und neu gewürfelten Würfeln zusammengebaut werden. In der Praxis legt man Einsen beiseite.
- **Umdrehen:**
  - Zwei Sechsen: eine wird zur Eins, die andere muss neu gewürfelt werden.
  - Drei Sechsen: zwei werden zu Einsen, die dritte muss neu gewürfelt werden.
  - Die verbleibende Sechs darf nicht stehen bleiben. Im letzten Wurf ist Umdrehen deshalb sinnlos (Engine muss das verhindern oder die Regel entsprechend behandeln).
- **Wurfzahl sperren:** Der Startspieler der Runde legt fest, ob nach dem 1. oder 2. Wurf aufgedeckt wird. Danach darf niemand weiterwürfeln. Nach dem 3. Wurf ist die Sperre egal.
- **Gleichstand:**
  - Gleiche Hand: wer sie in weniger Würfen erreicht hat, gewinnt.
  - Bei gleich vielen Würfen entscheidet die Sitzreihenfolge (wer zuerst aufgedeckt hat).
  - Gleiche Hausnummern nach diesen Regeln ebenso.

### 4.4 Chip- und Rundenablauf

- Alle 13 Chips liegen zu Beginn auf dem Stapel (Mitte).
- Am Anfang würfelt jeder einmal. Die höchste Hausnummer beginnt. Bei Gleichstand würfeln die Betroffenen erneut.
- Danach beginnt in jeder Runde der Verlierer der letzten Runde.
- Begriffe: **Runde** (ein Wurf-Durchgang mit Gewinner und Verlierer), **Halbzeit** (bis eine Person alle Chips außer dem Halbzeit-Chip hat), **Spiel** (Halbzeiten plus Finale).
- Solange Chips in der Mitte liegen, bekommt der **Verlierer jeder Runde** Chips aus der Mitte, entsprechend dem Wert seiner Verlierhand (bei Hausnummer 1 Chip).
- Sind keine Chips mehr in der Mitte, bekommt der Verlierer die Chips vom **Gewinner der Runde**, und zwar entsprechend dem Wert der Gewinnhand, maximal so viele, wie der Gewinner hat.
- Wer keine Chips mehr hat, scheidet für die Halbzeit aus.

### 4.5 Halbzeit und Finale

- Eine Halbzeit endet, wenn eine Person alle Chips außer dem Halbzeit-Chip hat. Die Person mit den meisten Chips am Ende der Halbzeit verliert sie. Sie bekommt den Halbzeit-Chip.
- Der Verlierer der 1. Halbzeit beginnt die 2. Halbzeit. Zu Beginn der 2. Halbzeit kommen alle 13 Chips zurück auf den Stapel.
- Verlierer der 2. Halbzeit und Verlierer der 1. Halbzeit spielen das Finale. Im Finale werden alle Chips verwendet, der Halbzeit-Chip zählt nicht mehr. Im Finale beginnt der Verlierer der 2. Halbzeit.
- Der Verlierer des Finales hat das ganze Spiel verloren.
- Verliert dieselbe Person beide Halbzeiten, hat sie direkt das ganze Spiel verloren. Es gibt kein Finale.
- Ein Schock aus in einer Runde beendet die Halbzeit sofort (der Verlierer dieser Runde verliert die Halbzeit).

### 4.6 Testfälle (Mindestumfang)

Jede Zeile wird ein eigener Test:

- Jede Hand erkannt, auch Grenzfälle (z. B. 1-2-3 als Straße, 1-1-2 als Schock 2, 1-2-2 als Hausnummer).
- Straße nur bei direktem Wurf, nicht bei zusammengesetzten Würfeln.
- Jule nur bei 1, 2, 4 direkt im selben Wurf.
- Gleichstand: weniger Würfe gewinnt; gleiche Würfe entscheidet Sitzreihenfolge.
- Zwei Sechsen umdrehen: eine Eins, eine neu gewürfelt.
- Drei Sechsen umdrehen: zwei Einsen, eine neu gewürfelt.
- Umdrehen im dritten Wurf nicht sinnvoll bzw. verhindert.
- Wurfsperre durch den Startspieler nach Wurf 1 oder 2.
- Halbzeit endet exakt dann, wenn eine Person alle Chips außer dem Halbzeit-Chip hat.
- Beide Halbzeiten verloren durch dieselbe Person: direkt Spielende.
- Finale: alle Chips, Beginn beim Verlierer der 2. Halbzeit.
- Chip-Summe bleibt immer gleich (13 Chips, keine Chips gehen verloren).
- Lückenregel Option A: Mitte hat 2 Chips, Schock 5 gewinnt, Verlierer bekommt 2 Chips, Gewinner behält seine übrigen.
- Lückenregel Option B: Mitte hat 2 Chips, Schock 5 gewinnt, Verlierer bekommt 5 Chips, Gewinner gibt 3 Chips ab.
- Reproduzierbarkeit: gleicher Zufallsgenerator-Seed ergibt gleiches Ergebnis.

---

## 5. Phasen mit Abnahmekriterien

Jede Phase ist für sich nutzbar. Nach jeder Phase wird gespielt und getestet.

### Phase 1: Regel-Engine

**Ziel:** Das Regelwerk ist vollständig und getestet, ohne jede Oberfläche.

**Aufgaben:**
- Repository und Monorepo einrichten (TypeScript, Vitest).
- Datentypen aus Abschnitt 4.1 anlegen.
- Hand-Erkennung und Rangfolge umsetzen.
- Wurfablauf (Beiseitelegen, Umdrehen, Sperre) umsetzen.
- Rundenauswertung und Chip-Verschiebung umsetzen.
- Halbzeit- und Finale-Logik umsetzen.
- Alle Testfälle aus Abschnitt 4.6 schreiben.

**Abnahme:** Alle Tests grün. Eine Simulation mit 10.000 Partien läuft durch, ohne dass Chips verloren gehen oder eine Halbzeit hängen bleibt.

### Phase 2: Lokaler Modus (ein Handy, mehrere Spieler)

**Ziel:** Mehrere Personen spielen an einem Gerät. Erster echter Spieltest.

**Aufgaben:**
- Einfache React-Oberfläche ohne Pixel-Look: Würfel, Becher, Chips, Rundenanzeige.
- Ein Gerät, Spieler wechseln nacheinander.
- Anzeige der möglichen Aktionen (Würfeln, Beiseitelegen, Umdrehen, Stehenlassen, Aufdecken; beim Startspieler ist „Stehenlassen“ nach Wurf 1 oder 2 zugleich der Wurfstop).
- Einstellungen: Anzahl Spieler, Regelwerk-Preset.

**Abnahme:** Eine komplette Partie mit Freunden ist ohne Fehler durchspielbar.

### Phase 2b: Kneipen-Tracking (Fortschritt teilen, Würfel real)

**Ziel:** Vier oder mehr Freunde spielen vor Ort mit echten Würfeln und Bechern. Die App führt nur den Fortschritt mit und zeigt allen denselben Stand.

**Aufgaben:**
- Modus „Kneipe“ im Menü. Ein Gerät ist der Host, die anderen verbinden sich über einen Code oder QR-Code im selben Raum.
- Der Host trägt das Ergebnis jeder Runde ein (Hand, Wurfzahl, Gewinner). Die App berechnet daraus Chips, Halbzeiten, Finale und Lückenregel nach der Engine.
- Alle verbundenen Geräte zeigen denselben Stand in Echtzeit. Kein Würfeln in der App.
- Protokoll der Runden mit Korrektur-Möglichkeit für den Host.
- Der Stand wird auf dem gemeinsamen Raum-Server gespeichert, sodass er nach einem Neustart oder Wechsel des Geräts weiterläuft.
- Ergebnisse fließen in die Raumtabelle ein, wenn das Spiel beendet ist.

**Abnahme:** Vier Geräte zeigen nach jeder Runde denselben Stand. Eine Partie mit Halbzeiten und Finale kann nach einem Gerätewechsel weitergeführt werden.

### Phase 3: Computergegner

**Ziel:** Einzelspieler gegen den Computer mit wählbarer Schwierigkeit.

**Aufgaben:**
- Regelbasierter Gegner: Entscheidet anhand von Wahrscheinlichkeiten, ob er nachwürfelt, welche Würfel er beiseitelegt und ob er die Wurfsperre nutzt.
- Drei Stufen: leicht (zufälliger, zögerlicher), mittel (wie der Mensch in der Praxis), schwer (rechnet Wahrscheinlichkeiten genauer).
- Der Gegner nutzt die Engine, er umgeht keine Regeln.

**Abnahme:** Simulation von 1.000 Partien pro Stufe. Die schwere Stufe gewinnt messbar öfter als die leichte.

### Phase 4: Accounts und Online-Räume

**Ziel:** Freunde spielen online in festen Räumen.

**Aufgaben:**
- Supabase-Projekt einrichten, Login über Google, Apple und E-Mail.
- Schema: Benutzer, Räume, Raum-Mitglieder, Spiele, Spielzüge, Tabelle pro Raum.
- Raum erstellen, Einladungslink, Raum-Einstellungen (Regelwerk).
- Echtzeit: Der Server nimmt Aktionen entgegen, würfelt, prüft die Regeln mit der Engine und sendet den neuen Zustand an alle.
- Row-Level-Security: Nur Mitglieder eines Raums sehen dessen Spiele.
- Verbindungsabbruch: Spiel bleibt auf dem Server und lässt sich fortsetzen.

**Abnahme:** Zwei Accounts spielen über zwei Geräte eine komplette Partie. Ein manipulierter Client kann kein Ergebnis fälschen (Test mit gefälschter Anfrage).

### Phase 5: Balatro-Look, Münzen und Item-Shop

**Ziel:** Das Spiel sieht aus wie geplant und hat einen Fortschritt.

**Aufgaben:**
- Pixel-Grafik für Würfel, Becher, Chips, Tisch. Bunte Effekte bei Hände und Halbzeitende (z. B. mit Phaser oder Canvas).
- Münzsystem: Münzen pro Platzierung, mehr bei Mehrspieler als gegen den Computer (gegen den Computer etwas weniger).
- Item-Shop mit kosmetischen Würfel-Skins. Keine Auswirkung auf die Engine.
- Tabelle über alle Spiele pro Raum.

**Abnahme:** Die Engine-Tests laufen weiterhin grün. Kosmetik-Änderungen verändern keine Spielergebnisse.

### Später: Handy-App

- Capacitor einbinden und die Web-App verpacken.
- Push-Benachrichtigungen bei neuem Zug.
- Store-Veröffentlichung (Apple und Google).

---

## 6. Modellwahl für Claude Code

| Aufgabe | Empfohlenes Modell | Begründung |
|---|---|---|
| Regel-Engine, Testfälle | Opus | Viele Sonderfälle, Fehler sind schwer zu sehen. Ein stärkeres Modell lohnt sich. |
| Online-Server, Echtzeit, Sicherheit (RLS) | Opus | Komplexer Zustand, Sicherheitsfragen. |
| Umsetzung der Oberfläche | Sonnet | Schnell, gut bei UI-Code, günstiger. |
| Computergegner | Sonnet | Logik ist überschaubar, sobald die Engine steht. |
| Pixel-Look, Animationen | Sonnet | Viel Iteration am Aussehen, dafür reicht Sonnet. |
| Kleine Änderungen, Textkorrekturen | Haiku | Sehr schnell für einfache Aufgaben. |

**Grundregel:** Zuerst mit Opus den Architektur-Entwurf und die Engine machen. Danach mit Sonnet umsetzen. Für Fehler in den Regeln oder beim Echtzeit-Sync wieder Opus nutzen.

---

## 7. Entschiedene Fragen

1. **Chip-Verschiebung in einer Runde:**
   - Solange Chips in der Mitte liegen, bekommt der **Verlierer jeder Runde** Chips aus der Mitte. Bei Schock 5 und nur 2 Chips in der Mitte bekommt der Verlierer diese 2 Chips. **Lückenregel (einstellbar pro Raum und persönlich):** Liegen weniger Chips in der Mitte als die Hand des Gewinners wert ist, gibt es zwei Optionen. Option A (nur Mitte): Der Verlierer bekommt nur die Chips aus der Mitte, bei Schock 5 und 2 Chips in der Mitte also 2. Option B (auffüllen): Der Verlierer bekommt den vollen Wert der Hand, bei Schock 5 also 5 Chips. Die Differenz (3 Chips) gibt der Gewinner ab.
   - Sind keine Chips mehr in der Mitte, bekommt der Verlierer die Chips vom **Gewinner der Runde**. Der Gewinner gibt entsprechend dem Wert seiner Hand ab, maximal so viele Chips, wie er hat.
   - Beispiel: Mitte leer, Gewinner hat 5 Chips und Schock 3: er gibt 3 Chips an den Verlierer. Beispiel: Mitte leer, Gewinner hat 5 Chips und Jule (7): er gibt alle 5 Chips an den Verlierer.
   - Begriffe: Runde, Halbzeit und Spiel.
2. **Maximale Spielerzahl pro Raum:** 10 Spieler als Startwert. Serverlast ist in Phase 4 zu prüfen.
3. **Aussteigen während einer Halbzeit:** Wer einmal im Spiel ist, bleibt bis zum Spielende drin. Ausnahme ist ein Notfall, dann wird das Spiel verlassen. Das gibt einen Minuspunkt in der Bilanz (Münzabzug, Eintrag in die Raumtabelle).
4. **Verbindungsabbruch während des eigenen Zugs:** Der Server wartet 30 Sekunden. Kommt der Spieler nicht zurück in die Lobby, läuft das Spiel automatisch weiter.
5. **Münzmenge pro Platzierung:** Offen. Das komplette Münzsystem wird später festgelegt und ist für den Start nicht relevant.

**Später festlegen (Zukunftsmusik):** Erfahrungslevel, Ranking mit Stufen (z. B. E-Tier bis S-Tier) für Online und Computergegner, freischaltbare Inhalte.

---

## 8. Risiken

- **Regeln sind nicht eindeutig dokumentiert.** Deshalb früh mit Freunden spielen und Fälle sofort in den Tests festhalten.
- **Schummeln im Online-Modus.** Gelöst durch serverseitiges Würfeln (Grundsatz 1).
- **Komplexität bei Echtzeit.** Mit einem einfachen Modell starten: Der Server ist die einzige Wahrheit, Clients zeigen nur an.
- **Kosten von Supabase und Hosting** bei wachsender Nutzerzahl. Frühzeitig Limits prüfen.

---

## 9. Definition of Done (für jede Phase)

- Alle Tests der Phase sind grün.
- Die Engine-Tests aus Phase 1 laufen weiterhin grün.
- Die Anwendung startet lokal ohne Fehler.
- Eine kurze Notiz im Projekt dokumentiert, was fertig ist und was offen bleibt.

---

## 10. Hinweise für Claude Code (Inhalt der CLAUDE.md)

- Die Regeln stehen in `RULES.md`. Bei Widersprüchen zwischen Code und Regeln gilt die Regeldatei, nicht der Code.
- Die Engine hat keine Abhängigkeit zu React, Supabase oder dem Netzwerk.
- Zufall nur über den übergebenen Zufallsgenerator, nie direkt über `Math.random`.
- Im Online-Modus würfelt nur der Server.
- Keine Änderung an der Engine ohne passende Tests.
- Commits klein und mit klarer Nachricht.
- Vor jeder neuen Phase den Abschnitt „Phasen“ in dieser Datei lesen.
