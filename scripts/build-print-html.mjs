import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const manifestPath = path.join(root, 'src', 'slides-manifest.json');
const deckBasePath = path.join(root, 'src', 'deck-base.css');
const appStylesPath = path.join(root, 'src', 'styles.css');
const imageSlotScriptPath = path.join(root, 'public', 'vendor', 'image-slot-standalone.js');
const slotStatePath = path.join(root, '.image-slots.state.json');
const outputPath = path.join(root, 'tmp', 'pdfs', 'latest-print.html');

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const deckBaseCss = fs.readFileSync(deckBasePath, 'utf8');
const appStyles = fs.readFileSync(appStylesPath, 'utf8');
const imageSlotScript = fs.readFileSync(imageSlotScriptPath, 'utf8');
const slotState = JSON.parse(fs.readFileSync(slotStatePath, 'utf8'));

const slides = manifest.map((slide, index) => {
  const filePath = path.join(root, slide.file);
  const html = fs.readFileSync(filePath, 'utf8').trim();
  return `<div class="slide-frame" data-index="${index}">${html}</div>`;
}).join('\n');

const html = `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Portfolio Print</title>
    <style>
${deckBaseCss}
${appStyles}
@page {
  size: 1920px 1080px;
  margin: 0;
}

html, body {
  width: 1920px;
  height: auto;
  margin: 0;
  padding: 0;
  background: #fff;
  overflow: visible;
}

body {
  color-scheme: light;
  color: #111;
  font-family: Pretendard, -apple-system, BlinkMacSystemFont, sans-serif;
}

.stage {
  --stage-scale: 1;
  width: 1920px;
  margin: 0;
  display: block;
}

.slide-frame {
  width: 1920px;
  height: 1080px;
  margin: 0;
  padding: 0;
  position: relative;
  break-after: page;
  page-break-after: always;
}

.slide-frame:last-child {
  break-after: auto;
  page-break-after: auto;
}

.slide-frame > .s {
  position: relative !important;
  top: auto !important;
  left: auto !important;
  transform: none !important;
  transform-origin: top left !important;
  border-radius: 0 !important;
  box-shadow: none !important;
}
    </style>
    <script>
      window.__resources = { slotState: '.image-slots.state.json' };
      window.omelette = null;
      const __slotState = ${JSON.stringify(slotState)};
      const __nativeFetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = typeof input === 'string' ? input : String(input?.url || '');
        if (url === '.image-slots.state.json' || url.endsWith('/.image-slots.state.json')) {
          return Promise.resolve(new Response(JSON.stringify(__slotState), {
            status: 200,
            headers: { 'content-type': 'application/json; charset=utf-8' },
          }));
        }
        return __nativeFetch(input, init);
      };
    </script>
    <script>
${imageSlotScript}
    </script>
  </head>
  <body class="print-export">
    <main class="stage">
${slides}
    </main>
    <script>
      window.__deckPrintReady = false;
      (async () => {
        if (customElements?.whenDefined) {
          try { await customElements.whenDefined('image-slot'); } catch {}
        }
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const images = [
          ...document.querySelectorAll('img'),
          ...[...document.querySelectorAll('image-slot')]
            .flatMap((slot) => slot.shadowRoot ? [...slot.shadowRoot.querySelectorAll('img')] : []),
        ];
        await Promise.all(images.map((image) => {
          if (image.complete) return Promise.resolve();
          return new Promise((resolve) => {
            image.addEventListener('load', resolve, { once: true });
            image.addEventListener('error', resolve, { once: true });
          });
        }));
        if (document.fonts?.ready) {
          try { await document.fonts.ready; } catch {}
        }
        window.__deckPrintReady = true;
      })();
    </script>
  </body>
</html>
`;

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, html);
console.log(outputPath);
