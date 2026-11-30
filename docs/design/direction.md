# Design direction: "Research Island"

Plan task E1. Written with the ui-craft skill (brief → reference lock → ledger → tokens) before
any UI code. Tokens live in `src/styles/_tokens.scss`.

## Brief

|                 |                                                                                                                                                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Subject**     | A chat where a team of research agents studies a site in Egypt, live, and asks the expert when the data isn't enough.                                                                                                               |
| **Audience**    | Concept experts like Ali (check the output, answer questions), later non-experts. Laptop first.                                                                                                                                     |
| **Job**         | Give a site → follow the research live → answer the questions → trust and edit the findings.                                                                                                                                        |
| **Feel**        | Calm, precise, alive. **Not** a data dashboard, **not** sci-fi neon.                                                                                                                                                                |
| **World**       | Apple software craft: Messages, Live Activities, the Dynamic Island, widgets, glass chrome.                                                                                                                                         |
| **Signature**   | The **3D assistant** (a glossy sphere whose face shows the system's state) and the **Research Island**: a black capsule at the top of the chat, like the Dynamic Island, that shows the live agent and expands into the agent tree. |
| **Constraints** | Black, white and greys + one orange accent (lead's direction). Angular. Every claim has a source.                                                                                                                                   |

## Reference lock

- **Primary direction:** Apple's current apps (iOS / macOS 26): Messages-style chat, Live
  Activities, widgets, floating glass chrome.
- **Preserve:** light grey canvas (#F5F5F7) · floating translucent sidebar and composer · SF Pro
  with tight tracking and big semibold titles · pill controls · a black capsule (Island) as the
  only dark surface.
- **Borrow only:** Nomi AI's in-chat result cards with a source link on each item; the
  "Hey Martin" phone reference's centred greeting under a hero object.
- **Role rules:** ink = text and the one primary action · orange = live / needs you / selected
  source, never a surface · white = content · glass = chrome only (sidebar, composer, inspector),
  never under body text that changes.
- **Media strategy:** no stock photos. The 3D assistant is the hero; the map is the only
  imagery, and it is real (Google satellite) or an honest placeholder.
- **Reject:** flat bordered cards everywhere (the first build's problem) · serif display ·
  gradient washes · indigo · dark mode nobody asked for.

## Decision ledger

| Decision                                          | Source                                    | Role                          | Why                                                                                     |
| ------------------------------------------------- | ----------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------- |
| Canvas #F5F5F7, content white                     | Apple apps                                | Depth by surface, not borders | Cards separate by light, not lines                                                      |
| SF Pro (system) → Inter fallback                  | Apple HIG "default to the system font"    | All text                      | Optical sizing and tracking for free on Mac; Inter is the closest open face             |
| One family, no serif                              | Reference lock                            | —                             | Apple style is one family in many weights                                               |
| Orange #E8590C (marks), #C2410C (text)            | Lead: "black, grey, small orange details" | Live, needs you, selected     | Passes 3:1 / 4.5:1                                                                      |
| Research Island                                   | Dynamic Island / Live Activities          | Live status, always visible   | The run is the product; status shouldn't scroll away                                    |
| Findings as widgets (bento)                       | iOS widgets                               | One agent each; numbers big   | Scannable; a number is the claim, its source sits under it                              |
| Questions as messages with pill choices           | Generative-UI chat components             | Expert answers in one tap     | The question lives where the conversation is                                            |
| 3D assistant = avatar-lab face on a shaded sphere | Lead (avatar-lab, "must be 3D")           | State feedback                | Eyes and head turns come from the engine; light, rim and contact shadow give the volume |
| Springs, no bounce; one entrance per message      | Apple "Designing Fluid Interfaces"        | Feedback, continuity          | Calm, and fast to read                                                                  |

## Tokens (summary)

- Neutrals: canvas #F5F5F7 · surface #FFFFFF · fill #E8E8ED · line rgba(0,0,0,.08) · ink
  #1D1D1F · secondary #6E6E73 · tertiary (marks only) #86868B.
- Accent: #E8590C marks · #C2410C text · #FFF4EC tint.
- Type: 12 / 13 / 15 / 17 / 22 / 28 / 40 / 56 · weights 400 / 500 / 600 · tracking −0.035em
  at 56, −0.02em at 28, 0 at 15–17.
- Radius: 8 controls · 14 items · 22 cards · 28 composer · full for pills.
- Glass: white 72% + blur 24 + saturate 180% + 1px white top edge. Solid white under
  `prefers-reduced-transparency`.
