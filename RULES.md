# Schocken: Regeln für die Engine

Grundlage ist „Schocken Regeln (v2).pdf“. Diese Datei hält fest, wie die Engine die Regeln umsetzt, auch dort, wo PDF und PLAN.md sich widersprechen oder nichts sagen.

## Hände (von oben nach unten)

| Hand | Würfel | Chips | Zusammenwürfeln erlaubt |
|---|---|---|---|
| Schock aus | 1-1-1 | alle, die Halbzeit endet | ja |
| Jule | 1-2-4 | 7 | nein |
| Schock 6 bis 2 | 1-1-X | X | ja |
| General | drei gleiche, 2 bis 6 | 3 | nein |
| Straße | drei aufeinanderfolgende Zahlen | 2 | nein |
| Hausnummer | alles andere | 1 | ja |

Gleiche Hand: weniger Würfe gewinnt, danach wer zuerst aufgedeckt hat.

## Ablauf einer Runde

1. Alle würfeln gemeinsam den 1. Wurf.
2. Reihum, beginnend beim Startspieler, macht jeder seinen 2. und 3. Wurf. Jedem stehen 3 Würfe zu, man darf auch früher stehen lassen.
3. Alle Ergebnisse bleiben stehen, bis jeder fertig ist. Das gilt auch bei Schock aus.
4. Reihum wird aufgedeckt. Erst danach stehen Gewinner und Verlierer fest. Wessen Würfel schon offen liegen, muss nicht aufdecken: Die Hand zählt von selbst, sobald er an der Reihe wäre. Angetippt werden nur Becher mit verdeckten Würfeln (von Jan am 30.12.2026 entschieden).

**Offene Würfe:** Den 1. und 2. Wurf jedes Spielers sieht der ganze Tisch, ebenso, welche Würfel er beiseitelegt und welche er neu würfelt (von Jan am 29.12.2026 entschieden). Auch wer früher stehen lässt, liegt offen.

**Verdeckter letzter Wurf:** Den letzten erlaubten Wurf sieht bis zur Aufdeckrunde niemand, auch nicht der Werfer selbst (von Jan am 29.12.2026 entschieden). Nach einem Wurfstop im 2. Wurf gilt das genauso für den 2. Wurf der anderen (von Jan bestätigt). Beiseitegelegte Würfel bleiben sichtbar.

**Wurfstop:** Lässt der Startspieler nach seinem 1. oder 2. Wurf stehen, ist das der Wurfstop: Alle anderen haben in dieser Runde höchstens so viele Würfe wie er. Einen eigenen Knopf gibt es nicht (von Jan am 30.12.2026 entschieden).

**Verdeckter 1. Wurf:** Nach dem gemeinsamen 1. Wurf bleiben alle Becher zu. Die Würfel eines Spielers werden erst sichtbar, wenn er an der Reihe ist, der Startspieler also vor seinem Wurfstop nichts von den anderen. Nach einem Wurfstop im 1. Wurf bleiben die anderen bis zur Aufdeckrunde verdeckt (von Jan am 30.12.2026 entschieden).

**Beiseitelegen:** Beiseitegelegte Würfel kommen in dieser Runde nicht mehr in den Becher.

**Stechen um den Beginn:** Die höchste Hausnummer beginnt. Haben mehrere dieselbe höchste, würfeln nur diese erneut, bis einer allein vorne liegt.

## Geklärte Widersprüche

- **Schock 2 bis 6 ist 1-1-X** (von Jan am 29.12.2026 entschieden).
- **Chips sind schlecht.** Der Verlierer der Runde bekommt sie, und wer alle hat, verliert die Halbzeit (PLAN.md, Abschnitt 7). Das PDF formuliert es im Abschnitt „Die Halbzeit“ umgekehrt.
- **Die Gewinnerhand bestimmt die Chipzahl** (PLAN.md, Abschnitte 4.6 und 7), nicht die Verliererhand wie in Abschnitt 4.4.
- **Schock aus beendet die Halbzeit sofort**, der Verlierer der Runde verliert sie (PLAN.md, Abschnitt 4.5).
- **Wer keine Chips hat, scheidet für die Halbzeit aus**, sobald die Mitte leer ist.

## Annahmen der Engine

Diese Punkte regelt keines der Dokumente. Beim Spieltest prüfen:

- Stechen um den Beginn: 1-1-1 zählt als Hausnummer 111, ist also der niedrigste Wurf.
- Umdrehen (von Jan bestätigt): Bei zwei Sechsen wird eine zur Eins, bei drei Sechsen werden zwei zu Einsen. Die übrige Sechs muss zwingend neu gewürfelt werden. Deshalb geht es nur, solange noch ein Wurf übrig ist, nicht nach Stehenlassen oder Wurfstop und nie beim Aufdecken.
- Umgedrehte Einsen liegen automatisch beiseite. Es zählen nur Sechsen aus demselben Wurf (von Jan bestätigt): Eine Sechs, die in einem früheren Wurf beiseitegelegt wurde, zählt nicht mit und bleibt eine Sechs.
- Der Halbzeit-Chip ist nur eine Markierung. Ohne ihn läuft das Spiel genauso ab.
