import { describe, it, expect } from 'vitest';
import { resolve } from 'node:path';
import wavefile from 'wavefile';
import { renderScoreToWav } from '../src/server/services/renderScoreToWav.js';
import { loadVoicePreset } from '../src/preset/loader.js';
import { StreamingVocalSynthEngine } from '../src/engine/StreamingVocalSynthEngine.js';
import { LiveSynthEngine } from '../src/engine/LiveSynthEngine.js';

const { WaveFile } = wavefile;
const SR = 48000;

function decodeMono(wavBytes: Buffer): Float32Array {
  const decoded = new WaveFile(wavBytes);
  const samples = decoded.getSamples(false, Float32Array as any) as any;
  return Array.isArray(samples) ? samples[0] : samples;
}

function rms(pcm: Float32Array, startSec: number, endSec: number): number {
  const s = Math.round(startSec * SR);
  const e = Math.round(endSec * SR);
  let sum = 0;
  let n = 0;
  for (let i = s; i < e && i < pcm.length; i++) {
    sum += pcm[i] * pcm[i];
    n++;
  }
  return n > 0 ? Math.sqrt(sum / n) : 0;
}

function zeroCrossingRate(pcm: Float32Array, startSec: number, endSec: number): number {
  const s = Math.round(startSec * SR);
  const e = Math.round(endSec * SR);
  let crossings = 0;
  for (let i = s + 1; i < e && i < pcm.length; i++) {
    if ((pcm[i] >= 0) !== (pcm[i - 1] >= 0)) crossings++;
  }
  const n = e - s;
  return n > 1 ? crossings / (n - 1) : 0;
}

