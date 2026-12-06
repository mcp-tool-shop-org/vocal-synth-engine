import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { server } from '../src/mcp/server.js';

/**
 * tools/list ToolAnnotations contract.
 *
 * Drives a real `tools/list` round-trip (in-memory client ↔ the exported MCP
 * server) and asserts that EVERY registered tool emits all four explicit
 * boolean MCP hints, with values that match a behavior audit of each handler.
 *
 * Anti-`Caution` rule: `readOnlyHint` must be `true` ONLY for pure-read
 * handlers (zero subprocess / file-write / delete / network calls) and `false`
 * for the synthesis handler (`render_score`, which drives
 * StreamingVocalSynthEngine in-process). This suite fails if a new tool is
 * registered without the four hints, or if `render_score` is ever mislabeled
 * read-only.
 */
const HINT_KEYS = [
  'readOnlyHint',
  'destructiveHint',
  'idempotentHint',
  'openWorldHint',
] as const;

type HintKey = (typeof HINT_KEYS)[number];

// Behavior-audited expected hints. render_score runs the in-process synthesis
// engine (NOT read-only); the other four are pure read/compute paths. No
// handler writes, deletes, spawns a subprocess, hits the network, or performs a
// destructive update — so destructiveHint/openWorldHint are false and
// idempotentHint is true across the board.
const EXPECTED: Record<string, Record<HintKey, boolean>> = {
  render_score: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  phonemize_text: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  list_presets: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  validate_score: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  inspect_preset: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

describe('MCP tools/list ToolAnnotations', () => {
  let client: Client;
  let tools: Awaited<ReturnType<Client['listTools']>>['tools'];

  beforeAll(async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    client = new Client({ name: 'annotation-contract-test', version: '0.0.0' });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    ({ tools } = await client.listTools());
  });

  afterAll(async () => {
    await client?.close();
    await server.close();
  });

  it('exposes exactly the expected tool set', () => {
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual(Object.keys(EXPECTED).sort());
  });

  it('emits all four explicit boolean hints on 100% of registered tools', () => {
    expect(tools.length).toBeGreaterThan(0);
    for (const tool of tools) {
      expect(tool.annotations, `${tool.name} is missing annotations`).toBeDefined();
      for (const key of HINT_KEYS) {
        expect(
          typeof tool.annotations?.[key],
          `${tool.name}.${key} must be an explicit boolean`,
        ).toBe('boolean');
      }
    }
  });

  it('declares behavior-accurate hint values (Anti-Caution rule)', () => {
    for (const tool of tools) {
      const expected = EXPECTED[tool.name];
      expect(expected, `unexpected tool "${tool.name}" — update the audit matrix`).toBeDefined();
      for (const key of HINT_KEYS) {
        expect(tool.annotations?.[key], `${tool.name}.${key}`).toBe(expected[key]);
      }
    }
  });

  it('preserves an object inputSchema on every tool (registerTool migration is behavior-neutral)', () => {
    for (const tool of tools) {
      expect(tool.inputSchema?.type, `${tool.name}.inputSchema.type`).toBe('object');
    }
  });
});
