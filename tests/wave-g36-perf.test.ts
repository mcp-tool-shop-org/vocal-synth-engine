import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import {
  clearVoicePresetCache,
  loadVoicePreset,
  loadVoicePresetCached,
} from '../src/preset/loader.js';
import { MonophonicRenderer } from '../src/engine/renderer.js';
import { StreamingVocalSynthEngine } from '../src/engine/StreamingVocalSynthEngine.js';
import { LiveSession } from '../src/server/services/LiveSession.js';
import type { LoadedVoicePreset } from '../src/preset/schema.js';
import type { VocalScore } from '../src/types/score.js';
import { PRESET_PATH, hashFloat32 } from './helpers/index.js';

describe('Wave G36 DSP and session performance optimizations', () => {
  let preset: LoadedVoicePreset;

  beforeAll(async () => {
    preset = await loadVoicePreset(PRESET_PATH);
  });

  beforeEach(() => {
    clearVoicePresetCache();
  });

  it('MonophonicRenderer skips per-block SHA-256 when enableTelemetryHash=false while rendering identical audio', () => {
    const timbreId = Object.keys(preset.timbres)[0];
    const numSamples = 256;
    const params = {
      f0Hz: new Float32Array(numSamples).fill(220),
      amp: new Float32Array(numSamples).fill(0.5),
      timbreWeights: { [timbreId]: new Float32Array(numSamples).fill(1.0) },
      breathiness: new Float32Array(numSamples).fill(0.05),
      consonantAmp: new Float32Array(numSamples),
      consonantHpfCutoff: new Float32Array(numSamples),
      harmonicGain: new Float32Array(numSamples).fill(1.0),
    };

    const withHash = new MonophonicRenderer(preset, 42, undefined, preset.manifest.sampleRateHz, true);
    const noHash = new MonophonicRenderer(preset, 42, undefined, preset.manifest.sampleRateHz, false);

    const outA = new Float32Array(numSamples);
    const outB = new Float32Array(numSamples);
    withHash.renderBlock(params, outA);
    noHash.renderBlock(params, outB);

    expect(hashFloat32(outB)).toBe(hashFloat32(outA));
    expect(withHash.getTelemetryAndReset().samplesSeen).toBe(numSamples);
    expect(noHash.getTelemetryAndReset().samplesSeen).toBe(numSamples);
  });

  it('StreamingVocalSynthEngine preserves byte-identical output and skips silent voices cleanly', () => {
    const score: VocalScore = {
      bpm: 120,
      notes: [
        { id: 'n0', startSec: 0.05, durationSec: 0.15, midi: 69 },
      ],
    };
    const cfg = {
      presetPath: PRESET_PATH,
      deterministic: 'exact' as const,
      sampleRateHz: preset.manifest.sampleRateHz,
      blockSize: 256,
      maxPolyphony: 4,
      rngSeed: 12345,
      defaultTimbre: Object.keys(preset.timbres)[0],
    };
    const e1 = new StreamingVocalSynthEngine(cfg, preset, score);
    const e2 = new StreamingVocalSynthEngine(cfg, preset, score);

    for (let b = 0; b < 40; b++) {
      const a = e1.render(256);
      const c = e2.render(256);
      expect(hashFloat32(a)).toBe(hashFloat32(c));
    }
  });

  it('loadVoicePresetCached returns cached preset instance across repeated and concurrent loads', async () => {
    const [p1, p2] = await Promise.all([
      loadVoicePresetCached(PRESET_PATH),
      loadVoicePresetCached(PRESET_PATH),
    ]);
    expect(p1).toBe(p2);

    const p3 = await loadVoicePresetCached(PRESET_PATH);
    expect(p3).toBe(p1);
  });

  it('LiveSession tracks recordedSamples incrementally across captured blocks', () => {
    const sent: unknown[] = [];
    const fakeWs = {
      readyState: 1,
      bufferedAmount: 0,
      send: (data: unknown) => sent.push(data),
    } as any;
    const session = new LiveSession(fakeWs);
    (session as any).recording = true;
    session.captureBlock(new Float32Array([0.1, 0.2, 0.3]));
    session.captureBlock(new Float32Array([0.4, 0.5]));

    const recorded = session.getRecordedAudio();
    expect(recorded).not.toBeNull();
    expect(recorded!.length).toBe(5);
    expect(recorded![0]).toBeCloseTo(0.1);
    expect(recorded![4]).toBeCloseTo(0.5);
    session.destroy();
    expect(session.getRecordedAudio()).toBeNull();
  });
});
