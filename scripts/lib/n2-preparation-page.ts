import { TOPICS, QUESTION_TYPES } from './n2-preparation.ts';
import { ui, uiAttr } from './site-i18n.ts';

const options = (items: Record<string, string>) => Object.entries(items)
  .map(([value, label]) => `<option value="${value}" data-i18n="${label}">${label}</option>`).join('');

export const PREPARATION_PATH = 'n2/preparation/practice/index.html';
export const PREPARATION_TITLE = 'N2 Vocabulary Prep';

export function preparationPage() {
  return {
    path: PREPARATION_PATH,
    active: 'n2/index.html',
    title: 'N2 Vocabulary Exam Practice | Kotowa · 词和',
    description: 'Study N2 vocabulary in context, practice six JLPT vocabulary question types, and revisit missed items.',
    scripts: ['assets/n2-preparation-core.js', 'assets/n2-preparation.js'],
    styles: ['assets/learning.css', 'assets/n2-preparation.css'],
    body: `<section class="learn n2-prep" id="n2-prep">
<nav class="crumbs" ${uiAttr('aria-label', 'Breadcrumb')}><a href="../../../">${ui('Home')}</a> › <a href="../../">JLPT N2</a> › <a href="../">${ui(PREPARATION_TITLE)}</a> › ${ui('Exam practice')}</nav>
<h1>${ui('N2 Vocabulary Exam Practice')}</h1>
<p class="lead">${ui('Study word contrasts and collocations, then practice in new contexts.')}</p>
<p id="n2-message" role="status">${ui('Loading…')}</p>
<div id="n2-ready" hidden>
  <section class="learn-progress card" ${uiAttr('aria-label', 'Learning progress')}>
    <div><strong id="n2-studied"></strong><span id="n2-history" class="muted"></span></div>
    <progress id="n2-progress" max="100" value="0" ${uiAttr('aria-label', 'Items studied')}></progress>
  </section>
  <div class="seg n2-modes" id="n2-mode" role="group" ${uiAttr('aria-label', 'Study mode')}>
    <button type="button" data-mode="learn" aria-pressed="true">${ui('Learn')}</button>
    <button type="button" data-mode="quiz" aria-pressed="false">${ui('Exam practice')}</button>
    <button type="button" data-mode="missed" aria-pressed="false">${ui('Retry mistakes')} <span id="n2-missed-count"></span></button>
  </div>
  <section id="n2-learn">
    <div class="learn-toolbar">
      <label>${ui('Search')}<input type="search" id="n2-search" ${uiAttr('placeholder', 'Search this lesson…')}></label>
      <label>${ui('Topic')}<select id="n2-topic">${options({ all: 'All topics', ...TOPICS })}</select></label>
    </div>
    <div class="learn-workspace">
      <div><p id="n2-count" class="muted small" role="status"></p><div class="learn-list" id="n2-list" ${uiAttr('aria-label', 'Lesson items')}></div></div>
      <article class="learn-detail card" id="n2-detail" aria-live="polite"></article>
    </div>
  </section>
  <section id="n2-practice" class="card n2-practice" hidden>
    <div id="n2-setup">
      <div class="learn-toolbar"><label>${ui('Question type')}<select id="n2-type">${options({ all: 'All question types', ...QUESTION_TYPES })}</select></label></div>
      <ul class="n2-history-list" id="n2-type-history"></ul>
      <p id="n2-queue-note" class="muted"></p>
      <button type="button" class="btn primary" id="n2-start">${ui('Start practice')}</button>
    </div>
    <div id="n2-round" hidden>
      <p id="n2-question-count" class="muted small"></p>
      <h2 id="n2-question-title" tabindex="-1"></h2>
      <p class="learn-question-word" lang="ja" id="n2-prompt"></p>
      <div class="learn-quiz-options" id="n2-options"></div>
      <div id="n2-feedback" class="n2-feedback" role="status" hidden></div>
      <div class="btn-row">
        <button id="n2-next" type="button" class="btn primary" hidden>${ui('Next')}</button>
        <button id="n2-end" type="button" class="btn">${ui('End this round')}</button>
      </div>
    </div>
    <div id="n2-result" hidden>
      <h2 id="n2-result-text" tabindex="-1"></h2>
      <div class="btn-row">
        <button id="n2-again" class="btn primary" type="button">${ui('Practice again')}</button>
        <button id="n2-result-missed" class="btn" type="button">${ui('Retry mistakes')}</button>
      </div>
    </div>
  </section>
  <p class="muted small">${ui('Practice records stay in this browser and are separate from daily flashcards.')}</p>
  <p><a href="../">${ui('Browse every word in the source guide')}</a></p>
</div>
<noscript><p>${ui('Enable JavaScript to use N2 vocabulary practice.')}</p></noscript>
</section>`,
  };
}
