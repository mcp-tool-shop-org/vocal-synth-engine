import { createHash } from 'node:crypto';
import { getGitCommit } from '../util/gitCommit.js';
import { encodeFloatWav, normalizeAndMeasure, wavOptions } from '../../dsp/wav.js';
import type { LoadedVoicePreset } from '../../preset/schema.js';
import { loadVoicePreset } from '../../preset/loader.js';
import { StreamingVocalSynthEngine, StreamingVocalSynthConfig } from '../../engine/StreamingVocalSynthEngine.js';
import { resolve, join, sep } from 'node:path';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

export function getMaxRenderDurationSec(): number {
  const raw = Number(process.env.MAX_RENDER_DURATION_SEC);
  return Number.isFinite(raw) && raw > 0 ? raw : 60;
}

export function computeScoreDurationSec(score: {
  notes?: Array<{ startSec: number; durationSec: number }>;
}): number {
  let maxEndSec = 0;
  for (const n of score.notes || []) {
    const end = (n.startSec || 0) + (n.durationSec || 0);
    if (end > maxEndSec) maxEndSec = end;
  }
  return maxEndSec;
}

export function assertScoreDurationWithinCap(
  score: { notes?: Array<{ startSec: number; durationSec: number }> },
  maxRenderDurationSec = getMaxRenderDurationSec(),
): number {
  const maxEndSec = computeScoreDurationSec(score);
  if (maxEndSec > maxRenderDurationSec) {
    const err: any = new Error(
      `Score duration ${maxEndSec.toFixed(1)}s exceeds max ${maxRenderDurationSec}s`,
    );
    err.code = 'RENDER_TOO_LONG';
    err.hint = `Trim the score or raise MAX_RENDER_DURATION_SEC (currently ${maxRenderDurationSec})`;
    err.details = { scoreDurationSec: maxEndSec, maxRenderDurationSec };
    throw err;
  }
  return maxEndSec;
}

// --- Preset directory discovery ---
const PRESET_DIR = resolve(process.env.PRESET_DIR || 'presets');
const presetCache: Map<string, any> = new Map();

// S-014: presetId is a filesystem segment that flows from HTTP/WS input
// directly into a path.join.  Allow only safe characters and bound length
// so an attacker cannot escape PRESET_DIR with `../../etc` or similar.
const PRESET_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function isValidPresetId(id: unknown): id is string {
  return typeof id === 'string' && PRESET_ID_PATTERN.test(id);
}

/**
 * Resolve a preset ID to its manifest path.
 * Looks for <PRESET_DIR>/<presetId>/voicepreset.json
 *
 * S-014: rejects presetIds that don't match a strict allowlist BEFORE
 * touching the filesystem, and defence-in-depth re-resolves the joined
 * path and asserts it stays inside PRESET_DIR.
 */
export function resolvePresetPath(presetId: string): string {
  if (!isValidPresetId(presetId)) {
    const err: any = new Error(
      `Invalid presetId '${presetId}'. Must match /^[A-Za-z0-9_-]{1,64}$/`
    );
    err.code = 'INVALID_PRESET_ID';
    err.presetId = presetId;
    throw err;
  }

  const manifestPath = join(PRESET_DIR, presetId, 'voicepreset.json');

  // Defence-in-depth: resolve the joined path and verify it remains inside
  // PRESET_DIR (rejects symlink tricks and any sneaky bypass of the regex).
  const resolved = resolve(manifestPath);
  const presetDirSep = PRESET_DIR.endsWith(sep) ? PRESET_DIR : PRESET_DIR + sep;
  if (!resolved.startsWith(presetDirSep)) {
    const err: any = new Error(
      `presetId '${presetId}' resolves outside PRESET_DIR`
    );
    err.code = 'INVALID_PRESET_ID';
    err.presetId = presetId;
    throw err;
  }

  if (!existsSync(manifestPath)) {
    const available = listPresetIds();
    const err: any = new Error(
      `Preset '${presetId}' not found. Available presets: [${available.join(', ')}]`
    );
    err.code = 'PRESET_NOT_FOUND';
    err.presetId = presetId;
    err.presetDir = PRESET_DIR;
    err.available = available;
    throw err;
  }
  return manifestPath;
}

/**
 * List all valid preset IDs found in PRESET_DIR.
 */
export function listPresetIds(): string[] {
  if (!existsSync(PRESET_DIR)) return [];
  return readdirSync(PRESET_DIR, { withFileTypes: true })
    .filter(d => d.isDirectory() && existsSync(join(PRESET_DIR, d.name, 'voicepreset.json')))
    .map(d => d.name);
}

/**
 * Get full voice library metadata for the /api/presets endpoint.
 * Reads meta.json (human-friendly) + voicepreset.json (technical) per voice.
 */
export function listPresets() {
  const ids = listPresetIds();
  return ids.map(id => {
    try {
      const manifestPath = join(PRESET_DIR, id, 'voicepreset.json');
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
      const timbres = (manifest.timbres || []).map((t: any) => t.name);

      // Load meta.json if present; fallback to manifest fields
      const metaPath = join(PRESET_DIR, id, 'meta.json');
      let meta: any = {};
      if (existsSync(metaPath)) {
        try { meta = JSON.parse(readFileSync(metaPath, 'utf-8')); } catch {}
      }

      return {
        id,
        name: meta.name || manifest.id || id,
        description: meta.description || '',
        tags: meta.tags || [],
        defaultTimbre: meta.defaultTimbre || timbres[0] || '',
        timbres,
        sampleRateHz: manifest.sampleRateHz,
        version: manifest.version,
        ...(manifest.provenance ? { provenance: manifest.provenance } : {}),
      };
    } catch {
      return { id, name: id, error: 'Failed to read manifest' };
    }
  });
}