describe('Consonant, multi-timbre, noise-tail & score synthesis (migrated from scripts/test-*.ts)', () => {
  const fenrirConfig = {
    presetId: 'kokoro-am-fenrir',
    blockSize: 1024,
    deterministic: 'exact' as const,
    rngSeed: 42,
    maxPolyphony: 4,
  };

  it('synthesizes distinct fricative (S), plosive (T), and nasal (M) consonant envelopes', async () => {
    // 1. Fricative S: high ZCR noise burst
    const sRes = await renderScoreToWav({
      score: {
        bpm: 120,
        notes: [{ id: 'n1', midi: 60, startSec: 0.0, durationSec: 0.8, timbre: 'AH', velocity: 0.8 }],
        phonemes: [
          { tSec: 0.0, durSec: 0.15, phoneme: 'S', kind: 'consonant' as const, strength: 0.5 },
          { tSec: 0.15, durSec: 0.65, phoneme: 'AH', kind: 'vowel' as const, timbreHint: 'AH' },
        ],
      },
      config: fenrirConfig,
    });
    const sPcm = decodeMono(sRes.wavBytes);
    expect(rms(sPcm, 0.0, 0.15)).toBeGreaterThan(0.001);
    expect(zeroCrossingRate(sPcm, 0.0, 0.15)).toBeGreaterThan(zeroCrossingRate(sPcm, 0.3, 0.6));

    // 2. Plosive T: closure quieter than burst
    const tRes = await renderScoreToWav({
      score: {
        bpm: 120,
        notes: [{ id: 'n1', midi: 60, startSec: 0.0, durationSec: 0.8, timbre: 'AH', velocity: 0.8 }],
        phonemes: [
          { tSec: 0.0, durSec: 0.1, phoneme: 'T', kind: 'consonant' as const, strength: 0.9 },
          { tSec: 0.1, durSec: 0.7, phoneme: 'AH', kind: 'vowel' as const, timbreHint: 'AH' },
        ],
      },
      config: fenrirConfig,
    });
    const tPcm = decodeMono(tRes.wavBytes);
    const closureRms = rms(tPcm, 0.0, 0.07);
    const burstRms = rms(tPcm, 0.07, 0.1);
    expect(burstRms).toBeGreaterThan(0.001);
    expect(burstRms).toBeGreaterThan(closureRms * 1.5);

    // 3. Nasal M: voiced with reduced harmonic energy relative to sustained vowel
    const mRes = await renderScoreToWav({
      score: {
        bpm: 120,
        notes: [{ id: 'n1', midi: 60, startSec: 0.0, durationSec: 0.8, timbre: 'AH', velocity: 0.8 }],
        phonemes: [
          { tSec: 0.0, durSec: 0.2, phoneme: 'M', kind: 'consonant' as const, strength: 0.7 },
          { tSec: 0.2, durSec: 0.6, phoneme: 'AH', kind: 'vowel' as const, timbreHint: 'AH' },
        ],
      },
      config: fenrirConfig,
    });
    const mPcm = decodeMono(mRes.wavBytes);
    expect(rms(mPcm, 0.05, 0.18)).toBeGreaterThan(0.001);
    expect(rms(mPcm, 0.35, 0.65)).toBeGreaterThan(rms(mPcm, 0.05, 0.18));
  });

  it('renders spectrally distinct AH / EE / OO timbres deterministically without clicks', async () => {
    const score = {
      bpm: 120,
      notes: [
        { id: 'a', midi: 60, startSec: 0.0, durationSec: 0.8, timbre: 'AH', velocity: 0.8 },
        { id: 'e', midi: 60, startSec: 1.0, durationSec: 0.8, timbre: 'EE', velocity: 0.8 },
        { id: 'o', midi: 60, startSec: 2.0, durationSec: 0.8, timbre: 'OO', velocity: 0.8 },
      ],
    };
    const cfg = {
      presetId: 'kokoro-am-fenrir',
      blockSize: 1024,
      deterministic: 'exact' as const,
      rngSeed: 123456789,
      maxPolyphony: 4,
    };
    const r1 = await renderScoreToWav({ score, config: cfg });
    const r2 = await renderScoreToWav({ score, config: cfg });
    expect(r1.provenance.wavHash).toBe(r2.provenance.wavHash);
    expect(r1.telemetry.maxAbsDelta).toBeLessThan(1.95);

    const pcm = decodeMono(r1.wavBytes);
    const cAH = (zeroCrossingRate(pcm, 0.15, 0.65) * SR) / 2;
    const cEE = (zeroCrossingRate(pcm, 1.15, 1.65) * SR) / 2;
    const cOO = (zeroCrossingRate(pcm, 2.15, 2.65) * SR) / 2;
    expect(
      Math.abs(cAH - cEE) > 100 || Math.abs(cEE - cOO) > 100 || Math.abs(cAH - cOO) > 100,
    ).toBe(true);
  });

  it('decays noise cleanly during note release and gates post-release silence', async () => {
    const timbres = ['AH', 'EE', 'OO'];
    const score = {
      bpm: 120,
      notes: timbres.map((t, i) => ({
        id: `tail-${t}`,
        midi: 60,
        startSec: i * 2.0,
        durationSec: 1.0,
        timbre: t,
        velocity: 0.8,
      })),
    };
    const result = await renderScoreToWav({ score, config: fenrirConfig });
    const pcm = decodeMono(result.wavBytes);

    for (let i = 0; i < timbres.length; i++) {
      const ns = i * 2.0;
      const sustainRms = rms(pcm, ns + 0.2, ns + 0.8);
      const releaseRms = rms(pcm, ns + 1.0, ns + 1.1);
      const silenceRms = rms(pcm, ns + 1.15, ns + 1.5);
      expect(releaseRms / sustainRms).toBeLessThan(0.75);
      expect(silenceRms).toBeLessThan(1e-5);
    }
  });

  it('exercises StreamingVocalSynthEngine stereo panning, seek/reset/panic, automation lanes, and telemetry', async () => {
    const presetPath = resolve('presets/default-voice/voicepreset.json');
    const preset = await loadVoicePreset(presetPath);
    const defaultTimbre = Object.keys(preset.timbres)[0];
    const score = {
      bpm: 120,
      notes: [
        {
          id: 'left',
          midi: 60,
          startSec: 0,
          durationSec: 0.4,
          velocity: 0.85,
          pan: -0.8,
          vibrato: { rateHz: 5.5, depthCents: 35, onsetSec: 0.05 },
          portamentoSec: 0.05,
        },
        {
          id: 'right',
          midi: 67,
          startSec: 0.1,
          durationSec: 0.4,
          velocity: 0.85,
          pan: 0.8,
          portamentoSec: 0.08,
        },
      ],
      lanes: {
        dynamics: [
          { tSec: 0, value: 0.6 },
          { tSec: 0.5, value: 1.0 },
        ],
        breathiness: [
          { tSec: 0, value: 0.1 },
          { tSec: 0.5, value: 0.3 },
        ],
        timbreMorph: {
          [defaultTimbre]: [
            { tSec: 0, value: 1.0 },
            { tSec: 0.5, value: 0.5 },
          ],
        },
      },
    };

    const engine = new StreamingVocalSynthEngine(
      {
        sampleRateHz: preset.manifest.sampleRateHz,
        blockSize: 512,
        presetPath,
        deterministic: 'exact',
        rngSeed: 99,
        defaultTimbre,
        maxPolyphony: 4,
        channels: 2,
      },
      preset,
      score as any,
    );

    expect((engine as unknown as { channels: number }).channels).toBe(2);
    const stereoBlock = engine.render(512);
    expect(stereoBlock.length).toBe(1024);

    // Auto-grow buffer when rendering larger block than initial blockSize
    const grownBlock = engine.render(1024);
    expect(grownBlock.length).toBe(2048);

    const tel = engine.getTelemetryAndReset();
    expect(tel.samplesRendered).toBe(1536);
    expect(tel.growBuffersEvents).toBeGreaterThanOrEqual(1);

    // Update lanes, seek, panic, and reset
    engine.setLanes({ dynamics: [{ tSec: 0, value: 0.9 }] });
    engine.seek(0.2);
    expect(engine.render(256).length).toBe(512);
    engine.panic();
    engine.reset();
    const afterReset = engine.render(512);
    expect(afterReset.length).toBe(1024);
  });

  it('exercises LiveSynthEngine real-time voice stealing, stuck-note release, morphing, and controls', async () => {
    const presetPath = resolve('presets/default-voice/voicepreset.json');
    const preset = await loadVoicePreset(presetPath);
    const timbres = Object.keys(preset.timbres);

    const live = new LiveSynthEngine(
      {
        sampleRateHz: preset.manifest.sampleRateHz,
        blockSize: 512,
        maxPolyphony: 2,
        defaultTimbre: timbres[0],
        rngSeed: 77,
      },
      preset,
    );

    // Stopped engine renders silence
    const silent = live.render();
    expect(silent.every((s) => s === 0)).toBe(true);

    live.play();
    live.setLimiter(true);
    expect(live.limiter).toBe(true);
    if (timbres.length >= 2) {
      live.setTimbreWeights({ [timbres[0]]: 0.5, [timbres[1]]: 0.5 });
    }
    live.updateConfig({ rngSeed: 88 });

    // Trigger 3 notes on maxPolyphony=2 to exercise voice stealing
    live.noteOn({
      noteId: 'v1',
      midi: 60,
      velocity: 0.8,
      portamentoMs: 40,
      vibrato: { rateHz: 5, depthCents: 25, onsetSec: 0.02 },
    });
    live.render();
    live.noteOn({ noteId: 'v2', midi: 64, velocity: 0.8, breathiness: 0.2 });
    live.render();
    live.noteOn({
      noteId: 'v3',
      midi: 67,
      velocity: 0.9,
      vibrato: { rateHz: 6, depthCents: 20, onsetSec: 0.01 },
    });
    const block = live.render();
    expect(block.some((s) => Math.abs(s) > 0)).toBe(true);

    // Stuck-note release with threshold 0s releases held active notes
    const released = live.releaseStuckNotes(0);
    expect(released).toBeGreaterThanOrEqual(1);

    live.noteOff('v3', 50);
    live.render();
    const tel = live.getTelemetryAndReset();
    expect(tel.voicesStolenLastWindow).toBeGreaterThanOrEqual(1);

    live.setTimbreWeights(null);
    live.panic();
    live.stop();
  });
});
