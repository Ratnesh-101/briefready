# BriefReady clone check — 17 Dec 2026

## Executive result

**Overall: INCOMPLETE / BLOCKED.** I could not complete the requested clean-clone test because this execution environment cannot resolve `github.com`. The clone command failed before creating the destination directory, so there was no working tree in which to install dependencies, start Vite, open a browser, run npm scripts, or exercise the app. I did not substitute GitHub-hosted CI results for local command output.

After the clone failed, I used read-only GitHub repository metadata/file reads to perform the parts that can be checked without a checkout: README and submission-document path references, the tracked file tree, package scripts, and the environment-variable names in the relevant API/evaluation files. These checks are not a substitute for following the README in a fresh clone.

- Repository inspected: `Ratnesh-101/briefready`
- Base: `main`
- Check branch: `codex/readme-clone-check`
- No `.env.local` was read, printed, created, or used.
- No real OpenAI key was used.
- No source, API, evaluation, QA, or application files were changed.
- No README or `docs/*.md` fixes were committed because the runtime claims could not be verified safely in this environment.

## A. Step-by-step results

| Requested step | Result | Exact command / evidence |
| --- | --- | --- |
| Clone into a new empty folder | **FAIL — blocked by DNS/network** | `git clone --depth 1 --branch main https://github.com/Ratnesh-101/briefready.git /tmp/briefready-clone-check` → `Cloning into '/tmp/briefready-clone-check'...` then `fatal: unable to access 'https://github.com/Ratnesh-101/briefready.git/': Could not resolve host: github.com`. Checked afterward: destination directory was not created. |
| Confirm local tool versions | **PASS** | `git --version` → `git version 2.47.3`; `node --version` → `v22.16.0`; `npm --version` → `10.9.0`. |
| `npm install` | **NOT RUN** | No checkout/package-lock in the requested clean folder. No install output exists. |
| `npm run dev`, open app, rules-only main journey | **NOT RUN** | No checkout or browser session. The bakery analysis, copy questions, sample reply, apply reply, and Scope pack journey were not exercised. |
| `npm test` | **NOT RUN** | No local test output. README line 213 and docs/SUBMISSION.md lines 202/372 provide historical claims only; they were not treated as this run's result. |
| `npm run lint` (oxlint) | **NOT RUN** | No local lint output. docs/SUBMISSION.md line 203 says it exited 0 on 14 Dec and was not rerun for that document update; that is not a current verification. |
| `npm run build` | **NOT RUN** | No local build output. The script exists in `package.json` (`tsc -b && vite build`), but no build was run. |
| `npm run eval` | **NOT RUN** | Listed in README; no local evaluation output. No live evaluation or model call was attempted. |
| `npm run qa:accessibility` | **NOT RUN** | Script exists in `package.json`; requires a runnable local app/browser environment. |
| `npm run qa:keyboard` | **NOT RUN** | Script exists in `package.json`; requires a runnable local app/browser environment. |
| `npm run qa:screenshots -- <site-url> <output-directory>` | **NOT RUN** | Script exists in `package.json`; no browser run or screenshots were produced. |
| Full-stack `npx vercel dev` | **NOT RUN — intentionally out of scope** | The requested journey is frontend-only rules mode. No API key or secret was used. |
| Bad-input and persistence checks | **NOT RUN** | Empty, one-character, 20,000-character, script-tag, emoji-only inputs; double-click; and refresh-mid-journey were not tested in a live app. |

### Exact environment output

The only local environment commands run were:

```text
$ git --version
git version 2.47.3

$ node --version
v22.16.0

$ npm --version
10.9.0

$ git clone --depth 1 --branch main https://github.com/Ratnesh-101/briefready.git /tmp/briefready-clone-check
Cloning into '/tmp/briefready-clone-check'...
fatal: unable to access 'https://github.com/Ratnesh-101/briefready.git/': Could not resolve host: github.com
```

There are no “last 15 lines” for the npm/QA commands because none of those commands ran. Reporting fabricated or remote-CI output as local output would be misleading.

## B. README / docs mismatches and audit findings

### Proven documentation inconsistencies

