import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { buildPreparationData, QUESTION_TYPES, readPreparationSources, TOPICS } from '../../scripts/lib/n2-preparation.ts';

const vocabulary = ['n5', 'n4', 'n3', 'n2', 'n1'].flatMap(level =>
  JSON.parse(readFileSync(`data/json/vocab/${level}.json`, 'utf8')));
const paths = new Map(vocabulary.map(word => [word.id, `vocab/${word.id}.html`]));
const units = buildPreparationData(vocabulary, paths);
const context: Record<string, any> = {};
runInNewContext(readFileSync('site/assets/n2-preparation-core.js', 'utf8'), context);
const core = context.KotowaN2Prep;

test('N2 preparation has reviewed, distinct contexts and preserves each dictionary reference', () => {
  const source = readPreparationSources();
  assert.equal(units.length, 120);
  for (const topic of Object.keys(TOPICS)) assert.equal(units.filter(unit => unit.topic === topic).length, 24);
  assert.deepEqual(new Set(units.flatMap(unit => unit.questions.map(question => question.type))), new Set(Object.keys(QUESTION_TYPES)));
  assert.equal(units.filter(unit => unit.vocab?.level === 'N2').length, 69);
  const questionIds = new Set();
  for (const unit of units) {
    const reference = source.units.find(row => row.id === unit.id)!.reference;
    if ('vocab_id' in reference) {
      const word = vocabulary.find(row => row.id === reference.vocab_id);
      assert.deepEqual(unit.vocab, { id: word.id, level: word.level, path: paths.get(word.id) });
    } else {
      assert.equal(unit.vocab, null);
      assert.ok(reference.jmdict_id > 0);
    }
    assert.equal(unit.questions.length, 2);
    assert.notEqual(unit.questions[0].example, unit.questions[1].example);
    if (unit.questions[0].type === 'usage') assert.notEqual(unit.questions[0].answer, unit.questions[1].answer);
    else assert.notDeepEqual(unit.questions[0].prompt, unit.questions[1].prompt, unit.id);
    for (const question of unit.questions) {
      assert.equal(new Set([question.answer, ...question.distractors]).size, 4);
      assert.ok(!questionIds.has(question.id));
      questionIds.add(question.id);
    }
    assert.ok(!('review_hash' in unit) && !('reference' in unit));
  }
});

test('N2 preparation flags unreviewed changes to editorial content and dictionary meaning', () => {
  const source = readPreparationSources();
  const first = source.units[0];
  const edited = { ...source, units: [{ ...first, note: 'Changed' }, ...source.units.slice(1)] };
  assert.throws(() => buildPreparationData(vocabulary, paths, edited), /content needs review/);
  assert.ok('vocab_id' in first.reference);
  const { vocab_id } = first.reference;
  const changed = vocabulary.map(word => word.id === vocab_id ? { ...word, meanings: ['Changed'] } : word);
  assert.throws(() => buildPreparationData(changed, paths, source), /content needs review/);
});

test('mixed rounds cover all types and a saved mistake is retested in a new context', () => {
  const data = core.catalog(units);
  const record = core.normalize(null, data);
  const random = () => 0.25;
  const round = core.start(data, record, 'quiz', 'all', random);
  assert.equal(round.items.length, 10);
  assert.equal(new Set(round.items.map((item: any) => data.byQuestion.get(item.id).question.type)).size, 6);
  record.round = round;
  const original = round.items[0];
  const { unit, question } = data.byQuestion.get(original.id);
  assert.equal(core.answer(data, record, question.distractors[0]), true);
  assert.equal(core.answer(data, record, question.answer), false);
  assert.equal(record.missed[unit.id], original.id);
  assert.equal(record.stats[question.type].answered, 1);
  const restored = core.normalize(JSON.parse(JSON.stringify(record)), data);
  assert.equal(restored.round.items[0].selected, question.distractors[0]);
  const retry = core.start(data, restored, 'missed', 'all', random);
  assert.equal(retry.items.length, 1);
  assert.notEqual(retry.items[0].id, original.id);
  assert.notEqual(data.byQuestion.get(retry.items[0].id).question.example, question.example);
  restored.round = retry;
  assert.equal(core.answer(data, restored, data.byQuestion.get(retry.items[0].id).question.answer), true);
  assert.deepEqual(Object.keys(restored.missed), []);
  assert.equal(restored.stats[question.type].correct, 1);
  retry.items[0].options = ['invalid'];
  assert.equal(core.normalize(restored, data).round, null);
});
