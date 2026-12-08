// Reads the text layer of a PDF on the clinic computer (browser or server),
// without sending the file anywhere and without an outside library. It covers
// what lab and radiology systems usually produce: Flate-compressed content,
// object streams, and fonts with a ToUnicode map (needed for Arabic). Scanned
// pages have no text layer and return nothing (they need OCR, plan decision P4);
// encrypted PDFs are refused.

export interface PdfTextResult {
  text: string;
  pages: number;
  encrypted: boolean;
}

interface PdfObject {
  dict: string;
  stream?: Uint8Array;
}

interface CMap {
  bytes: 1 | 2;
  map: Map<number, string>;
}

const latin1 = (b: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return s;
};

async function inflate(data: Uint8Array): Promise<Uint8Array | null> {
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format);
      const out = new Blob([data as BlobPart]).stream().pipeThrough(ds);
      return new Uint8Array(await new Response(out).arrayBuffer());
    } catch {
      // try the next format
    }
  }
  return null;
}

function refs(s: string): number[] {
  return Array.from(s.matchAll(/(\d+)\s+\d+\s+R/g), (m) => Number(m[1]));
}

/** The value of /Key in a dictionary string: a reference, a nested dict, an array or a token. */
function dictValue(dict: string, key: string): string | undefined {
  const i = dict.search(new RegExp(`/${key}(?![A-Za-z0-9])`));
  if (i < 0) return undefined;
  let j = i + key.length + 1;
  while (/\s/.test(dict[j] ?? '')) j++;
  if (dict.startsWith('<<', j)) {
    let depth = 0;
    for (let k = j; k < dict.length - 1; k++) {
      if (dict.startsWith('<<', k)) { depth++; k++; }
      else if (dict.startsWith('>>', k)) { depth--; k++; if (depth === 0) return dict.slice(j + 2, k - 1); }
    }
    return dict.slice(j + 2);
  }
  if (dict[j] === '[') {
    const end = dict.indexOf(']', j);
    return dict.slice(j, end < 0 ? undefined : end + 1);
  }
  const m = dict.slice(j).match(/^(\d+\s+\d+\s+R|\/[^\s/<>[\]()]+|[^\s/<>[\]()]+)/);
  return m?.[1];
}

async function readObjects(bytes: Uint8Array, raw: string): Promise<Map<number, PdfObject>> {
  const objects = new Map<number, PdfObject>();
  const re = /(\d+)\s+\d+\s+obj\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const num = Number(m[1]);
    const start = m.index + m[0].length;
    const end = raw.indexOf('endobj', start);
    if (end < 0) break;
    const body = raw.slice(start, end);
    const si = body.search(/\bstream\r?\n/);
    if (si < 0) {
      objects.set(num, { dict: body });
      re.lastIndex = end;
      continue;
    }
    const dict = body.slice(0, si);
    let dataStart = start + si + 6;
    if (raw[dataStart] === '\r') dataStart++;
    if (raw[dataStart] === '\n') dataStart++;
    const lenTok = dictValue(dict, 'Length');
    let dataEnd = lenTok && /^\d+$/.test(lenTok) ? dataStart + Number(lenTok) : -1;
    if (dataEnd < 0 || dataEnd > raw.length || !/^\s*endstream/.test(raw.slice(dataEnd, dataEnd + 20))) {
      dataEnd = raw.indexOf('endstream', dataStart);
      while (dataEnd > dataStart && (raw[dataEnd - 1] === '\n' || raw[dataEnd - 1] === '\r')) dataEnd--;
    }
    let data = bytes.subarray(dataStart, Math.max(dataStart, dataEnd));
    const filter = dictValue(dict, 'Filter') ?? '';
    if (/FlateDecode/.test(filter)) {
      const inflated = await inflate(data);
      data = inflated ?? new Uint8Array();
    } else if (filter) {
      data = new Uint8Array(); // images and other encodings carry no text
    }
    objects.set(num, { dict, stream: data });
    re.lastIndex = Math.max(re.lastIndex, end);
  }
  // Objects packed inside object streams (PDF 1.5+).
  for (const obj of Array.from(objects.values())) {
    if (!/\/Type\s*\/ObjStm/.test(obj.dict) || !obj.stream) continue;
    const n = Number(dictValue(obj.dict, 'N'));
    const first = Number(dictValue(obj.dict, 'First'));
    if (!Number.isFinite(n) || !Number.isFinite(first)) continue;
    const s = latin1(obj.stream);
    const head = s.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < n; i++) {
      const num = head[2 * i];
      const off = head[2 * i + 1];
      const next = i + 1 < n ? head[2 * i + 3] : s.length - first;
      if (!objects.has(num)) objects.set(num, { dict: s.slice(first + off, first + next) });
    }
  }
  return objects;
}

