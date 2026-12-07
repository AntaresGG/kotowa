(function () {
  'use strict';
  const Core = KotowaN2Prep;
  const I = KotowaI18n;
  const $ = id => document.getElementById(id);
  const esc = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
  const focusKey = 'kotowa:fc:focus:v1';
  const storageMessage = 'Browser storage is unavailable. Changes will last only while this page stays open.';
  const instructions = {
    reading: 'Choose how to read the highlighted word.',
    spelling: 'Choose how to write the highlighted word.',
    formation: 'Choose the part that completes the word.',
    context: 'Choose the word that best fits the sentence.',
    synonym: 'Choose the closest meaning in this context.',
    usage: 'Choose the sentence that uses this word correctly.',
  };

  let data, labels, record, current;
  let mode = 'learn';
  const language = () => document.documentElement.lang === 'zh-CN' ? 'zh' : 'en';
  const queryKey = value => OpenJLPT.toHiragana(value.normalize('NFKC').trim().toLowerCase());

  function notify(message) {
    $('n2-message').hidden = !message;
    if (message) I.text($('n2-message'), message);
  }

  function save() {
    try { localStorage.setItem(Core.KEY, JSON.stringify(record)); }
    catch (error) { notify(storageMessage); }
  }

  function collection() {
    const value = JSON.parse(localStorage.getItem(focusKey) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid focused collection');
    return value;
  }

  function saved(vocab) {
    try {
      const ids = collection()['vocab:' + vocab.level];
      return Array.isArray(ids) && ids.includes(vocab.id);
    }
    catch (error) { return false; }
  }

  function toggleFocus(vocab) {
    try {
      const focus = collection();
      const deck = 'vocab:' + vocab.level;
      const ids = Array.isArray(focus[deck]) ? focus[deck] : [];
      const removing = ids.includes(vocab.id);
      focus[deck] = removing ? ids.filter(id => id !== vocab.id) : [...ids, vocab.id];
      localStorage.setItem(focusKey, JSON.stringify(focus));
      localStorage.removeItem('openjlpt:fc:' + deck + ':focus-session');
      notify(removing ? 'Removed from focused review.' : 'Saved for focused review.');
    } catch (error) {
      notify('Browser storage is unavailable. The card could not be saved.');
    }
    renderDetail();
    $('n2-focus')?.focus();
  }

  function summary() {
    const done = record.studied.length;
    const total = data.units.length;
    const misses = Object.keys(record.missed).length;
    const stats = Object.values(record.stats);
    const correct = stats.reduce((sum, value) => sum + value.correct, 0);
    const answered = stats.reduce((sum, value) => sum + value.answered, 0);
    I.text($('n2-studied'), '{done} / {total} studied', { done, total });
    I.text($('n2-history'), answered ? '{correct} / {answered} correct' : 'No quiz answers yet.', { correct, answered });
    $('n2-progress').value = 100 * done / total;
    $('n2-missed-count').textContent = String(misses);
    $('n2-result-missed').disabled = misses === 0;
    document.dispatchEvent(new CustomEvent('kotowa:lesson', {
      detail: { title: 'N2 Vocabulary Prep', studied: done, total, correct, answered },
    }));
  }

  function renderDetail() {
    const view = $('n2-detail');
    if (!current) {
      I.text(view, 'No matching lesson items.');
      return;
    }
    // Clear translated text previously assigned to the host by the empty view.
    delete view.dataset.i18n;
    delete view.dataset.i18nParams;
    const { word, reading, gloss, note, collocations, examples, vocab } = current;
    const studied = record.studied.includes(current.id);
    const focused = vocab ? saved(vocab) : false;
    const readingLine = word === reading ? '' : '<p lang="ja" class="muted">' + esc(reading) + '</p>';
    const badge = vocab ? '<span class="lvl ' + esc(vocab.level) + '">' + esc(vocab.level) + '</span>' : I.html('Supplemental');
    const dictionary = vocab ? '<a class="btn" href="' + esc(OpenJLPT.root() + vocab.path) + '">' + I.html('Dictionary entry') + '</a>' : '';
    const focus = vocab ? '<button type="button" id="n2-focus" class="btn" aria-pressed="' + focused + '">' +
      I.html(focused ? '★ Saved for focused review' : '☆ Save for focused review') + '</button>' : '';
    view.innerHTML = '<div class="n2-card-heading"><h2 lang="ja">' + esc(word) + '</h2>' + badge + '</div>' + readingLine +
      '<p class="learn-gloss">' + esc(gloss[language()]) + '</p><h3>' + I.html('Collocations') + '</h3><ul lang="ja">' +
      collocations.map(value => '<li>' + esc(value) + '</li>').join('') + '</ul><h3>' + I.html('How to tell them apart') + '</h3><p>' +
      esc(note[language()]) + '</p><h3>' + I.html('Examples') + '</h3>' +
      examples.map(example => '<div class="learn-example"><p lang="ja">' + esc(example.ja) + '</p>' +
        (language() === 'zh' ? '<p class="muted" lang="zh-CN">' + esc(example.zh) + '</p>' : '') + '</div>').join('') +
      '<div class="btn-row"><button type="button" id="n2-mark" class="btn" aria-pressed="' + studied + '">' +
      I.html(studied ? '✓ Studied' : 'Mark as studied') + '</button>' + dictionary + focus + '</div>';
    $('n2-mark').addEventListener('click', () => {
      record.studied = studied ? record.studied.filter(id => id !== current.id) : [...record.studied, current.id];
      save();
      renderLessons();
      summary();
      $('n2-mark').focus();
    });
    $('n2-focus')?.addEventListener('click', () => toggleFocus(vocab));
  }

  function renderLessons(preferExact = false) {
    const topic = $('n2-topic').value;
    const query = queryKey($('n2-search').value);
    const rows = data.units.filter(unit => (topic === 'all' || unit.topic === topic) &&
      (!query || queryKey([unit.word, unit.reading, unit.gloss.en, unit.gloss.zh, ...unit.collocations].join(' ')).includes(query)));
    if (query) {
      const exact = new Set(rows.filter(unit => queryKey(unit.word) === query || queryKey(unit.reading) === query));
      rows.sort((a, b) => Number(exact.has(b)) - Number(exact.has(a)));
      if (preferExact && exact.size) current = rows[0];
    }
    if (!rows.includes(current)) current = rows[0];
    I.text($('n2-count'), '{count} items', { count: rows.length });
    $('n2-list').innerHTML = rows.map(unit =>
      '<button type="button" class="btn learn-item" data-unit="' + esc(unit.id) + '" aria-pressed="' + (unit === current) + '">' +
      '<span lang="ja">' + esc(unit.word) + '</span><small>' + esc(unit.gloss[language()]) +
      (record.studied.includes(unit.id) ? ' ✓' : '') + '</small></button>').join('');
    renderDetail();
  }

  function renderSetup() {
    const pool = Core.eligible(data, record, mode, $('n2-type').value);
    const message = mode === 'missed' ? 'Up to ten missed items, each in a different context.' : 'Up to ten questions per round.';
    I.text($('n2-queue-note'), pool.length ? message : 'No missed items for this question type.');
    $('n2-start').disabled = pool.length === 0;
    $('n2-type-history').innerHTML = Object.entries(labels).map(([type, label]) => {
      const { correct, answered } = record.stats[type];
      return '<li><span>' + I.html(label) + '</span><span>' +
        I.html(answered ? '{correct} / {answered} correct' : 'Not yet practiced', { correct, answered }) + '</span></li>';
    }).join('');
  }

  function renderQuestion(round) {
    const item = round.items[round.index];
    const { unit, question } = data.byQuestion.get(item.id);
    const answered = item.selected !== null;
    I.text($('n2-question-count'), 'Question {number} / {total}', { number: round.index + 1, total: round.items.length });
    I.text($('n2-question-title'), instructions[question.type]);
    const [before, target, after] = question.prompt;
    $('n2-prompt').innerHTML = esc(before) + '<mark>' + esc(target) + '</mark>' + esc(after);
    $('n2-options').innerHTML = item.options.map((option, index) => {
      const result = option === question.answer ? ' data-result="correct"' : option === item.selected ? ' data-result="wrong"' : '';
      return '<button type="button" class="btn" data-option="' + index + '" lang="ja"' + (answered ? result + ' disabled' : '') +
        '>' + esc(option) + '</button>';
    }).join('');
    $('n2-feedback').hidden = !answered;
    $('n2-next').hidden = !answered;
    if (answered) {
      const correct = item.selected === question.answer;
      const feedback = correct ? I.html('Correct.') : I.html('Correct answer: {answer}', { answer: question.answer });
      $('n2-feedback').innerHTML = '<strong>' + feedback + '</strong><p>' + esc(unit.note[language()]) +
        '</p><p lang="ja">' + esc(question.example) + '</p>' +
        (language() === 'zh' ? '<p class="muted" lang="zh-CN">' + esc(question.translation) + '</p>' : '');
    } else {
      $('n2-feedback').replaceChildren();
    }
  }

  function renderPractice() {
    const round = record.round?.mode === mode ? record.round : null;
    const complete = round && round.index === round.items.length;
    $('n2-setup').hidden = Boolean(round);
    $('n2-round').hidden = !round || complete;
    $('n2-result').hidden = !complete;
    if (complete) {
      const correct = round.items.filter(item => data.byQuestion.get(item.id).question.answer === item.selected).length;
      I.text($('n2-result-text'), 'Round complete: {correct} / {total} correct.', { correct, total: round.items.length });
    } else if (round) renderQuestion(round);
    else renderSetup();
  }

  function render() {
    $('n2-learn').hidden = mode !== 'learn';
    $('n2-practice').hidden = mode === 'learn';
    for (const button of $('n2-mode').querySelectorAll('button')) button.setAttribute('aria-pressed', String(mode === button.dataset.mode));
    summary();
    if (mode === 'learn') renderLessons();
    else renderPractice();
  }

  function startRound() {
    record.round = Core.start(data, record, mode, $('n2-type').value);
    save();
    render();
    if (record.round) $('n2-question-title').focus();
  }

  function selectMode(next) {
    mode = next;
    if (mode === 'missed' && record.round?.mode !== mode) $('n2-type').value = 'all';
    if (record.round?.mode === mode) $('n2-type').value = record.round.type;
    render();
  }

  function loadRecord(raw) {
    record = Core.normalize(JSON.parse(raw), data);
  }

  async function init() {
    const response = await fetch(OpenJLPT.root() + 'data/n2-preparation.json');
    if (!response.ok) throw new Error('N2 preparation data unavailable');
    const payload = await response.json();
    data = Core.catalog(payload.units);
    labels = payload.types;
    try { loadRecord(localStorage.getItem(Core.KEY)); notify(); }
    catch (error) { record = Core.normalize(null, data); notify(storageMessage); }
    if (!data.units.length) throw new Error('N2 preparation data is empty');
    $('n2-ready').hidden = false;
    selectMode(record.round?.mode || 'learn');

    $('n2-mode').addEventListener('click', event => {
      const button = event.target.closest('button[data-mode]');
      if (button) selectMode(button.dataset.mode);
    });
    $('n2-topic').addEventListener('change', () => renderLessons());
    $('n2-search').addEventListener('input', () => renderLessons(true));
    $('n2-list').addEventListener('click', event => {
      const button = event.target.closest('button[data-unit]');
      if (!button) return;
      current = data.byUnit.get(button.dataset.unit);
      for (const item of $('n2-list').querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === button));
      renderDetail();
    });
    $('n2-type').addEventListener('change', renderSetup);
    $('n2-start').addEventListener('click', startRound);
    $('n2-again').addEventListener('click', () => {
      record.round = null;
      save();
      render();
      $('n2-type').focus();
    });
    $('n2-result-missed').addEventListener('click', () => {
      if (record.round?.mode === 'missed') {
        record.round = null;
        save();
      }
      selectMode('missed');
      $('n2-type').focus();
    });
    $('n2-end').addEventListener('click', () => {
      record.round = null;
      save();
      render();
      $('n2-type').focus();
    });
    $('n2-next').addEventListener('click', () => {
      if (record.round?.items[record.round.index]?.selected == null) return;
      record.round.index++;
      save();
      render();
      $(record.round.index === record.round.items.length ? 'n2-result-text' : 'n2-question-title').focus();
    });
    $('n2-options').addEventListener('click', event => {
      const option = event.target.closest('button[data-option]');
      if (!option) return;
      const item = record.round?.items[record.round.index];
      if (!item || !Core.answer(data, record, item.options[Number(option.dataset.option)])) return;
      save();
      render();
      $('n2-next').focus();
    });
    document.addEventListener('kotowa:language', render);
    window.addEventListener('storage', event => {
      if (event.key === focusKey && mode === 'learn') renderDetail();
      if (event.key !== Core.KEY) return;
      try { loadRecord(event.newValue); } catch (error) { return; }
      selectMode(mode);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    init().catch(() => {
      notify('Lesson could not load. Reload to try again.');
      document.dispatchEvent(new CustomEvent('kotowa:study', { detail: { error: true } }));
    });
  });
})();
