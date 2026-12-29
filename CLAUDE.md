# Hinweise für Claude Code

- Die Regeln stehen in `RULES.md`. Bei Widersprüchen zwischen Code und Regeln gilt die Regeldatei, nicht der Code.
- Die Engine hat keine Abhängigkeit zu React, Supabase oder dem Netzwerk.
- Zufall nur über den übergebenen Zufallsgenerator, nie direkt über `Math.random`.
- Im Online-Modus würfelt nur der Server.
- Keine Änderung an der Engine ohne passende Tests.
- Commits klein und mit klarer Nachricht.
- Vor jeder neuen Phase den Abschnitt „Phasen“ in `PLAN.md` lesen.
- Prüfen: `npm test`, `npm run typecheck`, `npm run simulate`.
