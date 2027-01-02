import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();

function relativeLuminance(hex: string): number {
  const clean = hex.replace(/^#/, '');
  const rgb = [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!;
}

function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('Cockpit & Site WCAG 2.2 AA invariants (Wave G16)', () => {
  const html = readFileSync(resolve(ROOT, 'apps/cockpit/index.html'), 'utf-8');
  const mainTs = readFileSync(resolve(ROOT, 'apps/cockpit/src/main.ts'), 'utf-8');
  const siteCss = readFileSync(resolve(ROOT, 'site/src/styles/global.css'), 'utf-8');

  it('places <header> outside <main>, provides a skip link, and exposes tablist/dialog/live-region semantics', () => {
    expect(html).toContain('<a href="#main-content" class="skip-link">');
    expect(html.indexOf('</header>')).toBeLessThan(html.indexOf('<main id="main-content"'));
    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('role="tabpanel"');
    expect(html).toContain('id="score-input" rows="10" spellcheck="false" aria-label="Score JSON"');
    expect(html).toContain('id="compare-modal" class="modal" role="dialog" aria-modal="true"');
    expect(html).toContain('id="status-strip" role="status" aria-live="polite"');
    expect(html).toContain('id="toast-container" class="toast-container" role="status" aria-live="polite"');
  });

  it('supports keyboard operation on piano-roll notes, XY pad, tabs, compare modal, and shortcut toggle', () => {
    expect(html).toContain('id="live-kbd-shortcuts"');
    expect(html).toContain('id="xy-pad"');
    expect(html).toContain('role="application"');
    expect(mainTs).toContain('liveKbdShortcuts && !liveKbdShortcuts.checked');
    expect(mainTs).toContain('setXyNormalized(');
    expect(mainTs).toContain("el.setAttribute('role', 'button')");
    expect(mainTs).toContain("if (e.key === 'Escape')");
    expect(mainTs).toContain('aria-label="Delete render');
  });

  it('meets WCAG 2.2 AA contrast, visible focus, 24px targets, and reduced motion in cockpit and site CSS', () => {
    const muted = html.match(/--text-muted:\s*(#[0-9a-fA-F]{6})/)?.[1];
    const border = html.match(/--border:\s*(#[0-9a-fA-F]{6})/)?.[1];
    expect(muted).toBeDefined();
    expect(border).toBeDefined();
    expect(contrastRatio(muted!, '#1e1e1e')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(border!, '#1e1e1e')).toBeGreaterThanOrEqual(3.0);
    expect(html).not.toMatch(/\*:\s*focus\s*\{\s*outline:\s*none;\s*\}/);
    expect(html).toContain('@media (prefers-reduced-motion: reduce)');
    expect(html).toContain('min-height: 24px');

    const siteEdge = siteCss.match(/--color-edge:\s*(#[0-9a-fA-F]{6})/)?.[1];
    expect(siteEdge).toBeDefined();
    expect(contrastRatio(siteEdge!, '#0f1215')).toBeGreaterThanOrEqual(3.0);
  });
});
