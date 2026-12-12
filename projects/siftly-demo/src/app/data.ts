import { type SiftFacet, type SiftToken, matchesNumber } from 'siftly-search';

/** Sample data for the demo only. */
export interface Order {
  id: string;
  customer: string;
  status: 'Open' | 'Packed' | 'Shipped' | 'Delivered' | 'On hold' | 'Cancelled';
  region: 'North' | 'South' | 'East' | 'West';
  priority: 'Low' | 'Normal' | 'High';
  owner: string;
  amount: number;
  created: string;
}

export const CUSTOMERS = [
  'Acme Industrial', 'Birchwood Foods', 'Cobalt Logistics', 'Dune Outdoor', 'Elm & Oak Interiors',
  'Fjord Seafood', 'Granite Health', 'Harbor Pharmacy', 'Ivory Textiles', 'Juniper Labs',
  'Kestrel Aviation', 'Lumen Studio', 'Marlow Hotels', 'Northwind Traders', 'Orchid Florists',
  'Pinecrest Schools', 'Quarry Tools', 'Redline Motors', 'Saffron Kitchens', 'Tidewater Marine'
];
export const OWNERS = ['Lina Haddad', 'Marco Silva', 'Ayumi Sato', 'Daniel Okafor', 'Sofia Novak'];
const STATUSES: Order['status'][] = ['Open', 'Packed', 'Shipped', 'Delivered', 'On hold', 'Cancelled'];
const REGIONS: Order['region'][] = ['North', 'South', 'East', 'West'];
const PRIORITIES: Order['priority'][] = ['Low', 'Normal', 'Normal', 'High'];

// Deterministic pseudo-random data so screenshots are repeatable.
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T>(a: readonly T[]) => a[Math.floor(rand() * a.length)];

export const ORDERS: Order[] = Array.from({ length: 64 }, (_, i) => {
  const day = 1 + Math.floor(rand() * 60);
  const date = new Date(Date.UTC(2026, 9, 1) + day * 86400000);
  return {
    id: `SO-${(10421 + i * 7).toString()}`,
    customer: pick(CUSTOMERS),
    status: pick(STATUSES),
    region: pick(REGIONS),
    priority: pick(PRIORITIES),
    owner: pick(OWNERS),
    amount: Math.round(80 + rand() * rand() * 9800),
    created: date.toISOString().slice(0, 10)
  };
});

/** Simulates a server lookup: filters customers after a short delay. */
export function searchCustomers(term: string): Promise<string[]> {
  const t = term.toLowerCase();
  return new Promise((resolve) =>
    setTimeout(() => resolve(CUSTOMERS.filter((c) => c.toLowerCase().includes(t)).slice(0, 8)), 350)
  );
}

const count = (key: keyof Order, value: string) => String(ORDERS.filter((o) => o[key] === value).length);

export const ORDER_FACETS: SiftFacet[] = [
  {
    key: 'status',
    label: 'Status',
    type: 'select',
    group: 'Order',
    color: '#0e7c86',
    description: 'Where the order is in fulfilment',
    values: STATUSES.map((s) => ({ value: s, hint: count('status', s) }))
  },
  {
    key: 'priority',
    label: 'Priority',
    type: 'select',
    group: 'Order',
    color: '#b54708',
    values: ['Low', 'Normal', 'High'].map((p) => ({ value: p, hint: count('priority', p) }))
  },
  {
    key: 'region',
    label: 'Region',
    type: 'select',
    group: 'Order',
    color: '#5b5bd6',
    values: REGIONS
  },
  {
    key: 'customer',
    label: 'Customer',
    group: 'People',
    color: '#c2410c',
    description: 'Looked up on the server as you type',
    values: (term) => searchCustomers(term)
  },
  {
    key: 'owner',
    label: 'Sales owner',
    group: 'People',
    color: '#7a5af8',
    values: OWNERS,
    max: 2
  },
  {
    key: 'amount',
    label: 'Amount',
    type: 'number',
    group: 'Money and dates',
    color: '#067647',
    unquoted: true,
    description: 'Try >1000 or 500..2000'
  },
  {
    key: 'created',
    label: 'Created on',
    type: 'date',
    group: 'Money and dates',
    color: '#475467',
    unquoted: true
  }
];

/** Same facet = any value matches (OR); different facets must all match (AND). */
export function filterOrders(orders: Order[], tokens: SiftToken[]): Order[] {
  const byFacet = new Map<string, string[]>();
  for (const t of tokens) byFacet.set(t.facet, [...(byFacet.get(t.facet) ?? []), t.value]);

  return orders.filter((o) =>
    [...byFacet].every(([facet, values]) =>
      values.some((v) => {
        const value = v.toLowerCase();
        switch (facet) {
          case 'text':
            return Object.values(o).some((field) => String(field).toLowerCase().includes(value));
          case 'amount':
            return matchesNumber(o.amount, v);
          case 'customer':
          case 'owner':
            return o[facet].toLowerCase().includes(value);
          default:
            return String(o[facet as keyof Order] ?? '').toLowerCase() === value;
        }
      })
    )
  );
}
