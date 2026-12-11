import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import wavefile from 'wavefile';
import {
  textToPhonemes,
  phonemizeLyrics,
  syllabify,
  formatSyllables,
  tokenizeLyrics,
  lookupWord,
  fallbackG2P,
  stripStress,
  parsePhoneme,
  parsePronunciation,
  getTimbreHint,
  getVowelBlendWeights,
} from '../src/phonemize/index.js';
import { renderScoreToWav } from '../src/server/services/renderScoreToWav.js';
import type { VocalNote } from '../src/types/score.js';

const { WaveFile } = wavefile;
const SR = 48000;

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

describe('G2P phonemization & syllabification (migrated from scripts/test-g2p.ts)', () => {
  it('resolves CMU dictionary entries and syllabifies multi-syllable words', () => {
    const helloResult = textToPhonemes('hello');
    expect(helloResult).toHaveLength(1);
    expect(helloResult[0].source).toBe('dictionary');
    const symbols = helloResult[0].phonemes.map((p) => p.symbol);
    expect(symbols).toContain('HH');
    expect(symbols).toContain('OW');

    const syls = syllabify(helloResult[0].phonemes);
    expect(syls).toHaveLength(2);
    expect(formatSyllables(syls)).toContain('.');
  });

  it('handles multi-word lyrics, punctuation stripping, and contractions', () => {
    expect(tokenizeLyrics("Hello, world! Don't stop.")).toEqual(['hello', 'world', "don't", 'stop']);
    const hw = textToPhonemes('hello world');
    expect(hw).toHaveLength(2);
    expect(hw.every((w) => w.source === 'dictionary')).toBe(true);
    expect(lookupWord('HELLO')).not.toBeNull();
    expect(lookupWord('notawordxyz123')).toBeNull();
  });

  it('falls back deterministically for out-of-vocabulary words and digraphs', () => {
    const fb = textToPhonemes('xyzzyx shimmers phlox');
    expect(fb[0].source).toBe('fallback');
    expect(fb[0].phonemes.some((p) => p.kind === 'vowel')).toBe(true);

    const digraphs = fallbackG2P('ching');
    expect(digraphs.length).toBeGreaterThan(0);
    const silentOrNoVowel = fallbackG2P(' rhythm ');
    expect(silentOrNoVowel.length).toBeGreaterThan(0);
  });

  it('parses ARPAbet stress markers, vowel timbre hints, and blend weights', () => {
    expect(stripStress('AH1')).toEqual({ base: 'AH', stress: 1 });
    expect(stripStress('S')).toEqual({ base: 'S', stress: null });

    const vowel = parsePhoneme('IY1');
    expect(vowel).toEqual({ symbol: 'IY', kind: 'vowel', stress: 1 });
    const cons = parsePhoneme('SH');
    expect(cons).toEqual({ symbol: 'SH', kind: 'consonant', stress: null });

    const pron = parsePronunciation('HH AH0 L OW1');
    expect(pron).toHaveLength(4);
    expect(getTimbreHint(parsePhoneme('AA1'))).toBe('AH');
    expect(getTimbreHint(parsePhoneme('IY1'))).toBe('EE');
    expect(getTimbreHint(parsePhoneme('UW1'))).toBe('OO');
    expect(getTimbreHint(parsePhoneme('SH'))).toBeUndefined();
    expect(getVowelBlendWeights('EY')).not.toBeNull();
    expect(getVowelBlendWeights('NOT_A_VOWEL')).toBeNull();
  });

  it('handles consonant-only phoneme sequences in syllabify gracefully', () => {
    const onlyConsonants = parsePronunciation('S T R');
    const syls = syllabify(onlyConsonants);
    expect(Array.isArray(syls)).toBe(true);
    expect(syllabify([])).toEqual([]);
  });

  it('aligns syllables to notes with exact window timing and warns on overflow or non-English tags', () => {
    const notes: VocalNote[] = [
      { id: 'n1', startSec: 0.0, durationSec: 0.5, midi: 60 },
      { id: 'n2', startSec: 0.5, durationSec: 0.5, midi: 64 },
      { id: 'n3', startSec: 1.0, durationSec: 0.5, midi: 67 },
    ];
    const aligned = phonemizeLyrics('hello world', notes);
    const vowels = aligned.events.filter((e) => e.kind === 'vowel');
    expect(vowels).toHaveLength(3);
    expect(vowels.every((e) => e.timbreHint !== undefined)).toBe(true);

    const note1End = aligned.events
      .filter((e) => e.tSec >= 0.0 && e.tSec < 0.5)
      .reduce((m, e) => Math.max(m, e.tSec + e.durSec), 0);
    const note2End = aligned.events
      .filter((e) => e.tSec >= 0.5 && e.tSec < 1.0)
      .reduce((m, e) => Math.max(m, e.tSec + e.durSec), 0);
    const note3End = aligned.events
      .filter((e) => e.tSec >= 1.0 && e.tSec < 1.5)
      .reduce((m, e) => Math.max(m, e.tSec + e.durSec), 0);
    expect(note1End).toBeCloseTo(0.5, 3);
    expect(note2End).toBeCloseTo(1.0, 3);
    expect(note3End).toBeCloseTo(1.5, 3);

    // Overflow: 3 syllables over 1 short note (also tests edge clamping on tiny note duration)
    const overflow = phonemizeLyrics('strengths world hello', [
      { id: 'tiny', startSec: 0, durationSec: 0.04, midi: 60 },
    ]);
    expect(overflow.warnings.some((w) => w.toLowerCase().includes('syllable'))).toBe(true);
    expect(overflow.events.filter((e) => e.kind === 'vowel')).toHaveLength(1);

    // Non-English language warning + empty lyrics/notes edge cases
    const langWarn = phonemizeLyrics('bonjour', notes, 'fr-FR');
    expect(langWarn.warnings.some((w) => w.includes('fr-FR'))).toBe(true);
    expect(phonemizeLyrics('', notes).events).toEqual([]);
    expect(phonemizeLyrics('hello', []).events).toEqual([]);
  });
});

