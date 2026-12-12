# Behaviour specs

What the desktop launcher must do, one Given/When/Then file per feature,
in the format and with the rules of the server's specs
(afterhours-crew/afterhours-2015, `specs/README.md`):

- The specs are the source of truth. Code does what a spec says; tests
  check that it does, and cite the scenario above each test
  (`// Spec: GUI-CMP-004`, or `// Spec: GUI-CMP-004 (partly: ...)`).
- Only the owner approves a file: in chat, for its exact version. A file
  whose first line says `# Status: DRAFT (not approved)` binds nobody yet.
- An approved file changes only through a proposal the owner approves
  (`specs/proposals/<name>.md`).
- Each scenario has one tag, `@GUI-AREA-number`, never changed or reused,
  and an evidence comment above it saying where the rule comes from.

## Files

```
specs/README.md                          this guide
specs/profiles/launcher-profiles.feature local launcher identities (GUI-PRO)
specs/story/prologue.feature             browsing saved objectives (GUI-STY)
specs/components/game-components.feature a game's components (GUI-CMP)
```

The architecture the components follow, the API between the launcher and a
game, is in docs/GAME-MODULES.md ("The component API").
