import { GUIDE_TOPICS } from './n2-guide.ts';
import { MATERIALS_TITLE } from './n2-materials.ts';
import { PREPARATION_TITLE } from './n2-preparation-page.ts';
import { ui, uiAttr } from './site-i18n.ts';

export const GUIDE_PATH = 'n2/preparation/index.html';

export function guidePage(hasMaterials = false) {
  const topics = Object.entries(GUIDE_TOPICS).map(([key, label]) =>
    `<option value="${key}" data-i18n="${label}">${label}</option>`).join('');
  return {
    path: GUIDE_PATH,
    active: 'n2/index.html',
    title: 'N2 Vocabulary Prep — Complete Guide Vocabulary | Kotowa · 词和',
    description: 'Study every word and fixed expression from the N2 Core 800 vocabulary guide.',
    scripts: ['assets/n2-preparation-core.js', 'assets/n2-guide.js'],
    styles: ['assets/learning.css', 'assets/n2-preparation.css'],
    body: `<section class="learn n2-prep" id="n2-guide">
<nav class="crumbs" ${uiAttr('aria-label', 'Breadcrumb')}><a href="../../">${ui('Home')}</a> › <a href="../">JLPT N2</a> › ${ui(PREPARATION_TITLE)}</nav>
<h1>${ui(PREPARATION_TITLE)}</h1>
<p class="lead" id="guide-inventory">${ui('Loading…')}</p>
<p id="guide-message" role="status" hidden></p>
<div class="btn-row">
  ${hasMaterials ? `<a class="btn" href="../materials/">${ui(MATERIALS_TITLE)}</a>` : ''}
  <a class="btn" href="practice/">${ui('Exam practice')}</a>
  <a class="btn" href="../vocab.html">${ui('Browse the full N2 vocabulary list')}</a>
</div>
<div id="guide-ready" hidden>
  <section class="learn-progress card" ${uiAttr('aria-label', 'Learning progress')}>
    <div><strong id="guide-studied"></strong><span id="guide-missed" class="muted"></span></div>
    <progress id="guide-progress" max="100" value="0" ${uiAttr('aria-label', 'Items studied')}></progress>
  </section>
  <section id="guide-study">
    <div class="learn-toolbar">
      <label>${ui('Search')}<input type="search" id="guide-search" ${uiAttr('placeholder', 'Search this lesson…')}></label>
      <label>${ui('Category')}<select id="guide-topic"><option value="all" data-i18n="All categories">All categories</option>${topics}</select></label>
      <label>${ui('Source page')}<select id="guide-source-page"><option value="all" data-i18n="All source pages">All source pages</option></select></label>
    </div>
    <div class="btn-row">
      <button type="button" class="btn primary" id="guide-start">${ui('Self-test this selection')}</button>
      <button type="button" class="btn" id="guide-retry">${ui('Review missed words')}</button>
      <button type="button" class="btn" id="guide-resume" hidden>${ui('Resume self-test')}</button>
    </div>
    <div class="learn-workspace">
      <div>
        <p id="guide-count" class="muted small" role="status"></p>
        <div class="learn-list" id="guide-list" ${uiAttr('aria-label', 'Lesson items')}></div>
        <div class="btn-row" id="guide-pagination" hidden>
          <button type="button" class="btn" id="guide-prev">${ui('Previous')}</button>
          <button type="button" class="btn" id="guide-next">${ui('Next')}</button>
        </div>
      </div>
      <article id="guide-detail" class="learn-detail card" aria-live="polite"></article>
    </div>
  </section>
  <section id="guide-quiz" class="card n2-practice" hidden>
    <p id="guide-quiz-count" class="muted small"></p>
    <h2 id="guide-prompt" lang="ja" tabindex="-1"></h2>
    <p id="guide-quiz-instruction" class="muted"></p>
    <div id="guide-answer" aria-live="polite" hidden></div>
    <div class="btn-row">
      <button type="button" class="btn primary" id="guide-reveal">${ui('Show answer')}</button>
      <button type="button" class="btn primary" id="guide-known" hidden>${ui('Remembered')}</button>
      <button type="button" class="btn" id="guide-miss" hidden>${ui('Practice this word again')}</button>
      <button type="button" class="btn" id="guide-exit">${ui('Back to the word list')}</button>
    </div>
  </section>
</div>
<noscript><p>${ui('Enable JavaScript to use N2 vocabulary practice.')}</p></noscript>
</section>`,
  };
}
