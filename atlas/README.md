# vocal-synth-engine: how it works

Mapped at 2027-01-02 from commit c09db4d by Atlas 1.28.0.

## What this is

10 parts, mostly TypeScript (113 files), JavaScript (4), Astro (3), shell (3), CSS (2), HTML (1) and Python (1). Work enters through 16 doors; the busiest is CI, which reaches 6 parts. It publishes to npm. It deploys a site to GitHub Pages. People run vocal-synth-engine-mcp, vse-analyze, vse-build-preset, vse-compare, vse-gen-vowel-wav, vse-inspect, vse-phonemize, vse-play-score, vse-resynth and vse-score-from-midi. People import @mcptoolshop/vocal-synth-engine.

## What changed since 2027-01-02 (ac5f23a)

- tests now imports scripts.
- CI now also checks scripts/generate-ref-wav.ts and tests/.
- apps/cockpit/package-lock.json is now read by tests/wave-g8-remediation.test.ts.
- scripts/generate-ref-wav.ts is now read by tests/wave-g8-remediation.test.ts and tsconfig.test.json.
- tsconfig.json is now also read by tsconfig.test.json.
- And 1 more new writer or reader of a place.
- 1 file added and 9 changed content, across 6 parts.

## What comes in

1. **CI.** On a pull request to main; on a push to main touching 16 paths; on a schedule (`0 6 * * 1`), Monday at 06:00 UTC; or by hand. Runs scripts/bench-gate.mjs, scripts/dogfood-smoke.sh, src/server/index.prod.ts and 31 more; builds src/; checks scripts/generate-ref-wav.ts and tests/; packs apps/, apps/cockpit/package.json, package-lock.json and 3 more into an image.
2. **Release.** When a tag matching `v*` is pushed; or by hand. Runs scripts/verify.sh, tests/ci-docker-contract.test.ts, tests/cross-domain-stage-c.test.ts and 26 more; builds src/.
3. **Dogfood.** On a push to main touching 4 paths; or by hand. On main, it runs scripts/dogfood-smoke.sh and src/server/index.prod.ts; builds src/.
4. **Deploy site to GitHub Pages.** On a pull request to main touching 2 paths; on a push to main touching 2 paths; or by hand. Runs site/astro.config.mjs and site/src/.
5. **OpenSSF Scorecard.** On a `branch_protection_rule` event; on a schedule (`13 12 * * 2`), Tuesday at 12:13 UTC; or by hand. Runs no file this map can see.
6. **@mcptoolshop/vocal-synth-engine** (the package people import). Loads src/index.ts, src/engine/LiveSynthEngine.ts, src/engine/StreamingVocalSynthEngine.ts and 9 more.
7. **vocal-synth-engine-mcp** (a command people run). Runs src/mcp/server.ts.
8. **vse-analyze** (a command people run). Runs src/cli/analyze.ts.
9. **vse-build-preset** (a command people run). Runs src/cli/build-preset.ts.
10. **vse-compare** (a command people run). Runs src/cli/compare.ts.
11. **vse-gen-vowel-wav** (a command people run). Runs src/cli/gen-vowel-wav.ts.
12. **vse-inspect** (a command people run). Runs src/cli/inspect.ts.
13. **vse-phonemize** (a command people run). Runs src/cli/phonemize.ts.
14. **vse-play-score** (a command people run). Runs src/cli/play-score.ts.
15. **vse-resynth** (a command people run). Runs src/cli/resynth.ts.
16. **vse-score-from-midi** (a command people run). Runs src/cli/score-from-midi.ts.

## What happens through CI

1. The workflow runs apps/cockpit/src/ in cockpit, scripts/bench-gate.mjs and scripts/dogfood-smoke.sh in scripts, src/server/index.prod.ts in src, and 28 files in tests; it builds src/ in src; it checks scripts/generate-ref-wav.ts in scripts and tests/ in tests; it packs apps/ and apps/cockpit/package.json in cockpit, package-lock.json, package.json and tsconfig.json in the repository root, and presets/ in presets into an image.
2. That reaches the site (1 file).
3. It runs git.
4. It uploads coverage to Codecov.

## Who reads the results

CI writes nothing this map can see.

