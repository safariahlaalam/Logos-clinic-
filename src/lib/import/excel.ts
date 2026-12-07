// Spreadsheet readers without external libraries:
//  - .xlsx / .xlsm (Office Open XML in a ZIP; inflated with DecompressionStream)
//  - .ods (OpenDocument)
//  - .xls (BIFF8 inside an OLE compound file, Excel 97-2003)
// Works in browsers and in Node 18+ (no DOM needed).

import { excelSerialToIso } from '@/lib/import/normalize';

export interface Sheet {
  name: string;
  rows: string[][];
}

// ---------------- ZIP ----------------

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function readZip(buf: Uint8Array): Promise<Map<string, () => Promise<Uint8Array>>> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('ZIP: end of central directory not found');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = new Map<string, () => Promise<Uint8Array>>();
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    files.set(name.replace(/^\/+/, ''), async () => {
      const ln = dv.getUint16(local + 26, true);
      const le = dv.getUint16(local + 28, true);
      const start = local + 30 + ln + le;
      const raw = buf.subarray(start, start + csize);
      if (method === 0) return raw;
      if (method === 8) return inflateRaw(raw);
      throw new Error(`ZIP: unsupported compression method ${method}`);
    });
  }
  return files;
}

// ---------------- XML helpers (regex based, fast on large sheets) ----------------

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}
const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? decodeXml(m[1]) : undefined;
};
const textOf = (xml: string) => {
  let out = '';
  const re = /<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) out += m[1];
  return decodeXml(out);
};

