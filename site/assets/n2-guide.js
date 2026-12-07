(function () {
  'use strict';

  const Key = 'kotowa:n2-guide:v1';
  const PageSize = 36;
  const I = KotowaI18n;
  const Core = KotowaN2Prep;
  const $ = id => document.getElementById(id);
  const esc = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
  const ruby = value => esc(value).replace(/\{([^|{}]+)\|([^|{}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>');
  const keyOf = value => OpenJLPT.toHiragana(value.normalize('NFKC').trim().toLowerCase());
  const language = () => document.documentElement.lang === 'zh-CN' ? 'zh' : 'en';
  const storageMessage = 'Browser storage is unavailable. Changes will last only while this page stays open.';

  let catalog, index, byId, record, selected;
  let page = 0;

  function notify(message, params) {
    $('guide-message').hidden = !message;
    if (message) I.text($('guide-message'), message, params);
  }

  function savedIds(ids) {
    return Array.isArray(ids) ? [...new Set(ids.filter(id => byId.has(id)))] : [];
  }

  function unpack(value) {
    const raw = value?.version === 1 ? value : {};
    const round = raw.round;
    const queue = savedIds(round?.queue);
    const validRound = queue.length > 0 && queue.length === round.queue.length &&
      Number.isSafeInteger(round.index) && round.index >= 0 && round.index < queue.length;
    return {
      version: 1,
      studied: savedIds(raw.studied),
      missed: savedIds(raw.missed),
      round: validRound ? { queue, index: round.index, revealed: round.revealed === true, active: round.active === true } : null,
    };
  }

  function save() {
    try { localStorage.setItem(Key, JSON.stringify(record)); }
    catch (error) { notify(storageMessage); }
  }

  function focusStatus(vocab) {
    try { return Core.focused(localStorage, vocab); }
    catch (error) { return false; }
  }

  function summary() {
    const total = catalog.units.length;
    const studied = record.studied.length;
    I.text($('guide-inventory'), '{count} study items from {records} source records across {pages} pages.', {
      count: total, records: catalog.records, pages: catalog.pages,
    });
    I.text($('guide-studied'), '{done} / {total} studied', { done: studied, total });
    I.text($('guide-missed'), '{count} words to review', { count: record.missed.length });
    $('guide-progress').value = 100 * studied / total;
    document.dispatchEvent(new CustomEvent('kotowa:lesson', {
      detail: { title: 'N2 Vocabulary Prep', studied, total, correct: 0, answered: 0 },
    }));
  }

  function matches() {
    const query = keyOf($('guide-search').value);
    const topic = $('guide-topic').value;
    const source = $('guide-source-page').value;
    const eligible = index.filter(({ unit, search }) => (topic === 'all' || unit.topic === topic) &&
      (source === 'all' || unit.pages.includes(Number(source))) && (!query || search.includes(query)));
    if (query) eligible.sort((a, b) => Number(b.exact.has(query)) - Number(a.exact.has(query)));
    return eligible.map(({ unit }) => unit);
  }

  function renderSense(sense, index, detail) {
    const gloss = esc(sense.meanings[language()].join(language() === 'zh' ? '；' : '; '));
    const heading = '<p class="guide-reading" lang="ja"><strong>' + esc(sense.word) + '</strong>' +
      (sense.reading === sense.word ? '' : ' <span class="muted">' + esc(sense.reading) + '</span>') + '</p>';
    if (!detail) return '<section class="guide-sense">' + heading + '<p>' + gloss + '</p></section>';
    const example = sense.examples[0];
    const translation = example?.[language()] ?? '';
    const exampleMarkup = example ? '<div class="learn-example"><p lang="ja">' + ruby(example.furigana || example.ja) + '</p>' +
      (translation ? '<p class="muted">' + esc(translation) + '</p>' : '') + '</div>' : '';
    const focus = sense.vocab ? focusStatus(sense.vocab) : false;
    const links = sense.vocab ? '<a class="btn" href="' + esc(OpenJLPT.root() + sense.vocab.path) + '">' +
      I.html('Dictionary entry') + ' <span class="lvl ' + esc(sense.vocab.level) + '">' + esc(sense.vocab.level) + '</span></a>' +
      '<button type="button" class="btn" data-guide-focus="' + index + '" aria-pressed="' + focus + '">' +
      I.html(focus ? '★ Saved for focused review' : '☆ Save for focused review') + '</button>' : '';
    const examLink = sense.practice ? '<a class="btn" href="practice/?item=' + encodeURIComponent(sense.practice) + '">' +
      I.html('Study this word in context') + '</a>' : '';
    return '<section class="guide-sense">' + heading + '<p>' + gloss + '</p>' + exampleMarkup +
      (links || examLink ? '<div class="btn-row">' + links + examLink + '</div>' : '') + '</section>';
  }

  function renderDetail() {
    const detail = $('guide-detail');
    if (!selected) {
      I.text(detail, 'No matching lesson items.');
      return;
    }
    delete detail.dataset.i18n;
    delete detail.dataset.i18nParams;
    const { form, senses, id, pages, correction } = selected;
    const word = senses[0].word;
    const studied = record.studied.includes(id);
    detail.innerHTML = '<h2 lang="ja">' + esc(word) + '</h2><p class="muted">' +
      I.html('Guide pages {pages}', { pages: pages.join(', ') }) +
      (form !== word ? ' · ' + I.html(correction ? 'Corrected from {form}' : 'Guide spelling {form}', { form }) : '') +
      '</p>' + senses.map((sense, index) => renderSense(sense, index, true)).join('') +
      '<button type="button" class="btn" id="guide-mark" aria-pressed="' + studied + '">' +
      I.html(studied ? '✓ Studied' : 'Mark as studied') + '</button>';
  }

  function renderList() {
    const results = matches();
    const pages = Math.ceil(results.length / PageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    const start = page * PageSize;
    const visible = results.slice(start, start + PageSize);
    if (!visible.includes(selected)) selected = visible[0];
    const studied = new Set(record.studied);
    I.text($('guide-count'), '{start}–{end} of {total} items', {
      start: results.length ? start + 1 : 0, end: start + visible.length, total: results.length,
    });
    $('guide-list').innerHTML = visible.map(unit => {
      const sense = unit.senses[0];
      const short = sense.meanings[language()][0];
      return '<button type="button" class="btn learn-item" data-guide-unit="' + unit.id + '" aria-pressed="' +
        (unit === selected) + '"><span lang="ja">' + esc(sense.word) + '</span><small>' +
        esc(short) + (studied.has(unit.id) ? ' ✓' : '') + '</small></button>';
    }).join('');
    $('guide-pagination').hidden = pages < 2;
    $('guide-prev').disabled = page === 0;
    $('guide-next').disabled = page + 1 >= pages;
    $('guide-start').disabled = results.length === 0;
    $('guide-retry').disabled = record.missed.length === 0;
    $('guide-resume').hidden = !record.round;
    renderDetail();
  }

  function renderQuiz() {
    const round = record.round;
    const unit = byId.get(round.queue[round.index]);
    I.text($('guide-quiz-count'), 'Word {number} / {total}', { number: round.index + 1, total: round.queue.length });
    $('guide-prompt').textContent = unit.senses[0].word;
    I.text($('guide-quiz-instruction'), 'Recall the reading and meaning, then reveal the answer.');
    $('guide-answer').hidden = !round.revealed;
    $('guide-answer').innerHTML = round.revealed ? unit.senses.map((sense, index) => renderSense(sense, index, false)).join('') : '';
    $('guide-reveal').hidden = round.revealed;
    $('guide-known').hidden = !round.revealed;
    $('guide-miss').hidden = !round.revealed;
  }

  function render() {
    const quiz = record.round?.active === true;
    $('guide-study').hidden = quiz;
    $('guide-quiz').hidden = !quiz;
    summary();
    if (quiz) renderQuiz();
    else renderList();
  }

  function start(queue) {
    if (!queue.length) return;
    record.round = { queue, index: 0, revealed: false, active: true };
    save();
    render();
    $('guide-prompt').focus();
  }

  function grade(known) {
    const round = record.round;
    if (!round?.active || !round.revealed) return;
    const id = round.queue[round.index];
    if (known) {
      if (!record.studied.includes(id)) record.studied.push(id);
      record.missed = record.missed.filter(item => item !== id);
    } else if (!record.missed.includes(id)) {
      record.missed.push(id);
    }
    round.index++;
    round.revealed = false;
    if (round.index === round.queue.length) {
      record.round = null;
      notify('Self-test complete.');
    }
    save();
    render();
    $(record.round ? 'guide-prompt' : 'guide-start').focus();
  }

  async function init() {
    const response = await fetch(OpenJLPT.root() + 'data/n2-guide.json');
    if (!response.ok) throw new Error('N2 guide data unavailable');
    catalog = await response.json();
    if (!catalog.units.length) throw new Error('N2 guide data is empty');
    byId = new Map(catalog.units.map(unit => [unit.id, unit]));
    index = catalog.units.map(unit => {
      const terms = [unit.form, ...unit.senses.flatMap(sense => [sense.word, sense.reading, ...sense.forms])];
      const glosses = unit.senses.flatMap(sense => [...sense.meanings.en, ...sense.meanings.zh]);
      return { unit, exact: new Set(terms.map(keyOf)), search: keyOf([...terms, ...glosses].join(' ')) };
    });
    try { record = unpack(JSON.parse(localStorage.getItem(Key))); }
    catch (error) { record = unpack(null); notify(storageMessage); }
    for (let number = 1; number <= catalog.pages; number++) {
      $('guide-source-page').add(new Option(String(number), String(number)));
    }
    $('guide-ready').hidden = false;
    render();

    function refilter() { page = 0; selected = undefined; renderList(); }
    $('guide-search').addEventListener('input', refilter);
    $('guide-topic').addEventListener('change', refilter);
    $('guide-source-page').addEventListener('change', refilter);
    $('guide-prev').addEventListener('click', () => { page--; renderList(); });
    $('guide-next').addEventListener('click', () => { page++; renderList(); });
    $('guide-list').addEventListener('click', event => {
      const button = event.target.closest('[data-guide-unit]');
      if (!button) return;
      selected = byId.get(button.dataset.guideUnit);
      for (const item of $('guide-list').querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === button));
      renderDetail();
    });
    $('guide-detail').addEventListener('click', event => {
      if (!selected) return;
      if (event.target.closest('#guide-mark')) {
        const id = selected.id;
        record.studied = record.studied.includes(id) ? record.studied.filter(value => value !== id) : [...record.studied, id];
        save();
        render();
        $('guide-mark').focus();
      }
      const star = event.target.closest('[data-guide-focus]');
      if (star) {
        const selector = '[data-guide-focus="' + star.dataset.guideFocus + '"]';
        const { vocab } = selected.senses[Number(star.dataset.guideFocus)];
        try {
          const focused = Core.toggleFocused(localStorage, vocab);
          notify(focused ? 'Saved for focused review.' : 'Removed from focused review.');
        } catch (error) {
          notify('Browser storage is unavailable. The card could not be saved.');
        }
        renderDetail();
        $('guide-detail').querySelector(selector).focus();
      }
    });
    $('guide-start').addEventListener('click', () => start(matches().map(unit => unit.id)));
    $('guide-retry').addEventListener('click', () => start(record.missed.slice()));
    $('guide-resume').addEventListener('click', () => {
      if (!record.round) return;
      record.round.active = true;
      save();
      render();
      $('guide-prompt').focus();
    });
    $('guide-reveal').addEventListener('click', () => {
      if (!record.round) return;
      record.round.revealed = true;
      save();
      renderQuiz();
      $('guide-known').focus();
    });
    $('guide-known').addEventListener('click', () => grade(true));
    $('guide-miss').addEventListener('click', () => grade(false));
    $('guide-exit').addEventListener('click', () => {
      if (!record.round) return;
      record.round.active = false;
      save();
      render();
      $('guide-resume').focus();
    });
    document.addEventListener('kotowa:language', render);
    window.addEventListener('storage', event => {
      if (event.key === Core.FOCUS_KEY && !record.round?.active) renderDetail();
      if (event.key !== Key) return;
      try { record = unpack(JSON.parse(event.newValue)); } catch (error) { return; }
      render();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    init().catch(() => {
      I.text($('guide-inventory'), 'Lesson could not load. Reload to try again.');
      document.dispatchEvent(new CustomEvent('kotowa:study', { detail: { error: true } }));
    });
  });
})();
