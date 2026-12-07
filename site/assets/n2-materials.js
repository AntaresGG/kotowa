(function () {
  'use strict';

  const I = KotowaI18n;
  const prefix = 'kotowa:n2-materials:v1:';
  const $ = id => document.getElementById(id);
  const esc = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);

  function stored(id) {
    const data = JSON.parse(localStorage.getItem(prefix + id));
    return data?.version === 1 ? data : {};
  }

  function learnedIds(value) {
    return Array.isArray(value) ? [...new Set(value.filter(id => typeof id === 'string'))] : [];
  }

  function showLibrary() {
    let done = 0;
    let total = 0;
    for (const summary of document.querySelectorAll('[data-material-progress]')) {
      const items = Number(summary.dataset.materialItems);
      let learned = 0;
      try { learned = Math.min(items, learnedIds(stored(summary.dataset.materialProgress).learned).length); }
      catch (error) { /* The reader can still be used without storage. */ }
      I.text(summary, '{done} / {total} studied', { done: learned, total: items });
      done += learned;
      total += items;
    }
    I.text($('materials-total'), '{done} / {total} studied', { done, total });
  }

  async function openReader(reader) {
    const id = reader.dataset.document;
    const base = OpenJLPT.root() + 'data/n2-materials/' + encodeURIComponent(id) + '/';
    const response = await fetch(base + 'document.json');
    if (!response.ok) throw new Error('Source material unavailable');
    const doc = await response.json();
    const byId = new Map(doc.entries.map(entry => [entry.id, entry]));
    const learnable = new Set(doc.entries.filter(entry => entry.study).map(entry => entry.id));
    const sections = doc.entries.filter(entry => entry.kind === 'heading' &&
      /^(?:[一二三四五六七八九十]+[、．.]|[（(][一二三四五六七八九十]+[）)]|【[^】]+】$)/.test(entry.text));
    let progress;
    let canPersist = true;

    function normalize(data) {
      const page = Number.isSafeInteger(data.page) && data.page >= 1 && data.page <= doc.pages ? data.page : 1;
      const anchor = byId.get(data.entry);
      return {
        version: 1, page, entry: anchor && anchor.page <= page && page <= anchor.end_page ? anchor.id : null,
        learned: learnedIds(data.learned).filter(entry => learnable.has(entry)),
      };
    }

    function notify(message) {
      $('materials-message').hidden = !message;
      if (message) I.text($('materials-message'), message);
    }

    const storageMessage = 'Browser storage is unavailable. Changes will last only while this page stays open.';
    try { progress = normalize(stored(id)); notify(); }
    catch (error) { progress = normalize({}); canPersist = false; notify(storageMessage); }

    function save() {
      if (!canPersist) return;
      try { localStorage.setItem(prefix + id, JSON.stringify(progress)); }
      catch (error) { canPersist = false; notify(storageMessage); }
    }

    function renderProgress() {
      const done = progress.learned.length;
      I.text($('materials-studied'), '{done} / {total} studied', { done, total: doc.items });
      $('materials-progress').value = done;
      const completed = new Set(progress.learned);
      for (const button of $('materials-content').querySelectorAll('[data-material-study]')) {
        const studied = completed.has(button.dataset.materialStudy);
        button.setAttribute('aria-pressed', String(studied));
        I.text(button, studied ? '✓ Studied' : 'Mark as studied');
      }
      document.dispatchEvent(new CustomEvent('kotowa:lesson', {
        detail: { title: 'N2 Source Materials', studied: done, total: doc.items, correct: 0, answered: 0 },
      }));
    }

    function studyButton(entry) {
      return entry.study ? '<button type="button" class="btn materials-mark" data-material-study="' +
        esc(entry.id) + '" aria-pressed="false">' + I.html('Mark as studied') + '</button>' : '';
    }

    function gridRow(entry) {
      const header = entry.kind === 'table-head';
      const tag = header ? 'th scope="col"' : 'td';
      const close = header ? '</th>' : '</td>';
      const cells = entry.cells.map(cell => '<' + tag + '>' + esc(cell) + close).join('');
      const controls = header ? '<th scope="col">' + I.html('Learning progress') + '</th>' :
        '<td>' + studyButton(entry) + '</td>';
      return '<tr data-material-entry="' + esc(entry.id) + '">' + cells + controls + '</tr>';
    }

    function pageMarkup(entries) {
      const fragments = [];
      for (let i = 0; i < entries.length;) {
        const entry = entries[i];
        if (entry.kind === 'table-head' || entry.kind === 'table-row') {
          const rows = [];
          const header = entry.kind === 'table-head' ? gridRow(entries[i++]) : '';
          while (i < entries.length && entries[i].table === entry.table && entries[i].kind === 'table-row') {
            rows.push(gridRow(entries[i++]));
          }
          fragments.push('<div class="materials-table" tabindex="0"><table>' +
            (header ? '<thead>' + header + '</thead>' : '') + '<tbody>' + rows.join('') + '</tbody></table></div>');
          continue;
        }
        const marker = ' data-material-entry="' + esc(entry.id) + '"';
        fragments.push(entry.kind === 'heading' ?
          '<h2 class="materials-heading"' + marker + '>' + esc(entry.text) + '</h2>' :
          '<article class="card materials-item"' + marker + '><p>' + esc(entry.text) + '</p>' +
          studyButton(entry) + '</article>');
        i++;
      }
      return fragments.join('');
    }

    function reveal(anchor) {
      if (!anchor) return;
      const entry = $('materials-content').querySelector('[data-material-entry="' + anchor + '"]');
      entry?.scrollIntoView({ block: 'center' });
    }

    function draw() {
      const { page } = progress;
      $('materials-page').value = String(page);
      $('materials-prev').disabled = page <= 1;
      $('materials-next').disabled = page >= doc.pages;
      $('materials-original').href = base + 'source.pdf#page=' + page;
      I.text($('materials-position'), 'Page {page} of {total}', { page, total: doc.pages });
      $('materials-content').innerHTML = pageMarkup(doc.entries.filter(entry => entry.page <= page && page <= entry.end_page));
      renderProgress();
    }

    function turn(page, anchor) {
      if (!Number.isSafeInteger(page) || page < 1 || page > doc.pages) return;
      progress.page = page;
      progress.entry = anchor ?? null;
      save();
      draw();
      reveal(anchor);
    }

    if (sections.length) {
      $('materials-section').add(new Option('—', ''));
      for (const section of sections) $('materials-section').add(new Option(section.text, section.id));
      $('materials-sections').hidden = false;
    }
    draw();
    $('materials-page').disabled = false;
    requestAnimationFrame(() => reveal(progress.entry));
    $('materials-page').addEventListener('change', event => turn(Number(event.target.value)));
    $('materials-prev').addEventListener('click', () => turn(progress.page - 1));
    $('materials-next').addEventListener('click', () => turn(progress.page + 1));
    $('materials-section').addEventListener('change', event => {
      const target = byId.get(event.target.value);
      if (target) turn(target.page, target.id);
    });
    $('materials-content').addEventListener('click', event => {
      const button = event.target.closest('[data-material-study]');
      if (!button || !learnable.has(button.dataset.materialStudy)) return;
      const item = button.dataset.materialStudy;
      if (canPersist) {
        try { progress.learned = normalize(stored(id)).learned; }
        catch (error) { canPersist = false; notify(storageMessage); }
      }
      progress.learned = progress.learned.includes(item) ? progress.learned.filter(entry => entry !== item) : [...progress.learned, item];
      progress.entry = item;
      save();
      renderProgress();
    });
    window.addEventListener('storage', event => {
      if (event.key !== prefix + id || !canPersist) return;
      try { progress.learned = normalize(stored(id)).learned; }
      catch (error) { return; }
      renderProgress();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const reader = $('materials-reader');
    if (reader) {
      openReader(reader).catch(() => I.text($('materials-message'), 'Lesson could not load. Reload to try again.'));
    } else if ($('materials-library')) {
      showLibrary();
      window.addEventListener('storage', event => {
        if (event.key?.startsWith(prefix)) showLibrary();
      });
    }
  });
})();
