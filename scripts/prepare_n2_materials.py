"""Convert the six local N2 PDFs into a source-preserving site input bundle."""
from __future__ import annotations

import argparse
from bisect import bisect_right
from collections import Counter, defaultdict
from dataclasses import dataclass
from hashlib import sha256
import json
from pathlib import Path
import re
from shutil import copyfile

import pymupdf


@dataclass(frozen=True)
class Material:
    id: str
    title: str
    pages: int
    numbered: int = 0


MATERIALS = (
    Material("core-800", "N2核心800词汇", 22, 851),
    Material("grammar-190", "N2核心语法190例", 38, 190),
    Material("idioms-665", "665句惯用语", 9, 665),
    Material("honorifics", "JLPT N2 敬语", 8),
    Material("n1-n2-words", "N1N2 核心重点单词", 3, 50),
    Material("word-kanji", "N2高频动词、形容词、名词汉字", 23),
)

NUMBER = re.compile(r"^(\d{1,3})[.．]\s*")
CORE_WORD = re.compile(r"^([^【]+?)\s*【[^】]+】")
SECTION = re.compile(r"^(?:[一二三四五六七八九十]+[、．.]|[（(][一二三四五六七八九十]+[）)])")
TABLE_HEADERS = {"汉字写法", "汉字词汇", "汉字", "普通形"}


def block(kind, page, **fields):
    return {"kind": kind, "page": page, "end_page": page, **fields}


def numbered_entries(material, pages):
    items = []
    source_lines = []
    current = None
    chapter_sizes = Counter()
    chapter = 0
    numbers = []
    recorded = 0
    for page_number, page in enumerate(pages, 1):
        for raw in page.get_text("text").splitlines():
            text = raw.strip()
            if not text:
                continue
            source_lines.append(text)
            match = NUMBER.match(text)
            if material.id == "core-800":
                start = CORE_WORD.match(text)
                heading = re.fullmatch(r"【[^】]+】", text) or text == material.title
            else:
                start = match
                heading = text == material.title or bool(SECTION.match(text) and material.id == "n1-n2-words")
                heading = heading or bool(re.fullmatch(r"日语\s*N2\s*惯用语\s*665\s*句", text))

            if text == str(page_number):
                items.append(block("heading", page_number, text=text, study=False))
            elif heading:
                items.append(block("heading", page_number, text=text, study=False))
                if material.id == "n1-n2-words" and SECTION.match(text):
                    chapter += 1
                    current = None
                elif material.id == "core-800":
                    current = None
            elif start:
                recorded += 1
                if match and material.id != "core-800":
                    number = int(match[1])
                    numbers.append(number)
                    chapter_sizes[chapter] += 1
                    label = text[match.end():].strip()
                    anchor = f"c{chapter}-{number}" if chapter else f"entry-{number}"
                else:
                    label = start[1].strip()
                    anchor = f"entry-{recorded}"
                current = block("text", page_number, id=anchor, label=label, text=text, study=True)
                items.append(current)
            elif current is not None:
                current["text"] += "\n" + text
                current["end_page"] = page_number
            else:
                items.append(block("heading", page_number, text=text, study=False))

    if recorded != material.numbered:
        raise ValueError(f"{material.id}: expected {material.numbered} entries, found {recorded}")
    if material.id in {"grammar-190", "idioms-665"} and numbers != list(range(1, recorded + 1)):
        raise ValueError(f"{material.id}: source numbering is incomplete or out of order")
    if material.id == "n1-n2-words":
        chapter_counts = [9, 9, 10, 22]
        expected = [number for size in chapter_counts for number in range(1, size + 1)]
        if numbers != expected or list(chapter_sizes.values()) != chapter_counts:
            raise ValueError("The mixed vocabulary sections do not match their original numbering")
    verify_text(material.id, source_lines, items)
    return items


@dataclass(frozen=True)
class Line:
    x: float
    y: float
    middle: float
    text: str


def page_lines(page):
    return [
        Line(line["bbox"][0], line["bbox"][1], (line["bbox"][1] + line["bbox"][3]) / 2, content)
        for group in page.get_text("dict")["blocks"]
        for line in group.get("lines", [])
        if (content := "".join(span["text"] for span in line["spans"]).strip())
    ]


