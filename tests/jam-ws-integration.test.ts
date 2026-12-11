import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import http from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import WebSocket, { WebSocketServer } from 'ws';
import type { ClientMessage } from '../src/types/live.js';
import type { JamClientMessage } from '../src/types/jam.js';

function connectWs(url: string, options?: WebSocket.ClientOptions | string | string[]): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = Array.isArray(options) || typeof options === 'string'
      ? new WebSocket(url, options)
      : new WebSocket(url, options);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function sendJson(ws: WebSocket, msg: unknown): void {
  ws.send(JSON.stringify(msg));
}

function waitForType(ws: WebSocket, type: string, timeoutMs = 8000): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', handler);
      reject(new Error(`Timeout waiting for WS message type '${type}'`));
    }, timeoutMs);

    const handler = (raw: WebSocket.RawData, isBinary: boolean) => {
      if (isBinary) return;
      try {
        const str = Buffer.isBuffer(raw) ? raw.toString('utf8') : raw.toString();
        if (!str.startsWith('{')) return;
        const parsed = JSON.parse(str);
        if (parsed.type === type) {
          clearTimeout(timer);
          ws.off('message', handler);
          resolve(parsed);
        }
      } catch {
        // ignore non-JSON frames
      }
    };
    ws.on('message', handler);
  });
}

function collectByType(ws: WebSocket, type: string, durationMs: number): Promise<any[]> {
  return new Promise((resolve) => {
    const out: any[] = [];
    const handler = (raw: WebSocket.RawData, isBinary: boolean) => {
      if (isBinary) return;
      try {
        const str = Buffer.isBuffer(raw) ? raw.toString('utf8') : raw.toString();
        if (!str.startsWith('{')) return;
        const parsed = JSON.parse(str);
        if (parsed.type === type) out.push(parsed);
      } catch {
        // ignore
      }
    };
    ws.on('message', handler);
    setTimeout(() => {
      ws.off('message', handler);
      resolve(out);
    }, durationMs);
  });
}