function utf16be(hex: string): string {
  let out = '';
  for (let i = 0; i + 3 < hex.length; i += 4) out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
  return out;
}

export function parseCMap(src: string): CMap {
  const map = new Map<number, string>();
  const space = src.match(/begincodespacerange\s*<([0-9A-Fa-f]+)>/);
  const bytes: 1 | 2 = space && space[1].length >= 4 ? 2 : 1;
  for (const block of src.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const p of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]*)>/g)) map.set(parseInt(p[1], 16), utf16be(p[2]));
  }
  for (const block of src.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const p of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(\[[^\]]*\]|<[0-9A-Fa-f]*>)/g)) {
      const lo = parseInt(p[1], 16);
      const hi = Math.min(parseInt(p[2], 16), lo + 65535);
      if (p[3].startsWith('[')) {
        const items = Array.from(p[3].matchAll(/<([0-9A-Fa-f]*)>/g), (x) => utf16be(x[1]));
        items.forEach((t, k) => lo + k <= hi && map.set(lo + k, t));
      } else {
        const base = p[3].slice(1, -1);
        const head = base.slice(0, -4);
        const last = parseInt(base.slice(-4) || '0', 16);
        for (let c = lo; c <= hi; c++) map.set(c, utf16be(head) + String.fromCharCode(last + (c - lo)));
      }
    }
  }
  return { bytes, map };
}

/** Text from one content stream. `fonts` maps a resource name (F1) to its ToUnicode map. */
export function contentText(content: string, fonts: Map<string, CMap>): string {
  let out = '';
  const stack: Array<string | number | Array<string | number>> = [];
  let font: CMap | undefined;
  let curY = 0;
  let shownY: number | undefined;
  const newline = () => {
    if (out && !out.endsWith('\n')) out += '\n';
  };
  const space = () => {
    if (out && !/[\s]$/.test(out)) out += ' ';
  };
  const decode = (bin: string): string => {
    if (!font) return bin.replace(/[^\x20-\x7E -ÿ]/g, '');
    let s = '';
    for (let i = 0; i < bin.length; i += font.bytes) {
      const code = font.bytes === 2 ? (bin.charCodeAt(i) << 8) | bin.charCodeAt(i + 1) : bin.charCodeAt(i);
      s += font.map.get(code) ?? (font.bytes === 1 ? String.fromCharCode(code) : '');
    }
    return s;
  };
  // Text shown at a different height from the last text starts a new line.
  const show = (bin: string) => {
    if (shownY !== undefined && Math.abs(curY - shownY) > 0.5) newline();
    shownY = curY;
    out += decode(bin);
  };

  let i = 0;
  const n = content.length;
  while (i < n) {
    const c = content[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '%') { while (i < n && content[i] !== '\n' && content[i] !== '\r') i++; continue; }
    if (c === '(') {
      let depth = 1;
      let s = '';
      i++;
      while (i < n && depth > 0) {
        const ch = content[i];
        if (ch === '\\') {
          const nx = content[i + 1];
          const esc: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
          if (nx in esc) { s += esc[nx]; i += 2; }
          else if (/[0-7]/.test(nx)) { const oct = content.slice(i + 1).match(/^[0-7]{1,3}/)![0]; s += String.fromCharCode(parseInt(oct, 8)); i += 1 + oct.length; }
          else if (nx === '\r' || nx === '\n') { i += nx === '\r' && content[i + 2] === '\n' ? 3 : 2; }
          else { s += nx ?? ''; i += 2; }
          continue;
        }
        if (ch === '(') depth++;
        if (ch === ')') { depth--; if (depth === 0) { i++; break; } }
        s += ch;
        i++;
      }
      stack.push(s);
      continue;
    }
    if (c === '<' && content[i + 1] !== '<') {
      const end = content.indexOf('>', i);
      const hex = content.slice(i + 1, end < 0 ? n : end).replace(/\s+/g, '');
      const full = hex.length % 2 ? `${hex}0` : hex;
      let s = '';
      for (let k = 0; k < full.length; k += 2) s += String.fromCharCode(parseInt(full.slice(k, k + 2), 16));
      stack.push(s);
      i = end < 0 ? n : end + 1;
      continue;
    }
    if (c === '<' || c === '>') { i += 2; continue; } // dictionaries in operands (marked content)
    if (c === '[') { stack.push('['); i++; continue; }
    if (c === ']') {
      const arr: Array<string | number> = [];
      while (stack.length && stack[stack.length - 1] !== '[') arr.unshift(stack.pop() as string | number);
      stack.pop();
      stack.push(arr);
      i++;
      continue;
    }
    if (c === '/') {
      const m = content.slice(i).match(/^\/[^\s/<>[\]()%]*/)!;
      stack.push(m[0]);
      i += m[0].length;
      continue;
    }
    const tok = content.slice(i).match(/^[^\s/<>[\]()%]+/);
    if (!tok) { i++; continue; }
    const t = tok[0];
    i += t.length;
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) { stack.push(Number(t)); continue; }
    // operator
    const nums = stack.filter((x): x is number => typeof x === 'number');
    switch (t) {
      case 'Tf': {
        const name = stack.find((x) => typeof x === 'string' && x.startsWith('/')) as string | undefined;
        font = name ? fonts.get(name.slice(1)) : undefined;
        break;
      }
      case 'Tj': {
        const s = stack[stack.length - 1];
        if (typeof s === 'string') show(s);
        break;
      }
      case "'":
      case '"': {
        curY -= 1;
        const s = stack[stack.length - 1];
        if (typeof s === 'string') show(s);
        break;
      }
      case 'TJ': {
        const arr = stack[stack.length - 1];
        if (Array.isArray(arr)) for (const part of arr) {
          if (typeof part === 'string') show(part);
          else if (part < -200) space();
        }
        break;
      }
      case 'BT':
        curY = 0; // each text object starts from the page origin
        break;
      case 'Td':
      case 'TD': {
        const ty = nums[nums.length - 1] ?? 0;
        const tx = nums[nums.length - 2] ?? 0;
        curY += ty;
        if (Math.abs(ty) <= 0.5 && Math.abs(tx) > 0.5) space();
        break;
      }
      case 'Tm':
        curY = nums[nums.length - 1] ?? curY;
        space();
        break;
      case 'T*':
        curY -= 1; // next line; the leading itself does not matter here
        break;
      case 'ET':
        space();
        break;
      case 'BI': {
        const ei = content.indexOf('EI', i);
        i = ei < 0 ? n : ei + 2;
        break;
      }
      default:
        break;
    }
    stack.length = 0;
  }
  return out;
}

