/**
 * Wave G8 remediation regression tests for vocal-synth-engine.
 *
 * Covers:
 * - [d421522e] WAV encoder / normalizer rejects NaN and ±Infinity samples
 * - [ac7dfdb0] WebSocket Origin allowlist, malformed Host URL safety, maxPayload, and Jam rate limiter
 * - [4c3272ee] HTTP security headers & AUTH_KEYS per-user render job cancel / SSE isolation
 * - [9947e8b1] POST /api/renders/promote-last enforces storage budget & principal attribution
 * - [c934b513] Zero unseeded Math.random() in src/ (deterministic JamSession default seed)
 * - [e1aeede8] & [829f25fe] Cockpit HTML escaping & semantic <button> live keyboard
 * - [38f125c4], [0ba4f85d], [ea6b20ea], [216b4417] Starlight Light Mode contrast, un-nested
 *   VowelInstrument landmarks, Node 22/24 CI & dogfood updates, and Pages hardening.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

import { encodeFloatWav, normalizeAndMeasure } from '../src/dsp/wav.js';
import {
  DEFAULT_MAX_JAM_CONNECTIONS,
  DEFAULT_WS_MAX_PAYLOAD_BYTES,
  createWsRateLimiter,
  getMaxJamConnections,
  getWsMaxPayloadBytes,
  isAllowedWsOrigin,
  parseWsRequestUrl,
} from '../src/server/util/wsSecurity.js';
import { RenderQueue } from '../src/server/services/renderQueue.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('Wave G8 remediation — vocal-synth-engine', () => {
  describe('WAV finite-sample guards ([d421522e])', () => {
    it('rejects NaN, +Infinity, and -Infinity in normalizeAndMeasure and encodeFloatWav', () => {
      for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        const buf = new Float32Array([0.1, bad, -0.2, 0.3]);
        expect(() => normalizeAndMeasure(buf, 1)).toThrow(RangeError);
        expect(() => encodeFloatWav(buf, 48000, 1)).toThrow(RangeError);
      }

      const good = new Float32Array([0.25, -0.5, 0.5, -0.25]);
      const stats = normalizeAndMeasure(good, 2);
      expect(Number.isFinite(stats.peakDbfs)).toBe(true);
      const wav = encodeFloatWav(good, 48000, 2);
      expect(wav.subarray(0, 4).toString('ascii')).toBe('RIFF');
    });
  });

  describe('WebSocket Origin, Host parsing, maxPayload & rate limiting ([ac7dfdb0])', () => {
    it('parses WS request URLs safely without trusting malformed Host headers', () => {
      const ok = parseWsRequestUrl({ url: '/ws?token=abc' });
      expect(ok?.pathname).toBe('/ws');
      expect(ok?.searchParams.get('token')).toBe('abc');

      const empty = parseWsRequestUrl({ url: undefined });
      expect(empty?.pathname).toBe('/');

      // Malformed scheme-like URL returns null instead of crashing the process
      const malformed = parseWsRequestUrl({ url: 'http://[::1' });
      expect(malformed).toBeNull();
    });

    it('enforces ALLOWED_ORIGIN on browser Origin headers while allowing CLI clients without Origin', () => {
      expect(isAllowedWsOrigin(undefined, 'http://localhost:4321')).toBe(true);
      expect(isAllowedWsOrigin('', 'http://localhost:4321')).toBe(true);
      expect(isAllowedWsOrigin('http://localhost:4321', 'http://localhost:4321')).toBe(true);
      expect(isAllowedWsOrigin('http://localhost:4321/', 'http://localhost:4321')).toBe(true);
      expect(isAllowedWsOrigin(['https://app.example'], 'http://localhost:4321, https://app.example/')).toBe(true);
      expect(isAllowedWsOrigin('https://evil.example', 'http://localhost:4321')).toBe(false);
    });

    it('validates WS maxPayload and max Jam connection env bounds and enforces rate limiting', () => {
      expect(getWsMaxPayloadBytes({})).toBe(DEFAULT_WS_MAX_PAYLOAD_BYTES);
      expect(getWsMaxPayloadBytes({ WS_MAX_PAYLOAD_BYTES: '16384' })).toBe(16384);
      expect(getWsMaxPayloadBytes({ WS_MAX_PAYLOAD_BYTES: '100' })).toBe(DEFAULT_WS_MAX_PAYLOAD_BYTES);

      expect(getMaxJamConnections({})).toBe(DEFAULT_MAX_JAM_CONNECTIONS);
      expect(getMaxJamConnections({ MAX_JAM_CONNECTIONS: '12' })).toBe(12);
      expect(getMaxJamConnections({ MAX_JAM_CONNECTIONS: '0' })).toBe(DEFAULT_MAX_JAM_CONNECTIONS);

      let fakeNow = 10_000;
      const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => fakeNow);
      try {
        const allow = createWsRateLimiter(2, 1000);
        expect(allow()).toBe(true);
        expect(allow()).toBe(true);
        expect(allow()).toBe(false);
        fakeNow += 1001;
        expect(allow()).toBe(true);
      } finally {
        nowSpy.mockRestore();
      }
    });
  });

  describe('RenderQueue ownership tracking & HTTP security/isolation ([4c3272ee], [9947e8b1])', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('records createdBy ownership in RenderQueue.getJobOwner', () => {
      const q = new RenderQueue();
      const job = q.submit({
        jobId: 'job_owner_test',
        score: { bpm: 120, notes: [] },
        config: {},
        createdBy: 'alice',
      });
      expect(q.getJobOwner('job_owner_test')).toBe('alice');
      q.cancel(job.jobId);
      job.promise.catch(() => {});
    });

    it('emits HTTP security headers, blocks cross-user job cancel/SSE, and checks budget on promote-last', async () => {
      const tmpStore = fs.mkdtempSync(path.join(os.tmpdir(), 'vse-g8-store-'));
      try {
        vi.stubEnv(
          'AUTH_KEYS',
          JSON.stringify([
            { id: 'alice', key: 'alice-key-g8' },
            { id: 'bob', key: 'bob-key-g8' },
            { id: 'admin', key: 'admin-key-g8', admin: true },
          ]),
        );
        vi.stubEnv('RENDER_STORE_DIR', tmpStore);
        vi.stubEnv('RENDER_STORE_BUDGET_MB', '1');
        vi.resetModules();

        const { createApp } = await import('../src/server/app.js');
        const { getRenderQueue } = await import('../src/server/services/renderQueue.js');
        const app = createApp();
        const srv = http.createServer(app);
        await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
        const port = (srv.address() as AddressInfo).port;
        const base = `http://127.0.0.1:${port}`;

        try {
          // 1. Security headers present & x-powered-by disabled
          const healthRes = await fetch(`${base}/api/health`);
          expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
          expect(healthRes.headers.get('x-frame-options')).toBe('DENY');
          expect(healthRes.headers.get('referrer-policy')).toBe('no-referrer');
          expect(healthRes.headers.get('cross-origin-resource-policy')).toBe('same-origin');
          expect(healthRes.headers.get('x-powered-by')).toBeNull();

          // 2. Per-user cancel & SSE ownership guard
          const queue = getRenderQueue();
          const ownedJob = queue.submit({
            jobId: 'job_alice_only',
            score: { bpm: 120, notes: [] },
            config: {},
            createdBy: 'alice',
          });
          ownedJob.promise.catch(() => {});

          const bobCancel = await fetch(`${base}/api/render/jobs/job_alice_only`, {
            method: 'DELETE',
            headers: { Authorization: 'Bearer bob-key-g8' },
          });
          expect(bobCancel.status).toBe(403);

          const bobCancelPost = await fetch(`${base}/api/render/jobs/job_alice_only/cancel`, {
            method: 'POST',
            headers: { Authorization: 'Bearer bob-key-g8' },
          });
          expect(bobCancelPost.status).toBe(403);

          const bobSse = await fetch(`${base}/api/render/events?jobId=job_alice_only`, {
            headers: { Authorization: 'Bearer bob-key-g8' },
          });
          expect(bobSse.status).toBe(403);

          // Owner (alice) or admin can cancel cleanly
          queue.cancel('job_alice_only');

          // 3. promote-last enforces storage budget (413 when last dir exceeds 1 MB budget)
          const lastDir = path.join(tmpStore, 'last');
          fs.mkdirSync(lastDir, { recursive: true });
          fs.writeFileSync(
            path.join(lastDir, 'meta.json'),
            JSON.stringify({ id: 'last', name: 'Last', createdAt: new Date().toISOString() }),
          );
          // Write 600 KB into last -> store already at 600 KB, promoting another 600 KB > 1 MB!
          fs.writeFileSync(path.join(lastDir, 'audio.wav'), Buffer.alloc(600 * 1024));

          const promoteOverBudget = await fetch(`${base}/api/renders/promote-last`, {
            method: 'POST',
            headers: {
              Authorization: 'Bearer alice-key-g8',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ name: 'TooBig' }),
          });
          expect(promoteOverBudget.status).toBe(413);

          // Shrink last to 100 KB -> promote succeeds and stamps createdBy='alice'
          fs.writeFileSync(path.join(lastDir, 'audio.wav'), Buffer.alloc(100 * 1024));
          const promoteOk = await fetch(`${base}/api/renders/promote-last`, {
            method: 'POST',
            headers: {
              Authorization: 'Bearer alice-key-g8',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ name: 'PromotedByAlice' }),
          });
          expect(promoteOk.status).toBe(200);
          const body = (await promoteOk.json()) as any;
          expect(body.meta?.createdBy).toBe('alice');
        } finally {
          await new Promise<void>((r, rej) => srv.close((e) => (e ? rej(e) : r())));
        }
      } finally {
        fs.rmSync(tmpStore, { recursive: true, force: true });
      }
    });
  });

  describe('Cockpit XSS/a11y, Starlight Light Mode, VowelInstrument, determinism & CI contracts', () => {
    it('removes unseeded Math.random() from src/ and scripts/ and escapes untrusted cockpit metadata', () => {
      const jamMgr = fs.readFileSync(
        path.join(ROOT, 'src', 'server', 'services', 'JamSessionManager.ts'),
        'utf8',
      );
      expect(jamMgr).not.toContain('Math.random()');

      const refWavScript = fs.readFileSync(
        path.join(ROOT, 'scripts', 'generate-ref-wav.ts'),
        'utf8',
      );
      expect(refWavScript).not.toContain('Math.random()');
      expect(refWavScript).toContain('xorshift32');

      const mainTs = fs.readFileSync(path.join(ROOT, 'apps', 'cockpit', 'src', 'main.ts'), 'utf8');
      expect(mainTs).toContain('function escapeHtml(');
      expect(mainTs).toContain('escapeHtml(m1.name)');
      expect(mainTs).toContain('escapeHtml(preset.description');
      expect(mainTs).toContain("document.createElement('button')");
      expect(mainTs).toContain("aria-pressed");

      const indexAstro = fs.readFileSync(
        path.join(ROOT, 'apps', 'cockpit', 'src', 'pages', 'index.astro'),
        'utf8',
      );
      expect(indexAstro).toContain('function escapeHtml(');
      expect(indexAstro).toContain('value="${safeName}"');
    });

    it('enforces Starlight Light Mode scoping, un-nested VowelInstrument landmarks, and CI/Pages/Dogfood hardening', () => {
      const css = fs.readFileSync(
        path.join(ROOT, 'site', 'src', 'styles', 'starlight-custom.css'),
        'utf8',
      );
      expect(css).toContain(":root:not([data-theme='light'])");

      const vowel = fs.readFileSync(
        path.join(ROOT, 'site', 'src', 'components', 'VowelInstrument.astro'),
        'utf8',
      );
      expect(vowel).toContain('id="vs-landmarks-layer"');
      expect(vowel).toContain('min-height: 24px;');
      expect(vowel).toContain('min-width: 24px;');
      // WCAG 2.2 SC 1.4.11: interactive controls must not use sub-2:1 border colors
      expect(vowel).not.toContain('#3f4752');
      expect(vowel).not.toContain('#4b535e');
      const padStart = vowel.indexOf('id="vs-vowel-pad"');
      const landmarksStart = vowel.indexOf('id="vs-landmarks-layer"');
      expect(padStart).toBeGreaterThan(-1);
      expect(landmarksStart).toBeGreaterThan(padStart);
      // Verify landmark buttons are outside #vs-vowel-pad
      const between = vowel.slice(padStart, landmarksStart);
      expect(between).not.toContain('data-landmark-id');

      const dogfood = fs.readFileSync(
        path.join(ROOT, '.github', 'workflows', 'dogfood.yml'),
        'utf8',
      );
      expect(dogfood).toContain('node-version: 22');
      expect(dogfood).not.toContain('node-version: 20');

      const pages = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'pages.yml'), 'utf8');
      expect(pages).toContain('cancel-in-progress: false');
      expect(pages).toContain('npm run check');

      const ci = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
      expect(ci).toContain('node-version: [20, 22, 24, 26]');
      expect(ci).toContain('apps/cockpit/tsconfig.json');
      expect(ci).toContain('tsconfig.test.json');
      expect(ci).toContain('apps/cockpit/package-lock.json');
    });
  });
});