## The other doors

**Release** runs scripts/verify.sh, tests/ci-docker-contract.test.ts, tests/cross-domain-stage-c.test.ts and 26 more, builds src/, reaches the site, publishes to npm, and creates a GitHub release.

**Dogfood** runs scripts/dogfood-smoke.sh and src/server/index.prod.ts on main, runs git, and sends a dispatch to mcp-tool-shop-org/dogfood-labs on main.

**Deploy site to GitHub Pages** runs site/astro.config.mjs and site/src/, and deploys the site on a push to main or by hand.

**OpenSSF Scorecard** runs no file this map can see and uploads a SARIF report to code scanning.

**@mcptoolshop/vocal-synth-engine** (the package people import) loads src/index.ts, src/engine/LiveSynthEngine.ts, src/engine/StreamingVocalSynthEngine.ts and 9 more.

**vocal-synth-engine-mcp** (a command people run) runs src/mcp/server.ts and runs git.

**vse-analyze** (a command people run) runs src/cli/analyze.ts.

**vse-build-preset** (a command people run) runs src/cli/build-preset.ts.

**vse-compare** (a command people run) runs src/cli/compare.ts.

**vse-gen-vowel-wav** (a command people run) runs src/cli/gen-vowel-wav.ts.

**vse-inspect** (a command people run) runs src/cli/inspect.ts.

**vse-phonemize** (a command people run) runs src/cli/phonemize.ts.

**vse-play-score** (a command people run) runs src/cli/play-score.ts.

**vse-resynth** (a command people run) runs src/cli/resynth.ts.

**vse-score-from-midi** (a command people run) runs src/cli/score-from-midi.ts.

## What breaks what

- **src** is imported by 1 part (scripts), and by 1 more only from tests, is called over HTTP by 2 parts (cockpit, scripts), and sits on the path of 14 doors.
- **scripts** is imported only from tests, by 1 part (tests), and sits on the path of 3 doors.
- **the site** is imported only from tests, by 1 part (tests), and sits on the path of 3 doors.
- **tests** is imported by no other part and sits on the path of 2 doors.

## What tends to change together

No two source files changed together often enough to name.

Window: 180 days; a pair counts from 3 shared commits, since 0 source files reach 10 revisions; the floor rises to 10 when 25 do.

## What no test touches

- **cockpit** is imported by no test.

## Written but never read

- **ref/ah_sustain.wav** is written by scripts/generate-ref-wav.ts and read by nothing else in this repository.

## Helpers that look duplicated

No two parts export a helper that looks alike.

## Generated, never hand-edited

- **ref/ah_sustain.wav** is written by scripts/generate-ref-wav.ts.
- **tests/__bench__/baseline.json** is written once by scripts/bench-gate.mjs when absent.

## Hand-authored

People write .github/, presets/, the repository root and site/. The data in assets/ is written by no code this map names; 1 write with a path built at run time may land here.

## Where to start

.github/workflows/ci.yml → src/index.ts → src/engine/LiveSynthEngine.ts → src/engine/renderer.ts → src/engine/curves.ts → src/types/score.ts → src/types/scoreSchema.ts

Read those in order to follow one pull request end to end.

## What this map cannot see

- 1 write and 5 reads use paths built at run time and are not named here.
- 28 writes and 36 reads go to the directory the command is run in (.vscockpit/, assets/, calib/ and 2 more places) or a path their caller passes, not to this repository.
- 6 writes and 21 reads go to a path their caller passes, not to this repository.
- 4 writes and 1 read go to the directory the command is run in, not to this repository.
- cockpit calls src over HTTP at 11 routes, a link no import shows: the map draws it, and no door's reach follows it.
- scripts calls src over HTTP at 1 route, a link no import shows: the map draws it, and no door's reach follows it.
- There are a fly.toml and a render.yaml that no workflow runs; what deploys from them does so from outside this repository, and is not on this page.
- There is a Dockerfile that a workflow builds and none pushes; what ships from it goes from outside this repository, and is not on this page.
- Statistics confidence is low: fewer than 25 source files reach 10 revisions in the window.

Regenerate with `npx --yes @dogfood-lab/atlas map`.