describe('Lyrics golden end-to-end synthesis (migrated from scripts/test-lyrics-golden.ts)', () => {
  it('auto-phonemizes lyrics.text into audible consonant onset + click-free deterministic vowel blend', async () => {
    const score = {
      bpm: 120,
      lyrics: { text: 'hello' },
      notes: [
        { id: 'n1', midi: 60, startSec: 0.0, durationSec: 0.6, velocity: 0.8 },
        { id: 'n2', midi: 64, startSec: 0.6, durationSec: 0.6, velocity: 0.8 },
      ],
    };
    const config = {
      presetId: 'kokoro-am-fenrir',
      blockSize: 1024,
      deterministic: 'exact' as const,
      rngSeed: 42,
      maxPolyphony: 4,
    };

    const res1 = await renderScoreToWav({ score: structuredClone(score), config });
    const res2 = await renderScoreToWav({ score: structuredClone(score), config });

    const h1 = createHash('sha256').update(res1.wavBytes).digest('hex');
    const h2 = createHash('sha256').update(res2.wavBytes).digest('hex');
    expect(h1).toBe(h2);
    expect(res1.telemetry.maxAbsDelta).toBeLessThan(0.70);

    const decoded = new WaveFile(res1.wavBytes);
    let pcm = decoded.getSamples(false, Float32Array as any) as any;
    if (Array.isArray(pcm)) pcm = pcm[0];

    const onsetRms = rms(pcm, 0.0, 0.04);
    const vowel1Rms = rms(pcm, 0.15, 0.45);
    const vowel2Rms = rms(pcm, 0.75, 1.05);
    const onsetZcr = zeroCrossingRate(pcm, 0.0, 0.04);
    const vowel1Zcr = zeroCrossingRate(pcm, 0.15, 0.45);

    expect(onsetRms).toBeGreaterThan(0.0005);
    expect(vowel1Rms).toBeGreaterThan(0.01);
    expect(vowel2Rms).toBeGreaterThan(0.01);
    expect(onsetZcr).toBeGreaterThan(vowel1Zcr);
  });
});
