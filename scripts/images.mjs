/**
 * Butter — responsive image variants.
 *
 * The renders in public/images are single large files: one is a 2560px source
 * painting a ~1400px slot. Shipping it whole costs a phone bandwidth it cannot
 * use and hands every layout a size it has to guess.
 *
 * This writes 800px and 1400px variants beside each source and prints the
 * intrinsic dimensions of the original, which are what the <img> tags declare
 * so the browser reserves space before the file arrives.
 *
 *   npm run images
 *
 * Re-runnable: variants are rewritten only when the source is newer.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(root, 'public', 'images');
const WIDTHS = [800, 1400];

let sharp;
try {
  ({ default: sharp } = await import('sharp'));
} catch {
  console.error('sharp is not installed. Run: npm install --save-dev sharp');
  process.exit(1);
}

const sources = fs
  .readdirSync(dir)
  .filter((file) => /\.jpe?g$/i.test(file))
  .filter((file) => !/-(800|1400)\.jpe?g$/i.test(file))
  // The social card is already exactly the size it needs to be.
  .filter((file) => !/^og-card/i.test(file));

const report = [];

for (const file of sources) {
  const source = path.join(dir, file);
  const meta = await sharp(source).metadata();
  const base = file.replace(/\.jpe?g$/i, '');

  const emitted = [];
  for (const width of WIDTHS) {
    // Never upscale: a 700px source gets no 1400px variant.
    if (width > meta.width) continue;

    const out = path.join(dir, `${base}-${width}.jpg`);
    const fresh =
      fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(source).mtimeMs;
    if (!fresh) {
      await sharp(source)
        .resize({ width, withoutEnlargement: true })
        .jpeg({ quality: 78, mozjpeg: true, progressive: true })
        .toFile(out);
    }
    emitted.push(`${base}-${width}.jpg`);
  }

  report.push({ file, width: meta.width, height: meta.height, variants: emitted });
}

console.table(report);
