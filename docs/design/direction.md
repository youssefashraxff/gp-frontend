# Design direction: "Engineered workbench"

Replaces the first direction ("Research Island", Apple-style) after the lead asked for a clean,
engineered, structured UI (4 Dec 2026). Written with the ui-craft skill (brief → reference lock →
ledger → tokens). Tokens live in `src/styles/_tokens.scss`.

## Brief

|                 |                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Subject**     | A chat where a team of research agents studies a site in Egypt, live, and asks the expert when the data isn't enough. |
| **Audience**    | Concept experts like Ali (check the output, answer questions), later non-experts. Laptop first, phone must work.      |
| **Job**         | Give a site → follow the research live → answer the questions → trust and edit the findings.                          |
| **Feel**        | Clean, engineered, structured. **Not** a soft consumer app, **not** a sci-fi dashboard.                               |
| **World**       | Site studies and engineering documents: survey sheets, drawing title blocks, numbered references, graph paper.        |
| **Signature**   | The **stage pipeline**: the six agents drawn as stages in run order, so you see what runs together and what waits.    |
| **Constraints** | The lead's blue accent and the 3D assistant stay. Copy and content unchanged. Angular. Every claim has a source.      |

## Reference lock

- **Primary direction:** technical documentation and engineering tools: flush panels split by
  hairlines, small radii, a monospace face for measurements.
- **Preserve:** white work area between two light grey side panels · hairlines, not shadows ·
  4–8px corners · IBM Plex Sans + Mono · blue only for actions, selection, live and "needs you".
- **Borrow only:** footnote-style numbered references from technical reports (sources [1], [2]…).
- **Role rules:** blue = primary action, your messages, selection, live, "needs you", focus ·
  ink (#14181F) = text and "done" marks · mono = numbers, coordinates, counts, source numbers ·
  shadows only on things that float over content (sheets, drawers, popovers).
- **Media strategy:** no stock photos. The map is the only imagery (Google satellite, or the
  graph-paper placeholder until a key is set).
- **Reject:** floating rounded cards with soft shadows · glass · pills on buttons · a dark
  capsule · gradient washes · dark mode nobody asked for.

## Decision ledger

| Decision                                     | Source                            | Role                        | Why                                                                  |
| -------------------------------------------- | --------------------------------- | --------------------------- | -------------------------------------------------------------------- |
| Flush panels split by 1px lines              | Engineering tools, the lead's ask | Structure                   | Lines show where one area ends without competing with content        |
| IBM Plex Sans + Plex Mono                    | Drawn for IBM's engineering docs  | Sans = UI, Mono = data      | Technical character; Plex Sans Arabic covers Egyptian place names    |
| Radius 4 / 6 / 8                             | Machined objects, not soft ones   | Controls / rows / blocks    | Small corners read precise; one radius per level                     |
| Stage pipeline for the agents                | `AGENTS[].stage` in the model     | Live progress               | The run order is the product's logic; a flat grid hid it             |
| Status bar with one segment per agent        | Instrument readouts               | Live status, always visible | Same job as the old Island, without a second visual language         |
| Findings as a sheet, one row per agent       | Survey and spec sheets            | Compare agents at a glance  | Columns align, so numbers and sources line up across agents          |
| Numbered sources, grouped by agent           | Footnotes in technical reports    | Every claim → its source    | A number is shorter than a title and the same in chat and panel      |
| Question with conflicting facts side by side | The escalation's own `context`    | Expert answers in one tap   | The conflict is the reason for the question; show it as a comparison |
| Phone: sidebar as a drawer                   | ui-craft responsive rules         | Navigation                  | The old icon rail took a fifth of a 390px screen                     |

## Tokens (summary)

- Neutrals: canvas/side panels #F5F6F8 · content #FFFFFF · fill #EEF0F3 · line #E3E6EA ·
  ink #14181F · secondary #565E6B (6.0:1 on canvas) · marks #7D8592 (3.4:1, non-text only).
- Accent: #0071E3 fills · #0066CC text · #EAF2FD tint.
- Type: 12 · 14 · 16 body · 18 · 20 · 24 · 28 · 32 · weights 400 / 500 / 600.
- Radius: 4 controls · 6 rows · 8 blocks · full only for status dots.
- Motion: 100–250ms, ease-out, no springs. Reduced motion removes movement.
