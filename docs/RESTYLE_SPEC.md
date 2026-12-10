# BriefReady modern UI restyle spec (source of truth for the restyle lanes)

This REPLACES the "marked-up paper" look (Literata serif, paper background, notebook margin, skewed highlighters, proofreader margin) entirely. Target: a modern 2026 product site/app in the style of Linear, Vercel, Raycast, Stripe, v0: clean, confident, lots of whitespace, crisp type, soft depth, subtle colour, smooth micro-interactions. Deadline Sun 13 Dec 10:00 IST.

## 0. Hard constraints (never break)
- Do NOT change: `src/pipeline.ts`, `src/core/*`, `src/examples.ts`, `api/*`, `src/state/*`, the LOGIC in `src/hooks/*` (adding a returned value is fine only if your task says so), or any test file.
- `OriginalPane`, `PointsPane`, `BriefEditor` keep their export names and prop types (tests render them with `renderToStaticMarkup`); optional new props are fine. Keep these strings in their markup: `"Snapped"`, `"Reason: value goes beyond the quote"`, `"Reason: hedged wording"`, `"Reason: two statements disagree"`, `"Overridden by you: ..."`, and escaped `&lt;script&gt;` output.
- No vitest jsdom environment; never touch `window`/`localStorage` during render of pipeline/core/panes (browser APIs only inside effects/handlers of new components).
- `STORAGE_KEY "briefready:state:v1"` and the persisted shape stay identical. Brief edit keys `"sectionIndex:lineIndex"`: do not insert or reorder brief lines.
- On mobile, keep all result panels MOUNTED (hide with CSS).
- Text only: never `dangerouslySetInnerHTML`, never render Markdown.
- Keep all aria-live regions, the skip link, `*:focus-visible`, labels on every control, 44px touch targets under 720px, `prefers-reduced-motion`.
- Dependencies: only Fontsource fonts (`@fontsource-variable/geist`, `@fontsource-variable/geist-mono` are installed). NO Tailwind, UI kits, CSS-in-JS, animation or icon libraries. Icons are small inline SVG components in `src/components/icons.tsx` (1.5px stroke, 16-20px, `aria-hidden`).
- All colours, spacing, radii, fonts, shadows come from CSS variables in `tokens.css`.
- Do not commit. agy allowed commands: `npm test`, `npx tsc -b`, `npm run lint`.

## 1. CSS structure (final)
```
styles/tokens.css      design tokens only (:root, [data-theme="dark"])
styles/base.css        reset, typography, focus, utilities, reduced motion
styles/components.css  buttons, inputs, badges, cards, tabs, toasts, skeletons, kbd
styles/landing.css     header, hero, examples, how-it-works, footer
styles/workspace.css   results layout, panes, brief, questions, reply, drawer, mobile bar
```
Imported in that order from `main.tsx`. During the build, parallel lanes write into `src/styles/parts/<name>.css` (listed in each task) and a final lane merges them into the five files; old files get emptied then deleted by the orchestrator.

## 2. Design system
**Font:** Geist (`@fontsource-variable/geist`, family name `'Geist Variable'`) for everything; Geist Mono (`'Geist Mono Variable'`) only for keyboard hints and reply codes like `1b 2a`. `font-feature-settings: "ss01","cv11"` where supported; `-webkit-font-smoothing: antialiased`.
**Type scale (desktop/mobile):** hero 60/40px weight 650 letter-spacing -0.035em line-height 1.05; h2 30/24px -0.02em; h3 18px 600; body 15px/1.6; small 13px; micro 12px. Text max 65ch. Sentence case.
**Colours (light):** `--bg #FFFFFF` page; `--bg-subtle #FAFAFA` sections/workspace; `--surface #FFFFFF` cards; `--border #EAEAEA`; `--border-strong #D4D4D8` inputs; `--text #0A0A0A`; `--text-muted #52525B`; `--text-subtle #71717A`; `--brand #4F46E5`; `--brand-hover #4338CA`; `--brand-soft #EEF2FF`.
Label colours (text / bg / border): Confirmed `#047857 / #ECFDF5 / #A7F3D0`; Unclear `#B45309 / #FFFBEB / #FDE68A`; Missing `#BE123C / #FFF1F2 / #FECDD3`; Excluded `#52525B / #F4F4F5 / #E4E4E7`; Hedged and Conflict `#7C3AED / #F5F3FF / #DDD6FE`.
**Dark mode:** theme toggle (sun/moon icon) in the header; respects `prefers-color-scheme` by default; the choice is stored under a NEW key `briefready:theme` (try/catch); `[data-theme="dark"]` on `<html>`. Dark tokens: bg `#09090B`, subtle `#0F0F12`, surface `#111114`, border `#27272A`, text `#FAFAFA`, muted `#A1A1AA`, brand `#818CF8`, and darker translucent versions of the label colours (contrast >= 4.5:1 for text).
**Shape/depth:** radius 8px (inputs, buttons), badges 999px, 12px cards, 16px hero input/drawer. Shadows: `--shadow-sm: 0 1px 2px rgba(0,0,0,.05)`; `--shadow-md: 0 1px 2px rgba(0,0,0,.04), 0 4px 12px rgba(0,0,0,.06)`; `--shadow-lg: 0 8px 30px rgba(0,0,0,.08)`. Focus ring: `0 0 0 3px color-mix(in srgb, var(--brand) 25%, transparent)` plus brand border.
**Spacing:** 4, 8, 12, 16, 20, 24, 32, 40, 56, 80, 120. Container 1200px; workspace up to 1360px; 24px gutters (16px mobile).
**Motion:** 150-200ms ease-out hover/press; buttons lift 1px with shadow on hover, press scales 0.98. One page-load moment: hero fades up (opacity + 8px, 400ms). Results appear with a 200ms fade; skeleton shimmer while loading. `prefers-reduced-motion` disables all of it.

