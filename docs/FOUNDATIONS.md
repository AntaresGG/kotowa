# Foundation lessons

The static builder provides `/learn/`, `/learn/kana/`, `/learn/verbs/` and
`/learn/word-classes/`. These use Kotowa's shared navigation, appearance controls,
interface languages, Japanese speech and dictionary links.

## Content

Japanese curriculum units and explicit dictionary/grammar associations live in
`sources/learning/`. Supplemental Chinese belongs in `sources/zh-CN/learning.json`.
The builder checks source and review hashes before including it. Record a new
review after editing content; do not refresh hashes merely to bypass the check.
The integration inventory, original page hashes and decisions are in
`sources/quality/learning-integration-review.json`.

Canonical Kotowa meanings, examples, levels and parts of speech take precedence.
An identical spelling with a different sense or reading is not automatically a
match. Suru compounds may link the canonical suru noun. Unmatched units remain
supplemental lessons without an asserted JLPT level. Existing vocabulary, grammar,
flashcard and Anki IDs are unchanged.

Verb forms are generated from the canonical verb group, with the 行く, ある,
する and 来る exceptions. Potential forms are the standard full forms. Lesson
scores describe practice, not a certification of language proficiency.

## Browser records

The versioned keys `kotowa:learn:<module>:v1` keep studied IDs and completed quiz
round totals. Marking a lesson studied and answering a quiz do not modify flashcard
mastery or review dates. Saving a linked vocabulary item uses the existing focused
review collection. The kana IDs retain the old page's hiragana identifiers.

All modules support JSON export/import. Imports merge known studied IDs, ignore
unknown IDs and avoid adding duplicate quiz totals. Storage failures are reported;
the in-memory session remains usable and can be exported.

## Legacy origins and redirects

Set `LEARNING_LEGACY_ORIGINS` to a comma-separated list of old HTTPS origins when
building the public release. Leave it unset for deployments without old-origin
records. `SITE_URL` determines the bridge's permitted destination origin.

Deploy the new release first. Then run `scripts/configure-learning-redirects.py`
on the Nginx host with its explicit site URL, release root, legacy root, site
configuration, snippet path and backup directory. It backs up the configuration,
checks Nginx and reloads it. It does not remove the old HTML files. The redirects
map `/a[/...]` to word classes, `/b[/...]` to kana and `/c[/...]` to verbs.

The old origin must serve the generated `legacy-migration/index.html` at
`/_kotowa-migration/`. The script scopes its framing policy to the new origin,
overriding an inherited SAMEORIGIN header for this endpoint only. Other pages keep
their existing framing restrictions. The bridge reads only `gojuon_learned`; it
does not clear or change old records or send unrelated browser data.

On a first visit to kana, an invisible old-origin frame transfers those IDs using
messages checked against both origin and source window. The destination merges
them and records completion only after storage succeeds. No progress is placed in
URLs. Repeated transfers are safe. Deliberately resetting the new lesson does not
trigger another automatic import. Users can retry or export from the old-origin
bridge and import manually if browser settings block automatic transfer. Users
must visit using the browser/profile containing their old records.

The original word-class and verb pages had no persistent learning records.

## Validation

`tests/ts/learning.test.ts` checks canonical precedence, review hashes, verb forms,
quiz options and import behavior. `tests/test_learning.py` checks actual browser
interactions, the three themes, Chinese/English controls, storage fallback and the
cross-origin bridge in isolated browser contexts. Run the existing flashcard and
Silver Era checks when changing shared layout or progress presentation.

## N2 vocabulary preparation

`/n2/preparation/` is linked from the N2 hub and vocabulary list. It covers
all 851 records across the 22 pages of the provided N2 vocabulary guide,
as 842 distinct source forms. Learners can filter by source page and word
class or search the displayed term, original form, reading and meaning.
Self-test queues include every word in the selection.

The source inventory in `sources/learning/n2-guide.json` records the guide's
SHA-256 and each term's page and row. Repeated terms retain every source
position. The builder validates every position and resolves stable vocabulary
IDs or JMdict supplement entries. Choose the reading and sense supported by
the guide context. Corrected forms also keep their original search spelling.
Reviewed Chinese meanings for supplements live in `sources/zh-CN/n2-guide.json`.
Guide self-test state lives in `kotowa:n2-guide:v1`.

`/n2/preparation/practice/` provides the existing 240 original questions across
the six JLPT N2 vocabulary formats. Each authored unit has two contexts.
Mixed rounds sample available formats, and mistake rounds use the alternate
context for each item.

The Japanese and English teaching material lives in
`sources/learning/n2-preparation.json`. Its Chinese material and per-unit review
metadata live in `sources/zh-CN/n2-preparation.json`. A unit references a stable
Kotowa vocabulary ID or a JMdict entry for a supplemental expression. The study
guide informed the topic and target selection. Definitions, sentences and
questions were written independently. The static builder validates stable
references, review fingerprints, distinct options and topic/type coverage.
Re-review the affected unit when its content or referenced dictionary meaning
changes.

The course stores studied IDs, question-type totals, mistakes and the active
round in `kotowa:n2-preparation:v1`, scoped to the current browser and origin.
The explicit star button uses the existing focused-review collection. Answering
questions or marking a course item studied leaves daily flashcard scoring
independent.

Run `npm test` for source and round validation. Build the static site and use
`tests/test_n2_guide.py` and `tests/test_n2_preparation.py` to check inventory
coverage, navigation, language switching, focus collection integration,
browser reload and retry.

## N2 source materials

The private site can provide a single `/n2/materials/` entry for all six
original PDFs, including the core 800 vocabulary list. The reader preserves
the original numbering, prose and printed table cells. Every page links to
the corresponding page in the original PDF. The core 800 card also links to
its established vocabulary self-test.

Prepare the local PDFs with `scripts/prepare_n2_materials.py`, then pass the
generated directory through `KOTOWA_N2_MATERIALS_DIR` when building the private
site. The converter accounts for each extracted source line, the existing
numbered entries and all 103 pages. The static build validates and copies
the generated content and the original PDFs on private builds. Keep the
original PDFs and the generated bundle outside Git.

Each document records explicitly studied items and its last page or marked
item under `kotowa:n2-materials:v1:<document-id>`. The materials index combines
these records in the current browser and site origin. Use
`tests/test_n2_materials.py` against a build containing the private bundle to
verify source coverage, resume behavior and the self-test link.
