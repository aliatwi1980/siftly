import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { SiftSearch } from './sift-search';
import type { SiftFacet, SiftSearchEvent, SiftToken } from './sift.types';

@Component({
  imports: [SiftSearch],
  template: `<sift-search
    [facets]="facets"
    [(tokens)]="tokens"
    [beforeRemove]="guard"
    (search)="searches.push($event)"
  />`
})
class Host {
  facets: SiftFacet[] = [
    { key: 'status', label: 'Status', type: 'select', values: ['Open', 'Closed'] },
    { key: 'amount', type: 'number' }
  ];
  tokens = signal<SiftToken[]>([]);
  searches: SiftSearchEvent[] = [];
  allowRemove = true;
  guard = () => this.allowRemove;
}

describe('SiftSearch', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let input: HTMLInputElement;
  let search: SiftSearch;

  const type = async (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const key = async (k: string, el: HTMLElement = input) => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    await fixture.whenStable();
    input = fixture.nativeElement.querySelector('.sift-input');
    search = fixture.debugElement.children[0].componentInstance;
    input.focus();
    await fixture.whenStable();
  });

  it('turns "field:" into a draft and Enter commits a value', async () => {
    await type('status:');
    expect(fixture.nativeElement.querySelector('.sift-draft')?.textContent).toContain('Status');
    await type('Op');
    await key('Enter');
    await fixture.whenStable();
    expect(host.tokens().map((t) => [t.facet, t.value])).toEqual([['status', 'Open']]);
    expect(host.searches.at(-1)?.query).toBe('status: "Open"');
  });

  it('rejects invalid numbers', async () => {
    await type('amount:');
    await type('abc');
    await key('Enter');
    await fixture.whenStable();
    expect(host.tokens()).toEqual([]);
    expect(fixture.nativeElement.querySelector('.sift-error')?.textContent).toContain('number');
  });

  it('adds free text on Enter and searches', async () => {
    await type('late order');
    // Dropdown shows the free-text row; pick it.
    await key('ArrowDown');
    await key('Enter');
    await fixture.whenStable();
    expect(host.tokens()[0]).toMatchObject({ facet: 'text', value: 'late order' });
  });

  it('Backspace selects the last chip, then removes it', async () => {
    search.setQuery('status: Open amount: 5');
    await fixture.whenStable();
    await key('Backspace');
    const chip = fixture.nativeElement.querySelector('.sift-chip.is-selected') as HTMLElement;
    expect(chip.textContent).toContain('5');
    await key('Backspace', chip);
    await fixture.whenStable();
    expect(host.tokens().map((t) => t.value)).toEqual(['Open']);
  });

  it('respects beforeRemove', async () => {
    search.setQuery('status: Open');
    await fixture.whenStable();
    host.allowRemove = false;
    expect(await search.removeToken(0)).toBe(false);
    expect(host.tokens().length).toBe(1);
  });

  it('keeps the chip in [(tokens)] while it is being edited, and replaces it in place', async () => {
    search.setQuery('status: Open amount: 5');
    await fixture.whenStable();
    const ids = host.tokens().map((t) => t.id);
    search.editToken(0);
    await fixture.whenStable();
    expect(host.tokens().map((t) => t.value)).toEqual(['Open', '5']); // still there mid-edit
    await type('Closed');
    await key('Enter');
    await fixture.whenStable();
    expect(host.tokens().map((t) => [t.id, t.value])).toEqual([[ids[0], 'Closed'], [ids[1], '5']]);
  });

  it('refuses an edit that duplicates another chip, keeping both chips', async () => {
    search.setQuery('status: Open status: Closed');
    await fixture.whenStable();
    search.editToken(0);
    await fixture.whenStable();
    await type('Closed');
    await key('Enter');
    await fixture.whenStable();
    expect(host.tokens().map((t) => t.value)).toEqual(['Open', 'Closed']);
    expect(fixture.nativeElement.querySelector('.sift-error')?.textContent).toContain('already');
  });

  it('addToken() during an edit adds a new chip and leaves the edit alone', async () => {
    search.setQuery('status: Open');
    await fixture.whenStable();
    search.editToken(0);
    await fixture.whenStable();
    expect(await search.addToken('amount', '7')).toBe(true);
    expect(host.tokens().map((t) => t.value)).toEqual(['Open', '7']);
  });

  it('addToken() and clear() from code do not move focus', async () => {
    input.blur();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    await search.addToken('status', 'Open');
    await search.clear();
    await fixture.whenStable();
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('exposes the query and grouped filters', async () => {
    search.setQuery('status: Open status: Closed hello');
    await fixture.whenStable();
    expect(search.getFilters()).toEqual({ status: ['Open', 'Closed'], text: ['hello'] });
    expect(search.getQuery()).toBe('status: "Open" status: "Closed" hello');
  });
});