## 3. Landing / empty state (first impression)
- Sticky header (64px, white at 80% + backdrop-blur, bottom hairline on scroll): logo mark + "BriefReady" left; "How it works", "GitHub", theme toggle right.
- Hero (soft radial brand glow + faint dotted grid, masked): pill badge "AI proposes · code verifies"; h1 "Turn vague client messages into briefs you can quote on."; sub "Paste a WhatsApp or email request. Get what's confirmed, what's unclear, what's missing, and the questions to send back."
- Large prompt box (16px radius, shadow-lg, focus ring glow): textarea "Paste the client's message..."; bottom row: lock icon "Contacts are masked before sending", character count while typing, `⌘/Ctrl ↵` kbd hint, primary button "Analyse message". "Clear" is a ghost icon button INSIDE the box, visible only when there is text. `⌘/Ctrl+Enter` analyses.
- "Try:" pill chips with tiny icons for the 4 examples (Bakery website, Build a modern website quickly, E-commerce, Hinglish gym). Clicking fills the box and runs the preview step (keep the existing example handler).
- The masked-text preview opens INSIDE the same card as an expanding section: masked items as small badges (phone, email, ...), masked text in a soft inset box, buttons "Edit" (ghost) and "Send and analyse" (primary; keep the word "Send").
- Loading: keep the real steps (masked, rules, AI proposing, code verifying) as a vertical step list with spinner/check icons next to skeleton cards of the workspace.
- How it works: 4 cards in a row (icon in a soft brand square, title, one line): Paste / See what's confirmed / Ask the client / Apply their reply. Trust row: "Every confirmed point quotes the client", "Nothing stored", "Works without AI (rules fallback)". Footer small, two columns: "Built for TryHackingMe 2026 by Team Creed" | GitHub link https://github.com/Ratnesh-101/briefready and How it works. The footer must keep the text "AI proposes, code verifies. Nothing is stored on a server. Remove client names before pasting."

## 4. Results workspace
After analysis the hero collapses smoothly into a compact header with the request minimised ("Edit request" button) and the workspace appears on `--bg-subtle`.
- Summary bar (card): title (e.g. "Brief"), badges [Confirmed n] [Unclear n] [Missing n] [Vague n] with icons + words, "v1 · AI verified" (or the rules-only state), actions: "Your estimate" (lock icon), "Copy brief" split button (menu: Plain text / Markdown), "Edit request".
- Layout: >= 1280px three columns: source (360, sticky) | main (fluid) | ask (380, sticky). 768-1279px: two columns (main + ask), source collapsible at the top. < 768px: single column with the segmented tabs (keep existing tab ids tab-*/panel-*, roles and arrow/Home/End keys) and a sticky bottom action bar ("Copy questions" / "Apply reply"). Segmented control tabs [Review][Brief][Questions][Reply] at <= 1279px.
- Badges: soft pill badges, icon + word (check-circle Confirmed, help-circle Unclear, alert-circle Missing, minus-circle Excluded, wave Hedged, arrows Conflict). Never colour alone.
- OriginalPane: text with soft coloured highlight backgrounds (no skew, no wavy underline gimmicks; vague terms get a subtle dotted underline), legend of the badge types.
- Point rows (PointsPane): clean list in a card with dividers; category small muted; value 15px semibold; client quote as a quoted line with a 2px left border in the label colour; reason as muted small text; override as a ghost "Change label" button; "Snapped" as a small badge. Group "Missing decisions" at the top with a count (each row links to its question: "Ask -> Q2"). Each decision shows once; `ChecklistView` stays unrendered.
- Brief (BriefEditor): modern doc style (Notion/Linear): section titles, borderless text lines that get a subtle background on hover and a focus ring on edit; "To be confirmed" lines as a dashed Missing-coloured pill. v1/v2 as a segmented control.
- Questions (QuestionsView): chat preview card with a WhatsApp-like bubble (`#DCF8C6` light / `#005C4B` dark with white text) showing the exact copied message; primary "Copy for WhatsApp". Copied text must equal `formatQuestionsMessage` output.
- Reply (ReplyBox): mono input, placeholder `1b 2a 3c`, "Apply reply", "Try a sample reply" link filling `1b 2b 3a 4b 5b 6b`. After applying: toast "Reply applied: N answered, M open"; changed brief lines get an "Updated" badge and a brief highlight; unparsed tokens in an amber callout "Not understood: zz, 9q. These stay open; nothing is guessed."
- Fallback (AI unavailable): amber banner at the top of the workspace with icon, explanation "Rules-only mode: vague terms and dates were checked; AI extraction and questions were skipped." and a "Try AI again" button.
- Scope Spread: hidden until results; "Your estimate" opens a right-side drawer/sheet (overlay with blur backdrop, Escape closes, focus trapped and returned) with presets as a segmented control, rate inputs, a clean range bar (min-max with labels), rupee values and the budget warning; footer "Private: never included in anything you copy."
- Toasts: bottom-right small card with icon, auto-dismiss 2.5s, also announced via an aria-live region.
- Empty/error states: icon + one-line explanation + action button.

## 5. Copy
Hero/sub/badge as above. Primary button "Analyse message"; preview button "Send and analyse". Action names consistent ("Apply reply" -> "Reply applied", "Copy brief" -> "Copied").
