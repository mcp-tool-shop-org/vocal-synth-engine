import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { server } from '../src/mcp/server.js';

function parseToolJson(result: any): any {
  const first = result?.content?.[0];
  expect(first?.type).toBe('text');
  return JSON.parse(first.text);
}

describe('MCP server 5-tool execution contract', () => {
  let client: Client;

  beforeAll(async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    client = new Client({ name: 'mcp-tools-test', version: '1.0.0' });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
  });

  afterAll(async () => {
    await client?.close();
    await server.close();
  });

  it('list_presets enumerates bundled presets with metadata and timbres', async () => {
    const res = await client.callTool({ name: 'list_presets', arguments: {} });
    const data = parseToolJson(res);
    expect(data.ok).toBe(true);
    expect(data.count).toBeGreaterThanOrEqual(15);
    expect(data.presets.some((p: any) => p.id === 'default-voice')).toBe(true);
  });

  it('inspect_preset returns manifest + harmonic energy for valid presets and structured error for missing presets', async () => {
    const okRes = await client.callTool({
      name: 'inspect_preset',
      arguments: { preset_id: 'default-voice' },
    });
    const okData = parseToolJson(okRes);
    expect(okData.ok).toBe(true);
    expect(okData.preset_id).toBe('default-voice');
    expect(typeof okData.id).toBe('string');
    expect(Array.isArray(okData.timbres)).toBe(true);
    expect(okData.timbres.length).toBeGreaterThan(0);
    expect(typeof okData.timbres[0].harmonicEnergy).toBe('number');

    const errRes = await client.callTool({
      name: 'inspect_preset',
      arguments: { preset_id: 'nonexistent-preset-xyz' },
    });
    expect(errRes.isError).toBe(true);
    const errData = parseToolJson(errRes);
    expect(errData.ok).toBe(false);
    expect(errData.error.code).toBe('PRESET_NOT_FOUND');
    expect(Array.isArray(errData.error.available_presets)).toBe(true);
  });

  it('validate_score validates well-formed scores and rejects malformed scores cleanly', async () => {
    const valid = await client.callTool({
      name: 'validate_score',
      arguments: {
        score: {
          bpm: 120,
          notes: [{ id: 'n1', startSec: 0, durationSec: 0.5, midi: 60 }],
        },
      },
    });
    const validData = parseToolJson(valid);
    expect(validData.ok).toBe(true);
    expect(validData.noteCount).toBe(1);
    expect(validData.durationSec).toBe(0.5);

    const invalid = await client.callTool({
      name: 'validate_score',
      arguments: { score: { bpm: -50, notes: 'not-an-array' } },
    });
    expect(invalid.isError).toBe(true);
    const invalidData = parseToolJson(invalid);
    expect(invalidData.ok).toBe(false);
  });

  it('phonemize_text supports both word mode and note-aligned mode with language/fallback warnings', async () => {
    const wordRes = await client.callTool({
      name: 'phonemize_text',
      arguments: { text: 'hello xyzzyx', language: 'fr-FR' },
    });
    const wordData = parseToolJson(wordRes);
    expect(wordData.ok).toBe(true);
    expect(wordData.mode).toBe('word');
    expect(wordData.words).toHaveLength(2);
    expect(wordData.warnings.length).toBeGreaterThanOrEqual(2);

    const alignedRes = await client.callTool({
      name: 'phonemize_text',
      arguments: {
        text: 'hello',
        notes: [
          { id: 'n1', startSec: 0, durationSec: 0.4, midi: 60 },
          { id: 'n2', startSec: 0.4, durationSec: 0.4, midi: 64 },
        ],
      },
    });
    const alignedData = parseToolJson(alignedRes);
    expect(alignedData.ok).toBe(true);
    expect(alignedData.mode).toBe('aligned');
    expect(alignedData.events.length).toBeGreaterThan(0);
  });

  it('render_score synthesizes deterministic base64 WAV and returns structured error on bad preset', async () => {
    const okRes = await client.callTool({
      name: 'render_score',
      arguments: {
        preset_id: 'default-voice',
        deterministic: 'exact',
        rng_seed: 42,
        score: {
          bpm: 120,
          notes: [{ id: 'n1', startSec: 0, durationSec: 0.3, midi: 60, velocity: 0.8 }],
        },
      },
    });
    const okData = parseToolJson(okRes);
    expect(okData.ok).toBe(true);
    expect(okData.duration_sec).toBeGreaterThan(0);
    expect(Buffer.from(okData.wav_base64, 'base64').subarray(0, 4).toString('ascii')).toBe('RIFF');

    const failRes = await client.callTool({
      name: 'render_score',
      arguments: {
        preset_id: 'missing-voice',
        score: {
          bpm: 120,
          notes: [{ id: 'n1', startSec: 0, durationSec: 0.2, midi: 60 }],
        },
      },
    });
    expect(failRes.isError).toBe(true);
    const failData = parseToolJson(failRes);
    expect(failData.ok).toBe(false);
    expect(failData.error.code).toBe('PRESET_NOT_FOUND');
  });
});
