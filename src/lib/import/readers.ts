// Turns any supported export file into tables (sheets of string rows).
// Format is detected from the bytes, not only the extension: many old systems
// save HTML or tab-separated text with a ".xls" name.

import { readOds, readXls, readXlsx, decodeXml, type Sheet } from '@/lib/import/excel';

export type { Sheet };

export interface ReadResult {
  format: string;
  encoding?: string;
  sheets: Sheet[];
  warnings: string[];
}

export const ACCEPTED_EXTENSIONS = '.csv,.tsv,.txt,.xlsx,.xlsm,.xls,.ods,.json,.xml,.html,.htm,.vcf,.sql';
export const MAX_FILE_BYTES = 150 * 1024 * 1024;

// ---------------- text decoding ----------------

export function decodeText(bytes: Uint8Array): { text: string; encoding: string } {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'UTF-8' };
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'UTF-16LE' };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'UTF-16BE' };
  // UTF-16 without BOM: many zero bytes at odd/even positions.
  const probe = bytes.subarray(0, 4000);
  let zOdd = 0, zEven = 0;
  for (let i = 0; i < probe.length; i++) if (probe[i] === 0) (i % 2 ? zOdd++ : zEven++);
  if (zOdd > probe.length / 4) return { text: new TextDecoder('utf-16le').decode(bytes), encoding: 'UTF-16LE' };
  if (zEven > probe.length / 4) return { text: new TextDecoder('utf-16be').decode(bytes), encoding: 'UTF-16BE' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'UTF-8' };
  } catch {
    // Old Arabic Windows systems.
    return { text: new TextDecoder('windows-1256').decode(bytes), encoding: 'Windows-1256 (Arabic)' };
  }
}

// ---------------- CSV / TSV ----------------

