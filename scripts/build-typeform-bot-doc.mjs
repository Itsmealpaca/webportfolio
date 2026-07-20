import { readFile, writeFile } from 'node:fs/promises';

const root =
  '/Users/macbookair/Library/Mobile Documents/com~apple~CloudDocs/두부/두부_그로스_이관패키지/_접근정보/자동화_스킬_원본/typeform-tester-bot';

const escapeHtml = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const inlineMarkdown = (value) =>
  escapeHtml(value)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

const renderMarkdown = (markdown) => {
  const lines = markdown.trim().split(/\r?\n/);
  const html = [];
  let i = 0;

  const closeList = () => {
    if (html.at(-1) === '<ul-open>') {
      html[html.length - 1] = '</ul>';
    }
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      closeList();
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      closeList();
      const lang = trimmed.replace(/^```/, '').trim();
      const code = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        code.push(lines[i]);
        i += 1;
      }
      i += 1;
      html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }

    if (/^\|.+\|$/.test(trimmed) && i + 1 < lines.length && /^\|\s*-+/.test(lines[i + 1].trim())) {
      closeList();
      const header = trimmed.split('|').slice(1, -1).map((cell) => cell.trim());
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|.+\|$/.test(lines[i].trim())) {
        rows.push(lines[i].trim().split('|').slice(1, -1).map((cell) => cell.trim()));
        i += 1;
      }
      html.push('<table>');
      html.push(`<tr>${header.map((cell) => `<th>${inlineMarkdown(cell)}</th>`).join('')}</tr>`);
      for (const row of rows) {
        html.push(`<tr>${row.map((cell) => `<td>${inlineMarkdown(cell)}</td>`).join('')}</tr>`);
      }
      html.push('</table>');
      continue;
    }

    if (trimmed.startsWith('### ')) {
      closeList();
      html.push(`<h3>${inlineMarkdown(trimmed.slice(4))}</h3>`);
      i += 1;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      closeList();
      html.push(`<h2>${inlineMarkdown(trimmed.slice(3))}</h2>`);
      i += 1;
      continue;
    }

    if (trimmed.startsWith('- ')) {
      if (html.at(-1) !== '<ul-open>') {
        closeList();
        html.push('<ul-open>');
      }
      html.splice(html.length - 1, 0, `<li>${inlineMarkdown(trimmed.slice(2))}</li>`);
      i += 1;
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      closeList();
      html.push(`<p>${inlineMarkdown(trimmed)}</p>`);
      i += 1;
      continue;
    }

    closeList();
    html.push(`<p>${inlineMarkdown(trimmed)}</p>`);
    i += 1;
  }

  closeList();
  return html.join('\n').replaceAll('<ul-open>', '<ul>');
};

const skill = await readFile(`${root}/SKILL.md`, 'utf8');
const script = await readFile(`${root}/scripts/bot.js`, 'utf8');

const body = skill
  .replace(/^# Typeform 분기 QA 자동화 봇\n?/, '')
  .trim();

const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Typeform 분기 QA 자동화 봇</title>
  <style>
    body { font-family: Arial, "Apple SD Gothic Neo", sans-serif; line-height: 1.55; color: #1d1b1b; max-width: 760px; margin: 0 auto; }
    h1 { font-size: 30px; margin: 0 0 10px; color: #111827; }
    h2 { font-size: 19px; margin: 30px 0 10px; padding-top: 10px; border-top: 1px solid #e5e7eb; color: #111827; }
    h3 { font-size: 15px; margin: 20px 0 8px; color: #374151; }
    p, li { font-size: 10.5pt; }
    .subtitle { font-size: 11pt; color: #4b5563; margin-bottom: 18px; }
    .notice { background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px 14px; margin: 14px 0 22px; }
    .meta { display: table; width: 100%; border-collapse: collapse; margin: 16px 0 24px; }
    .meta div { display: table-row; }
    .meta span { display: table-cell; border: 1px solid #e5e7eb; padding: 8px 10px; font-size: 10pt; }
    .meta span:first-child { width: 120px; background: #f3f4f6; font-weight: 700; color: #374151; }
    table { border-collapse: collapse; width: 100%; margin: 12px 0 18px; }
    th, td { border: 1px solid #d7d7dc; padding: 7px 9px; vertical-align: top; }
    th { background: #f3f4f6; font-weight: 700; }
    code { font-family: "SFMono-Regular", Consolas, monospace; background: #f6f7f9; padding: 1px 4px; border-radius: 3px; }
    pre { font-family: "SFMono-Regular", Consolas, monospace; font-size: 8pt; line-height: 1.35; white-space: pre-wrap; background: #f6f7f9; border: 1px solid #e0e2e7; padding: 12px; border-radius: 6px; }
  </style>
</head>
<body>
  <h1>Typeform 분기 QA 자동화 봇</h1>
  <p class="subtitle">두부미 진단 서베이의 결과 랜딩 분기를 자동 검증하기 위해 만든 브라우저 기반 QA 봇</p>
  ${renderMarkdown(body)}
  <h2>실행 스크립트</h2>
  <pre>${escapeHtml(script)}</pre>
</body>
</html>
`;

await writeFile('/Users/macbookair/Documents/portfolio_develope/tmp/typeform-tester-bot-portfolio-doc.html', html);