describe('Live /ws & Multi-User /ws/jam Integration (migrated from scripts/test-jam-*.ts)', () => {
  let tempRenderDir: string;
  let server: http.Server;
  let wssLive: WebSocketServer;
  let wssJam: WebSocketServer;
  let stopLiveHb: () => void;
  let stopJamHb: () => void;
  let jamManager: any;
  let activeSessions: Map<WebSocket, any>;
  let httpBase: string;
  let wsBase: string;

  beforeAll(async () => {
    tempRenderDir = mkdtempSync(join(tmpdir(), 'vse-jam-ws-'));
    vi.stubEnv('RENDER_STORE_DIR', tempRenderDir);
    vi.stubEnv('WS_PING_INTERVAL_MS', '80');
    vi.stubEnv('WS_MAX_MISSED_PINGS', '2');
    delete process.env.AUTH_TOKEN;
    delete process.env.AUTH_KEYS;
    delete process.env.AUTH_KEYS_FILE;
    vi.resetModules();

    const { createApp } = await import('../src/server/app.js');
    const { requireWsAuth, extractWsToken, handleWsProtocols } = await import('../src/server/middleware/auth.js');
    const { LiveSession } = await import('../src/server/services/LiveSession.js');
    const { JamSessionManager } = await import('../src/server/services/JamSessionManager.js');
    const { liveClientMessageSchema, jamClientMessageSchema } = await import('../src/server/services/wsSchemas.js');
    const { attachHeartbeat } = await import('../src/server/util/wsHeartbeat.js');

    const app = createApp();
    server = http.createServer(app);
    activeSessions = new Map();
    jamManager = new JamSessionManager();

    wssLive = new WebSocketServer({ noServer: true, handleProtocols: handleWsProtocols });
    wssJam = new WebSocketServer({ noServer: true, handleProtocols: handleWsProtocols });
    stopLiveHb = attachHeartbeat(wssLive, 'live');
    stopJamHb = attachHeartbeat(wssJam, 'jam');

    wssLive.on('connection', (ws, req) => {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (!requireWsAuth(extractWsToken(req, url))) {
        ws.close(4001, 'Unauthorized');
        return;
      }
      if (activeSessions.size >= 2) {
        ws.close(4002, `Server full (${activeSessions.size}/2)`);
        return;
      }
      const session = new LiveSession(ws);
      activeSessions.set(ws, session);
      ws.on('message', async (raw) => {
        try {
          const parsed = JSON.parse(raw.toString());
          const result = liveClientMessageSchema.safeParse(parsed);
          if (!result.success) {
            ws.send(JSON.stringify({ type: 'error', code: 'INVALID_MESSAGE' }));
            return;
          }
          await session.handleMessage(result.data as ClientMessage);
        } catch {
          ws.send(JSON.stringify({ type: 'error', code: 'PARSE_ERROR' }));
        }
      });
      ws.on('close', () => {
        session.destroy();
        activeSessions.delete(ws);
      });
    });

    wssJam.on('connection', (ws, req) => {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (!requireWsAuth(extractWsToken(req, url))) {
        ws.close(4001, 'Unauthorized');
        return;
      }
      jamManager.onConnect(ws);
      ws.on('message', async (raw) => {
        try {
          const parsed = JSON.parse(raw.toString());
          const result = jamClientMessageSchema.safeParse(parsed);
          if (!result.success) {
            ws.send(JSON.stringify({ type: 'jam_error', code: 'INVALID_MESSAGE' }));
            return;
          }
          await jamManager.handleMessage(ws, result.data as JamClientMessage);
        } catch {
          ws.send(JSON.stringify({ type: 'jam_error', code: 'PARSE_ERROR' }));
        }
      });
      ws.on('close', () => {
        jamManager.onDisconnect(ws);
      });
    });

    server.on('upgrade', (req, socket, head) => {
      const { pathname } = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (pathname === '/ws') {
        wssLive.handleUpgrade(req, socket, head, (ws) => wssLive.emit('connection', ws, req));
      } else if (pathname === '/ws/jam') {
        wssJam.handleUpgrade(req, socket, head, (ws) => wssJam.emit('connection', ws, req));
      } else {
        socket.destroy();
      }
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as AddressInfo).port;
    httpBase = `http://127.0.0.1:${port}`;
    wsBase = `ws://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    stopLiveHb?.();
    stopJamHb?.();
    jamManager?.destroyAll();
    for (const s of activeSessions?.values() ?? []) s.destroy();
    wssLive?.close();
    wssJam?.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    vi.unstubAllEnvs();
    try {
      rmSync(tempRenderDir, { recursive: true, force: true });
    } catch {
      // ignore Windows cleanup race
    }
  });

  it('Phase 5A: multi-client jam lifecycle, dual tracks, transport sync, mute, leave, and auto-destroy', async () => {
    const clientA = await connectWs(`${wsBase}/ws/jam`);
    const clientB = await connectWs(`${wsBase}/ws/jam`);

    sendJson(clientA, { type: 'jam_hello', protocolVersion: 1, displayName: 'Alice' });
    const helloA = await waitForType(clientA, 'jam_hello_ack');
    expect(helloA.protocolVersion).toBe(1);

    sendJson(clientB, { type: 'jam_hello', protocolVersion: 1, displayName: 'Bob' });
    await waitForType(clientB, 'jam_hello_ack');

    sendJson(clientA, { type: 'session_create', bpm: 140 });
    const created = await waitForType(clientA, 'session_created');
    const sessionId = created.snapshot.sessionId;
    expect(created.snapshot.transport.bpm).toBe(140);

    const pJoinedP = waitForType(clientA, 'participant_joined');
    sendJson(clientB, { type: 'session_join', sessionId });
    const joined = await waitForType(clientB, 'session_joined');
    expect(joined.snapshot.participants).toHaveLength(2);
    expect((await pJoinedP).participant.displayName).toBe('Bob');

    const trackAddedBP = waitForType(clientB, 'track_added');
    sendJson(clientA, { type: 'track_add', presetId: 'default-voice', name: 'Lead' });
    const trackAddedA = await waitForType(clientA, 'track_added');
    const trackId1 = trackAddedA.track.trackId;
    expect((await trackAddedBP).track.trackId).toBe(trackId1);

    const ackBP = waitForType(clientB, 'transport_ack');
    sendJson(clientA, { type: 'transport_play' });
    expect((await waitForType(clientA, 'transport_ack')).transport.playing).toBe(true);
    expect((await ackBP).transport.playing).toBe(true);

    const [tickA, tickB] = await Promise.all([
      waitForType(clientA, 'transport_tick'),
      waitForType(clientB, 'transport_tick'),
    ]);
    expect(Math.abs(tickA.currentSec - tickB.currentSec)).toBeLessThan(1.0);

    sendJson(clientA, { type: 'track_note_on', trackId: trackId1, noteId: 'n1', midi: 60, velocity: 0.8 });
    const noteAck = await waitForType(clientA, 'track_note_ack');
    expect(noteAck.noteId).toBe('n1');

    sendJson(clientA, { type: 'track_add', presetId: 'default-voice', name: 'Harmony' });
    const trackId2 = (await waitForType(clientA, 'track_added')).track.trackId;
    sendJson(clientB, { type: 'track_note_on', trackId: trackId2, noteId: 'n2', midi: 64, velocity: 0.7 });
    await waitForType(clientB, 'track_note_ack');

    const telemetry = await waitForType(clientA, 'jam_telemetry');
    expect(telemetry.tracks).toHaveLength(2);

    const updBP = waitForType(clientB, 'track_updated');
    sendJson(clientA, { type: 'track_update', trackId: trackId1, mute: true });
    expect((await waitForType(clientA, 'track_updated')).track.mute).toBe(true);
    expect((await updBP).track.mute).toBe(true);

    sendJson(clientA, { type: 'track_note_off', trackId: trackId1, noteId: 'n1' });
    sendJson(clientB, { type: 'track_note_off', trackId: trackId2, noteId: 'n2' });
    sendJson(clientA, { type: 'transport_stop' });
    expect((await waitForType(clientA, 'transport_ack')).transport.playing).toBe(false);

    const leftNotifyP = waitForType(clientA, 'participant_left');
    sendJson(clientB, { type: 'session_leave' });
    expect((await waitForType(clientB, 'session_left')).sessionId).toBe(sessionId);
    await leftNotifyP;

    clientA.close();
    clientB.close();
    await new Promise((r) => setTimeout(r, 80));

    const clientC = await connectWs(`${wsBase}/ws/jam`);
    sendJson(clientC, { type: 'jam_hello', protocolVersion: 1, displayName: 'Charlie' });
    await waitForType(clientC, 'jam_hello_ack');
    sendJson(clientC, { type: 'session_join', sessionId });
    const err = await waitForType(clientC, 'jam_error');
    expect(err.code).toBe('SESSION_NOT_FOUND');
    clientC.close();
  });

  it('Phase 5B & 5C: recording, quantize, EventTape export with participantId attribution, metronome, host permissions, and score track playback', async () => {
    const host = await connectWs(`${wsBase}/ws/jam`);
    const guest = await connectWs(`${wsBase}/ws/jam`);

    sendJson(host, { type: 'jam_hello', protocolVersion: 1, displayName: 'Host-Alice' });
    const hostId = (await waitForType(host, 'jam_hello_ack')).participantId;

    sendJson(guest, { type: 'jam_hello', protocolVersion: 1, displayName: 'Guest-Bob' });
    const guestId = (await waitForType(guest, 'jam_hello_ack')).participantId;

    sendJson(host, { type: 'session_create', bpm: 180 });
    const sessionId = (await waitForType(host, 'session_created')).snapshot.sessionId;

    const pjP = waitForType(host, 'participant_joined');
    sendJson(guest, { type: 'session_join', sessionId });
    const joined = await waitForType(guest, 'session_joined');
    await pjP;
    expect(joined.snapshot.participants.find((p: any) => p.participantId === guestId).role).toBe('guest');

    const guestTrackP = waitForType(guest, 'track_added');
    sendJson(host, { type: 'track_add', presetId: 'default-voice', name: 'Lead' });
    const trackId = (await waitForType(host, 'track_added')).track.trackId;
    await guestTrackP;

    // Guest privilege boundaries
    sendJson(guest, { type: 'track_add', presetId: 'default-voice', name: 'Nope' });
    expect((await waitForType(guest, 'jam_error')).code).toBe('NOT_HOST');
    sendJson(guest, { type: 'record_start' });
    expect((await waitForType(guest, 'jam_error')).code).toBe('NOT_HOST');
    sendJson(guest, { type: 'track_remove', trackId });
    expect((await waitForType(guest, 'jam_error')).code).toBe('NOT_AUTHORIZED');

    // Quantize + metronome + recording
    sendJson(host, { type: 'session_set_quantize', grid: '1/8' });
    expect((await waitForType(host, 'quantize_ack')).grid).toBe('1/8');

    sendJson(host, { type: 'metronome_toggle' });
    expect((await waitForType(host, 'metronome_ack')).enabled).toBe(true);

    sendJson(host, { type: 'record_start' });
    expect((await waitForType(host, 'record_status')).recording).toBe(true);

    sendJson(host, { type: 'transport_play' });
    await waitForType(host, 'transport_ack');

    // Verify metronome ticks arrive at 180 BPM (3 beats/s)
    const metroTicks = await collectByType(host, 'metronome_tick', 500);
    expect(metroTicks.length).toBeGreaterThanOrEqual(1);

    sendJson(host, { type: 'track_note_on', trackId, noteId: 'h1', midi: 64, velocity: 0.7 });
    await waitForType(host, 'track_note_ack');
    sendJson(guest, { type: 'track_note_on', trackId, noteId: 'g1', midi: 67, velocity: 0.85 });
    await waitForType(guest, 'track_note_ack');
    await new Promise((r) => setTimeout(r, 80));
    sendJson(host, { type: 'track_note_off', trackId, noteId: 'h1' });
    sendJson(guest, { type: 'track_note_off', trackId, noteId: 'g1' });
    await new Promise((r) => setTimeout(r, 60));

    sendJson(host, { type: 'record_stop' });
    const recStopped = await waitForType(host, 'record_status');
    expect(recStopped.recording).toBe(false);
    expect(recStopped.eventCount).toBeGreaterThanOrEqual(4);

    sendJson(host, { type: 'transport_stop' });
    await waitForType(host, 'transport_ack');

    sendJson(host, { type: 'record_export', name: 'Collab Recording' });
    const exported = await waitForType(host, 'record_exported', 15000);
    expect(exported.durationSec).toBeGreaterThan(0);

    // Verify render + EventTape participant attribution over HTTP REST & persisted score
    const rendersRes = await fetch(`${httpBase}/api/v1/renders`).then((r) => r.json());
    const matchedRender = rendersRes.renders.find((r: any) => r.id === exported.renderId);
    expect(matchedRender).toBeDefined();
    const safeRenderId = String(matchedRender.id);
    expect(safeRenderId).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    const scoreData = JSON.parse(readFileSync(join(tempRenderDir, safeRenderId, 'score.json'), 'utf8'));
    expect(scoreData.jam).toBe(true);
    expect(scoreData.eventTape.events.some((e: any) => e.participantId === hostId)).toBe(true);
    expect(scoreData.eventTape.events.some((e: any) => e.participantId === guestId)).toBe(true);

    // Score track playback
    sendJson(host, { type: 'track_add', presetId: 'default-voice', name: 'Score', inputMode: 'score' });
    const scoreTrackId = (await waitForType(host, 'track_added')).track.trackId;
    sendJson(host, {
      type: 'track_set_score',
      trackId: scoreTrackId,
      score: {
        bpm: 180,
        notes: [
          { id: 's1', startSec: 0, durationSec: 0.4, midi: 60, velocity: 0.8 },
          { id: 's2', startSec: 0.4, durationSec: 0.4, midi: 64, velocity: 0.8 },
        ],
      },
    });
    expect((await waitForType(host, 'score_status')).noteCount).toBe(2);

    sendJson(host, { type: 'transport_seek', positionSec: 0 });
    await waitForType(host, 'transport_ack');
    sendJson(host, { type: 'transport_play' });
    await waitForType(host, 'transport_ack');
    const telMsgs = await collectByType(host, 'jam_telemetry', 450);
    const activeSeen = telMsgs
      .flatMap((t: any) => t.tracks.filter((tr: any) => tr.trackId === scoreTrackId))
      .some((tr: any) => tr.voicesActive > 0);
    expect(activeSeen).toBe(true);

    sendJson(host, { type: 'transport_stop' });
    await waitForType(host, 'transport_ack');
    host.close();
    guest.close();
  });

  it('exercises LiveSession (/ws) hello, transport, notes, param updates, recording, ping/pong, errors, and max-session cap', async () => {
    const ws1 = await connectWs(`${wsBase}/ws`, ['vse.v1']);
    expect(ws1.protocol).toBe('vse.v1');

    // Invalid JSON and invalid schema before hello
    ws1.send('not-json{{{');
    expect((await waitForType(ws1, 'error')).code).toBe('PARSE_ERROR');
    sendJson(ws1, { type: 'unknown_bogus' });
    expect((await waitForType(ws1, 'error')).code).toBe('INVALID_MESSAGE');

    // Protocol mismatch then valid hello
    sendJson(ws1, { type: 'hello', protocolVersion: 999 });
    expect((await waitForType(ws1, 'error')).code).toBe('PROTOCOL_MISMATCH');

    sendJson(ws1, { type: 'hello', protocolVersion: 1 });
    const ack = await waitForType(ws1, 'hello_ack');
    expect(ack.presetId).toBe('default-voice');

    // Ping/pong
    sendJson(ws1, { type: 'ping', clientTimestamp: 12345 });
    const pong = await waitForType(ws1, 'pong');
    expect(pong.clientTimestamp).toBe(12345);

    // Transport play + record + notes + param_update + timbre_morph
    sendJson(ws1, { type: 'transport', command: 'play', bpm: 120 });
    expect((await waitForType(ws1, 'transport_ack')).state).toBe('playing');

    sendJson(ws1, { type: 'record_start' });
    expect((await waitForType(ws1, 'record_status')).recording).toBe(true);

    sendJson(ws1, { type: 'note_on', noteId: 'l1', midi: 60, velocity: 0.85 });
    await waitForType(ws1, 'note_ack');
    sendJson(ws1, { type: 'param_update', breathiness: 0.2, vibrato: { rateHz: 5, depthCents: 20 } });
    sendJson(ws1, { type: 'timbre_morph', weights: { [ack.timbres[0]]: 1.0 } });
    await new Promise((r) => setTimeout(r, 80));
    sendJson(ws1, { type: 'note_off', noteId: 'l1', releaseMs: 40 });
    await new Promise((r) => setTimeout(r, 40));

    sendJson(ws1, { type: 'record_stop', name: 'Live Take' });
    const recDone = await waitForType(ws1, 'record_status');
    expect(recDone.recording).toBe(false);

    // Max concurrent sessions cap (set to 2 in test harness)
    const ws2 = await connectWs(`${wsBase}/ws`);
    const ws3 = new WebSocket(`${wsBase}/ws`);
    const closeCode = await new Promise<number>((resolve) => {
      ws3.on('close', (code) => resolve(code));
    });
    expect(closeCode).toBe(4002);

    sendJson(ws1, { type: 'transport', command: 'stop' });
    expect((await waitForType(ws1, 'transport_ack')).state).toBe('stopped');
    ws1.close();
    ws2.close();
  });
});
