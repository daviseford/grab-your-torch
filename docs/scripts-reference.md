# Operational and Maintenance Scripts Reference

Reference for season data, pool, Firestore, and asset scripts in `scripts/`. Scripts that write to production Firebase default to dry-run or require explicit write flags (`--write`, `--push`, `--upload`, `--finalize`, `--rollback`); never run production writes without explicit authorization.

## Season Data Pipeline

- **Single season:** `yarn new-season <N> [--force] [--push] [--wiki-cast]` — fetches survivoR data + wiki images, generates `src/data/season_<N>/index.ts`, registers in `src/data/seasons.ts`, optionally pushes to Firestore. With `--wiki-cast`, bootstraps an announced cast with provisional `castaway_id`s (add the season manually to `src/data/season-metadata.ts` with `complete: false` and a `premiere` date). See `docs/new-season-setup.md`.
- **Batch seasons:** `yarn tsx scripts/batch-new-season.ts [N...] [--force] [--skip-wiki] [--push] [--dry-run]` — fetches survivoR tables once and generates multiple seasons.
- **Sync active season:** `yarn sync-season [--no-push] [--ref <commit>]` (`scripts/sync-season.ts`) — detects new episodes, holds while survivoR has only partial episode data (`scripts/lib/episode-readiness.ts`), preserves curated cast fields (`scripts/lib/curated-cast.ts`), validates, and pushes unless `--no-push`. CI workflows run it with `--no-push`.
- **Publish committed season:** `yarn tsx scripts/publish-season.ts <N> [--dry-run]` — pushes a committed season file to Firestore (used by the observer workflow from `main` after merge).
- **survivoR observer:** `yarn survivor-observer upstream|pr-body|gate|record-notices` (`gate` is read-only). `.github/workflows/survivor-observer.yml` replaces the daily sync and radar workflows once repo variable `SURVIVOR_OBSERVER` is `live` (`shadow` runs read-only alongside them). Merges and publishes a sync PR only when every new episode is complete, `ci` passed on the head commit, and an authorized login in `SURVIVOR_SYNC_REVIEWERS` approved that commit. See `docs/survivor-observer.md`.
- **survivoR data radar:** `yarn survivor-radar observe --out <dir> [--state-file <file>]` (read-only without `record`). `.github/workflows/survivor-data-radar.yml` runs after sync (with a 16:00 UTC fallback) when `SURVIVOR_DATA_RADAR` is `enabled` and `SURVIVOR_OBSERVER` is not `live`; fails closed without `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SURVIVOR_RADAR_EMAIL_TO`. See `docs/survivor-data-radar.md`.
- **Castaway demographics:** `yarn tsx scripts/refresh-castaway-demographics.ts` — regenerates `src/data/castawayDemographics.json` (read by `src/utils/castawayBio.ts`) from survivoR `castaway_details` on `master`. No Firebase writes.

## Pool, ADP, and Castaway ID Operations

- **Create season pool:** `yarn create-pool <N>` (dry run; `--write` provisions a closed pool and counters). When roster IDs change, update `prop_bet_answers` alongside the roster before reopening entry writes.
- **Audit or repair pool picks:** `yarn repair-pool-picks <N>` (dry run; `--write` applies repairs).
- **Recompute pool standings:** `yarn recompute-pool-standings <N>` (dry run; `--write` publishes). Update the default pool input in `.github/workflows/recompute-pool-standings.yml` (currently `51`) for each new season.
- **Recompute castaway ADP:** `yarn recompute-castaway-adp <N>` (dry run for `pre_premiere` and `all_drafts`; `--cohort <c>`, `--fixture <file>`, `--write --project <id>` publishes `castaway_adp/{season_id}_{cohort}`). `.github/workflows/recompute-castaway-adp.yml` runs daily when repo variable `CASTAWAY_ADP_REFRESH` is `enabled`.
- **Remap castaway IDs:** `yarn remap-castaway-ids <N>` — verifies the committed mapping in `scripts/castaway-id-remaps/` against its pinned survivoR commit, writes a plan and backup under `data/migration-output/`. Supports `--backup <dir> --project <id>`, `--verify-backup`, `--restore-drill` (under `firebase emulators:exec`), `--write --plan <file> --project <id> --with-backup <dir>`, `--rewrite-season-file`, `--finalize --project <id>`, and `--rollback`. While a cutover is open, season pushes, ADP recompute, pool pick repair, and sample fixtures refuse to touch that season. See `docs/castaway-id-mapping.md`.

## Firestore and Competition Admin Utilities

- **Push specific seasons:** `yarn tsx scripts/push-seasons.ts [N...] [--dry-run] [--collections events,challenges]`
- **Push all seasons:** `yarn push-all-seasons [--dry-run]` (`scripts/push-all-seasons.ts`)
- **Snapshot Firestore + RTDB:** `yarn snapshot-firestore` (writes to `data/firestore-snapshots/`)
- **Validate Firestore sync:** `yarn tsx scripts/validate-firestore-sync.ts [N...] [--snapshot <dir>]`
- **Compare Firestore (read-only):** `yarn tsx scripts/compare-firestore.ts <N>`
- **Seed sample competition (writes to production):** `yarn seed-competition [--season N] [--players N] [--episode N] [--live] [--no-prop-bets] [--name "..."] [--password pw]` (`--list`, `--teardown [--run <id>]`). Every fixture carries a `sample_fixture` marker; teardown refuses to delete unmarked records. Credentials save to gitignored `data/sample-competitions/<run>.json`.
- **Migrate competition state:** `yarn tsx scripts/migrate-competition-state.ts [--upload]` (dry run by default; backfills `finished` from `win_survivor`).
- **Cleanup abandoned drafts:** `yarn tsx scripts/cleanup-abandoned-drafts.ts` (deletes unfinished RTDB drafts older than 7 days).
- **Set Firebase Auth admin claim:** `yarn set-admin <uid>` (`scripts/set-admin-claim.ts`).

## Images and Web Assets

- **Optimize images:** `yarn optimize-images` (resizes and compresses images in `public/images/`).
- **Fix missing player images:** `yarn tsx scripts/fix-missing-player-images.ts [N...] [--dry-run] [--no-download]`
- **Fix returning player images:** `yarn tsx scripts/fix-returning-player-images.ts [N...] [--dry-run]`
- **Generate web assets:** `yarn tsx scripts/generate-web-assets.ts` (favicon PNGs, `apple-touch-icon`, OG image from SVG source).
