/**
 * CI/Dockerfile contract tests — covers #25 ("Nothing in CI builds the
 * Dockerfile, so no base-image bump can be verified").
 *
 * Before this fix, a dependabot docker-ecosystem bump (or any hand edit)
 * could ship an image that never builds, or boots but never answers
 * /api/health, and every job in .github/workflows/ci.yml would still go
 * green. These tests don't build the image themselves (vitest runs in a
 * plain Node process, no docker daemon guaranteed) — they assert the CI
 * workflow text and the Dockerfile text are shaped so that a `docker` job
 * capable of catching that class of failure actually exists and targets
 * the real build/boot surface.
 *
 * Deliberately regex/string based rather than a YAML parse: no yaml
 * package is a project dependency, and the workflow is small and stable
 * enough that plain string assertions stay readable.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '..');

describe('CI workflow builds and boot-smoke-tests the Dockerfile (#25)', () => {
  let ciYml: string;

  beforeAll(() => {
    // Normalize line endings: git/CI checkouts of this repo may carry CRLF
    // on Windows, and the regexes below assume bare \n.
    ciYml = readFileSync(resolve(REPO_ROOT, '.github/workflows/ci.yml'), 'utf-8').replace(/\r\n/g, '\n');
  });

  it('push paths include Dockerfile, so a Dockerfile-only edit is not silently unverified', () => {
    expect(ciYml).toMatch(/\n\s*-\s*'Dockerfile'\s*\n/);
  });

  it('push paths include presets/**, which the Dockerfile COPYs into the image', () => {
    expect(ciYml).toMatch(/\n\s*-\s*'presets\/\*\*'\s*\n/);
  });

  it('defines a docker job', () => {
    expect(ciYml).toMatch(/\n\s*docker:\s*\n/);
  });

  it('docker job builds the real Dockerfile', () => {
    expect(ciYml).toMatch(/docker build\s+-t\s+\S+\s+\./);
  });

  it('docker job boot-smoke-tests /api/health', () => {
    // The job must actually run the container (not just build it) and
    // probe the health route the Dockerfile's own HEALTHCHECK targets.
    expect(ciYml).toMatch(/docker run\s+.*vocal-synth-engine:ci/);
    expect(ciYml).toMatch(/localhost:4321\/api\/health/);
  });

  it('docker job cleans up the smoke container unconditionally', () => {
    const dockerJobMatch = ciYml.match(/\n {2}docker:\n([\s\S]*?)(\n {2}\S|$)/);
    expect(dockerJobMatch, 'docker: job block not found in ci.yml').toBeTruthy();
    const jobBody = dockerJobMatch![1];
    expect(jobBody).toMatch(/docker rm -f vsynth-smoke/);
    // Cleanup must run on both pass and fail paths.
    expect(jobBody).toMatch(/if:\s*always\(\)[\s\S]*docker rm -f vsynth-smoke/);
  });

  it('docker job declares least-privilege permissions and an explicit timeout', () => {
    const dockerJobMatch = ciYml.match(/\n {2}docker:\n([\s\S]*?)(\n {2}\S|$)/);
    const jobBody = dockerJobMatch![1];
    expect(jobBody).toMatch(/permissions:\s*\n\s*contents:\s*read/);
    expect(jobBody).toMatch(/timeout-minutes:\s*\d+/);
  });

  it('every action reference in ci.yml is pinned to a full commit SHA, never a bare tag', () => {
    const usesLines = [...ciYml.matchAll(/uses:\s*([^\s]+)/g)].map((m) => m[1]);
    expect(usesLines.length).toBeGreaterThan(0);
    for (const ref of usesLines) {
      const atIndex = ref.lastIndexOf('@');
      expect(atIndex, `no @ in action ref "${ref}"`).toBeGreaterThan(-1);
      const pin = ref.slice(atIndex + 1);
      expect(pin, `action ref "${ref}" is not pinned to a 40-char commit SHA`).toMatch(/^[0-9a-f]{40}$/);
    }
  });

  it('docker job reuses the same actions/checkout SHA pin used elsewhere in ci.yml', () => {
    const checkoutPins = [...ciYml.matchAll(/uses:\s*actions\/checkout@([0-9a-f]{40})/g)].map((m) => m[1]);
    expect(checkoutPins.length).toBeGreaterThan(1);
    const distinct = new Set(checkoutPins);
    expect(distinct.size, 'multiple actions/checkout SHAs in use in ci.yml; docker job should reuse the existing pin').toBe(1);
  });
});

describe('Dockerfile build/boot contract (#25)', () => {
  let dockerfile: string;

  beforeAll(() => {
    dockerfile = readFileSync(resolve(REPO_ROOT, 'Dockerfile'), 'utf-8').replace(/\r\n/g, '\n');
  });

  it('both FROM stages pin the same base image', () => {
    const fromLines = [...dockerfile.matchAll(/^FROM\s+(\S+)/gm)].map((m) => m[1]);
    expect(fromLines.length).toBeGreaterThanOrEqual(2);
    const distinct = new Set(fromLines);
    expect(distinct.size, `FROM stages disagree on base image: ${fromLines.join(', ')}`).toBe(1);
  });

  it('runtime stage drops root via a non-root USER', () => {
    expect(dockerfile).toMatch(/^USER\s+(?!root\b)\S+/m);
  });

  it('HEALTHCHECK targets /api/health', () => {
    const healthcheckMatch = dockerfile.match(/^HEALTHCHECK\b.*(?:\n.*)*$/m);
    expect(healthcheckMatch, 'no HEALTHCHECK instruction found').toBeTruthy();
    expect(dockerfile).toMatch(/HEALTHCHECK[\s\S]*?\/api\/health/);
  });

  it('CMD matches the entrypoint package.json actually builds and exports', () => {
    const cmdMatch = dockerfile.match(/^CMD\s*\[(.+)\]\s*$/m);
    expect(cmdMatch, 'no exec-form CMD found').toBeTruthy();
    const cmdArgs = JSON.parse(`[${cmdMatch![1]}]`) as string[];
    expect(cmdArgs).toEqual(['node', 'dist/server/index.prod.js']);

    const pkg = JSON.parse(readFileSync(resolve(REPO_ROOT, 'package.json'), 'utf-8'));
    // The CMD's entrypoint must be the same file package.json publishes
    // under the "./server" export — if one changes without the other,
    // the image boots the wrong (or no-longer-existing) server module.
    expect(pkg.exports['./server'].import).toBe(`./${cmdArgs[1]}`);
  });

  it('does not reintroduce a stale base-image-version comment', () => {
    const fromLine = dockerfile.match(/^FROM\s+node:(\d+)-slim/m);
    expect(fromLine, 'could not find a node:<major>-slim FROM line').toBeTruthy();
    const pinnedMajor = fromLine![1];
    // The file's leading comment block narrates which major the image is
    // pinned to; it must name the major that's actually in the FROM lines,
    // not a previous one left behind by an un-updated comment.
    const commentBlock = dockerfile.slice(0, dockerfile.indexOf('FROM'));
    expect(commentBlock).toMatch(new RegExp(`node:${pinnedMajor}\\b`));
  });
});