export function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 30);
  let best = ',';
  let bestScore = -1;
  for (const d of [',', ';', '\t', '|', '،']) {
    const counts = lines.map((l) => splitCsvLine(l, d).length);
    if (!counts.length) continue;
    const mode = counts.sort((a, b) => counts.filter((x) => x === b).length - counts.filter((x) => x === a).length)[0];
    const consistent = counts.filter((c) => c === mode).length / counts.length;
    const score = mode > 1 ? mode * consistent : 0;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

function splitCsvLine(line: string, d: string): string[] {
  return parseCsv(line, d)[0] ?? [];
}

/** RFC 4180 parser: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else q = false;
      } else field += c;
    } else if (c === '"' && field.trim() === '') {
      q = true;
      field = '';
    } else if (c === delimiter) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.map((r) => r.map((v) => v.trim()));
}

// ---------------- JSON ----------------

function flatten(obj: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (obj === null || obj === undefined) return out;
  if (Array.isArray(obj)) {
    if (obj.every((x) => x === null || typeof x !== 'object')) out[prefix] = obj.filter((x) => x !== null && x !== '').join(', ');
    else obj.forEach((x, i) => flatten(x, `${prefix}[${i}]`, out));
  } else if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  } else out[prefix] = String(obj);
  return out;
}

function objectsToSheet(name: string, list: Record<string, unknown>[]): Sheet {
  const flat = list.map((o) => flatten(o));
  const headers: string[] = [];
  const seen = new Set<string>();
  for (const f of flat) for (const k of Object.keys(f)) if (!seen.has(k)) { seen.add(k); headers.push(k); }
  return { name, rows: [headers, ...flat.map((f) => headers.map((h) => f[h] ?? ''))] };
}

export function readJson(text: string): Sheet[] {
  const data = JSON.parse(text.replace(/^﻿/, ''));
  const found: Array<{ path: string; list: Record<string, unknown>[] }> = [];
  const walk = (v: unknown, path: string, depth: number) => {
    if (depth > 6 || v === null || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      const objs = v.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) as Record<string, unknown>[];
      if (objs.length && objs.length >= v.length * 0.8) found.push({ path: path || 'data', list: objs });
      return;
    }
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, path ? `${path}.${k}` : k, depth + 1);
  };
  walk(data, '', 0);
  // A JSON object keyed by id: { "1": {...}, "2": {...} }
  if (!found.length && data && typeof data === 'object' && !Array.isArray(data)) {
    const vals = Object.values(data as Record<string, unknown>);
    if (vals.length && vals.every((x) => x && typeof x === 'object' && !Array.isArray(x))) {
      found.push({ path: 'data', list: Object.entries(data as Record<string, Record<string, unknown>>).map(([k, o]) => ({ _key: k, ...o })) });
    }
  }
  return found.sort((a, b) => b.list.length - a.list.length).map((f) => objectsToSheet(f.path, f.list));
}

// ---------------- XML / HTML (DOM, browser) ----------------

export function readXml(text: string): Sheet[] {
  if (typeof DOMParser === 'undefined') throw new Error('XML reading needs a browser');
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Invalid XML');
  // Pick the parent whose element children repeat the same tag the most.
  let bestParent: Element | null = null;
  let bestTag = '';
  let bestCount = 0;
  const all = [doc.documentElement, ...Array.from(doc.documentElement.querySelectorAll('*'))];
  for (const el of all.slice(0, 20000)) {
    const counts = new Map<string, number>();
    for (const ch of Array.from(el.children)) counts.set(ch.tagName, (counts.get(ch.tagName) ?? 0) + 1);
    for (const [tag, n] of counts) if (n > bestCount) { bestCount = n; bestTag = tag; bestParent = el; }
  }
  if (!bestParent || bestCount < 1) return [];
  const records = Array.from((bestParent as Element).children).filter((c) => c.tagName === bestTag);
  const list = records.map((r) => {
    const o: Record<string, string> = {};
    for (const a of Array.from(r.attributes)) o[`@${a.name}`] = a.value;
    for (const ch of Array.from(r.children)) {
      const key = ch.tagName;
      const val = ch.children.length ? Array.from(ch.children).map((x) => x.textContent?.trim()).filter(Boolean).join(', ') : ch.textContent?.trim() ?? '';
      o[key] = o[key] ? `${o[key]}, ${val}` : val;
    }
    if (!r.children.length && r.textContent?.trim()) o[bestTag] = r.textContent.trim();
    return o;
  });
  return [objectsToSheet(bestTag, list)];
}

export function readHtmlTables(text: string): Sheet[] {
  if (typeof DOMParser === 'undefined') throw new Error('HTML reading needs a browser');
  const doc = new DOMParser().parseFromString(text, 'text/html');
  return Array.from(doc.querySelectorAll('table'))
    .map((t, i) => ({
      name: t.getAttribute('id') || t.querySelector('caption')?.textContent?.trim() || `Table ${i + 1}`,
      rows: Array.from(t.querySelectorAll('tr')).map((tr) =>
        Array.from(tr.querySelectorAll('th,td')).flatMap((c) => {
          const v = (c.textContent ?? '').replace(/\s+/g, ' ').trim();
          const span = Math.min(Number(c.getAttribute('colspan') || 1), 50);
          return [v, ...Array(span - 1).fill('')];
        })
      ),
    }))
    .filter((s) => s.rows.length > 1);
}

// ---------------- vCard ----------------

export function readVcf(text: string): Sheet[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, '');
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const headers = ['Name', 'Phone', 'Phone 2', 'Birthday', 'Gender', 'Address', 'Note', 'Email'];
  const rows = cards.map((c) => {
    const lines = c.split(/\r?\n/);
    const get = (key: string) => lines.filter((l) => new RegExp(`^(item\\d+\\.)?${key}[;:]`, 'i').test(l)).map((l) => decodeVcardValue(l));
    const fn = get('FN')[0] || get('N')[0]?.split(';').filter(Boolean).reverse().join(' ') || '';
    const tels = get('TEL');
    const adr = get('ADR')[0]?.split(';').filter(Boolean).join('، ') ?? '';
    return [fn, tels[0] ?? '', tels[1] ?? '', get('BDAY')[0] ?? '', get('GENDER')[0]?.split(';')[0] ?? '', adr, get('NOTE')[0] ?? '', get('EMAIL')[0] ?? ''];
  });
  return [{ name: 'Contacts', rows: [headers, ...rows] }];
}

function decodeVcardValue(line: string): string {
  const idx = line.indexOf(':');
  const params = line.slice(0, idx).toUpperCase();
  let v = line.slice(idx + 1);
  if (params.includes('QUOTED-PRINTABLE')) {
    const bytes: number[] = [];
    const s = v.replace(/=\r?\n/g, '');
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '=' && /^[0-9A-F]{2}$/i.test(s.slice(i + 1, i + 3))) {
        bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
        i += 2;
      } else bytes.push(s.charCodeAt(i));
    }
    v = new TextDecoder().decode(new Uint8Array(bytes));
  }
  return v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();
}

// ---------------- SQL dump (INSERT statements) ----------------

function parseSqlTuples(s: string, start: number): { tuples: string[][]; end: number } {
  const tuples: string[][] = [];
  let i = start;
  while (i < s.length) {
    while (i < s.length && /[\s,]/.test(s[i])) i++;
    if (s[i] !== '(') break;
    i++;
    const vals: string[] = [];
    let cur = '';
    let quoted = false;
    let wasQuoted = false;
    for (; i < s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (c === '\\') { const n = s[++i]; cur += n === 'n' ? '\n' : n === 'r' ? '' : n === 't' ? '\t' : n; }
        else if (c === "'" && s[i + 1] === "'") { cur += "'"; i++; }
        else if (c === "'") quoted = false;
        else cur += c;
      } else if (c === "'") { quoted = true; wasQuoted = true; }
      else if (c === ',' || c === ')') {
        const v = cur.trim();
        vals.push(!wasQuoted && /^null$/i.test(v) ? '' : wasQuoted ? cur : v);
        cur = '';
        wasQuoted = false;
        if (c === ')') { i++; break; }
      } else cur += c;
    }
    tuples.push(vals);
  }
  return { tuples, end: i };
}

export function readSql(text: string): Sheet[] {
  const tables = new Map<string, Sheet>();
  const createCols = new Map<string, string[]>();
  for (const m of text.matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?[`"[]?([\w.]+)[`"\]]?\s*\(([\s\S]*?)\)\s*(?:ENGINE|;|WITH|$)/gi)) {
    const cols = m[2].split(/,\s*\n/).map((l) => l.trim().match(/^[`"[]?([\w؀-ۿ]+)[`"\]]?\s+\w/)?.[1]).filter((c): c is string => !!c && !/^(PRIMARY|KEY|UNIQUE|CONSTRAINT|INDEX|FOREIGN)$/i.test(c));
    createCols.set(m[1].toLowerCase(), cols);
  }
  const re = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"[]?([\w.]+)[`"\]]?\s*(\(([^)]*)\))?\s*VALUES\s*/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const name = m[1];
    const cols = m[3] ? m[3].split(',').map((c) => c.trim().replace(/[`"[\]]/g, '')) : createCols.get(name.toLowerCase());
    const { tuples, end } = parseSqlTuples(text, re.lastIndex);
    re.lastIndex = end;
    let sheet = tables.get(name);
    if (!sheet) {
      const width = tuples[0]?.length ?? 0;
      sheet = { name, rows: [cols && cols.length === width ? cols : Array.from({ length: width }, (_, i) => `Column ${i + 1}`)] };
      tables.set(name, sheet);
    }
    sheet.rows.push(...tuples);
  }
  return [...tables.values()].sort((a, b) => b.rows.length - a.rows.length);
}

// ---------------- dispatcher ----------------

export async function readImportFile(name: string, bytes: Uint8Array): Promise<ReadResult> {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  const warnings: string[] = [];
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const isOle = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;

  if (isZip) {
    if (ext === 'ods') return { format: 'OpenDocument (.ods)', sheets: await readOds(bytes), warnings };
    try {
      return { format: 'Excel (.xlsx)', sheets: await readXlsx(bytes), warnings };
    } catch {
      return { format: 'OpenDocument (.ods)', sheets: await readOds(bytes), warnings };
    }
  }
  if (isOle) return { format: 'Excel 97-2003 (.xls)', sheets: readXls(bytes), warnings };

  const { text, encoding } = decodeText(bytes);
  const head = text.slice(0, 2000).trimStart();
  if (ext === 'json' || /^[[{]/.test(head)) {
    try {
      return { format: 'JSON', encoding, sheets: readJson(text), warnings };
    } catch (e) {
      if (ext === 'json') throw e;
    }
  }
  if (/^BEGIN:VCARD/i.test(head)) return { format: 'vCard contacts', encoding, sheets: readVcf(text), warnings };
  if (/^(<!doctype html|<html|<table|<meta|<head|<body)/i.test(head) || /<table[\s>]/i.test(head.slice(0, 500))) {
    if (ext === 'xls') warnings.push('الملف بامتداد .xls لكنه صفحة HTML؛ تمت قراءته كجدول.');
    return { format: 'HTML table', encoding, sheets: readHtmlTables(text), warnings };
  }
  if (/^<\?xml|^</.test(head) || ext === 'xml') {
    const xmlSheets = /urn:schemas-microsoft-com:office:spreadsheet/.test(head) ? readSpreadsheetMl(text) : readXml(text);
    return { format: 'XML', encoding, sheets: xmlSheets, warnings };
  }
  if (ext === 'sql' || /\bINSERT\s+INTO\b/i.test(text.slice(0, 200000))) {
    const sheets = readSql(text);
    if (sheets.length) return { format: 'SQL dump', encoding, sheets, warnings };
  }
  const delimiter = ext === 'tsv' ? '\t' : detectDelimiter(text);
  if (ext === 'xls') warnings.push('الملف بامتداد .xls لكنه نص مفصول؛ تمت قراءته كجدول نصي.');
  const label = delimiter === '\t' ? 'TSV' : `CSV (${delimiter === ',' ? 'comma' : delimiter === ';' ? 'semicolon' : delimiter})`;
  return { format: label, encoding, sheets: [{ name: name, rows: parseCsv(text, delimiter) }], warnings };
}

/** Excel 2003 "XML Spreadsheet" (SpreadsheetML). */
function readSpreadsheetMl(text: string): Sheet[] {
  const sheets: Sheet[] = [];
  for (const ws of text.matchAll(/<(?:ss:)?Worksheet\b([^>]*)>([\s\S]*?)<\/(?:ss:)?Worksheet>/g)) {
    const name = ws[1].match(/Name="([^"]*)"/)?.[1] ?? `Sheet${sheets.length + 1}`;
    const rows: string[][] = [];
    for (const r of ws[2].matchAll(/<(?:ss:)?Row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:ss:)?Row>)/g)) {
      const row: string[] = [];
      for (const c of (r[1] ?? '').matchAll(/<(?:ss:)?Cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:ss:)?Cell>)/g)) {
        const idx = c[1].match(/(?:ss:)?Index="(\d+)"/)?.[1];
        if (idx) while (row.length < Number(idx) - 1) row.push('');
        const data = (c[2] ?? '').match(/<(?:ss:)?Data\b[^>]*>([\s\S]*?)<\/(?:ss:)?Data>/)?.[1] ?? '';
        const val = decodeXml(data.replace(/<[^>]+>/g, ''));
        row.push(/^\d{4}-\d{2}-\d{2}T/.test(val) ? val.slice(0, 10) : val);
      }
      rows.push(row);
    }
    sheets.push({ name: decodeXml(name), rows });
  }
  return sheets;
}

/** Drops fully empty rows and trailing empty columns; pads rows to equal width. */
export function tidySheet(rows: string[][]): string[][] {
  const kept = rows.filter((r) => r && r.some((c) => String(c ?? '').trim()));
  let width = 0;
  for (const r of kept) for (let i = r.length - 1; i >= 0; i--) if (String(r[i] ?? '').trim()) { width = Math.max(width, i + 1); break; }
  return kept.map((r) => Array.from({ length: width }, (_, i) => String(r[i] ?? '').trim()));
}
