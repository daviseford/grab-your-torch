# Grab Your Torch

Grab Your Torch is a fantasy sports-style web app for the TV show Survivor. Users create competitions, draft castaways, and earn points from in-game events (challenge wins, idol plays, eliminations, etc.). The scoring engine lives in `src/utils/scoringUtils.ts` with rules in `src/data/scoring.ts`.

## Commands

- **Dev server:** `yarn dev`
- **Build:** `yarn build` (runs `tsx scripts/generate-scoring-revision.ts && tsc && vite build`)
- **Lint:** `yarn lint` (ESLint, zero warnings allowed)
- **Format:** `yarn format` / `yarn format:check` (Prettier with `prettier-plugin-organize-imports`)
- **Type check:** `yarn tsc` (app), `yarn tsc:scripts`, `yarn tsc:rules`
- **Unit tests:** `yarn test` (Vitest; `yarn test --run` for a single pass)
- **Security rules tests:** `yarn test:rules` (Firestore + RTDB emulators; requires Java)
- **Pre-push check:** `yarn prepush` (format + lint `--fix` + `tsc`)
- **Full local CI:** `yarn ci` (format check, lint, all three typechecks, unit tests, build)
- **Deploy manually:** `yarn deploy:local` (prepush + build + `firebase deploy`)

### E2E (Playwright)

- `yarn e2e:setup` — sign in once and save auth session
- `yarn e2e:screenshot` — capture desktop screenshots of all pages
- `yarn e2e:audit` — run desktop + mobile audit specs
- `yarn e2e:auth-flows` — auth and pool flows against local Auth, Firestore, and RTDB emulators
- `yarn e2e:pool-public` — signed-out homepage and public pool checks (also runs in CI)
- `yarn e2e:ui` — interactive Playwright UI mode
- `yarn e2e:trades` — live two-user trade test (`playwright.trades.config.ts`). **Writes to production Firebase** (seeds and tears down two test users and a competition).

### Season, Pool, and Maintenance Scripts

- **New season:** `yarn new-season <season_number> [--force] [--push] [--wiki-cast]` (see `docs/new-season-setup.md`; `--wiki-cast` bootstraps an announced cast with provisional IDs and requires adding an entry to `src/data/season-metadata.ts` with `complete: false` and `premiere`)
- **Sample competition fixture:** `yarn seed-competition [--season N] [--players N] [--episode N] [--live] [--no-prop-bets] [--name "..."] [--password pw]` (`--list`, `--teardown [--run <id>]`). **Writes to production Firebase**; credentials save to gitignored `data/sample-competitions/<run>.json`.
- For the full catalog of pool, castaway-ID remap, ADP, sync/observer/radar, Firestore snapshot/push, admin, and image scripts, see `docs/scripts-reference.md`.

## Data Source

**survivoR is the authoritative data source** (`github.com/doehm/survivoR`). Prefer survivoR over wiki scraping; the wiki scraper is only for player images and pre-airing `--wiki-cast` bootstrap. When sources conflict, trust survivoR.

**Finale rule:** An episode is the finale only when a winner has been declared (`castaways.winner === true`). While a season is in progress, no episode may be flagged `isFinale`. See `docs/survivor-data-reference.md` for full transformation rules.

## Architecture

- **Frontend:** React 19 + TypeScript + Vite SPA with Mantine v9 and CSS Modules (`postcss-preset-mantine`).
- **Routing:** `react-router-dom` v7, routes defined in `src/AppRoutes.tsx`.
- **State & data:** Hooks use raw Firebase `onSnapshot` subscriptions with error callbacks (no react-query).
- **Backend:** Firestore (persistent seasons, competitions, events, pools), Realtime Database (live collaborative drafts), Firebase Auth (Google sign-in via `signInWithPopup`; see `docs/social-login-setup.md`), and Firebase Hosting.
- **Domain glossary:** `CONCEPTS.md` defines project-specific terms (entities, processes, spoiler control).

