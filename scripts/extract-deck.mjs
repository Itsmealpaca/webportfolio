import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const sourcePath = path.join(root, 'source', 'portfolio-deck.dc.html');
const slidesDir = path.join(root, 'slides');
const srcDir = path.join(root, 'src');

const source = fs.readFileSync(sourcePath, 'utf8');
const styleMatch = source.match(/<style>([\s\S]*?)<\/style>/);
if (!styleMatch) {
  throw new Error('Could not find deck <style> block.');
}

const sectionMatches = [...source.matchAll(/<section\b[\s\S]*?<\/section>/g)];
if (!sectionMatches.length) {
  throw new Error('Could not find any <section> blocks.');
}

fs.mkdirSync(slidesDir, { recursive: true });
fs.mkdirSync(srcDir, { recursive: true });

const css = styleMatch[1]
  .replace(/body \{ margin:0; background:#0D0E10; \}/, '')
  .replace(/\.s \{ width:1920px; height:1080px;/, '.s { width:1920px; height:1080px;');

fs.writeFileSync(path.join(srcDir, 'deck-base.css'), css.trim() + '\n');

const manifest = sectionMatches.map((match, index) => {
  const html = match[0].trim();
  const label = getAttr(html, 'data-label') || `slide-${index + 1}`;
  const notes = getAttr(html, 'data-speaker-notes') || '';
  const file = `${String(index + 1).padStart(2, '0')}-${slug(label)}.html`;
  fs.writeFileSync(path.join(slidesDir, file), html + '\n');
  return {
    id: String(index + 1).padStart(2, '0'),
    label,
    notes,
    file: `slides/${file}`,
  };
});

fs.writeFileSync(
  path.join(srcDir, 'slides-manifest.json'),
  JSON.stringify(manifest, null, 2) + '\n',
);

console.log(`Extracted ${manifest.length} slides.`);

function getAttr(html, name) {
  const match = html.match(new RegExp(`${name}="([^"]*)"`));
  return match ? decodeEntities(match[1]) : '';
}

function slug(value) {
  const normalized = value
    .toLowerCase()
    .replace(/&[a-z]+;/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'slide';
}

function decodeEntities(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}
