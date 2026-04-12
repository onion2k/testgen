# AI Playwright Test Generator

Standalone Node.js + TypeScript CLI app for discovering website structure, generating structured test specs with an external AI CLI, rendering conventional Playwright tests and small page objects, and repairing failing generated tests.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy `.env.example` to `.env` and fill in at least:

```dotenv
BASE_URL=https://example.com
AI_COMMAND='codex exec --skip-git-repo-check --sandbox read-only --output-last-message "$AI_OUTPUT_PATH" -'
AI_PROMPT_PATH=./artifacts/current/ai-prompt.txt
AI_OUTPUT_PATH=./artifacts/current/ai-output.json
```

3. Optionally create `site.config.ts` from `site.config.example.ts` to define sitemap paths, login selectors, auth profiles, and crawl hints. The CLI will auto-load `site.config.ts`, `site.config.js`, `site.config.mjs`, or `site.config.cjs` from the repo root, or you can pass `--site-config <path>`.

For tests and local fixture runs, this repo includes a deterministic stub provider at [stub-ai-cli.mjs](/Users/christopherneale/projects/testgen/qa/fixtures/stub-ai-cli.mjs). That stub is not intended to be the default production `AI_COMMAND`.

## Commands

Run the CLI with:

```bash
npm run app -- <command>
```

Or open the interactive menu:

```bash
npm run app --
```

You can also launch it explicitly with:

```bash
npm run app -- menu
```

Available commands:

- `crawl`
- `map`
- `plan`
- `generate`
- `run`
- `repair`
- `render`
- `clear`
- `list`
- `validate`

Useful flags:

- `--base-url`
- `--auth`
- `--auth-profile`
- `--max-pages`
- `--max-tests`
- `--hint`
- `--test`
- `--dry-run`
- `--site-config`

## Workflows

### Crawl

```bash
npm run app -- crawl --base-url https://example.com --max-pages 20
```

This uses Playwright to visit same-origin pages, optionally seeds from sitemap URLs, and writes a site-scoped discovery file under `.testgen/sites/<site-key>/artifacts/runs/<timestamp>/discovery.json`.

### Generate

```bash
npm run app -- generate --hint "cover pricing and signup"
```

Flow:

1. Crawl the site.
2. Build an AI prompt from crawl data and existing specs.
3. Run `AI_COMMAND`.
4. Validate the returned structured test specs.
5. Write TestGen-owned JSON specs under `.testgen/sites/<site-key>/testgen-data/test-specs/`.
6. Render site test files to `.testgen/sites/<site-key>/site-tests/specs/`.
7. Render site test page objects to `.testgen/sites/<site-key>/site-tests/page-objects/`.

### Map

```bash
npm run app -- map --auth --auth-profile customer
```

Flow:

1. Crawl the site using the existing discovery/auth flow.
2. Revisit discovered pages with Playwright to collect deterministic transition clues.
3. Build a structured journey map with likely paths, blockers, and unmapped areas.
4. Save a QA-readable Markdown report plus supporting JSON under the current run artifacts.

### Plan

```bash
npm run app -- plan --hint "focus on checkout and account journeys"
```

Flow:

1. Crawl the site.
2. Build an AI prompt focused on end-to-end journeys.
3. Run `AI_COMMAND`.
4. Save a Markdown journey plan under the current run artifacts.
5. Print the plan to the terminal.
6. In interactive mode, optionally implement the plan immediately through the normal TestGen test-spec generation flow.

### Render

```bash
npm run app -- render
```

Regenerates Playwright output from stored test specs only. No crawl or AI call is required.

### Run

```bash
npm run app -- run
```

Runs the generated Playwright tests for the current site workspace and prints a passed/failed summary plus the saved Playwright JSON report path.

### Clear

```bash
npm run app -- clear
```

Deletes all generated content for the current site workspace, including TestGen data, rendered site tests, artifacts, and auth state for that site.

### Repair

```bash
npm run app -- repair --test login-smoke
```

Flow:

1. Run generated Playwright tests.
2. Read failure details from the Playwright JSON report.
3. Crawl the target site again.
4. Ask the AI CLI for an updated structured test spec.
5. Validate and rewrite the repaired spec.
6. Rerender the affected outputs.
7. Write `.testgen/sites/<site-key>/artifacts/runs/<timestamp>/repair-summary.md`.

## Auth

If `--auth` is passed and site login configuration is present:

- existing storage state from the site-scoped auth file is reused when available
- otherwise the configured login recipe is executed and a new storage state file is saved
- when auth profiles are configured, the app can crawl and generate role-specific journeys using separate storage state files per profile
- if `loginUrl` is omitted, the app opens the public site first and tries to discover a same-origin sign-in entry point before filling the configured login form selectors

If `--auth` is passed but no login recipe is found, create `site.config.ts` with `authProfiles` or a `login` block, or pass `--site-config <path>`.

Required env vars for auth:

- `AUTH_EMAIL`
- `AUTH_PASSWORD`

## AI CLI Contract

The app is CLI-first and vendor-agnostic.

- It writes the prompt to `AI_PROMPT_PATH` for traceability.
- It also passes the full prompt to `AI_COMMAND` on stdin and in `AI_PROMPT` for compatibility with simple shell wrappers.
- The external command may either write JSON to `AI_OUTPUT_PATH` or print JSON to stdout.
- Returned JSON must match the structured test schema in [`src/tests/schema.ts`](/Users/christopherneale/projects/testgen/src/tests/schema.ts).
- The stub at [stub-ai-cli.mjs](/Users/christopherneale/projects/testgen/qa/fixtures/stub-ai-cli.mjs) is only for tests and deterministic local validation.
- Additional generation style and personality guidance can be edited in [generation-prompt.md](/Users/christopherneale/projects/testgen/src/ai/generation-prompt.md). That file is included only in test-generation prompts, not repair prompts.

A concrete Codex example:

```dotenv
AI_COMMAND='codex exec --skip-git-repo-check --sandbox read-only --output-last-message "$AI_OUTPUT_PATH" -'
```

## Generated Artifacts

Each `BASE_URL` gets its own isolated workspace under `.testgen/sites/<site-key>/`.

- `.testgen/sites/<site-key>/testgen-data/test-specs/*.test.json`
- `.testgen/sites/<site-key>/site-tests/specs/*.spec.ts`
- `.testgen/sites/<site-key>/site-tests/page-objects/*.page.ts`
- `.testgen/sites/<site-key>/artifacts/runs/<timestamp>/discovery.json`
- `.testgen/sites/<site-key>/artifacts/runs/<timestamp>/journey-plan-prompt.txt`
- `.testgen/sites/<site-key>/artifacts/runs/<timestamp>/journey-test-plan.md`
- `.testgen/sites/<site-key>/artifacts/runs/<timestamp>/journey-map.json`
- `.testgen/sites/<site-key>/artifacts/runs/<timestamp>/journey-map.md`
- `.testgen/sites/<site-key>/artifacts/runs/<timestamp>/ai-prompt.txt`
- `.testgen/sites/<site-key>/artifacts/runs/<timestamp>/ai-output.json`
- `.testgen/sites/<site-key>/artifacts/runs/<timestamp>/validated-tests.json`
- `.testgen/sites/<site-key>/artifacts/runs/<timestamp>/summary.md`
- `.testgen/sites/<site-key>/testgen-data/playwright/.auth/user.json`