def table_bands(page):
    """Use the printed borders, so descriptions that wrap do not create extra rows."""
    horizontal = defaultdict(list)
    vertical = []
    for drawing in page.get_drawings():
        for item in drawing["items"]:
            if item[0] != "re":
                continue
            rectangle = item[1]
            if 0.15 <= rectangle.height <= 1.5 and rectangle.width > 15:
                horizontal[round(rectangle.y0, 1)].append((rectangle.x0, rectangle.x1))
            if 0.15 <= rectangle.width <= 1.5 and rectangle.height > 12:
                vertical.append((round(rectangle.x0, 1), rectangle.y0, rectangle.y1))
    fences = sorted(y for y, segments in horizontal.items() if len(segments) >= 3 and
                    min(left for left, _ in segments) <= 32 and max(right for _, right in segments) >= page.rect.width - 33)
    for top, bottom in zip(fences, fences[1:]):
        if bottom - top < 12:
            continue
        columns = sorted({x for x, start, end in vertical if start <= top + 2 and end >= bottom - 2})
        if len(columns) >= 4 and columns[0] <= 32 and columns[-1] >= page.rect.width - 33:
            yield top, bottom, columns


def table_entries(material, pages):
    items = []
    source_lines = []
    table_count = 0
    for page_number, page in enumerate(pages, 1):
        lines = sorted(page_lines(page), key=lambda line: (line.y, line.x))
        source_lines.extend(line.text for line in lines)
        remaining = set(range(len(lines)))
        placed = []
        previous_columns = None
        previous_bottom = None
        table = ""
        for top, bottom, columns in table_bands(page):
            content = [[] for _ in columns[1:]]
            used = []
            for index in sorted(remaining):
                line = lines[index]
                if top <= line.middle < bottom and columns[0] <= line.x < columns[-1]:
                    cell = bisect_right(columns, line.x) - 1
                    content[cell].append(line.text)
                    used.append(index)
            if not used:
                continue
            remaining.difference_update(used)
            if previous_columns != columns or previous_bottom != top:
                table_count += 1
                table = f"table-{table_count}"
            previous_columns, previous_bottom = columns, bottom
            cells = ["\n".join(values) for values in content]
            header = cells[0].replace("\n", "") in TABLE_HEADERS
            placed.append((top, block("table-head" if header else "table-row", page_number,
                                      cells=cells, table=table, label=cells[0], study=bool(cells[0]) and not header)))

        placed.extend((lines[index].y, lines[index]) for index in sorted(remaining))
        prose = []

        def flush():
            if prose:
                items.append(block("text", page_number, text="\n".join(prose), label=prose[0], study=True))
                prose.clear()

        for _, value in sorted(placed, key=lambda pair: pair[0]):
            if isinstance(value, dict):
                flush()
                items.append(value)
            elif SECTION.match(value.text) or value.text in {str(page_number), material.title}:
                flush()
                items.append(block("heading", page_number, text=value.text, study=False))
            else:
                prose.append(value.text)
        flush()
    verify_text(material.id, source_lines, items)
    rows = sum(item["kind"] == "table-row" and item["study"] for item in items)
    if not rows:
        raise ValueError(f"{material.id}: no source table rows were recovered")
    return items


def verify_text(document, source_lines, items):
    fields = [part for item in items for part in item.get("cells", [item.get("text", "")])]
    original = Counter(line for line in source_lines if line)
    converted = Counter(line for value in fields for line in value.splitlines() if line)
    if original != converted:
        raise ValueError(f"{document}: text differed from the source extraction")


def convert(source_directory):
    for material in MATERIALS:
        path = source_directory / f"{material.title}.pdf"
        with pymupdf.open(path) as pdf:
            if len(pdf) != material.pages:
                raise ValueError(f"{path.name}: expected {material.pages} pages, found {len(pdf)}")
            entries = numbered_entries(material, pdf) if material.numbered else table_entries(material, pdf)
        for seq, entry in enumerate(entries, 1):
            entry.setdefault("id", f"block-{seq}")
        if set(range(1, material.pages + 1)) != {page for entry in entries for page in range(entry["page"], entry["end_page"] + 1)}:
            raise ValueError(f"{material.id}: the conversion missed source pages")
        document = {
            "id": material.id,
            "title": material.title,
            "pages": material.pages,
            "sha256": sha256(path.read_bytes()).hexdigest(),
            "items": sum(entry["study"] for entry in entries),
            "table_rows": sum(entry["kind"] == "table-row" and entry["study"] for entry in entries),
        }
        yield document, entries, path


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_directory", type=Path)
    parser.add_argument("output_directory", type=Path)
    args = parser.parse_args()
    if args.output_directory.exists():
        parser.error("output_directory must be a new directory")
    converted = list(convert(args.source_directory))
    args.output_directory.mkdir()
    for document, entries, source in converted:
        destination = args.output_directory / document["id"]
        destination.mkdir()
        write_json(destination / "document.json", {**document, "entries": entries})
        copyfile(source, destination / "source.pdf")
        print(f"{document['id']}: {document['pages']} pages, {document['items']} learning items, "
              f"{document['table_rows']} table rows")
    write_json(args.output_directory / "index.json", {"version": 1, "documents": [row[0] for row in converted]})


if __name__ == "__main__":
    main()
