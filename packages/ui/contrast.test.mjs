import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const css = fs.readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

function block(name) {
  const parts = css.split('\n[data-theme="dark"]');
  const source = name === 'light' ? parts[0] : parts[1];
  const read = (token) => {
    const match = source.match(new RegExp(`${token}:\\s*(#[0-9a-fA-F]{6}|var\\((--[a-z0-9-]+)\\))`));
    assert.ok(match, token);
    return match[2] ? read(match[2]) : match[1].toLowerCase();
  };
  return read;
}

function channel(hex, index) {
  const value = parseInt(hex.slice(index, index + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function contrast(foreground, background) {
  const luminance = (hex) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
  const left = luminance(foreground);
  const right = luminance(background);
  const [hi, lo] = left > right ? [left, right] : [right, left];
  return (hi + 0.05) / (lo + 0.05);
}

test('light and dark contrast tokens meet the finance foundation ratios', () => {
  const light = block('light');
  const dark = block('dark');
  assert.ok(contrast(light('--danger'), light('--danger-tint')) >= 4.5);
  assert.ok(contrast(dark('--danger'), dark('--danger-tint')) >= 4.5);
  assert.ok(Number(contrast(light('--chart-2'), light('--bg')).toFixed(2)) >= 4.04);
  assert.ok(Number(contrast(light('--chart-6'), light('--bg')).toFixed(2)) >= 3.59);
  assert.equal(light('--chart-2'), '#a34221');
  assert.equal(light('--chart-6'), '#50616a');
  assert.equal(dark('--chart-2'), '#ff9b71');
  assert.equal(dark('--chart-6'), '#afc0c5');
  assert.equal(dark('--on-accent'), '#10191f');
  assert.ok(contrast(dark('--on-accent'), dark('--accent')) >= 4.5);
});

test('shared content, links and control boundaries retain contrast in both themes', () => {
  for (const theme of ['light', 'dark']) {
    const token = block(theme);
    for (const surface of ['--bg', '--bg-elevated', '--surface-2', '--card-bg']) {
      assert.ok(contrast(token('--border-control'), token(surface)) >= 3, `${theme} control / ${surface}`);
      for (const text of ['--text', '--text-secondary', '--accent']) {
        assert.ok(contrast(token(text), token(surface)) >= 4.5, `${theme} ${text} / ${surface}`);
      }
    }
  }
});

test('section 1.3 tertiary and warning text clears 4.5 and borders clear 3', () => {
  const light = block('light');
  const dark = block('dark');
  assert.equal(light('--text-tertiary'), '#50616a');
  assert.equal(light('--warning'), '#85510b');
  for (const theme of ['light', 'dark']) {
    const token = block(theme);
    for (const surface of ['--bg', '--surface-2', '--surface-hover']) {
      assert.ok(contrast(token('--text-tertiary'), token(surface)) >= 4.5, `${theme} tertiary / ${surface}`);
      assert.ok(contrast(token('--warning'), token(surface)) >= 4.5, `${theme} warning / ${surface}`);
    }
    for (const surface of ['--bg', '--surface-2', '--card-bg', '--surface-hover']) {
      assert.ok(contrast(token('--border-control'), token(surface)) >= 3, `${theme} border / ${surface}`);
    }
    assert.ok(contrast(token('--danger'), token('--card-bg')) >= 4.5, `${theme} danger-soft-text / card`);
  }
  assert.equal(dark('--text-tertiary'), '#afc0c5');
  assert.equal(dark('--warning'), '#f6c46f');
  for (const name of ['--danger-soft-bg', '--success-soft-bg', '--warning-soft-bg', '--info-soft-bg']) {
    assert.match(css, new RegExp(`${name}:\\s*color-mix\\(in srgb, var\\(--[a-z]+\\) 12%, var\\(--work\\)\\)`));
  }
  assert.match(css, /--danger-soft-text:\s*var\(--danger\)/);
  assert.match(css, /--focus-ring-width:\s*2px/);
  assert.match(css, /--focus-ring-offset:\s*2px/);
  assert.match(css, /--motion-slow:\s*240ms/);
  assert.match(css, /--content-max:\s*1440px/);
  assert.match(css, /--gutter:\s*16px/);
  assert.match(css, /--header-h:\s*56px/);
  assert.match(css, /--header-h:\s*52px/);
  assert.match(css, /--control-h:\s*44px/);
  assert.match(css, /--control-h-sm:\s*44px/);
});


test('Soundings materials are readable accents and semantic roles use the named palette', () => {
  for (const theme of ['light', 'dark']) {
    const token = block(theme);
    assert.equal(token('--accent'), token('--teal'));
    assert.equal(token('--accent-fill'), token('--accent'));
    assert.equal(token('--accent-fill-hover'), token('--accent-hover'));
    assert.equal(token('--warning'), token('--brass'));
    assert.equal(token('--card-bg'), token('--work'));
    assert.equal(token('--text'), token('--ink'));
    assert.equal(token('--mark'), token('--coral'));
    for (const accent of ['--teal', '--coral', '--brass', '--wood']) {
      assert.ok(contrast(token(accent), token('--card-bg')) >= 4.5, `${theme} ${accent} / card`);
    }
  }
});
