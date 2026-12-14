# Round 3 test sets

Written on 15 Dec 2026, before the Round 3 window and before any code for the three improvements. No app code changed with them.

| File | Content | Provenance |
|---|---|---|
| `type-labels.json` | Project type for the 20 Study D requests | Copied from the existing `project_type` in `eval/stimuli.json` (`design` written as `design_branding`) |
| `replies-freetext.json` | 40 client replies (14 English, 13 mixed, 13 Hinglish), 131 expected answers | Drafted by an AI coding agent, checked by a second AI (one change, T33). **Not human-reviewed** |
| `fresh-requests.json` | 12 new requests with expected status for 9 decisions | Invented and labelled by an AI agent run in an empty folder, without access to this repository. **Synthetic and not human-reviewed** |

## How to read results measured on these
- AI also writes the code, so these are not independent of an AI's habits. Building agents must not be given the reply or request files.
- A date given for the free-text deadline question has no option letter. It is listed as unmatched; applying it to the deadline question is not a wrong option.
- Any later change to a file must be logged here with the reason, and results must say which version was used.

## SHA-256 (LF line endings)
- `type-labels.json`: `4e751e9750165f8b98560be4022af5d26a255c989e887e5acb980df07149b921`
- `replies-freetext.json`: `5e3c4e80b391c5b20c2d52c5dca00c9195b788c76bf66837db3ceef795d7475b`
- `fresh-requests.json`: `f020b49acac3756debf974d0e43406f2e8602ba2cf994c0e1d1faf509ff18e18`
