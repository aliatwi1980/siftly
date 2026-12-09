import type { SiftFacet, SiftToken } from './sift.types';

/**
 * Pure query-string <-> token conversion. No Angular, no DOM: safe to use on a
 * server, in a worker, or to build a URL from saved filters.
 *
 * Format (compatible with VisualSearch.js query strings):
 *   status: "Open" customer: Acme "late shipment"
 * - `key: value` pairs; keys and values may be wrapped in "double" or 'single' quotes.
 * - Text not attached to a key becomes a free-text chip under `remainderKey`.
 */
export interface SiftQueryOptions {
  /** Known facets. Keys and labels are matched case-insensitively. */
  facets?: ReadonlyArray<SiftFacet>;
  /** Facet key used for free text. Default `text`. */
  remainderKey?: string;
  /**
   * When true, `key: value` pairs whose key is not a known facet are kept as
   * free text instead of becoming chips. Default true when `facets` is given.
   */
  strict?: boolean;
  /** Merge adjacent free-text words into one chip. Default true. */
  mergeText?: boolean;
}

let idCounter = 0;
/** Generates a chip id. Override by passing your own ids to the component. */
export function siftId(): string {
  idCounter = (idCounter + 1) % Number.MAX_SAFE_INTEGER;
  return 'sift-' + Date.now().toString(36) + '-' + idCounter.toString(36);
}

/** Finds a facet by key or label, case-insensitively. */
export function findFacet(facets: ReadonlyArray<SiftFacet> | undefined, keyOrLabel: string): SiftFacet | undefined {
  if (!facets) return undefined;
  const needle = keyOrLabel.trim().toLowerCase();
  return (
    facets.find((f) => f.key.toLowerCase() === needle) ??
    facets.find((f) => (f.label ?? '').toLowerCase() === needle)
  );
}

function unquote(word: string): string {
  const first = word[0];
  if ((first === '"' || first === "'") && word.length >= 2 && word[word.length - 1] === first) {
    return word.slice(1, -1);
  }
  if (first === '"' || first === "'") return word.slice(1); // unterminated quote
  return word;
}

/** Wraps text in quotes; prefers double quotes, falls back to single when it contains `"`. */
export function quote(text: string): string {
  if (text.includes('"') && !text.includes("'")) return `'${text}'`;
  return `"${text.replace(/"/g, "'")}"`;
}

interface Scanned {
  raw: string;
  quoted: boolean;
  end: number;
}

/** Reads one word starting at `i`. Stops at whitespace, or at ':' when `stopAtColon`. */
function scanWord(q: string, i: number, stopAtColon: boolean): Scanned {
  const ch = q[i];
  if (ch === '"' || ch === "'") {
    const close = q.indexOf(ch, i + 1);
    const end = close === -1 ? q.length : close + 1;
    return { raw: q.slice(i, end), quoted: true, end };
  }
  let j = i;
  while (j < q.length && !/\s/.test(q[j]) && !(stopAtColon && q[j] === ':')) j++;
  return { raw: q.slice(i, j), quoted: false, end: j };
}

/** Parses a query string into chips. */
export function parseQuery(query: string, options: SiftQueryOptions = {}): SiftToken[] {
  const remainderKey = options.remainderKey ?? 'text';
  const strict = options.strict ?? !!options.facets;
  const mergeText = options.mergeText ?? true;
  const tokens: SiftToken[] = [];
  const q = query ?? '';
  let i = 0;

  const pushText = (text: string) => {
    if (!text) return;
    const last = tokens[tokens.length - 1];
    if (mergeText && last && last.facet === remainderKey) {
      last.value = `${last.value} ${text}`;
    } else {
      tokens.push({ id: siftId(), facet: remainderKey, value: text });
    }
  };

  while (i < q.length) {
    if (/\s/.test(q[i])) {
      i++;
      continue;
    }
    const word = scanWord(q, i, true);
    i = word.end;

    if (q[i] === ':') {
      // key: value
      i++;
      while (i < q.length && /[ \t]/.test(q[i])) i++;
      const value = i < q.length ? scanWord(q, i, false) : { raw: '', quoted: false, end: i };
      i = value.end;
      const key = unquote(word.raw);
      const val = unquote(value.raw);
      if (!key || !val) continue;
      const facet = findFacet(options.facets, key);
      if (facet) {
        tokens.push({ id: siftId(), facet: facet.key, value: val });
      } else if (key.toLowerCase() === remainderKey.toLowerCase()) {
        pushText(val);
      } else if (strict) {
        pushText(`${key}:${val}`);
      } else {
        tokens.push({ id: siftId(), facet: key, value: val });
      }
      continue;
    }

    // A quoted free-text phrase stays one chip; bare words merge.
    if (word.quoted) {
      tokens.push({ id: siftId(), facet: remainderKey, value: unquote(word.raw) });
    } else {
      pushText(word.raw);
    }
  }
  return tokens;
}

/** Turns chips back into a query string. Round-trips with `parseQuery`. */
export function serializeQuery(tokens: ReadonlyArray<SiftToken>, options: SiftQueryOptions = {}): string {
  const remainderKey = options.remainderKey ?? 'text';
  return tokens
    .filter((t) => t.value !== '' && t.value != null)
    .map((t) => {
      if (t.facet === remainderKey) {
        return /\s/.test(t.value) || t.value.includes(':') ? quote(t.value) : t.value;
      }
      const facet = findFacet(options.facets, t.facet);
      const key = /[\s:"']/.test(t.facet) ? quote(t.facet) : t.facet;
      const needsQuote = !facet?.unquoted || /[\s"']/.test(t.value);
      return `${key}: ${needsQuote ? quote(t.value) : t.value}`;
    })
    .join(' ');
}

/** Chips for one facet, in order. */
export function valuesOf(tokens: ReadonlyArray<SiftToken>, facetKey: string): string[] {
  return tokens.filter((t) => t.facet === facetKey).map((t) => t.value);
}

/**
 * Groups chips by facet: `{ status: ['Open', 'Hold'], text: ['late'] }`.
 * Handy for building REST query params or a backend filter object.
 */
export function groupTokens(tokens: ReadonlyArray<SiftToken>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const t of tokens) (out[t.facet] ??= []).push(t.value);
  return out;
}

/** Number syntax accepted by `number` facets: `42`, `>100`, `<=5`, `10..20`. */
export interface SiftNumberRange {
  op: '=' | '>' | '>=' | '<' | '<=' | 'between';
  value: number;
  to?: number;
}

export function parseNumberValue(text: string): SiftNumberRange | null {
  const t = text.trim();
  let m = /^(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)$/.exec(t);
  if (m) return { op: 'between', value: Number(m[1]), to: Number(m[2]) };
  m = /^(>=|<=|>|<|=)?\s*(-?\d+(?:\.\d+)?)$/.exec(t);
  if (m) return { op: (m[1] as SiftNumberRange['op']) ?? '=', value: Number(m[2]) };
  return null;
}

/** Tests a number against a `number` facet value; useful for client-side filtering. */
export function matchesNumber(n: number, text: string): boolean {
  const r = parseNumberValue(text);
  if (!r) return false;
  switch (r.op) {
    case '=': return n === r.value;
    case '>': return n > r.value;
    case '>=': return n >= r.value;
    case '<': return n < r.value;
    case '<=': return n <= r.value;
    case 'between': return n >= Math.min(r.value, r.to!) && n <= Math.max(r.value, r.to!);
  }
}

export function isIsoDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(text + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(text);
}
