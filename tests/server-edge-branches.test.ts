import { describe, it, expect, vi, afterEach } from 'vitest';
import http from 'node:http';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import WebSocket, { WebSocketServer } from 'ws';

describe('Server edge branches: detailed health, errorHandler, rateLimit, renderStore budgets, heartbeat reaping, gracefulShutdown', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('covers /api/v1/health/detailed, /readyz 503 when draining, corrupt JSON 500, empty PATCH 400, and preset 404 on /render', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'vse-edge-'));
    try {
      vi.stubEnv('RENDER_STORE_DIR', dir);
      delete process.env.AUTH_TOKEN;
      delete process.env.AUTH_KEYS;
      delete process.env.AUTH_KEYS_FILE;
      vi.resetModules();

      const { createApp } = await import('../src/server/app.js');
      const { getRenderQueue } = await import('../src/server/services/renderQueue.js');
      const app = createApp();
      const server = http.createServer(app);
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

      // Detailed health
      const det = await fetch(`${base}/api/v1/health/detailed`);
      expect(det.status).toBe(200);
      const detJson = await det.json();
      expect(detJson.presetsFound).toBeGreaterThanOrEqual(15);
      expect(typeof detJson.memory.rssMb).toBe('number');

      // Malformed JSON triggers entity.parse.failed in errorHandler
      const badJson = await fetch(`${base}/api/v1/phonemize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"text": "unterminated',
      });
      expect(badJson.status).toBe(400);
      expect((await badJson.json()).code).toBe('INVALID_JSON');

      // Missing preset on /api/v1/render and /api/v1/renders -> 404 PRESET_NOT_FOUND
      const missingPresetPayload = JSON.stringify({
        score: { bpm: 120, notes: [{ id: 'n1', startSec: 0, durationSec: 0.2, midi: 60 }] },
        config: { presetId: 'does-not-exist-voice' },
      });
      const rp1 = await fetch(`${base}/api/v1/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: missingPresetPayload,
      });
      expect(rp1.status).toBe(404);
      expect((await rp1.json()).code).toBe('PRESET_NOT_FOUND');

      const rp2 = await fetch(`${base}/api/v1/renders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: missingPresetPayload,
      });
      expect(rp2.status).toBe(404);

      // Corrupt JSON in render directory returns 500 INVALID_JSON; missing score returns 404
      const brokenDir = join(dir, 'corrupt_render_1');
      mkdirSync(brokenDir, { recursive: true });
      writeFileSync(
        join(brokenDir, 'meta.json'),
        JSON.stringify({
          id: 'corrupt_render_1',
          name: 'Corrupt',
          createdAt: '2026-12-11T00:00:00Z',
          commit: 'dev',
          scoreHash: '00000000',
          wavHash: '00000000',
          durationSec: 1,
        }),
      );
      writeFileSync(join(brokenDir, 'telemetry.json'), '{not-valid-json');

      const corruptRes = await fetch(`${base}/api/v1/renders/corrupt_render_1/telemetry`);
      expect(corruptRes.status).toBe(500);
      expect((await corruptRes.json()).code).toBe('INVALID_JSON');

      const missingWav = await fetch(`${base}/api/v1/renders/corrupt_render_1/audio.wav`);
      expect(missingWav.status).toBe(404);

      const missingScore = await fetch(`${base}/api/v1/renders/corrupt_render_1/score`);
      expect(missingScore.status).toBe(404);

      // Empty PATCH body returns 400
      const emptyPatch = await fetch(`${base}/api/v1/renders/corrupt_render_1`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(emptyPatch.status).toBe(400);

      // Drain queue -> /readyz flips to 503 with render_queue_draining, /render returns 503 RENDER_QUEUE_CLOSED
      await getRenderQueue().drain(500);
      const readyAfterDrain = await fetch(`${base}/readyz`);
      expect(readyAfterDrain.status).toBe(503);
      expect((await readyAfterDrain.json()).failing).toContain('render_queue_draining');

      const closedRender = await fetch(`${base}/api/v1/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          score: { bpm: 120, notes: [{ id: 'n1', startSec: 0, durationSec: 0.2, midi: 60 }] },
          config: { presetId: 'default-voice' },
        }),
      });
      expect(closedRender.status).toBe(503);

      await new Promise<void>((r) => server.close(() => r()));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('covers errorHandler unit branches (headersSent, entity.too.large, status objects, ENOENT, string errors)', async () => {
    const { errorHandler, HttpError } = await import('../src/server/middleware/errorHandler.js');

    function mockRes(headersSent = false) {
      const state: { statusCode: number; body: string } = { statusCode: 200, body: '' };
      return {
        headersSent,
        status(c: number) {
          state.statusCode = c;
          return this;
        },
        type() {
          return this;
        },
        send(b: string) {
          state.body = b;
          return this;
        },
        state,
      };
    }

    const nextSpy = vi.fn();
    errorHandler(new Error('late'), { method: 'GET', path: '/x' } as any, mockRes(true) as any, nextSpy);
    expect(nextSpy).toHaveBeenCalledOnce();

    const rLarge = mockRes();
    errorHandler({ type: 'entity.too.large' }, { method: 'POST', path: '/x', requestId: 'r1' } as any, rLarge as any, vi.fn());
    expect(rLarge.state.statusCode).toBe(413);
    expect(JSON.parse(rLarge.state.body).code).toBe('BODY_TOO_LARGE');

    const rStatus = mockRes();
    errorHandler({ status: 422, message: 'Unprocessable' }, { method: 'POST', path: '/x' } as any, rStatus as any, vi.fn());
    expect(rStatus.state.statusCode).toBe(422);

    const rEnoent = mockRes();
    errorHandler({ code: 'ENOENT', message: 'missing file' }, { method: 'GET', path: '/x' } as any, rEnoent as any, vi.fn());
    expect(rEnoent.state.statusCode).toBe(500);
    expect(JSON.parse(rEnoent.state.body).code).toBe('ASSET_NOT_FOUND');

    const rStr = mockRes();
    errorHandler('raw string failure', { method: 'GET', path: '/x' } as any, rStr as any, vi.fn());
    expect(rStr.state.statusCode).toBe(500);
    expect(JSON.parse(rStr.state.body).message).toBe('raw string failure');

    const rHttp = mockRes();
    errorHandler(
      new HttpError(409, 'CONFLICT', 'Already exists', { hint: 'Pick new id', details: { id: '1' } }),
      { method: 'POST', path: '/x' } as any,
      rHttp as any,
      vi.fn(),
    );
    expect(rHttp.state.statusCode).toBe(409);
  });

  it('enforces rateLimit 429 Retry-After and bounded IP LRU eviction', async () => {
    vi.stubEnv('RATE_LIMIT_RPM', '2');
    vi.stubEnv('RATE_LIMIT_MAX_IPS', '2');
    vi.resetModules();

    const { rateLimit, _resetRateLimitForTests } = await import('../src/server/middleware/rateLimit.js');
    _resetRateLimitForTests();

    const makeRes = () => {
      const headers: Record<string, string> = {};
      let status = 200;
      let payload: any = null;
      return {
        setHeader(k: string, v: string) {
          headers[k] = v;
        },
        status(c: number) {
          status = c;
          return this;
        },
        json(b: any) {
          payload = b;
          return this;
        },
        getResult: () => ({ status, headers, payload }),
      };
    };

    const next = vi.fn();
    rateLimit({ ip: '10.0.0.1', socket: {} } as any, makeRes() as any, next);
    rateLimit({ ip: '10.0.0.1', socket: {} } as any, makeRes() as any, next);
    expect(next).toHaveBeenCalledTimes(2);

    const blockedRes = makeRes();
    rateLimit({ ip: '10.0.0.1', socket: {}, requestId: 'req_rl' } as any, blockedRes as any, next);
    expect(blockedRes.getResult().status).toBe(429);
    expect(blockedRes.getResult().headers['Retry-After']).toBeDefined();
    expect(blockedRes.getResult().payload.code).toBe('RATE_LIMITED');

    // Fill 2 more distinct IPs to trigger MAX_TRACKED_IPS eviction
    rateLimit({ ip: '10.0.0.2', socket: {} } as any, makeRes() as any, next);
    rateLimit({ ip: '10.0.0.3', socket: {} } as any, makeRes() as any, next);
    expect(next).toHaveBeenCalledTimes(4);
  });

  it('enforces RenderStore per-render and total store disk budgets', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'vse-budget-'));
    try {
      vi.stubEnv('RENDER_STORE_DIR', dir);
      vi.stubEnv('RENDER_PER_BUDGET_MB', '1');
      vi.stubEnv('RENDER_STORE_BUDGET_MB', '2');
      vi.resetModules();

      const { assertRenderBudget, RenderBudgetError, logBudgetIfNotable } = await import(
        '../src/server/storage/renderStore.js'
      );

      // Exceeds 1 MB per-render budget
      expect(() => assertRenderBudget(2 * 1024 * 1024)).toThrow(RenderBudgetError);

      // Populate 1.8 MB on disk (~90% of 2 MB store budget)
      const sub = join(dir, 'big_take');
      mkdirSync(sub, { recursive: true });
      writeFileSync(join(sub, 'audio.wav'), Buffer.alloc(Math.floor(1.8 * 1024 * 1024)));
      logBudgetIfNotable();

      // Incoming 0.5 MB exceeds remaining 0.2 MB store budget
      expect(() => assertRenderBudget(512 * 1024)).toThrow(/store full/i);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('reaps unresponsive WebSocket clients in wsHeartbeat and coordinates gracefulShutdown cleanly', async () => {
    vi.stubEnv('WS_PING_INTERVAL_MS', '30');
    vi.stubEnv('WS_MAX_MISSED_PINGS', '1');
    vi.resetModules();

    const { attachHeartbeat } = await import('../src/server/util/wsHeartbeat.js');
    const { installGracefulShutdown } = await import('../src/server/util/gracefulShutdown.js');

    const server = http.createServer((_req, res) => res.end('ok'));
    const wss = new WebSocketServer({ server });
    const stopHb = attachHeartbeat(wss, 'test');

    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const port = (server.address() as AddressInfo).port;

    // Suppress auto-pong on client so server sees missed pings and reaps with 1008
    const client = new WebSocket(`ws://127.0.0.1:${port}`, { autoPong: false } as any);
    await new Promise<void>((resolve, reject) => {
      client.once('open', () => resolve());
      client.once('error', reject);
    });
    // Also override pong() in case ws version ignores autoPong option
    (client as any).pong = () => {};

    const closed = await new Promise<{ code: number; reason: string }>((resolve) => {
      client.once('close', (code, reason) => resolve({ code, reason: reason.toString() }));
    });
    expect(closed.code).toBe(1008);
    expect(closed.reason).toContain('idle timeout');
    stopHb();

    // Now connect a second live client and trigger gracefulShutdown via SIGTERM (with process.exit mocked)
    const client2 = new WebSocket(`ws://127.0.0.1:${port}`);
    await new Promise<void>((r) => client2.once('open', () => r()));

    let exitCode: number | string | null | undefined = null;
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(((code?: number | string | null) => {
      exitCode = code ?? 0;
      return undefined as never;
    }) as any);

    const drainSpy = vi.fn().mockResolvedValue(undefined);
    const customSpy = vi.fn();

    installGracefulShutdown({
      httpServer: server,
      webSocketServers: [wss],
      drainRenderQueue: drainSpy,
      onShutdown: customSpy,
      shutdownDeadlineMs: 5000,
    });

    const client2Closed = new Promise<number>((resolve) => {
      client2.once('close', (code) => resolve(code));
    });

    process.emit('SIGTERM');
    expect(await client2Closed).toBe(1001);

    // Wait briefly for shutdown promise chain to hit process.exit(0)
    for (let i = 0; i < 30 && exitCode === null; i++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(drainSpy).toHaveBeenCalledOnce();
    expect(customSpy).toHaveBeenCalledOnce();
    expect(exitCode).toBe(0);
    exitSpy.mockRestore();
  });
});
