# BriefReady frontend redesign spec (source of truth for the redesign lanes)

> **Historical (Round 2, 13 Dec 2026).** This was the working spec for the Round 2 redesign and is kept as a record. It no longer describes the current app: Round 3 changed the results layout (two columns at 1024px and wider, Evidence area closed by default), added the project-type chip and the scope pack, and added new design tokens; the fonts named below are not the ones in use (the app uses Geist). For the current design see [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`SUBMISSION.md`](SUBMISSION.md).

Goal: judges open the live link cold and decide in 10 seconds. The logic works and is tested; only the frontend is redesigned. Deadline Sun 13 Dec 10:00 IST.

## 0. Hard constraints (never break)

**Do not change:** `src/pipeline.ts`, `src/core/*`, `src/examples.ts`, `api/*`, any test file, the `/api/analyse` request body `{request}`.

**Tests depend on the UI:**
- `src/pipeline.test.ts` imports `OriginalPane`, `PointsPane`, `BriefEditor` by **named export with their current props** and calls `renderToStaticMarkup`. Keep export names and prop types. Adding **optional** props is fine.
- These rendered strings must stay: `"Snapped"`, `"Reason: value goes beyond the quote"`, `"Reason: hedged wording"`, `"Reason: two statements disagree"`, `"Overridden by you: ..."`, and escaped `&lt;script&gt;` output in OriginalPane and BriefEditor.
- `qa/no-window.test.ts` needs vitest's node environment: do **not** add a vitest config with `environment: "jsdom"`; never import `window`/`localStorage` into pipeline/core.

**State and data:**
- `STORAGE_KEY = "briefready:state:v1"` and the `PersistedState` shape stay identical (renaming fields or `SpreadMode` values silently drops saved drafts).
- Brief edits are keyed `"sectionIndex:lineIndex"`: do not insert or reorder brief lines.
- Keep `analysedText = previewText` (the masked text); highlights rely on it.
- Do not reimplement override logic (`handleToggleOverride` deletes the override when it equals the base label and clears briefEdits).
- Reply flow: replyText clears only when answers > 0; `briefVersion` goes to v2; ReplyBox is disabled when `activeQuestions` is empty (fallback mode).
- On mobile all panels must stay **mounted** (hide with CSS), or PointsPane/SpreadPanel lose local state.
- SpreadPanel's drafts-reset effect is load-bearing; leave it.

**Engineering rules:**
- Runtime deps: only `@fontsource-variable/literata` and `@fontsource-variable/hanken-grotesk` (already installed). No UI kits, Tailwind, CSS-in-JS, icon libraries, animation libraries. Marks/icons are inline SVG or text with `aria-hidden` plus a visible word.
- No requests to Google Fonts or any CDN.
- All user/AI text rendered as JSX text or `value=`; never `dangerouslySetInnerHTML`, never Markdown rendering.
- All colours, spacing, radii and fonts come from CSS variables.
- Do not commit. Run only `npm test`, `npx tsc -b`, `npm run lint` (oxlint) when your task says so.

## 1. Refactor steps (app working after each)
1. `src/state/persistence.ts`: move `STORAGE_KEY`, `PersistedState`, `loadPersistedState`, save helper, `parsePersisted*`, `clonePreset` from App.tsx **verbatim**.
2. `src/hooks/useBriefState.ts`: persisted state, the save effect and the memo chain (`basePipeline -> v1Result -> computedResult -> spreadInput, spread, clientBudgetMax, spreadBudgetWarning, activeQuestions`) plus override, reply, edit and spread handlers. Same return values.
3. `src/hooks/useAnalysis.ts`: `handlePreparePreview`, `handleSendAndAnalyse`, `isLoading/errorMsg/aiNotice`; keep the exact reset lists from the current send and clear handlers.
4. Layout components: `SiteHeader`, `RequestInput`, `PreviewBox`, `StatusRegion` (keep aria-live), `SummaryStrip`, `Workspace`, `ResultsTabs` (keep `tab-*`/`panel-*` ids and arrow/Home/End keys), `SiteFooter`. App.tsx under ~150 lines.
5. CSS split: `src/styles/tokens.css` (`:root` variables), `base.css`, then one CSS file per component, imported in order from `main.tsx`. Keep existing class names first, then restyle.
6. Then the redesign.

## 2. Information architecture

**Kill the duplication.** Missing items appear three times today (PointsPane, ChecklistView, brief). New rule: the **brief sheet is the single ledger of decisions**. Remove `ChecklistView` from the layout (keep the file and export). Hide PointsPane's separate "Missing scope items" list and separate "Vague terms" list in the workspace via a new OPTIONAL prop (default unchanged so tests still pass); vague terms are shown inline in the source text instead.

