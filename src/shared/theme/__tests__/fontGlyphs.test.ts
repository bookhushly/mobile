// No Node types in this project: read the files through Jest's own module loader.
const fs = jest.requireActual<{ readFileSync(path: string): Uint8Array }>('fs');
const cwd = jest.requireActual<{ cwd(): string }>('process').cwd();

/** The characters a font can draw, from its Unicode cmap (format 4). */
function characters(file: string): Set<number> {
  const bytes = fs.readFileSync(`${cwd}/assets/fonts/${file}`);
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const found = new Set<number>();
  for (let t = 0; t < v.getUint16(4); t++) {
    const record = 12 + t * 16;
    if (v.getUint32(record) !== 0x636d6170) continue; // 'cmap'
    const cmap = v.getUint32(record + 8);
    for (let i = 0; i < v.getUint16(cmap + 2); i++) {
      const at = cmap + v.getUint32(cmap + 8 + i * 8);
      if (v.getUint16(at) !== 4) continue;
      const size = v.getUint16(at + 6); // twice the segment count
      for (let s = 0; s < size; s += 2) {
        const end = v.getUint16(at + 14 + s);
        const start = v.getUint16(at + 16 + size + s);
        const delta = v.getUint16(at + 16 + size * 2 + s);
        const rangeAt = at + 16 + size * 3 + s;
        const range = v.getUint16(rangeAt);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          const raw = range === 0 ? c : v.getUint16(rangeAt + range + (c - start) * 2);
          if (raw !== 0 && ((raw + delta) & 0xffff) !== 0) found.add(c);
        }
      }
    }
  }
  return found;
}

// The owner's rule (2026-12-23): ₦ and Yoruba names render in our own fonts, never in a fallback.
// Upstream Hanken Grotesk fails this; see assets/fonts/README.md.
it.each([
  'HankenGrotesk_400Regular.ttf',
  'HankenGrotesk_500Medium.ttf',
  'HankenGrotesk_600SemiBold.ttf',
  'Nunito_700Bold.ttf',
])('%s draws the naira sign and Yoruba letters', (file) => {
  const has = characters(file);
  const needed = [...new Set('₦0123456789,.ẸẹỌọṢṣÌìÒòÙùÀàÈèÁáÉéÍíÓóÚú\u0300\u0301\u0323')];
  expect(needed.filter((c) => !has.has(c.codePointAt(0) ?? 0))).toEqual([]);
});
