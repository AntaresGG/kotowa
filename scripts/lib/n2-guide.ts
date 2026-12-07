import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { learningHash } from './learning.ts';
import { ROOT } from './util.ts';

export const GUIDE_TOPICS = {
  adverbs: 'Adverbs', verbs: 'Verbs', adjectives: 'Adjectives', nouns: 'Nouns',
  loanwords: 'Loanwords', expressions: 'Fixed expressions', other: 'Other word classes',
} as const;

export type GuideTopic = keyof typeof GUIDE_TOPICS;
type Position = [page: number, row: number];
type Reference = { vocab_id: string } | { jmdict_id: number };
type SourceItem = { form: string; topic: GuideTopic; positions: Position[]; references: Reference[]; correction?: true };
type Supplement = { word: string; reading: string; meanings: string[] };
type Chinese = {
  meanings: string[]; status: 'reviewed'; source_hash: string; review_hash: string;
  reviewer: string; review_method: 'ai'; reviewed_at: string;
};
type Vocabulary = {
  id: string; word: string; reading: string; meanings: string[]; level: string;
  other_forms?: string[]; examples?: { ja: string; en: string; furigana?: string }[];
  zh?: { status: string; meanings: string[]; examples: { ja: string; zh: string }[] };
};
type Source = {
  version: 1; source: { title: string; sha256: string; rows_by_page: number[]; distinct_forms: number };
  items: SourceItem[]; supplemental: Record<string, Supplement>;
};
type TranslationSource = { version: 1; entries: Record<string, Chinese> };
type PracticeUnit = { id: string; word: string; reading: string; vocab: { id: string } | null };

const filled = (value: string) => typeof value === 'string' && value.trim().length > 0;
const asText = (parts: string[]) => parts.length > 0 && parts.every(filled);

function read<T>(path: string): T {
  return JSON.parse(readFileSync(join(ROOT, 'sources', path), 'utf8'));
}

export function readGuideSources() {
  return {
    source: read<Source>('learning/n2-guide.json'),
    translation: read<TranslationSource>('zh-CN/n2-guide.json'),
  };
}

export function buildGuideData(vocabulary: Vocabulary[], paths: Map<string, string>, practiceUnits: PracticeUnit[],
  { source, translation } = readGuideSources()) {
  const { rows_by_page: pageSizes, distinct_forms: formCount } = source.source;
  if (source.version !== 1 || translation.version !== 1 || !/^[0-9a-f]{64}$/.test(source.source.sha256) ||
      !filled(source.source.title) || !pageSizes.length || pageSizes.some(n => !Number.isSafeInteger(n) || n < 1) ||
      formCount !== source.items.length) {
    throw new Error('Invalid N2 guide source inventory');
  }
  const byId = new Map(vocabulary.map(word => [word.id, word]));
  const practiceByVocabulary = new Map(practiceUnits.filter(unit => unit.vocab).map(unit => [unit.vocab!.id, unit.id]));
  const practiceByForm = new Map(practiceUnits.map(unit => [`${unit.word}\0${unit.reading}`, unit.id]));
  const forms = new Set<string>();
  const positions = new Set<string>();
  const usedSupplements = new Set<string>();
  const units = source.items.map(({ form, topic, positions: occurrences, references, correction }) => {
    if (!filled(form) || forms.has(form) || !Object.hasOwn(GUIDE_TOPICS, topic) || !references.length || !occurrences.length) {
      throw new Error(`Invalid N2 guide term: ${form}`);
    }
    forms.add(form);
    for (const [page, row] of occurrences) {
      const key = `${page}:${row}`;
      if (!Number.isSafeInteger(page) || !Number.isSafeInteger(row) || page < 1 ||
          page > pageSizes.length || row < 1 || row > pageSizes[page - 1] || positions.has(key)) {
        throw new Error(`Invalid or duplicated N2 guide position: ${key}`);
      }
      positions.add(key);
    }
    const senses = references.map(reference => {
      if ('vocab_id' in reference) {
        const entry = byId.get(reference.vocab_id);
        const path = paths.get(reference.vocab_id);
        if (!entry || !path || !filled(entry.word) || !filled(entry.reading) || !asText(entry.meanings) ||
            entry.zh?.status !== 'reviewed' || !asText(entry.zh.meanings)) {
          throw new Error(`N2 guide dictionary reference unavailable: ${form}`);
        }
        const zh = entry.zh;
        return {
          word: entry.word, reading: entry.reading, forms: entry.other_forms ?? [],
          meanings: { en: entry.meanings, zh: zh.meanings },
          examples: entry.examples?.map(example => ({
            ja: example.ja, furigana: example.furigana ?? '', en: example.en,
            zh: zh.examples.find(value => value.ja === example.ja)?.zh ?? '',
          })) ?? [],
          vocab: { id: entry.id, level: entry.level, path }, practice: practiceByVocabulary.get(entry.id) ?? null,
        };
      }
      const key = String(reference.jmdict_id);
      const lemma = source.supplemental[key];
      const zh = translation.entries[key];
      if (!Number.isSafeInteger(reference.jmdict_id) || reference.jmdict_id <= 0 || !lemma || !zh ||
          !filled(lemma.word) || !filled(lemma.reading) || !asText(lemma.meanings) || !asText(zh.meanings) ||
          zh.status !== 'reviewed' || zh.review_method !== 'ai' || !filled(zh.reviewer) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(zh.reviewed_at) || zh.source_hash !== learningHash(lemma) ||
          zh.review_hash !== learningHash({ source: lemma, content: zh.meanings })) {
        throw new Error(`N2 guide supplemental content needs review: ${form} (JMdict ${key})`);
      }
      usedSupplements.add(key);
      return { word: lemma.word, reading: lemma.reading, forms: [], meanings: { en: lemma.meanings, zh: zh.meanings },
        examples: [], vocab: null, practice: practiceByForm.get(`${lemma.word}\0${lemma.reading}`) ?? null };
    });
    const ids = new Set(references.map(reference => 'vocab_id' in reference ? reference.vocab_id : String(reference.jmdict_id)));
    if (ids.size !== references.length) throw new Error(`Duplicate N2 guide dictionary reference: ${form}`);
    return { id: learningHash(form).slice(0, 16), form, topic, correction: correction ?? false,
      pages: [...new Set(occurrences.map(([page]) => page))], senses };
  });
  const total = pageSizes.reduce((sum, count) => sum + count, 0);
  if (positions.size !== total || new Set(units.map(unit => unit.id)).size !== units.length) {
    throw new Error('Incomplete N2 guide source inventory');
  }
  if ([...Object.keys(source.supplemental), ...Object.keys(translation.entries)].some(id => !usedSupplements.has(id))) {
    throw new Error('Orphaned N2 guide supplement');
  }
  return { topics: GUIDE_TOPICS, pages: pageSizes.length, records: total, units };
}
