// N2 preparation rounds and browser records.
(function (root) {
  'use strict';
  const KEY = 'kotowa:n2-preparation:v1';
  const FOCUS_KEY = 'kotowa:fc:focus:v1';
  const LIMIT = 10;
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;

  function catalog(units) {
    const byUnit = new Map(units.map(unit => [unit.id, unit]));
    const byQuestion = new Map(units.flatMap(unit => unit.questions.map(question => [question.id, { unit, question }])));
    const types = [...new Set(units.flatMap(unit => unit.questions.map(question => question.type)))];
    return { units, byUnit, byQuestion, types };
  }

  function normalizeRound(round, data) {
    if (!round || !['quiz', 'missed'].includes(round.mode) ||
        (round.type !== 'all' && !data.types.includes(round.type)) ||
        !Array.isArray(round.items) || round.items.length < 1 || round.items.length > LIMIT ||
        !Number.isInteger(round.index) || round.index < 0 || round.index > round.items.length) return null;
    const unitIds = new Set();
    for (const [index, item] of round.items.entries()) {
      const row = item && data.byQuestion.get(item.id);
      if (!row || unitIds.has(row.unit.id) || (round.type !== 'all' && row.question.type !== round.type)) return null;
      const expected = [row.question.answer, ...row.question.distractors];
      if (!Array.isArray(item.options) || item.options.length !== expected.length ||
          new Set(item.options).size !== expected.length || item.options.some(option => !expected.includes(option)) ||
          (item.selected !== null && !item.options.includes(item.selected)) ||
          (index < round.index && item.selected === null) || (index > round.index && item.selected !== null)) return null;
      unitIds.add(row.unit.id);
    }
    return round;
  }

  function normalize(value, data) {
    const saved = value?.version === 1 ? value : {};
    const studied = Array.isArray(saved.studied) ? saved.studied.filter(id => data.byUnit.has(id)) : [];
    const missed = {};
    for (const id of data.byUnit.keys()) {
      const question = saved.missed?.[id];
      if (data.byQuestion.get(question)?.unit.id === id) missed[id] = question;
    }
    const stats = Object.fromEntries(data.types.map(type => {
      const answered = count(saved.stats?.[type]?.answered);
      return [type, { answered, correct: Math.min(answered, count(saved.stats?.[type]?.correct)) }];
    }));
    return { version: 1, studied: [...new Set(studied)], missed, stats, round: normalizeRound(saved.round, data) };
  }

  function shuffle(values, random) {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function eligible(data, record, mode, type) {
    return data.units.filter(unit => (mode !== 'missed' || Object.hasOwn(record.missed, unit.id)) &&
      (type === 'all' || unit.questions.some(question => question.type === type)));
  }

  function start(data, record, mode, type, random = Math.random) {
    const chosen = shuffle(eligible(data, record, mode, type), random).map(unit => {
      const available = unit.questions.filter(question => type === 'all' || question.type === type);
      const alternate = available.filter(question => question.id !== record.missed[unit.id]);
      return shuffle(alternate.length ? alternate : available, random)[0];
    });
    const balanced = type === 'all' ? shuffle(data.types, random).flatMap(kind => chosen.find(question => question.type === kind) ?? []) : [];
    const questions = shuffle([...balanced, ...chosen.filter(question => !balanced.includes(question))].slice(0, LIMIT), random);
    if (!questions.length) return null;
    return { mode, type, index: 0, items: questions.map(question => ({
      id: question.id, options: shuffle([question.answer, ...question.distractors], random), selected: null,
    })) };
  }

  function answer(data, record, selection) {
    const item = record.round?.items[record.round.index];
    if (!item || item.selected !== null || !item.options.includes(selection)) return false;
    const { unit, question } = data.byQuestion.get(item.id);
    const stats = record.stats[question.type];
    item.selected = selection;
    stats.answered++;
    if (selection === question.answer) {
      stats.correct++;
      if (record.missed[unit.id] !== question.id) delete record.missed[unit.id];
    } else {
      record.missed[unit.id] = question.id;
    }
    return true;
  }

  function focusedCollection(storage) {
    const value = JSON.parse(storage.getItem(FOCUS_KEY) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid focused collection');
    return value;
  }

  function focused(storage, vocab) {
    const values = focusedCollection(storage)['vocab:' + vocab.level];
    return Array.isArray(values) && values.includes(vocab.id);
  }

  function toggleFocused(storage, vocab) {
    const collection = focusedCollection(storage);
    const deck = 'vocab:' + vocab.level;
    const ids = Array.isArray(collection[deck]) ? collection[deck] : [];
    const removing = ids.includes(vocab.id);
    collection[deck] = removing ? ids.filter(id => id !== vocab.id) : [...ids, vocab.id];
    storage.setItem(FOCUS_KEY, JSON.stringify(collection));
    storage.removeItem('openjlpt:fc:' + deck + ':focus-session');
    return !removing;
  }

  root.KotowaN2Prep = { KEY, LIMIT, FOCUS_KEY, catalog, normalize, eligible, start, answer, focused, toggleFocused };
})(typeof window !== 'undefined' ? window : globalThis);