**Empty state (first screen):**
```
BriefReady
Turn a vague client message into a quote-grounded, code-checked brief and the questions to send back.
[ Paste client message (WhatsApp, email or notes) ]  textarea, placeholder = start of the bakery example
Try an example: [paper-strip chips with the first words of each example]
Contacts are masked before anything is sent.   [Check this message]
How it works: 1 Paste  2 Review what's confirmed  3 Ask the client  4 Apply their reply
```
- Clicking an example chip fills the textarea and moves straight to the preview step.
- No Scope Spread panel and no empty results card before analysis.

**Preview step:** inline under the textarea: the masked text (masked items shown as chips like `[phone]`), editable, with buttons **Send and analyse** and **Edit original**. The existing Playwright script clicks by the substring "Send", so keep "Send" in that label.

**Loading:** real progress only: "Masked -> Rules checked -> AI proposing points... -> Code verifying..." (last two reflect the actual fetch and verification). Skeleton of the workspace. Inputs locked.

**Results, >= 1280px: three columns, evidence -> brief -> client.**
- Steps strip: Request, Review, Ask, Reply; header has [Copy brief] and a "Your estimate" button.
- Summary strip: "3 confirmed, 4 unclear, 6 missing, 3 vague terms; 6 questions ready", plus "Brief v1" and AI status.
- SOURCE (~340px, sticky): the client message with highlighter quotes, vague words underlined, legend.
- BRIEF SHEET (~640px): margin marks column + brief lines; Evidence section (PointsPane restyled); "Your terms" collapsed.
- ASK THE CLIENT (~360px, sticky): WhatsApp bubble with the multiple-choice questions, [Copy for WhatsApp]; below it the client's reply (incoming bubble), [Apply reply], [Try a sample reply].
- 1024-1279px: two columns (source | sheet); the Ask rail moves below the sheet.
- < 768px: summary line, then the existing tabs restyled as **index tabs on the sheet's top edge** (Original, Points, Brief, Questions), and a sticky bottom button for the next step ("Send questions", "Apply reply").
- Clicking a highlighted quote in the source highlights its point and brief line, and vice versa.
- Brief lines for Unclear/Missing decisions link to their question ("-> Q2").

**After a reply is applied (v2):** "Reply applied: 3 answered, 0 still open" with [v1 | v2] toggle; changed lines show margin mark "v2", the old value struck in pencil colour, the new value in ink, evidence as a highlighter clip of the reply token ("1b", from reply). Status text goes to the aria-live region. A partly unparsed reply shows an amber note above the reply box: "Applied 2. Not understood: "4z", "maybe". These stay open; nothing is guessed." (keep the existing unresolved list and reply-status live region).

**AI unavailable (fallback):** amber strip in the summary: "Rules-only mode: vague terms and dates were checked; AI extraction and questions were skipped." with a **Try AI again** button. The brief still renders; the Ask rail says "No questions in rules-only mode."

**Errors:** inline at the field they belong to, saying what happened and what to do. No apologies.

**Scope Spread:** hidden until results exist. Then a "Your estimate" button in the header opens a right-side drawer (or a panel below the sheet on mobile) with presets, rates, the meter and the budget warning. Footer text in the drawer: "Private: never included in anything you copy." When a preset is on, the Ask rail shows "Ordered by effort impact".

## 3. Visual identity: "The marked-up brief"

A freelancer going over a client's message with a highlighter and a ballpoint pen. Cool carbon-copy paper, ballpoint-blue ink. **The one bold element is a margin of proofreader's marks** on the brief sheet; everything else stays quiet.

**Marks (always mark + word, never colour alone):** `✓ Confirmed`, `? Unclear` (wavy-circled), `^ Missing` (insert caret), Excluded = struck text, `~ Hedged`, `⇄ Conflict`. The same marks appear in the sheet margin, point rows, legend and summary counts. They replace the current pastel pills.

**Colour tokens:**
| Token | Hex | Use |
|---|---|---|
| `--paper` | `#F1F3F8` | app background |
| `--sheet` | `#FFFFFF` | documents |
| `--ink` | `#1B2559` | body text |
| `--pen` | `#2F44C8` | primary actions, links, margin rule |
| `--pencil` | `#4F5878` | secondary text, notes |
| `--rule` | `#C9CEDD` | hairlines |
| Confirmed | text `#0E5A3A`, highlight `#C9F2D9` | |
| Unclear | text `#7A4A00`, highlight `#FFE98A` | |
| Missing | text `#9B1450`, highlight `#FFD3E6` | |
| Hedged | text `#8A3B00`, highlight `#FFDCC2` | |
| Excluded | text `#5B6178`, 1.5px ink strike, no fill | |
| WhatsApp bubble | `#D9FDD3` with text `#111B21` | |
No dark mode.

