// Turns the text of a lab report into candidate results. Nothing here is a
// result: each candidate is shown beside the original report, the doctor
// corrects it if needed, and only a value the doctor confirms is saved.

export interface LabCandidate {
  /** Stable key for the review list. */
  key: string;
  test: string;
  value: string;
  unit: string;
  refLow: string;
  refHigh: string;
  /** The report line the candidate came from, shown for checking. */
  line: string;
  /** The report flagged it (H, L, high, low, * or an arrow). */
  flagged: boolean;
}

const NUM = String.raw`[<>]?\s*\d+(?:[.,]\d+)?`;
const UNIT = String.raw`(?:10\^?\d+\s*\/\s*[a-zA-Zµμ]+|[a-zA-Zµμ%][a-zA-Zµμ%\/0-9.^*]*(?:\s*\/\s*[a-zA-Z0-9.]+)?)`;
const SKIP = /^(page|date|tel|phone|fax|mrn|id|age|sex|gender|dob|name|patient|doctor|dr\.?|ref\.? ?by|collected|received|reported|printed|sample|specimen|address)\b/i;

const clean = (s: string) => s.replace(/,/g, '.').replace(/\s+/g, '');

/** Reference range in a line: "3.5 - 5.0", "(3.5-5.0)", "< 200" or "> 60". */
function range(rest: string): { low: string; high: string; at: number } | null {
  const m = rest.match(new RegExp(String.raw`\(?\s*(\d+(?:[.,]\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:[.,]\d+)?)\s*\)?`));
  if (m && m.index !== undefined) return { low: clean(m[1]), high: clean(m[2]), at: m.index };
  const lt = rest.match(/(?:<|less than|up to)\s*(\d+(?:[.,]\d+)?)/i);
  if (lt && lt.index !== undefined) return { low: '', high: clean(lt[1]), at: lt.index };
  const gt = rest.match(/(?:>|more than|greater than)\s*(\d+(?:[.,]\d+)?)/i);
  if (gt && gt.index !== undefined) return { low: clean(gt[1]), high: '', at: gt.index };
  return null;
}

export function parseLabLine(raw: string, index = 0): LabCandidate | null {
  const line = raw.replace(/\s+/g, ' ').trim();
  if (line.length < 3 || line.length > 160 || SKIP.test(line)) return null;
  // A test name (letters first), then the first number on the line.
  const m = line.match(new RegExp(String.raw`^([A-Za-z؀-ۿ][A-Za-z؀-ۿ0-9 .,()\-/%'+]*?)\s*[:=]?\s+(${NUM})(?![\d/])\s*(.*)$`));
  if (!m) return null;
  const test = m[1].replace(/[\s:.-]+$/, '').trim();
  if (test.length < 2 || /^\d/.test(test) || /\d{4}/.test(test)) return null;
  const value = clean(m[2]).replace(/^[<>]/, '');
  let rest = m[3];
  let flagged = false;
  const flag = rest.match(/^(HH|LL|High|Low|H|L|\*|↑|↓)(?=\s|$)\s*/i);
  if (flag) {
    flagged = true;
    rest = rest.slice(flag[0].length);
  }
  const u = rest.match(new RegExp(String.raw`^(${UNIT})`));
  let unit = '';
  if (u && !/^(to|H|L)$/i.test(u[1])) {
    unit = u[1].replace(/\s+/g, '');
    rest = rest.slice(u[0].length);
  }
  const r = range(rest);
  if (!unit && r) {
    // Unit written after the range, e.g. "3.5 - 5.0 mmol/L"
    const after = rest.slice(r.at).replace(/^\(?\s*\d+(?:[.,]\d+)?\s*(?:-|–|—|to)?\s*\d*(?:[.,]\d+)?\s*\)?\s*/, '');
    const u2 = after.match(new RegExp(String.raw`^(${UNIT})`));
    if (u2) unit = u2[1].replace(/\s+/g, '');
  }
  if (rest.split(/\s+/).some((t) => /^(HH|LL|High|Low|H|L|\*|↑|↓)$/i.test(t))) flagged = true;
  return { key: `l${index}`, test: test.slice(0, 80), value, unit: unit.slice(0, 20), refLow: r?.low ?? '', refHigh: r?.high ?? '', line, flagged };
}

/** Candidate results from a whole report's text, in reading order. */
export function parseLabText(text: string): LabCandidate[] {
  const out: LabCandidate[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const c = parseLabLine(line, i);
    if (c) out.push(c);
  });
  return out.slice(0, 80);
}

/** SHA-256 of the file, so a saved value can point back to the report it came from. */
export async function fileFingerprint(bytes: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}