const colIndex = (ref: string) => {
  const letters = ref.replace(/\d+/g, '');
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

const BUILTIN_DATE_FMTS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
export function isDateFormatCode(code: string): boolean {
  const c = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
  return /[dmy]/i.test(c) && !/^[#0.,%\s]+$/.test(c);
}

function serialToText(n: number, date1904: boolean): string {
  const iso = excelSerialToIso(date1904 ? n + 1462 : n);
  return iso ?? String(n);
}

function numberText(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return String(Math.round(n * 1e9) / 1e9);
}

// ---------------- XLSX ----------------

export async function readXlsx(buf: Uint8Array): Promise<Sheet[]> {
  const zip = await readZip(buf);
  const text = async (name: string) => {
    const f = zip.get(name);
    return f ? new TextDecoder().decode(await f()) : '';
  };
  const workbook = await text('xl/workbook.xml');
  if (!workbook) throw new Error('Not an Excel workbook (xl/workbook.xml missing)');
  const date1904 = /date1904="(1|true)"/.test(workbook);
  const rels = await text('xl/_rels/workbook.xml.rels');
  const relTarget = new Map<string, string>();
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], 'Id');
    const target = attr(m[0], 'Target');
    if (id && target) relTarget.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`.replace(/xl\/\.\.\//, ''));
  }
  const shared: string[] = [];
  const sst = await text('xl/sharedStrings.xml');
  for (const m of sst.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(textOf(m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')));

  const styles = await text('xl/styles.xml');
  const customFmt = new Map<number, string>();
  for (const m of styles.matchAll(/<numFmt\b[^>]*>/g)) {
    const id = Number(attr(m[0], 'numFmtId'));
    const code = attr(m[0], 'formatCode') ?? '';
    customFmt.set(id, code);
  }
  const xfIsDate: boolean[] = [];
  const cellXfs = styles.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/);
  if (cellXfs) {
    for (const m of cellXfs[1].matchAll(/<xf\b[^>]*>/g)) {
      const id = Number(attr(m[0], 'numFmtId') ?? 0);
      xfIsDate.push(BUILTIN_DATE_FMTS.has(id) || (customFmt.has(id) && isDateFormatCode(customFmt.get(id)!)));
    }
  }

  const sheets: Sheet[] = [];
  for (const m of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(m[0], 'name') ?? `Sheet${sheets.length + 1}`;
    const rid = attr(m[0], 'r:id');
    const path = (rid && relTarget.get(rid)) || `xl/worksheets/sheet${sheets.length + 1}.xml`;
    const xml = await text(path);
    if (!xml) continue;
    const rows: string[][] = [];
    for (const rm of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const rIdx = Number(attr(rm[1], 'r') ?? rows.length + 1) - 1;
      const row: string[] = [];
      let next = 0;
      for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const a = cm[1];
        const ref = attr(a, 'r');
        const ci = ref ? colIndex(ref) : next;
        next = ci + 1;
        const t = attr(a, 't');
        const s = Number(attr(a, 's') ?? -1);
        const inner = cm[2] ?? '';
        const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        let val = '';
        if (t === 's') val = shared[Number(v)] ?? '';
        else if (t === 'inlineStr') val = textOf(inner);
        else if (t === 'str' || t === 'e') val = v !== undefined ? decodeXml(v) : '';
        else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else if (v !== undefined) {
          const n = Number(v);
          val = Number.isFinite(n) ? (s >= 0 && xfIsDate[s] ? serialToText(n, date1904) : numberText(n)) : decodeXml(v);
        }
        row[ci] = val;
      }
      for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = '';
      while (rows.length < rIdx) rows.push([]);
      rows[rIdx] = row;
    }
    sheets.push({ name, rows });
  }
  return sheets;
}

// ---------------- ODS ----------------

export async function readOds(buf: Uint8Array): Promise<Sheet[]> {
  const zip = await readZip(buf);
  const f = zip.get('content.xml');
  if (!f) throw new Error('Not an OpenDocument spreadsheet');
  const xml = new TextDecoder().decode(await f());
  const sheets: Sheet[] = [];
  for (const tm of xml.matchAll(/<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g)) {
    const rows: string[][] = [];
    for (const rm of tm[2].matchAll(/<table:table-row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-row>)/g)) {
      const row: string[] = [];
      for (const cm of (rm[2] ?? '').matchAll(/<table:(?:covered-)?table-cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g)) {
        const rep = Math.min(Number(attr(cm[1], 'table:number-columns-repeated') ?? 1), 200);
        const dateVal = attr(cm[1], 'office:date-value');
        const val = dateVal ? dateVal.slice(0, 10) : decodeXml((cm[2] ?? '').replace(/<text:s\b[^>]*\/>/g, ' ').replace(/<\/text:p>\s*<text:p[^>]*>/g, '\n').replace(/<[^>]+>/g, ''));
        for (let k = 0; k < rep; k++) row.push(val);
      }
      while (row.length && !row[row.length - 1]) row.pop();
      const rrep = Math.min(Number(attr(rm[1], 'table:number-rows-repeated') ?? 1), row.length ? 1000 : 1);
      for (let k = 0; k < rrep; k++) rows.push(row);
    }
    sheets.push({ name: attr(tm[1], 'table:name') ?? `Sheet${sheets.length + 1}`, rows });
  }
  return sheets;
}

// ---------------- XLS (BIFF8 in OLE2) ----------------

function readCfbStream(buf: Uint8Array, wanted: string[]): Uint8Array {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== 0xe011cfd0 || dv.getUint32(4, true) !== 0xe11ab1a1) throw new Error('Not an OLE2 (Excel 97-2003) file');
  const secSize = 1 << dv.getUint16(30, true);
  const miniSecSize = 1 << dv.getUint16(32, true);
  const firstDir = dv.getInt32(48, true);
  const miniCutoff = dv.getUint32(56, true);
  const firstMiniFat = dv.getInt32(60, true);
  const firstDifat = dv.getInt32(68, true);
  const numDifat = dv.getUint32(72, true);
  const secOff = (s: number) => (s + 1) * secSize;

  const fatSectors: number[] = [];
  for (let i = 0; i < 109; i++) {
    const s = dv.getInt32(76 + i * 4, true);
    if (s >= 0) fatSectors.push(s);
  }
  let difat = firstDifat;
  for (let k = 0; k < numDifat && difat >= 0; k++) {
    const base = secOff(difat);
    for (let i = 0; i < secSize / 4 - 1; i++) {
      const s = dv.getInt32(base + i * 4, true);
      if (s >= 0) fatSectors.push(s);
    }
    difat = dv.getInt32(base + secSize - 4, true);
  }
  const fat: number[] = [];
  for (const s of fatSectors) for (let i = 0; i < secSize / 4; i++) fat.push(dv.getInt32(secOff(s) + i * 4, true));

  const chain = (start: number, table: number[]) => {
    const out: number[] = [];
    const seen = new Set<number>();
    for (let s = start; s >= 0 && !seen.has(s) && out.length < table.length + 1; s = table[s]) {
      seen.add(s);
      out.push(s);
    }
    return out;
  };
  const readChain = (start: number) => {
    const secs = chain(start, fat);
    const out = new Uint8Array(secs.length * secSize);
    secs.forEach((s, i) => out.set(buf.subarray(secOff(s), secOff(s) + secSize), i * secSize));
    return out;
  };

  const dir = readChain(firstDir);
  const ddv = new DataView(dir.buffer);
  interface Entry { name: string; type: number; start: number; size: number }
  const entries: Entry[] = [];
  for (let off = 0; off + 128 <= dir.length; off += 128) {
    const nameLen = ddv.getUint16(off + 64, true);
    let name = '';
    for (let i = 0; i < Math.max(0, nameLen / 2 - 1); i++) name += String.fromCharCode(ddv.getUint16(off + i * 2, true));
    entries.push({ name, type: dir[off + 66], start: ddv.getInt32(off + 116, true), size: ddv.getUint32(off + 120, true) });
  }
  const entry = entries.find((e) => e.type === 2 && wanted.includes(e.name));
  if (!entry) throw new Error('Workbook stream not found in the .xls file');

  if (entry.size >= miniCutoff) return readChain(entry.start).subarray(0, entry.size);
  const root = entries.find((e) => e.type === 5)!;
  const ministream = readChain(root.start);
  const miniFat: number[] = [];
  if (firstMiniFat >= 0) {
    const mf = readChain(firstMiniFat);
    const mdv = new DataView(mf.buffer);
    for (let i = 0; i < mf.length / 4; i++) miniFat.push(mdv.getInt32(i * 4, true));
  }
  const secs = chain(entry.start, miniFat);
  const out = new Uint8Array(secs.length * miniSecSize);
  secs.forEach((s, i) => out.set(ministream.subarray(s * miniSecSize, (s + 1) * miniSecSize), i * miniSecSize));
  return out.subarray(0, entry.size);
}

export function readXls(buf: Uint8Array): Sheet[] {
  const wb = readCfbStream(buf, ['Workbook', 'Book']);
  const dv = new DataView(wb.buffer, wb.byteOffset, wb.byteLength);
  let date1904 = false;
  const formats = new Map<number, string>();
  const xfFmt: number[] = [];
  const sst: string[] = [];
  const boundsheets: Array<{ name: string; offset: number }> = [];

  // Records with their CONTINUE pieces joined; `breaks` = where each piece starts (for SST strings).
  interface Rec { type: number; data: Uint8Array; breaks: number[]; pos: number }
  const records: Rec[] = [];
  for (let p = 0; p + 4 <= wb.length; ) {
    const type = dv.getUint16(p, true);
    const len = dv.getUint16(p + 2, true);
    const data = wb.subarray(p + 4, p + 4 + len);
    if (type === 0x003c && records.length) {
      const last = records[records.length - 1];
      const joined = new Uint8Array(last.data.length + data.length);
      joined.set(last.data);
      joined.set(data, last.data.length);
      last.breaks.push(last.data.length);
      last.data = joined;
    } else records.push({ type, data, breaks: [], pos: p });
    p += 4 + len;
  }

  // BIFF8 "compressed" strings are Latin-1 (UTF-16 with the high byte dropped), whatever CODEPAGE says.
  const singleByte = (bytes: Uint8Array) => {
    let out = '';
    for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
    return out;
  };
  const u16 = (d: Uint8Array, o: number) => d[o] | (d[o + 1] << 8);
  const u32 = (d: Uint8Array, o: number) => (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16)) + d[o + 3] * 0x1000000;
  const f64 = (d: Uint8Array, o: number) => new DataView(d.buffer, d.byteOffset + o, 8).getFloat64(0, true);

  /** XLUnicodeString reader that honours CONTINUE boundaries (each continuation restarts with a flags byte). */
  const readUnicode = (d: Uint8Array, o: number, breaks: number[], cchBytes: 1 | 2): [string, number] => {
    const cch = cchBytes === 2 ? u16(d, o) : d[o];
    o += cchBytes;
    let flags = d[o++];
    let runs = 0;
    let ext = 0;
    if (flags & 0x08) { runs = u16(d, o); o += 2; }
    if (flags & 0x04) { ext = u32(d, o); o += 4; }
    let s = '';
    let remaining = cch;
    while (remaining > 0) {
      const nextBreak = breaks.find((b) => b > o) ?? d.length;
      const wide = (flags & 0x01) === 1;
      const avail = Math.floor((nextBreak - o) / (wide ? 2 : 1));
      const take = Math.min(remaining, avail);
      if (wide) {
        let chunk = '';
        for (let i = 0; i < take; i++) chunk += String.fromCharCode(u16(d, o + i * 2));
        s += chunk;
        o += take * 2;
      } else {
        s += singleByte(d.subarray(o, o + take));
        o += take;
      }
      remaining -= take;
      if (remaining > 0) {
        if (o >= d.length) break;
        flags = d[o++]; // continuation flags byte
      }
    }
    o += runs * 4 + ext;
    return [s, o];
  };

  let firstSheetIdx = records.length;
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const d = r.data;
    switch (r.type) {
      case 0x0022: date1904 = u16(d, 0) === 1; break;
      case 0x041e: { const [s] = readUnicode(d, 2, r.breaks, 2); formats.set(u16(d, 0), s); break; }
      case 0x00e0: xfFmt.push(u16(d, 2)); break;
      case 0x0085: {
        const offset = u32(d, 0);
        const [name] = readUnicode(d, 6, r.breaks, 1);
        if (d[5] === 0) boundsheets.push({ name, offset }); // worksheets only
        break;
      }
      case 0x00fc: {
        const unique = u32(d, 4);
        let o = 8;
        for (let k = 0; k < unique && o < d.length; k++) {
          const [s, no] = readUnicode(d, o, r.breaks, 2);
          sst.push(s);
          o = no;
        }
        break;
      }
    }
    if (r.type === 0x0809 && i > 0 && firstSheetIdx === records.length) firstSheetIdx = i;
  }

  const isDateXf = (xf: number) => {
    const f = xfFmt[xf];
    return f !== undefined && (BUILTIN_DATE_FMTS.has(f) || (formats.has(f) && isDateFormatCode(formats.get(f)!)));
  };
  const numCell = (n: number, xf: number) => (isDateXf(xf) ? serialToText(n, date1904) : numberText(n));
  const rk = (v: number) => {
    let n: number;
    if (v & 2) n = v >> 2;
    else {
      const b = new DataView(new ArrayBuffer(8));
      b.setUint32(4, v & 0xfffffffc, true);
      n = b.getFloat64(0, true);
    }
    return v & 1 ? n / 100 : n;
  };

  const sheets: Sheet[] = [];
  const byPos = new Map(records.map((r, i) => [r.pos, i]));
  for (const bs of boundsheets) {
    const start = byPos.get(bs.offset);
    if (start === undefined) continue;
    const rows: string[][] = [];
    const set = (r: number, c: number, v: string) => {
      if (r > 200000 || c > 500) return;
      (rows[r] ??= [])[c] = v;
    };
    let pendingString: [number, number] | null = null;
    for (let i = start + 1; i < records.length && records[i].type !== 0x000a; i++) {
      const { type, data: d, breaks } = records[i];
      if (type === 0x00fd) set(u16(d, 0), u16(d, 2), sst[u32(d, 6)] ?? '');
      else if (type === 0x0203) set(u16(d, 0), u16(d, 2), numCell(f64(d, 6), u16(d, 4)));
      else if (type === 0x027e) set(u16(d, 0), u16(d, 2), numCell(rk(u32(d, 6) | 0), u16(d, 4)));
      else if (type === 0x00bd) {
        const row = u16(d, 0);
        const first = u16(d, 2);
        const n = (d.length - 6) / 6;
        for (let k = 0; k < n; k++) set(row, first + k, numCell(rk(u32(d, 4 + k * 6 + 2) | 0), u16(d, 4 + k * 6)));
      } else if (type === 0x0204) set(u16(d, 0), u16(d, 2), readUnicode(d, 6, breaks, 2)[0]);
      else if (type === 0x0205) set(u16(d, 0), u16(d, 2), d[7] === 0 ? (d[6] ? 'TRUE' : 'FALSE') : '');
      else if (type === 0x0006) {
        const r = u16(d, 0), c = u16(d, 2);
        if (u16(d, 12) === 0xffff) {
          if (d[6] === 0) pendingString = [r, c];
          else if (d[6] === 1) set(r, c, d[8] ? 'TRUE' : 'FALSE');
        } else set(r, c, numCell(f64(d, 6), u16(d, 4)));
      } else if (type === 0x0207 && pendingString) {
        set(pendingString[0], pendingString[1], readUnicode(d, 0, breaks, 2)[0]);
        pendingString = null;
      }
    }
    for (let r = 0; r < rows.length; r++) {
      rows[r] ??= [];
      for (let c = 0; c < rows[r].length; c++) if (rows[r][c] === undefined) rows[r][c] = '';
    }
    sheets.push({ name: bs.name, rows });
  }
  if (!sheets.length && firstSheetIdx < records.length) throw new Error('No worksheet found in the .xls file');
  return sheets;
}