| File and line | Finding | Evidence / impact |
| --- | --- | --- |
| `README.md:213` | The test paragraph says **5** expected-fail tests are listed, then says removing `R3-BUG-open-5` leaves **4** expected-fail tests. | `README.md:162`, `:307`, and `:319` instead say **2** expected-fail tests. `docs/SUBMISSION.md:202`, `:372`, `:424`, and `:500` also say **2**. The documentation is internally inconsistent; the actual current count remains unverified because `npm test` could not run. |
| `README.md:317` | Says the phone layout “is being fixed separately.” | The same README describes the responsive phone tabs/action bar at line 27 and phone screenshots at line 9. `docs/SUBMISSION.md:422` repeats the “being worked on separately” wording, while line 500 says the phone page is shorter after the phone fix. This reads like stale status text. I did not change it without a runnable checkout and current verification. |
| `docs/SUBMISSION.md:203` | The lint statement is explicitly historical: `npm run lint` exited 0 on 14 Dec and was not rerun for that update. | It should not be presented as a current lint result. This report did not run lint either. |

### Relative links and tracked paths

- Checked **65 Markdown links** in `README.md` and `docs/SUBMISSION.md`, resolving relative paths from each document's directory: **0 missing targets**.
- Also checked inline-code path references in those two documents against the tracked repository tree: **0 missing paths**.
- Confirmed the tracked tree contains the product PDF `docs/BriefReady-Round3-Product.pdf`, `docs/`, `docs/screenshots/`, `eval/`, `qa/`, `r3/`, the referenced audit files, and all 11 screenshot PNGs named by the README.
- This is a GitHub tree/path-existence check, not a filesystem check after cloning. It does not validate PDF rendering, image contents, link anchors, or whether generated artifacts are up to date.

### Environment-variable audit

Compared the README table, `.env.example`, and `process.env.*` references in `api/analyse.ts`, `api/parse-reply.ts`, `api/_lib/openai.ts`, `api/_lib/ratelimit.ts`, and `eval/eval.test.ts`.

| Variable | README table | `.env.example` | Source use found | Finding |
| --- | --- | --- | --- | --- |
| `OPENAI_API_KEY` | Yes | Yes | Yes | Required for AI/API mode and live eval; not needed for the documented frontend-only rules path. |
| `OPENAI_MODEL` | Yes | Yes | Yes | Required for AI/API mode and live eval; not needed for the documented frontend-only rules path. |
| `OPENAI_TEMPERATURE` | Yes | No | Yes | Optional runtime setting documented in README but omitted from `.env.example`. |
| `OPENAI_PASSES` | Yes | Yes | Yes | Optional; example default is 2. |
| `UPSTASH_REDIS_REST_URL` | Yes | Yes | Yes | Optional distributed rate limiter setting. |
| `UPSTASH_REDIS_REST_TOKEN` | Yes | Yes | Yes | Optional token paired with the Upstash URL. |
| `LIVE_RUNS` | Yes | No | Yes (eval) | Eval-only setting; omission from the app-focused `.env.example` is not a frontend setup blocker. |

The evaluation code also references `LIVE`, `RUN_LIVE_EVAL`, and `WRITE_EVAL_RESULTS`; the README describes these switches in the evaluation prose (lines 223–224), but they are not rows in the environment-variable table. I found no README-table variable that was wholly unused in the checked source files. No required variable for frontend-only rules mode was identified. This is a static name/reference audit, not a live API test.

## C. README/docs fixes committed

**None.** No README or `docs/*.md` edits were made. The contradictory test-count and phone-layout wording is documented above, but the current runtime state could not be established. I therefore left the source documentation untouched rather than guessing which statement is current.

The only file added on this branch is this requested report: `CLONE-CHECK.md`.

## D. Not verified, and why

1. A clean clone and all local commands: GitHub DNS resolution failed before a working tree could be created.
2. The frontend-only app journey: no local Vite server or browser session was available.
3. Exact current test counts, expected-fail count, lint output, build output, and QA output: the npm scripts were not run.
4. Bad-input handling, duplicate clicks, refresh recovery, and any hang/crash behavior: require a running app.
5. The README's claimed screenshot/demo state: tracked screenshot paths exist, but screenshots were not opened and no new captures were made.
6. The current contents/behavior of the deployed site: not tested.
7. Whether the README's historical test-count and phone-layout wording should be updated to a particular current value: cannot be safely decided without running the corresponding checks.

**Safety:** `.env.local` was not accessed. No secrets were requested or exposed. No OpenAI key was used. No files under `src/`, `api/`, `eval/`, or `qa/` were modified. The owner placeholder line was not changed. No contribution text was added.