## Key Patterns

- **Season data:** Bundled in `src/data/season_<N>/` and synced to Firestore. `SEASONS` in `src/data/seasons.ts` is the local registry. Each season exports `SEASON_XX_PLAYERS`, `SEASON_XX_EPISODES`, and `SEASON_XX_CASTAWAY_LOOKUP` (`Record<CastawayId, { full_name, castaway }>`).
- **Typed IDs:** Branded string IDs (`season_${number}`, `draft_${string}`, `episode_${string}`, `US${string}` for `CastawayId`) live in `src/types/index.ts`. `CastawayId` follows survivoR's `US0693` format.
- **Entity & pool hooks:** Dedicated hooks per entity (`useSeason`, `useCompetition`, `useDraft`, `useChallenges`, `useEliminations`, `useEvents`) read route params via `useParams()` with optional ID overrides. Pool hooks split public vs private reads: `usePool` and `usePoolCounters` (public config/counts), `usePoolStandings` (cached public standings), `usePoolEntry` (signed-in entrant's entry), and `usePoolEntryScores` (entrant's private breakdown).
- **Enforced import boundaries:** `src/utils/__tests__/importBoundaries.test.ts` parses real imports and fails tests if (a) any pool surface imports a one-owner competition helper, or (b) `src/components/Home/Home.tsx` transitively imports `src/data/seasons.ts` or any `src/data/season_*` module (which would bloat the entry bundle). Add new rules to its `RULES` array instead of relying on comments.
- **No em-dashes in user-facing copy:** Never use `—` in rendered strings (UI copy, page metadata, `aria-label`s). Use a colon, period, or rephrase. Exceptions: standalone `—` as an empty table-cell placeholder, and code comments.

## Spoiler-Free Experience

**Watch-along spoiler control is a core feature.** Within a competition, never reveal results (eliminations, challenge wins, idol plays, scores, player status) past the competition's current episode across leaderboards, player cards, scoring breakdowns, and all other result-bearing views.

**Bounded exception: the public season pool leaderboard.** A season pool has no episode boundary and publishes totals through the newest aired episode to everyone, including signed-out visitors. It may show only handles, dense rank (ties as `"T-5"`, next rank `6`), and three figures per entrant: total, castaway points, and settled-correct prop bet points (never double-counted). It must never show castaway names, elimination state, per-castaway breakdowns, or prop bet names/answers/pending bets. An entrant's own per-episode breakdown is private to their entry. Any new public pool surface inherits this bound; see `CONCEPTS.md` ("Public standings bypass").

## Admin Credentials and Production Safety

`.env` holds real admin credentials. **Never modify production season data** (episodes, challenges, eliminations, events, teams) or run `--write` / `--push` / `--finalize` / `--rollback` production commands without explicit authorization. Read-only operations and screenshots are safe.

## Skills

- Use the `/add-season <season_number>` skill (`.claude/skills/add-season/SKILL.md`) when adding a new Survivor season.

## MCP Servers

`.mcp.json` configures two MCP servers:

- `mantine` — Mantine component documentation
- `playwright` — Browser automation for E2E testing and screenshots

## Formatting, CI, and Deployment

- Run `yarn format` before committing (including after generating season data) and `yarn prepush` before opening a PR.
- **CI (`.github/workflows/ci.yml`):** Required `ci` check on PRs and pushes to `main`. Runs format check, lint, app/scripts/rules typechecks, Vitest unit tests, emulator security rules tests (`yarn test:rules`), Firebase env verification, signed-out public pool Playwright checks (`yarn e2e:pool-public`), and `yarn build`. There is no preview deploy workflow.
- **Deployment (`.github/workflows/firebase-hosting-merge.yml`):** Merges to `main` (or manual `workflow_dispatch`) deploy `firestore.rules` and `database.rules.json` first, then Firebase Hosting to project `survivor-fantasy-51c4b`.
