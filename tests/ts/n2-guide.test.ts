import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildGuideData, readGuideSources } from '../../scripts/lib/n2-guide.ts';
import { buildPreparationData } from '../../scripts/lib/n2-preparation.ts';

const vocabulary = ['n5', 'n4', 'n3', 'n2', 'n1'].flatMap(level =>
  JSON.parse(readFileSync(`data/json/vocab/${level}.json`, 'utf8')));
const paths = new Map(vocabulary.map(word => [word.id, `vocab/${word.id}.html`]));
const practice = buildPreparationData(vocabulary, paths);
const files = readGuideSources();
const guide = buildGuideData(vocabulary, paths, practice, files);

test('all N2 guide forms map to browsable and testable vocabulary with a complete source inventory', () => {
  assert.equal(guide.pages, 22);
  assert.equal(guide.records, 851);
  assert.equal(guide.units.length, 842);
  assert.equal(new Set(guide.units.map(unit => unit.id)).size, 842);
  assert.equal(new Set(guide.units.map(unit => unit.form)).size, 842);
  const pageSizes = Array.from({ length: 22 }, () => 0);
  for (const item of files.source.items) {
    for (const [page] of item.positions) pageSizes[page - 1]++;
    const unit = guide.units.find(row => row.form === item.form)!;
    assert.ok(unit.pages.length);
    for (const sense of unit.senses) {
      assert.ok(sense.word && sense.reading);
      assert.ok(sense.meanings.zh.length && sense.meanings.en.length);
      assert.ok(!('review_hash' in sense));
      if (sense.vocab) assert.equal(sense.vocab.path, paths.get(sense.vocab.id));
    }
  }
  assert.deepEqual(pageSizes, [34, 40, 40, 36, 40, 40, 40, 40, 40, 36, 40, 40, 36, 40, 40, 40, 40, 40, 40, 40, 39, 30]);
});

test('source errors, repeated occurrences and homographs retain their distinct mappings', () => {
  const entry = (form: string) => guide.units.find(unit => unit.form === form)!;
  assert.deepEqual(entry('コンセント').pages, [5, 21]);
  assert.deepEqual(entry('骨').senses.map(sense => sense.reading), ['ほね', 'こつ']);
  assert.deepEqual(entry('包む').senses.map(sense => sense.reading), ['つつむ', 'くるむ']);
  assert.equal(entry('退ける').senses[0].reading, 'どける');
  assert.equal(entry('自ら').senses[0].reading, 'みずから');
  assert.equal(entry('コード').senses[0].meanings.zh[0], '电源线');
  assert.equal(entry('コード').senses[0].practice, 'koodo');
  assert.equal(entry('召し上げる').senses[0].word, '召し上がる');
  assert.equal(entry('気が使う').senses[0].word, '気を使う');
  assert.equal(entry('気が使う').correction, true);
});

test('source slices, duplicate rows and changed supplemental translations fail validation', () => {
  const { source, translation } = files;
  assert.throws(() => buildGuideData(vocabulary, paths, practice, {
    ...files, source: { ...source, items: source.items.slice(0, 120) },
  }), /source inventory/);
  const [first, second, ...rest] = source.items;
  assert.throws(() => buildGuideData(vocabulary, paths, practice, {
    ...files, source: { ...source, items: [first, { ...second, positions: first.positions }, ...rest] },
  }), /duplicated N2 guide position/);
  assert.throws(() => buildGuideData(vocabulary, paths, practice, {
    ...files, translation: { ...translation, entries: {
      ...translation.entries, 2855837: { ...translation.entries['2855837'], meanings: ['错误的义项'] },
    } },
  }), /needs review/);
});
