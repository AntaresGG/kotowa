import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { learningHash } from './learning.ts';
import { ROOT } from './util.ts';

export const TOPICS = {
  adverbs: 'Adverb contrasts',
  verbs: 'Verbs and particles',
  formation: 'Word building',
  loanwords: 'Loanwords',
  expressions: 'Fixed expressions',
} as const;

export const QUESTION_TYPES = {
  reading: 'Kanji reading', spelling: 'Spelling', formation: 'Word formation',
  context: 'Context', synonym: 'Paraphrase', usage: 'Usage in a sentence',
} as const;

type Topic = keyof typeof TOPICS;
type QuestionType = keyof typeof QUESTION_TYPES;
type Pair = [string, string];
type Reference = { vocab_id: string } | { jmdict_id: number; word: string; reading: string };
type Unit = {
  id: string; topic: Topic; reference: Reference; gloss: string; note: string;
  collocations: string[]; examples: Pair; type: QuestionType; answer?: string;
  distractors: [string, string, string];
};
type Chinese = { gloss: string; note: string; examples: Pair };
type Reviewed = Chinese & {
  status: 'reviewed'; source_hash: string; review_hash: string;
  reviewer: string; review_method: 'ai'; reviewed_at: string;
};
type Vocabulary = {
  id: string; word: string; reading: string; level: string; pos?: string[];
  jmdict_id?: number; meanings: string[]; zh?: { status: string; meanings: string[] };
};

function read<T>(path: string): T {
  return JSON.parse(readFileSync(join(ROOT, 'sources', path), 'utf8'));
}

export function readPreparationSources() {
  return {
    units: read<{ units: Unit[] }>('learning/n2-preparation.json').units,
    chinese: read<{ entries: Record<string, Reviewed> }>('zh-CN/n2-preparation.json').entries,
  };
}

export function preparationSource(unit: Unit, canonical?: Vocabulary) {
  const dictionary = canonical ? {
    id: canonical.id, word: canonical.word, reading: canonical.reading,
    level: canonical.level, jmdict_id: canonical.jmdict_id ?? null, pos: canonical.pos ?? [], meanings: canonical.meanings,
    chinese: canonical.zh?.status === 'reviewed' ? canonical.zh.meanings : [],
  } : null;
  return { unit, dictionary };
}

const filled = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

export function buildPreparationData(vocabulary: Vocabulary[], paths: Map<string, string>,
  { units, chinese } = readPreparationSources()) {
  const byId = new Map(vocabulary.map(word => [word.id, word]));
  const ids = new Set<string>();
  const targets = new Set<string>();
  const result = units.map(unit => {
    const { id, topic, reference, type } = unit;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || ids.has(id) || !Object.hasOwn(TOPICS, topic) || !Object.hasOwn(QUESTION_TYPES, type)) {
      throw new Error(`Invalid N2 preparation unit: ${id}`);
    }
    ids.add(id);
    const vocabId = 'vocab_id' in reference ? reference.vocab_id : undefined;
    const canonical = vocabId ? byId.get(vocabId) : undefined;
    const path = vocabId ? paths.get(vocabId) : undefined;
    if ('vocab_id' in reference ? !canonical || !path :
      !Number.isSafeInteger(reference.jmdict_id) || reference.jmdict_id <= 0 || !filled(reference.word) || !filled(reference.reading)) {
      throw new Error(`Unresolved N2 preparation dictionary reference: ${id}`);
    }
    const word = canonical?.word ?? ('word' in reference ? reference.word : '');
    const reading = canonical?.reading ?? ('reading' in reference ? reference.reading : '');
    const target = `${word}\0${reading}`;
    if (targets.has(target)) throw new Error(`Duplicate N2 preparation target: ${id}`);
    targets.add(target);

    const zh = chinese[id];
    const source = preparationSource(unit, canonical);
    if (!zh || zh.status !== 'reviewed' || !filled(zh.reviewer) || zh.review_method !== 'ai' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(zh.reviewed_at) || zh.source_hash !== learningHash(source) ||
      zh.review_hash !== learningHash({ source, content: { gloss: zh.gloss, note: zh.note, examples: zh.examples } })) {
      throw new Error(`N2 preparation content needs review: ${id}`);
    }
    if (![unit.gloss, unit.note, zh.gloss, zh.note].every(filled) || unit.collocations.length === 0 ||
      !unit.collocations.every(filled) || unit.examples.length !== 2 || zh.examples.length !== 2 ||
      !zh.examples.every(filled) || unit.distractors.length !== 3 || !unit.distractors.every(filled)) {
      throw new Error(`Incomplete N2 preparation unit: ${id}`);
    }

    const examples = unit.examples.map(example => {
      const parsed = /^([^\[\]]*)\[([^\[\]]+)\]([^\[\]]*)$/.exec(example);
      if (!parsed) throw new Error(`Expected one marked span for N2 preparation: ${id}`);
      return { before: parsed[1], target: parsed[2], after: parsed[3], sentence: parsed[1] + parsed[2] + parsed[3] };
    });
    if (new Set(examples.map(example => example.sentence)).size !== 2) throw new Error(`Duplicate N2 preparation contexts: ${id}`);
    if ((type === 'reading' || type === 'spelling') && examples.some(example => example.target !== word)) {
      throw new Error(`N2 preparation reading or spelling must test the dictionary form: ${id}`);
    }
    const questions = examples.map(({ before, target, after, sentence }, index) => {
      const answer = type === 'reading' ? reading : type === 'usage' ? sentence : type === 'synonym' ? unit.answer : target;
      if (!filled(answer) || new Set([answer, ...unit.distractors].map(option => option.normalize('NFKC').trim())).size !== 4) {
        throw new Error(`N2 preparation question needs four distinct choices: ${id}`);
      }
      const prompt = type === 'usage' ? ['', word, ''] :
        [before, type === 'spelling' ? reading : type === 'context' || type === 'formation' ? '（　）' : target, after];
      return { id: `${id}:${index + 1}`, type, prompt, answer, distractors: unit.distractors, example: sentence, translation: zh.examples[index] };
    });
    if ((type === 'context' || type === 'formation') && questions[0].answer !== questions[1].answer) {
      throw new Error(`N2 preparation variants must test the same target: ${id}`);
    }
    return { id, topic, word, reading, gloss: { en: unit.gloss, zh: zh.gloss }, note: { en: unit.note, zh: zh.note },
      collocations: unit.collocations, examples: examples.map((example, index) => ({ ja: example.sentence, zh: zh.examples[index] })),
      vocab: canonical ? { id: canonical.id, level: canonical.level, path: path! } : null,
      questions };
  });
  if (Object.keys(chinese).some(id => !ids.has(id))) throw new Error('Orphaned N2 preparation translation');
  for (const topic of Object.keys(TOPICS)) {
    if (!result.some(unit => unit.topic === topic)) throw new Error(`Empty N2 preparation topic: ${topic}`);
  }
  for (const type of Object.keys(QUESTION_TYPES)) {
    if (!result.some(unit => unit.questions[0].type === type)) throw new Error(`Empty N2 preparation question type: ${type}`);
  }
  return result;
}
