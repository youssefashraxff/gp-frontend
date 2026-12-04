# Design direction: "Modern workbench"

Replaces the first direction ("Research Island", Apple-style). The lead asked for a clean,
engineered, structured UI (4 Dec 2026), then for it to feel like a current chat app such as
ChatGPT or Claude, not a legacy tool (5 Dec 2026). Written with the ui-craft skill (brief →
reference lock → ledger → tokens). Tokens live in `src/styles/_tokens.scss`.

## Brief

|                 |                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Subject**     | A chat where a team of research agents studies a site in Egypt, live, and asks the expert when the data isn't enough.          |
| **Audience**    | Concept experts like Ali (check the output, answer questions), later non-experts. Laptop first, phone must work.               |
| **Job**         | Give a site → follow the research live → answer the questions → trust and edit the findings.                                   |
| **Feel**        | Modern, clean, structured. **Not** a legacy enterprise tool, **not** a sci-fi dashboard.                                       |
| **World**       | Current AI chat apps for the frame; engineering documents (numbered references, sheets) for the content.                       |
| **Signature**   | The **stage pipeline**: the six agents drawn as stages in run order, so you see what runs together and what waits.             |
| **Constraints** | No brand colour (black and greys only); the 3D assistant stays. Copy and content unchanged. Angular. Every claim has a source. |

## Reference lock

- **Primary direction:** current AI chat apps (ChatGPT, Claude): a quiet tinted sidebar with no
  line, a white centred conversation, grey user messages, a floating rounded composer, pill
  buttons and chips.
- **Preserve:** quiet chrome so the content leads · soft 1px lines on blocks, shadows only on what
  floats · Geist + Geist Mono · no brand colour: black and greys only, like ChatGPT.
- **Borrow only:** from engineering documents, the structure of the content: the stage pipeline,
  findings as a sheet, footnote-style numbered sources.
- **Role rules:** ink (black) = primary action, live, "needs you", focus · grey fill = your messages and
  selected rows · ink (#0D0D0D) = text and "done" marks · mono = numbers, coordinates, counts,
  source numbers.
- **Media strategy:** no stock photos. The map is the only imagery (Google satellite, or the
  dotted placeholder until a key is set).
- **Reject:** hard grey bands and boxy 4px corners (read as legacy) · glass · a dark capsule ·
  gradient washes · dark mode nobody asked for.

## Decision ledger

| Decision                                     | Source                         | Role                        | Why                                                                  |
| -------------------------------------------- | ------------------------------ | --------------------------- | -------------------------------------------------------------------- |
| Tinted sidebar, white chat, no sidebar line  | ChatGPT / Claude               | Structure                   | Surfaces separate areas quietly; the conversation is the hero        |
| Geist + Geist Mono                           | Current product UI type        | Sans = UI, Mono = data      | Modern and precise; Noto Sans Arabic covers Egyptian place names     |
| Radius 8 / 12 / 16 / 28, pill buttons        | ChatGPT / Claude               | Controls / wells / blocks   | Softer corners read current; nested radii stay consistent            |
| Grey user messages, floating composer        | ChatGPT / Claude               | Your input                  | Black stays for the main action, so it keeps its meaning             |
| Stage pipeline for the agents                | `AGENTS[].stage` in the model  | Live progress               | The run order is the product's logic; a flat grid hid it             |
| Status pill with one segment per agent       | Instrument readouts            | Live status, always visible | Same job as the old Island, in the same visual language as the rest  |
| Findings as a sheet, one row per agent       | Survey and spec sheets         | Compare agents at a glance  | Columns align, so numbers and sources line up across agents          |
| Numbered sources, grouped by agent           | Footnotes in technical reports | Every claim → its source    | A number is short and the same in the chat and the panel             |
| Question with conflicting facts side by side | The escalation's own `context` | Expert answers in one tap   | The conflict is the reason for the question; show it as a comparison |
| Phone: sidebar as a drawer                   | ui-craft responsive rules      | Navigation                  | The old icon rail took a fifth of a 390px screen                     |

## Tokens (summary)

- Neutrals: sidebar #F9F9F9 · content #FFFFFF · fill #F4F4F4 · hover and lines #ECECEC ·
  ink #0D0D0D · secondary #5D5D5D (6.2:1 on the sidebar) · marks and inputs #8A8A8A (3.3:1).
- Accent: none. "Accent" tokens are ink (#0D0D0D) and the light grey fill; red appears only for
  errors. (The lead removed the blue on 5 Dec 2026.)
- Type: 12 · 14 · 16 body · 18 · 20 · 24 · 28 · 32 · weights 400 / 500 / 600.
- Radius: 8 controls and rows · 12 wells · 16 blocks · 28 composer · full for buttons and chips.
- Motion: 100–250ms, ease-out, no springs. Reduced motion removes movement.
- Exception: the chat composer's resting outline is light (#DCDCDC) plus a shadow, like current
  chat apps; its placeholder, icons and send button identify it, and on focus the outline turns
  to the 3:1 input colour. Form inputs keep the 3:1 outline at rest.
