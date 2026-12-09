import { describe, expect, it } from 'vitest';
import { groupTokens, isIsoDate, matchesNumber, parseNumberValue, parseQuery, serializeQuery } from './sift-query';
import type { SiftFacet } from './sift.types';

const facets: SiftFacet[] = [
  { key: 'status', label: 'Status' },
  { key: 'customer', label: 'Customer name' },
  { key: 'amount', type: 'number', unquoted: true }
];

const strip = (ts: { facet: string; value: string }[]) => ts.map(({ facet, value }) => ({ facet, value }));

describe('parseQuery', () => {
  it('parses key: value pairs and free text', () => {
    expect(strip(parseQuery('status: Open late order', { facets }))).toEqual([
      { facet: 'status', value: 'Open' },
      { facet: 'text', value: 'late order' }
    ]);
  });

  it('handles double and single quotes in keys and values', () => {
    expect(strip(parseQuery(`"Customer name": "Acme Inc" status: 'On hold'`, { facets }))).toEqual([
      { facet: 'customer', value: 'Acme Inc' },
      { facet: 'status', value: 'On hold' }
    ]);
  });

  it('matches facet keys and labels case-insensitively', () => {
    expect(strip(parseQuery('STATUS: x', { facets }))[0].facet).toBe('status');
  });

  it('keeps unknown keys as free text in strict mode, as chips otherwise', () => {
    expect(strip(parseQuery('color: red', { facets }))).toEqual([{ facet: 'text', value: 'color:red' }]);
    expect(strip(parseQuery('color: red'))).toEqual([{ facet: 'color', value: 'red' }]);
  });

  it('ignores pairs with an empty value', () => {
    expect(parseQuery('status:   ', { facets })).toEqual([]);
  });

  it('keeps values containing colons', () => {
    expect(strip(parseQuery('status: "10:30"', { facets }))).toEqual([{ facet: 'status', value: '10:30' }]);
  });

  it('keeps a quoted free-text phrase as one chip', () => {
    expect(strip(parseQuery('"late shipment"', { facets }))).toEqual([{ facet: 'text', value: 'late shipment' }]);
  });

  it('uses a custom remainder key', () => {
    expect(parseQuery('hello', { remainderKey: 'q' })[0].facet).toBe('q');
  });

  it('survives an unterminated quote', () => {
    expect(strip(parseQuery('status: "Open', { facets }))).toEqual([{ facet: 'status', value: 'Open' }]);
  });
});

describe('serializeQuery', () => {
  it('quotes values, leaves unquoted facets and free text bare', () => {
    const q = serializeQuery(
      [
        { id: '1', facet: 'status', value: 'Open' },
        { id: '2', facet: 'amount', value: '>100' },
        { id: '3', facet: 'text', value: 'late' }
      ],
      { facets }
    );
    expect(q).toBe('status: "Open" amount: >100 late');
  });

  it('falls back to single quotes when a value contains double quotes', () => {
    expect(serializeQuery([{ id: '1', facet: 'status', value: 'say "hi"' }], { facets })).toBe(`status: 'say "hi"'`);
  });

  it('round-trips', () => {
    const q = `status: "On hold" customer: "Acme Inc" amount: 10..20 "late shipment"`;
    expect(serializeQuery(parseQuery(q, { facets }), { facets })).toBe(q);
  });
});

describe('helpers', () => {
  it('groups tokens by facet', () => {
    expect(
      groupTokens([
        { id: '1', facet: 'status', value: 'Open' },
        { id: '2', facet: 'status', value: 'Hold' }
      ])
    ).toEqual({ status: ['Open', 'Hold'] });
  });

  it('parses number syntax', () => {
    expect(parseNumberValue('>= 5')).toEqual({ op: '>=', value: 5 });
    expect(parseNumberValue('10..20')).toEqual({ op: 'between', value: 10, to: 20 });
    expect(parseNumberValue('abc')).toBeNull();
    expect(matchesNumber(15, '10..20')).toBe(true);
    expect(matchesNumber(5, '>5')).toBe(false);
  });

  it('validates ISO dates', () => {
    expect(isIsoDate('2026-02-28')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('28/02/2026')).toBe(false);
  });
});
