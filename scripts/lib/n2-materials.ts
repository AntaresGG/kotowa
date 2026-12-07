import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { ui, uiAttr } from './site-i18n.ts';

export const MATERIALS_PATH = 'n2/materials/index.html';
export const MATERIALS_TITLE = 'N2 Source Materials';

type DocumentInfo = { id: string; title: string; pages: number; sha256: string; items: number; table_rows: number };
type Entry = {
  id: string; page: number; end_page: number; study: boolean;
  kind: 'text' | 'heading' | 'table-head' | 'table-row';
  text?: string; cells?: string[]; table?: string; label?: string;
};
type Bundle = { directory: string; documents: DocumentInfo[] };

const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const kinds = ['text', 'heading', 'table-head', 'table-row'];
const esc = (text: string) => text.replace(/[&<>"']/g,
  letter => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[letter]!);

function inside(parent: string, child: string) {
  const rest = relative(parent, child);
  return !isAbsolute(rest) && rest !== '..' && !rest.startsWith('../') && !rest.startsWith('..\\');
}

export function readMaterials(directory: string | undefined, output: string): Bundle | undefined {
  if (!directory) return undefined;
  const source = realpathSync(directory);
  const destination = resolve(output);
  if (inside(destination, source) || inside(source, destination)) {
    throw new Error('The N2 materials bundle and website output must be separate directories');
  }
  const manifest = JSON.parse(readFileSync(join(source, 'index.json'), 'utf8')) as { version: number; documents: DocumentInfo[] };
  if (manifest.version !== 1 || manifest.documents.length !== 6) throw new Error('Expected six N2 source materials');
  const seen = new Set<string>();
  for (const info of manifest.documents) {
    const { id, title, sha256, pages, items, table_rows } = info;
    if (!idPattern.test(id) || seen.has(id) || typeof title !== 'string' || !title.trim() ||
        !/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(pages) || pages < 1 ||
        !Number.isSafeInteger(items) || items < 1 || !Number.isSafeInteger(table_rows) || table_rows < 0) {
      throw new Error(`Invalid N2 material: ${id}`);
    }
    seen.add(id);
    const doc = JSON.parse(readFileSync(join(source, id, 'document.json'), 'utf8')) as DocumentInfo & { entries: Entry[] };
    if (doc.id !== id || doc.title !== title || doc.sha256 !== sha256 || doc.pages !== pages ||
        doc.items !== items || doc.table_rows !== table_rows ||
        createHash('sha256').update(readFileSync(join(source, id, 'source.pdf'))).digest('hex') !== sha256) {
      throw new Error(`N2 material does not match its source manifest: ${id}`);
    }
    const entryIds = new Set<string>();
    const pageNumbers = new Set<number>();
    for (const entry of doc.entries) {
      const grid = entry.kind === 'table-head' || entry.kind === 'table-row';
      const hasContent = grid ? typeof entry.table === 'string' && Array.isArray(entry.cells) &&
        entry.cells.length > 1 && entry.cells.every(cell => typeof cell === 'string') :
        typeof entry.text === 'string' && Boolean(entry.text.trim());
      if (!idPattern.test(entry.id) || entryIds.has(entry.id) || !kinds.includes(entry.kind) || !hasContent ||
          typeof entry.study !== 'boolean' || !Number.isSafeInteger(entry.page) || !Number.isSafeInteger(entry.end_page) ||
          entry.page < 1 || entry.end_page > pages || entry.end_page < entry.page) {
        throw new Error(`Invalid N2 material entry: ${id}/${entry.id}`);
      }
      entryIds.add(entry.id);
      for (let page = entry.page; page <= entry.end_page; page++) pageNumbers.add(page);
    }
    if (pageNumbers.size !== pages || doc.entries.filter(entry => entry.study).length !== items ||
        doc.entries.filter(entry => entry.study && entry.kind === 'table-row').length !== table_rows) {
      throw new Error(`Incomplete N2 material: ${id}`);
    }
  }
  if (manifest.documents.reduce((total, doc) => total + doc.pages, 0) !== 103) {
    throw new Error('Expected the complete 103-page N2 material bundle');
  }
  return { directory: source, documents: manifest.documents };
}

export function copyMaterials(bundle: Bundle, output: string): void {
  const destination = join(output, 'data', 'n2-materials');
  mkdirSync(destination, { recursive: true });
  copyFileSync(join(bundle.directory, 'index.json'), join(destination, 'index.json'));
  for (const { id } of bundle.documents) {
    mkdirSync(join(destination, id));
    for (const filename of ['document.json', 'source.pdf']) {
      copyFileSync(join(bundle.directory, id, filename), join(destination, id, filename));
    }
  }
}

export function materialsPages(bundle: Bundle) {
  const shared = { active: 'n2/index.html', noindex: true, scripts: ['assets/n2-materials.js'],
    styles: ['assets/learning.css', 'assets/n2-materials.css'] };
  return [
    {
      ...shared, path: MATERIALS_PATH, title: 'N2 Source Materials | Kotowa · 词和',
      description: 'Read the six N2 source documents and continue your study progress.',
      body: `<section class="learn" id="materials-library">
<nav class="crumbs" ${uiAttr('aria-label', 'Breadcrumb')}><a href="../../">${ui('Home')}</a> › <a href="../">JLPT N2</a> › ${ui(MATERIALS_TITLE)}</nav>
<h1>${ui(MATERIALS_TITLE)}</h1>
<p id="materials-total" class="muted"></p>
<div class="grid grid-3 materials-grid">${bundle.documents.map(doc => `<article class="card materials-card">
<h2><a href="${doc.id}/" lang="zh-CN">${esc(doc.title)}</a></h2>
<p class="muted">${ui('{count} source pages', { count: doc.pages })}</p>
<p data-material-progress="${doc.id}" data-material-items="${doc.items}">${ui('{done} / {total} studied', { done: 0, total: doc.items })}</p>
<div class="btn-row"><a class="btn primary" href="${doc.id}/">${ui('Continue reading')}</a>${doc.id === 'core-800' ?
    `<a class="btn" href="../preparation/">${ui('Vocabulary self-test')}</a>` : ''}</div>
</article>`).join('')}</div>
</section>`,
    },
    ...bundle.documents.map(doc => ({
      ...shared, path: `n2/materials/${doc.id}/index.html`, title: `${doc.title} | Kotowa · 词和`,
      description: 'Read the original source material and mark each studied item.',
      body: `<section class="learn" id="materials-reader" data-document="${doc.id}">
<nav class="crumbs" ${uiAttr('aria-label', 'Breadcrumb')}><a href="../../../">${ui('Home')}</a> › <a href="../../">JLPT N2</a> › <a href="../">${ui(MATERIALS_TITLE)}</a></nav>
<h1 lang="zh-CN">${esc(doc.title)}</h1>
<section class="learn-progress card" ${uiAttr('aria-label', 'Learning progress')}>
  <div><strong id="materials-studied">${ui('{done} / {total} studied', { done: 0, total: doc.items })}</strong></div>
  <progress id="materials-progress" max="${doc.items}" value="0" ${uiAttr('aria-label', 'Items studied')}></progress>
</section>
<div class="materials-toolbar">
  <label>${ui('Source page')}<select id="materials-page" disabled>${Array.from({ length: doc.pages }, (_, n) =>
    `<option value="${n + 1}">${n + 1}</option>`).join('')}</select></label>
  <label id="materials-sections" hidden>${ui('Source section')}<select id="materials-section"></select></label>
  <div class="btn-row">
    <button type="button" class="btn" id="materials-prev" disabled>${ui('Previous')}</button>
    <button type="button" class="btn" id="materials-next" disabled>${ui('Next')}</button>
    <a class="btn" id="materials-original" href="../../../data/n2-materials/${doc.id}/source.pdf#page=1" target="_blank" rel="noopener">${ui('View original page')}</a>
    ${doc.id === 'core-800' ? `<a class="btn" href="../../preparation/">${ui('Vocabulary self-test')}</a>` : ''}
  </div>
</div>
<p id="materials-message" role="status">${ui('Loading…')}</p>
<p id="materials-position" class="muted small" ${uiAttr('aria-label', 'Current source page')}></p>
<div id="materials-content"></div>
<noscript><p>${ui('Enable JavaScript to track study progress.')}</p></noscript>
</section>`,
    })),
  ];
}
