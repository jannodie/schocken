/** Kurzfassung aus RULES.md für den Tisch. */
const RULES: readonly (readonly [string, string])[] = [
  ['Würfe', 'Alle würfeln zusammen den 1. Wurf. Danach macht reihum jeder seinen 2. und 3. Wurf. Man darf früher stehen lassen.'],
  ['Wurfstop', 'Lässt der Startspieler nach dem 1. oder 2. Wurf stehen, haben alle höchstens so viele Würfe wie er.'],
  ['Verdeckt', 'Wer noch nicht dran war, bleibt unter dem Becher. Der letzte erlaubte Wurf bleibt für alle zu, bis aufgedeckt wird. Offene Hände zählen von selbst.'],
  ['Beiseitelegen', 'Beiseitegelegte Würfel kommen in dieser Runde nicht mehr in den Becher.'],
  ['Sechsen', 'Bei zwei Sechsen aus einem Wurf darf eine zur Eins werden, bei drei Sechsen zwei. Beiseitegelegte Sechsen zählen nicht mit. Die übrige Sechs muss neu gewürfelt werden. Darum geht es nur mit einem weiteren Wurf, nie beim Aufdecken.'],
  ['Chips', 'Wer die Runde verliert, bekommt so viele Chips, wie die Hand des Gewinners wert ist. Wer alle hat, verliert die Halbzeit.'],
  ['Gleichstand', 'Weniger Würfe gewinnt, danach wer zuerst aufgedeckt hat.'],
];

export function Rules() {
  return (
    <dl className="rules">
      {RULES.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}
    </dl>
  );
}
