# Schocken

Plan: [PLAN.md](PLAN.md), Regeln: [RULES.md](RULES.md)

```
npm install
npm test            # Regeltests und Simulation mit 10.000 Partien
npm run typecheck
npm run simulate    # Simulation mit Statistik
```

## Stand

- **Phase 1 (Regel-Engine): fertig, 29.12.2026.** Code in `packages/engine`. Einstieg: `createGame`, `playerToAct`, `play`.
- **Offen:** die Annahmen am Ende von `RULES.md` beim Spieltest bestätigen.
- **Als Nächstes:** Phase 2, lokaler Modus.