function fontMapFor(resources: string, objects: Map<number, PdfObject>, cmaps: Map<number, CMap>): Map<string, CMap> {
  const out = new Map<string, CMap>();
  let fontDict = dictValue(resources, 'Font');
  if (fontDict && /^\d+\s+\d+\s+R$/.test(fontDict)) fontDict = objects.get(refs(fontDict)[0])?.dict;
  if (!fontDict) return out;
  for (const m of fontDict.matchAll(/\/([^\s/<>[\]()]+)\s+(\d+)\s+\d+\s+R/g)) {
    const cmap = cmaps.get(Number(m[2]));
    if (cmap) out.set(m[1], cmap);
  }
  return out;
}

export async function extractPdfText(bytes: Uint8Array): Promise<PdfTextResult> {
  const raw = latin1(bytes);
  if (!raw.startsWith('%PDF')) throw new Error('Not a PDF file.');
  if (/\/Encrypt\s+\d+\s+\d+\s+R|\/Encrypt\s*<</.test(raw)) return { text: '', pages: 0, encrypted: true };
  const objects = await readObjects(bytes, raw);

  // Fonts with a ToUnicode map.
  const cmaps = new Map<number, CMap>();
  for (const [num, obj] of objects) {
    const tu = dictValue(obj.dict, 'ToUnicode');
    if (!tu || !/R$/.test(tu)) continue;
    const src = objects.get(refs(tu)[0])?.stream;
    if (src) cmaps.set(num, parseCMap(latin1(src)));
  }

  const pages = Array.from(objects.values()).filter((o) => /\/Type\s*\/Page(?![s\w])/.test(o.dict));
  const resourcesOf = (o: PdfObject): string => {
    let r = dictValue(o.dict, 'Resources');
    let guard = 0;
    let cur: PdfObject | undefined = o;
    while (!r && cur && guard++ < 10) {
      const parent = dictValue(cur.dict, 'Parent');
      cur = parent ? objects.get(refs(parent)[0]) : undefined;
      r = cur ? dictValue(cur.dict, 'Resources') : undefined;
    }
    if (r && /^\d+\s+\d+\s+R$/.test(r)) r = objects.get(refs(r)[0])?.dict;
    return r ?? '';
  };

  const texts: string[] = [];
  for (const page of pages) {
    const fonts = fontMapFor(resourcesOf(page), objects, cmaps);
    const contents = dictValue(page.dict, 'Contents') ?? '';
    let streamRefs = refs(contents);
    // /Contents may point to an array object
    if (streamRefs.length === 1 && !objects.get(streamRefs[0])?.stream) streamRefs = refs(objects.get(streamRefs[0])?.dict ?? '');
    const content = streamRefs.map((r) => objects.get(r)?.stream).filter((s): s is Uint8Array => Boolean(s)).map(latin1).join('\n');
    texts.push(contentText(content, fonts));
  }
  const text = texts
    .join('\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  return { text, pages: pages.length, encrypted: false };
}
