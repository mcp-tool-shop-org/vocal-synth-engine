import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import http from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

describe('HTTP API routes, multi-key RBAC, WS token extraction, RenderQueue, and RenderStore', () => {
  let tempDir: string;
  let keysFile: string;
  let server: http.Server;
  let baseUrl: string;

  const ADMIN_KEY = 'admin-key-' + 'runtime-a1b2c3';
  const ALICE_KEY = 'alice-key-' + 'runtime-d4e5f6';
  const BOB_KEY = 'bob-key-' + 'runtime-g7h8i9';

  beforeAll(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'vse-routes-'));
    keysFile = join(tempDir, 'keys.json');
    writeFileSync(
      keysFile,
      JSON.stringify([
        { id: 'admin', key: ADMIN_KEY, admin: true, createdAt: '2026-12-11T00:00:00Z' },
        { id: 'alice', key: ALICE_KEY, admin: false },
        { id: 'bob', key: BOB_KEY, admin: false },
      ]),
    );

    vi.stubEnv('RENDER_STORE_DIR', join(tempDir, 'renders'));
    vi.stubEnv('AUTH_KEYS_FILE', keysFile);
    delete process.env.AUTH_TOKEN;
    delete process.env.AUTH_KEYS;
    vi.resetModules();

    const { createApp } = await import('../src/server/app.js');
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    vi.unstubAllEnvs();
    try {
      rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  it('serves open probes (/livez, /readyz), /api/v1/openapi.json, /api/v1/health, and /api/v1/presets without auth', async () => {
    const live = await fetch(`${baseUrl}/livez`);
    expect(live.status).toBe(200);
    expect(await live.text()).toBe('ok');

    const ready = await fetch(`${baseUrl}/readyz`);
    expect(ready.status).toBe(200);
    expect((await ready.json()).ready).toBe(true);

    const specRes = await fetch(`${baseUrl}/api/v1/openapi.json`);
    expect(specRes.status).toBe(200);
    const spec = await specRes.json();
    expect(spec.openapi).toBe('3.1.0');

    const healthRes = await fetch(`${baseUrl}/api/v1/health`);
    expect(healthRes.status).toBe(200);

    const presetsRes = await fetch(`${baseUrl}/api/v1/presets`);
    expect(presetsRes.status).toBe(200);
    const presetsBody = await presetsRes.json();
    expect(presetsBody.presets.length).toBeGreaterThanOrEqual(15);

    // Legacy /api/health emits Deprecation + Sunset + Link headers
    const legacyHealth = await fetch(`${baseUrl}/api/health`);
    expect(legacyHealth.headers.get('deprecation')).toBe('true');
    expect(legacyHealth.headers.get('link')).toContain('/api/v1/health');
  });

  it('rejects ?token= query parameters on HTTP REST routes and enforces admin RBAC on /api/v1/metrics', async () => {
    // Query token MUST be rejected on HTTP REST endpoints
    const queryAttempt = await fetch(`${baseUrl}/api/v1/renders?token=${encodeURIComponent(ADMIN_KEY)}`);
    expect(queryAttempt.status).toBe(401);

    // Non-admin receives 403 on /api/v1/metrics
    const nonAdminMetrics = await fetch(`${baseUrl}/api/v1/metrics`, {
      headers: { Authorization: `Bearer ${ALICE_KEY}` },
    });
    expect(nonAdminMetrics.status).toBe(403);

    // Admin receives 200 Prometheus exposition text
    const adminMetrics = await fetch(`${baseUrl}/api/v1/metrics`, {
      headers: { Authorization: `Bearer ${ADMIN_KEY}` },
    });
    expect(adminMetrics.status).toBe(200);
    expect(await adminMetrics.text()).toContain('vocal_synth_queue_depth');
  });

  it('extracts WebSocket tokens from Authorization header, Sec-WebSocket-Protocol, and optional query fallback', async () => {
    const { extractWsToken, handleWsProtocols, requireWsAuth, resolveWsPrincipal, getAuthMode, getAuthKeyCount } =
      await import('../src/server/middleware/auth.js');

    expect(getAuthMode()).toBe('keys');
    expect(getAuthKeyCount()).toBe(3);

    // 1. Authorization: Bearer header
    const fromHeader = extractWsToken({
      headers: { authorization: `Bearer ${ALICE_KEY}`, host: 'localhost' },
      url: '/ws',
    });
    expect(fromHeader).toBe(ALICE_KEY);
    expect(requireWsAuth(fromHeader)).toBe(true);
    expect(resolveWsPrincipal(fromHeader)).toEqual({ id: 'alice', admin: false });

    // 2. Sec-WebSocket-Protocol: vse.v1, vse.bearer.<base64url>
    const b64 = Buffer.from(BOB_KEY, 'utf8').toString('base64url');
    const fromProto = extractWsToken({
      headers: { 'sec-websocket-protocol': `vse.v1, vse.bearer.${b64}`, host: 'localhost' },
      url: '/ws',
    });
    expect(fromProto).toBe(BOB_KEY);
    expect(handleWsProtocols(new Set(['vse.v1', `vse.bearer.${b64}`]))).toBe('vse.v1');
    expect(handleWsProtocols(new Set([`vse.bearer.${b64}`]))).toBe(false);

    // 3. Query fallback + DISABLE_WS_QUERY_TOKEN=true
    const fromQuery = extractWsToken({
      headers: { host: 'localhost' },
      url: `/ws?token=${encodeURIComponent(ADMIN_KEY)}`,
    });
    expect(fromQuery).toBe(ADMIN_KEY);

    vi.stubEnv('DISABLE_WS_QUERY_TOKEN', 'true');
    const disabledQuery = extractWsToken({
      headers: { host: 'localhost' },
      url: `/ws?token=${encodeURIComponent(ADMIN_KEY)}`,
    });
    expect(disabledQuery).toBeUndefined();
    vi.stubEnv('DISABLE_WS_QUERY_TOKEN', 'false');
  });

  it('exercises /api/v1/phonemize, /api/v1/render, /promote-last, per-user render isolation, PATCH/DELETE, and SSE events', async () => {
    const authAlice = {
      Authorization: `Bearer ${ALICE_KEY}`,
      'Content-Type': 'application/json',
    };
    const authBob = {
      Authorization: `Bearer ${BOB_KEY}`,
      'Content-Type': 'application/json',
    };
    const authAdmin = {
      Authorization: `Bearer ${ADMIN_KEY}`,
      'Content-Type': 'application/json',
    };

    // POST /api/v1/phonemize
    const phonRes = await fetch(`${baseUrl}/api/v1/phonemize`, {
      method: 'POST',
      headers: authAlice,
      body: JSON.stringify({
        text: 'sing out',
        notes: [
          { id: 'n1', startSec: 0, durationSec: 0.4, midi: 60 },
          { id: 'n2', startSec: 0.4, durationSec: 0.4, midi: 62 },
        ],
      }),
    });
    expect(phonRes.status).toBe(200);
    expect((await phonRes.json()).events.length).toBeGreaterThan(0);

    // Open an SSE stream on /api/v1/render/events and close after initial comment
    const ac = new AbortController();
    const sseRes = await fetch(`${baseUrl}/api/v1/render/events`, {
      headers: { Authorization: `Bearer ${ALICE_KEY}` },
      signal: ac.signal,
    });
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get('content-type')).toContain('text/event-stream');
    ac.abort();

    // POST /api/v1/render (saves to 'last' slot) + reject overly long score
    const tooLongRes = await fetch(`${baseUrl}/api/v1/render`, {
      method: 'POST',
      headers: authAlice,
      body: JSON.stringify({
        score: { bpm: 120, notes: [{ id: 'n1', startSec: 0, durationSec: 120, midi: 60 }] },
        config: { presetId: 'default-voice' },
      }),
    });
    expect(tooLongRes.status).toBe(400);

    const renderLast = await fetch(`${baseUrl}/api/v1/render`, {
      method: 'POST',
      headers: authAlice,
      body: JSON.stringify({
        score: { bpm: 120, notes: [{ id: 'n1', startSec: 0, durationSec: 0.25, midi: 60 }] },
        config: { presetId: 'default-voice', deterministic: 'exact', rngSeed: 11 },
      }),
    });
    expect(renderLast.status).toBe(200);
    expect(renderLast.headers.get('x-render-job-id')).toBeTruthy();

    // Promote last render
    const promoteRes = await fetch(`${baseUrl}/api/v1/renders/promote-last`, {
      method: 'POST',
      headers: authAdmin,
      body: JSON.stringify({ name: 'Promoted Take' }),
    });
    expect(promoteRes.status).toBe(200);

    // POST /api/v1/renders as Alice (owned by 'alice')
    const aliceSaved = await fetch(`${baseUrl}/api/v1/renders`, {
      method: 'POST',
      headers: authAlice,
      body: JSON.stringify({
        name: 'Alice Private Take',
        score: {
          bpm: 120,
          lyrics: { text: 'hi' },
          notes: [{ id: 'n1', startSec: 0, durationSec: 0.25, midi: 62 }],
        },
        config: { presetId: 'default-voice', rngSeed: 12 },
      }),
    });
    expect(aliceSaved.status).toBe(200);
    const aliceRenderId = (await aliceSaved.json()).meta.id;

    // Alice can read audio.wav, meta, score, telemetry, provenance, and PATCH pin/name
    expect(
      (await fetch(`${baseUrl}/api/v1/renders/${aliceRenderId}/audio.wav`, { headers: authAlice })).status,
    ).toBe(200);
    expect(
      (await fetch(`${baseUrl}/api/v1/renders/${aliceRenderId}/meta`, { headers: authAlice })).status,
    ).toBe(200);
    expect(
      (await fetch(`${baseUrl}/api/v1/renders/${aliceRenderId}/telemetry`, { headers: authAlice })).status,
    ).toBe(200);
    expect(
      (await fetch(`${baseUrl}/api/v1/renders/${aliceRenderId}/provenance`, { headers: authAlice })).status,
    ).toBe(200);

    const patchRes = await fetch(`${baseUrl}/api/v1/renders/${aliceRenderId}`, {
      method: 'PATCH',
      headers: authAlice,
      body: JSON.stringify({ name: 'Alice Renamed', pinned: true }),
    });
    expect(patchRes.status).toBe(200);
    expect((await patchRes.json()).meta.pinned).toBe(true);

    // Bob is FORBIDDEN (403) from accessing or deleting Alice's render and doesn't see it in listing
    const bobList = await (await fetch(`${baseUrl}/api/v1/renders`, { headers: authBob })).json();
    expect(bobList.renders.some((r: any) => r.id === aliceRenderId)).toBe(false);
    expect(
      (await fetch(`${baseUrl}/api/v1/renders/${aliceRenderId}/meta`, { headers: authBob })).status,
    ).toBe(403);

    // Admin sees everything, and Alice can delete her own render
    const adminList = await (await fetch(`${baseUrl}/api/v1/renders`, { headers: authAdmin })).json();
    expect(adminList.renders.some((r: any) => r.id === aliceRenderId)).toBe(true);

    const delRes = await fetch(`${baseUrl}/api/v1/renders/${aliceRenderId}`, {
      method: 'DELETE',
      headers: authAlice,
    });
    expect(delRes.status).toBe(200);

    // Cancel unknown job returns 404; invalid jobId returns 400
    expect(
      (
        await fetch(`${baseUrl}/api/v1/render/jobs/job_does_not_exist`, {
          method: 'DELETE',
          headers: authAlice,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/render/jobs/bad..id/cancel`, {
          method: 'POST',
          headers: authAlice,
        })
      ).status,
    ).toBe(400);
  });

  it('exercises RenderQueue cancellation, max-depth rejection, and graceful drain', async () => {
    const { RenderQueue } = await import('../src/server/services/renderQueue.js');
    vi.stubEnv('RENDER_QUEUE_MAX_DEPTH', '2');
    const q = new RenderQueue();

    const smallReq = {
      score: { bpm: 120, notes: [{ id: 'n1', startSec: 0, durationSec: 0.4, midi: 60 }] },
      config: { presetId: 'default-voice', blockSize: 512 },
    };

    const j1 = q.submit({ ...smallReq, jobId: 'job_one' });
    const j2 = q.submit({ ...smallReq, jobId: 'job_two' });

    // 3rd submission exceeds maxQueueDepth=2
    expect(() => q.submit({ ...smallReq, jobId: 'job_three' })).toThrow(/queue full/i);

    // Cancel queued job_two before it starts
    expect(q.cancel('job_two')).toBe('queued_removed');
    await expect(j2.promise).rejects.toMatchObject({ code: 'CANCELLED' });

    // Wait for job_one to complete, then drain
    const r1 = await j1.promise;
    expect(r1.durationSec).toBeGreaterThan(0);

    await q.drain(2000);
    expect(q.isAcceptingJobs()).toBe(false);
    expect(() => q.submit({ ...smallReq, jobId: 'job_after_drain' })).toThrow(/shutting down/i);
  });
});
