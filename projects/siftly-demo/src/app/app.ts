import { Component, afterNextRender, computed, effect, signal, viewChild } from '@angular/core';
import { DecimalPipe, NgComponentOutlet } from '@angular/common';
import { SIFTLY, SiftSearch, type SiftToken, parseQuery, serializeQuery } from 'siftly-search';
import { ORDERS, ORDER_FACETS, filterOrders } from './data';
import { EXAMPLES, demoTheme } from './examples';

interface LogEntry {
  n: number;
  time: string;
  name: string;
  detail: string;
}

@Component({
  selector: 'app-root',
  imports: [SIFTLY, NgComponentOutlet, DecimalPipe],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly theme = demoTheme;
  protected readonly facets = ORDER_FACETS;
  protected readonly total = ORDERS.length;
  protected readonly tokens = signal<SiftToken[]>(parseQuery('status: Shipped amount: >1000', { facets: ORDER_FACETS }));
  protected readonly results = computed(() => filterOrders(ORDERS, this.tokens()));
  protected readonly query = computed(() => serializeQuery(this.tokens(), { facets: ORDER_FACETS }));
  protected readonly log = signal<LogEntry[]>([]);
  protected readonly examples = EXAMPLES;
  protected readonly current = signal(EXAMPLES[0]);
  protected readonly copied = signal(false);
  private seq = 0;

  private readonly hero = viewChild.required(SiftSearch);

  constructor() {
    // Demo-only URL switches, used to capture marketing screenshots:
    //   ?theme=dark   ?shot=facets | customer | edit
    const params = new URLSearchParams(location.search);
    if (params.get('theme') === 'dark') this.theme.set('dark');
    effect(() => {
      document.documentElement.dataset['theme'] = this.theme();
    });
    afterNextRender(() => {
      const shot = params.get('shot');
      const s = this.hero();
      if (shot === 'facets') s.focus();
      if (shot === 'customer') {
        s.startFacet('customer');
        const input = document.querySelector<HTMLInputElement>('.bench .sift-input');
        if (input) {
          input.value = 'a';
          input.dispatchEvent(new Event('input'));
        }
      }
    });
  }

  protected record(name: string, detail: unknown = ''): void {
    const text = typeof detail === 'string' ? detail : JSON.stringify(detail);
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    this.log.update((l) => [{ n: ++this.seq, time, name, detail: text }, ...l].slice(0, 40));
  }

  protected toggleTheme(): void {
    this.theme.set(this.theme() === 'light' ? 'dark' : 'light');
  }

  protected copyInstall(): void {
    void navigator.clipboard?.writeText('npm install siftly-search').then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1600);
    });
  }

  protected statusClass(status: string): string {
    return 'st st--' + status.toLowerCase().replace(/\s+/g, '-');
  }
}