**Typography:** Literata (400, 400 italic, 600) for the document voice (brief, quotes, the client message, section headings); Hanken Grotesk (500, 700) for the interface (buttons, labels, tabs). Import with `@fontsource-variable/literata/wght.css`, `@fontsource-variable/literata/wght-italic.css`, `@fontsource-variable/hanken-grotesk/wght.css`; font-family names `'Literata Variable'` and `'Hanken Grotesk Variable'` with system fallbacks. Scale: mark words 13px/1.4; UI 15px/1.5; document body 17px/1.65 (16px mobile); section headings Literata 600 21px/1.3; page title Hanken 700 28px/1.2 (24px mobile). Document text max 68ch. Sentence case everywhere; no ALL-CAPS labels. The client's own words are always Literata italic.

**Shape and space:** spacing scale 4, 8, 12, 16, 24, 32, 48, 72. Radii: sheet 2px; buttons/inputs 6px; chat bubbles 14px with one 4px tail corner; highlights 0 (angled ends via skew). Only the brief sheet casts a shadow (`0 1px 0` + `0 8px 24px` at ~6% ink). The sheet has a ruled left margin: a 1.5px pen-blue double line (3px gap), like a school notebook, 64px margin column on desktop, 40px on mobile.

**Components:**
- Highlighter quote: fill covering ~0.15em-0.9em of the text height, skewed -6deg, same look in the source and in every evidence quote. Unclear quotes also get a wavy underline; Excluded a strike.
- Point row (PointsPane restyled as the sheet's "Evidence" section): mark + word in the margin; category Hanken 500 pencil; value Literata 600; quote as a highlighter clip; reason as a pencil note in Literata italic starting "Why:" (keep the tested "Reason: ..." strings in the markup); override as a text button that says what it does ("Mark as Unclear").
- Brief (BriefEditor): keep the inputs and keys, style them like lines of a document: no visible boxes, a 1px dashed underline only on hover/focus. Missing/unclear lines show `^ Pages / size: to be confirmed` in the Missing colour. "Your terms" collapsed by default.
- Questions (QuestionsView): replace the readonly textarea with a WhatsApp-style outgoing bubble showing the questions as real lines, generated from the same data; **Copy for WhatsApp** copies exactly the `formatQuestionsMessage` output.
- Reply (ReplyBox): directly under the questions, styled as an incoming white bubble, placeholder "1b 2a 3c", button **Apply reply**, plus **Try a sample reply** that fills `1b 2b 3a 4b 5b 6b`.
- Buttons: primary = pen-blue fill, white Hanken 700, 44px tall, 6px radius; secondary = white with 1.5px ink border. Verbs only; no arrows or icons on buttons.
- Example chips: small paper strips (white, 1px border, 2px radius) with the first words of each example in Literata italic.
- Spread meter: horizontal rupee ruler with ticks; the estimate as a ballpoint bracket from low to high with figures above the ends; presets as tick-box options; lock note "Private: never sent to the client."

**Motion (one moment):** after results load, the highlighter sweeps across each quote that passed verification in the source, in reading order: 280ms each (clip-path), 70ms stagger; then the margin marks fade in (150ms each). Override -> the mark redraws (120ms); copy -> button text "Copied" for 1.5s plus aria-live text; reply applied -> changed lines pulse once (600ms). `prefers-reduced-motion: reduce` -> everything appears in its final state.

**Avoid:** pastel pill badges, identical rounded grey cards, gradient washes, ALL-CAPS eyebrow labels, monospace labels, arrows in button text, middle-dot strings as decoration.

## 4. Copy
- Title "BriefReady". Subtitle "Turn a vague client message into a quote-grounded, code-checked brief and the questions to send back."
- Footer: "AI proposes, code verifies. Nothing is stored on a server. Remove client names before pasting." + GitHub link.
- Same action name throughout a flow (button "Apply reply" -> status "Reply applied"; "Copy brief" -> "Copied"). Sentence case, plain verbs, no filler.

## 5. Accessibility floor
- Keep `*:focus-visible` styles, the skip link and `main tabIndex=-1`. Keep aria-live regions: `.status-region`, `.sr-status`, `reply-status`, `.spread-meter-box`.
- Every control has a `<label htmlFor>` or `aria-label`. DOM order = visual order; no positive tabIndex.
- 44px touch targets below 720px. Text contrast >= 4.5:1; labels never colour-only.
- Responsive from 360px to 1920px; no horizontal scroll.
