// Shared by the stand-in pages: a silent, seekable sound (a WAV made here) for their <video> or <audio>.
window.silence = (seconds) => {
  const rate = 8000;
  const data = rate * seconds;
  const bytes = new Uint8Array(44 + data).fill(128);
  const view = new DataView(bytes.buffer);
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + data, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, 'data');
  view.setUint32(40, data, true);
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
};
/** Which keys reached the site's own handlers (Onigi Reader's must not, and the site's own must). */
window.siteKeys = [];
document.addEventListener('keydown', (e) => window.siteKeys.push(e.key));