async function getPreset(presetId: string) {
  if (!presetCache.has(presetId)) {
    const manifestPath = resolvePresetPath(presetId);
    presetCache.set(presetId, await loadVoicePreset(manifestPath));
  }
  return presetCache.get(presetId)!;
}

// S-022 — git commit is now captured once at module load via
// src/server/util/gitCommit.ts; the local helper used to spawn `git
// rev-parse HEAD` per render.

/** Return PRESET_DIR and count for boot logging */
export function getPresetDirInfo() {
  return { presetDir: PRESET_DIR, count: listPresetIds().length, presets: listPresetIds() };
}

/** Direct and queued renders share the same output format and defaults. */
export function scoreRenderConfig(
  config: Partial<StreamingVocalSynthConfig>,
  preset: LoadedVoicePreset,
  presetPath: string,
): StreamingVocalSynthConfig {
  const { sampleRateHz, channels } = wavOptions.parse(config);
  return {
    sampleRateHz: sampleRateHz ?? preset.manifest.sampleRateHz,
    channels: channels ?? 1,
    blockSize: config.blockSize || 1024,
    presetPath,
    deterministic: config.deterministic || 'exact',
    rngSeed: config.rngSeed ?? 123456789,
    defaultTimbre: config.defaultTimbre || Object.keys(preset.timbres)[0],
    maxPolyphony: config.maxPolyphony || 4,
  };
}

export async function renderScoreToWav({ score, config }: { score: any; config: any }) {
  // Auto-phonemize lyrics if present and no manual phonemes provided
  if (score.lyrics?.text && !score.phonemes) {
    const { phonemizeLyrics } = await import('../../phonemize/index.js');
    const g2pResult = phonemizeLyrics(score.lyrics.text, score.notes || []);
    score.phonemes = g2pResult.events;
    for (const w of g2pResult.warnings) console.warn(`[G2P] ${w}`);
  }

  // Resolve preset — accept presetId or fall back to "default-voice"
  const presetId = config.presetId || 'default-voice';
  const preset = await getPreset(presetId);
  const presetPath = resolvePresetPath(presetId);

  const synthConfig = scoreRenderConfig(config, preset, presetPath);

  const engine = new StreamingVocalSynthEngine(synthConfig, preset, score);

  let maxEndSec = 0;
  const events: { time: number; type: 'start' | 'end' }[] = [];
  for (const note of score.notes || []) {
    const endSec = note.startSec + note.durationSec;
    if (endSec > maxEndSec) maxEndSec = endSec;
    events.push({ time: note.startSec, type: 'start' });
    events.push({ time: endSec, type: 'end' });
  }

  events.sort((a, b) => a.time === b.time ? (a.type === 'end' ? -1 : 1) : a.time - b.time);
  let currentVoices = 0;
  let voicesMax = 0;
  for (const ev of events) {
    if (ev.type === 'start') currentVoices++;
    else currentVoices--;
    if (currentVoices > voicesMax) voicesMax = currentVoices;
  }

  const tailSec = 0.3;
  const maxTimeSec = maxEndSec + tailSec;

  const totalSamples = Math.ceil((maxTimeSec * synthConfig.sampleRateHz) / synthConfig.blockSize) * synthConfig.blockSize;
  const actualDurationSec = totalSamples / synthConfig.sampleRateHz;

  // totalSamples and offset count frames, including in telemetry.
  const channels = engine.outputChannels;
  const outBuffer = new Float32Array(totalSamples * channels);
  const startTime = performance.now();

  let offset = 0;
  let blocksRendered = 0;
  while (offset < totalSamples) {
    const blockSamples = Math.min(synthConfig.blockSize, totalSamples - offset);
    const block = engine.render(blockSamples);
    outBuffer.set(block, offset * channels);
    offset += blockSamples;
    blocksRendered++;
  }

  const renderTimeMs = performance.now() - startTime;
  const rtf = actualDurationSec > 0 ? (renderTimeMs / 1000) / actualDurationSec : 0;

  const { peakDbfs, maxAbsDelta, maxDeltaIndex } = normalizeAndMeasure(outBuffer, channels);
  const wavBuffer = encodeFloatWav(outBuffer, synthConfig.sampleRateHz, channels);

  const commit = getGitCommit();
  const scoreHash = createHash('sha256').update(JSON.stringify(score)).digest('hex');
  const wavHash = createHash('sha256').update(wavBuffer).digest('hex');

  const provenance = { commit, scoreHash, wavHash, config: synthConfig, presetId };
  const telemetry = {
    maxAbsDelta, maxDeltaIndex, maxDeltaTimeSec: maxDeltaIndex / synthConfig.sampleRateHz,
    totalSamples, blocksRendered, durationSec: actualDurationSec, scoreDurationSec: maxEndSec,
    notesEndSec: maxEndSec,
    tailSec, renderTimeMs, rtf,
    peakDbfs, voicesMax
  };

  return {
    wavBytes: wavBuffer,
    telemetry,
    provenance,
    durationSec: actualDurationSec
  };
}
