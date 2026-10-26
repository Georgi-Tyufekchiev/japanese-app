/**
 * The Tōkaidō prints in assets/prints/ (scripts/prints/fetch.js): one per station, in order, each free to use.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../../assets/prints/tokaido');

describe('Tōkaidō prints', () => {
  const sources = JSON.parse(fs.readFileSync(path.join(DIR, 'sources.json'), 'utf8'));

  it('has a print for each of the 55 stations, in order', () => {
    expect(sources).toHaveLength(55);
    sources.forEach((s, i) => {
      expect(s.station).toBe(i);
      expect(fs.existsSync(path.join(DIR, `${String(i).padStart(2, '0')}.jpg`))).toBe(true);
    });
  });

  it('uses only public-domain or CC0 scans, with their source recorded', () => {
    for (const s of sources) {
      expect(['Public domain', 'CC0']).toContain(s.licence);
      expect(s.page).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
      expect(s.source.length).toBeGreaterThan(0);
    }
  });

  it('takes 御油 from NDL 1309881, whose Commons title says 吉田', () => {
    expect(sources[35].source).toContain('1309881');
    expect(sources[34].source).toContain('1309866');
  });

  it('keeps the bundle small: about 80 KB a print', () => {
    for (let i = 0; i < 55; i += 1) {
      expect(fs.statSync(path.join(DIR, `${String(i).padStart(2, '0')}.jpg`)).size).toBeLessThan(150 * 1024);
    }
  });
});
