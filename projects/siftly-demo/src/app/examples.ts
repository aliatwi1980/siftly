import { Component, type Type, computed, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { delay, of, tap } from 'rxjs';
import { SIFTLY, type SiftFacet, type SiftToken, parseQuery } from 'siftly-search';

/** Page-wide theme, shared by the demo shell and every example. */
export const demoTheme = signal<'light' | 'dark'>('light');

// ------------------------------------------------------------------ basics

@Component({
  selector: 'ex-basic',
  imports: [SIFTLY],
  template: `
    <sift-search [facets]="facets" [theme]="theme()" placeholder="Search books…" (search)="last.set($event.query)" />
    <p class="readout"><span>(search) query</span><code>{{ last() || 'nothing yet: add a chip or press Enter' }}</code></p>
  `
})
export class BasicExample {
  theme = demoTheme;
  last = signal('');
  facets: SiftFacet[] = [
    { key: 'title', label: 'Title' },
    { key: 'author', label: 'Author', values: ['Ursula K. Le Guin', 'Octavia E. Butler', 'Ted Chiang', 'N. K. Jemisin'] },
    { key: 'year', label: 'Year', type: 'number', unquoted: true },
    { key: 'genre', label: 'Genre', type: 'select', values: ['Fantasy', 'Science fiction', 'Essay', 'Poetry'] }
  ];
}

const BASIC_CODE = `import { SIFTLY, SiftFacet, SiftSearchEvent } from 'siftly-search';

@Component({
  imports: [SIFTLY],
  template: \`<sift-search [facets]="facets" (search)="load($event)" />\`
})
export class BooksPage {
  facets: SiftFacet[] = [
    { key: 'title' },
    { key: 'author', values: ['Ursula K. Le Guin', 'Ted Chiang'] },
    { key: 'year', type: 'number', unquoted: true },
    { key: 'genre', type: 'select', values: ['Fantasy', 'Essay'] }
  ];

  load(e: SiftSearchEvent) {
    // e.query  -> 'author: "Ted Chiang" year: >2000'
    // e.tokens -> [{ id, facet: 'author', value: 'Ted Chiang' }, …]
    this.api.search(e.query).subscribe(…);
  }
}`;

// ------------------------------------------------------------------- async

const CITIES = ['Amsterdam', 'Athens', 'Austin', 'Barcelona', 'Beirut', 'Berlin', 'Boston', 'Cairo', 'Dubai', 'Lisbon', 'London', 'Lyon', 'Madrid', 'Montreal', 'Paris', 'Porto'];

@Component({
  selector: 'ex-async',
  imports: [SIFTLY],
  template: `
    <sift-search [facets]="facets" [theme]="theme()" [debounce]="250" placeholder="Try city: and type a few letters" />
    <p class="readout"><span>Server calls</span><code>{{ calls() }} (debounced, stale replies dropped)</code></p>
  `
})
export class AsyncExample {
  theme = demoTheme;
  calls = signal(0);
  facets: SiftFacet[] = [
    {
      key: 'city',
      label: 'City (Promise)',
      description: 'fetch() style lookup, 400 ms',
      values: (term) => {
        this.calls.update((n) => n + 1);
        return new Promise((r) => setTimeout(() => r(CITIES.filter((c) => c.toLowerCase().startsWith(term.toLowerCase()))), 400));
      }
    },
    {
      key: 'tag',
      label: 'Tag (Observable)',
      description: 'HttpClient style lookup, 300 ms',
      values: (term) =>
        of(['urgent', 'vip', 'wholesale', 'returning', 'export'].filter((t) => t.includes(term.toLowerCase()))).pipe(
          tap(() => this.calls.update((n) => n + 1)),
          delay(300)
        )
    }
  ];
}

const ASYNC_CODE = `facets: SiftFacet[] = [
  {
    key: 'city',
    // Return a Promise…
    values: (term) => fetch('/api/cities?q=' + term).then(r => r.json())
  },
  {
    key: 'tag',
    // …or an Observable (HttpClient). Strings or { value, label, hint }.
    values: (term) => this.http.get<string[]>('/api/tags', { params: { q: term } })
  }
];

<sift-search [facets]="facets" [debounce]="250" />`;

// --------------------------------------------------------------- templates

const PEOPLE = ['Lina Haddad', 'Marco Silva', 'Ayumi Sato', 'Daniel Okafor'];

@Component({
  selector: 'ex-templates',
  imports: [SIFTLY],
  template: `
    <sift-search [facets]="facets" [theme]="theme()" [(tokens)]="tokens">
      <ng-template siftToken let-token let-label="label" let-remove="remove" let-ro="readOnly">
        <span class="pill" [class.pill--person]="token.facet === 'assignee'">
          @if (token.facet === 'assignee') {
            <span class="avatar">{{ initials(token.value) }}</span>
          } @else if (token.facet === 'state') {
            <span class="dot" [attr.data-state]="token.value"></span>
          } @else {
            <span class="pill__k">{{ label }}</span>
          }
          <span class="pill__v">{{ token.value }}</span>
          @if (!ro) {
            <button type="button" class="pill__x" aria-label="Remove" (click)="$event.stopPropagation(); remove()">×</button>
          }
        </span>
      </ng-template>

      <ng-template siftOption let-kind="kind" let-label="label" let-option="option">
        @if (kind === 'value' && isPerson(option?.value)) {
          <span class="avatar">{{ initials(option!.value) }}</span>
        }
        <span class="opt">{{ label }}</span>
      </ng-template>

      <ng-template siftSuffix>
        <button type="button" class="save" (click)="saved.set(tokens().length)">Save view</button>
      </ng-template>
    </sift-search>
    <p class="readout"><span>Saved views</span><code>{{ saved() === null ? 'none yet' : 'saved a view with ' + saved() + ' filter(s)' }}</code></p>
  `
})
export class TemplatesExample {
  theme = demoTheme;
  saved = signal<number | null>(null);
  facets: SiftFacet[] = [
    { key: 'assignee', label: 'Assignee', values: PEOPLE },
    { key: 'state', label: 'State', type: 'select', values: ['Todo', 'Doing', 'Blocked', 'Done'] },
    { key: 'label', label: 'Label', values: ['bug', 'feature', 'docs'] }
  ];
  tokens = signal<SiftToken[]>(parseQuery('assignee: "Ayumi Sato" state: Blocked', { facets: this.facets }));
  initials = (name: string) => name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  isPerson = (value: string | undefined) => PEOPLE.includes(value ?? '');
}

const TEMPLATES_CODE = `<sift-search [facets]="facets" [(tokens)]="tokens">
  <!-- Your own chip -->
  <ng-template siftToken let-token let-label="label" let-remove="remove">
    <span class="pill">
      @if (token.facet === 'assignee') { <app-avatar [name]="token.value" /> }
      {{ label }}: <b>{{ token.value }}</b>
      <button (click)="$event.stopPropagation(); remove()">×</button>
    </span>
  </ng-template>

  <!-- Your own dropdown row: kind is 'facet' | 'value' | 'text' -->
  <ng-template siftOption let-kind="kind" let-label="label" let-option="option" let-active="active">…</ng-template>

  <!-- Extra buttons inside the box -->
  <ng-template siftSuffix><button (click)="saveView()">Save view</button></ng-template>
  <!-- Also: siftPrefix (replace the icon) and siftEmpty (no results message) -->
</sift-search>`;

// ------------------------------------------------------------------- forms

@Component({
  selector: 'ex-forms',
  imports: [SIFTLY, ReactiveFormsModule],
  template: `
    <sift-search [facets]="facets" [theme]="theme()" valueFormat="query" [formControl]="control" [autosearch]="false" />
    <div class="row">
      <button type="button" class="btn" (click)="toggle()">{{ disabled() ? 'Enable' : 'Disable' }} control</button>
      <button type="button" class="btn" (click)="control.setValue('team: Platform severity: High')">setValue(…)</button>
      <button type="button" class="btn" (click)="control.reset('')">reset()</button>
    </div>
    <p class="readout"><span>control.value</span><code>{{ value() || '(empty string)' }}</code></p>
    <p class="readout"><span>touched / dirty</span><code>{{ touched() }} / {{ dirty() }}</code></p>
  `
})
export class FormsExample {
  theme = demoTheme;
  facets: SiftFacet[] = [
    { key: 'team', values: ['Platform', 'Mobile', 'Data'] },
    { key: 'severity', type: 'select', values: ['Low', 'Medium', 'High'] }
  ];
  control = new FormControl('team: Mobile', { nonNullable: true });
  value = signal(this.control.value);
  touched = signal(false);
  dirty = signal(false);
  disabled = signal(false);
  constructor() {
    this.control.events.subscribe(() => {
      this.value.set(this.control.value);
      this.touched.set(this.control.touched);
      this.dirty.set(this.control.dirty);
    });
  }
  toggle() {
    this.disabled() ? this.control.enable() : this.control.disable();
    this.disabled.set(this.control.disabled);
  }
}

const FORMS_CODE = `// Bind the query string (or use valueFormat="tokens" for the chip array)
control = new FormControl('team: Mobile', { nonNullable: true });

<sift-search
  [facets]="facets"
  valueFormat="query"
  [formControl]="control" />

// Works with ngModel too:
<sift-search [facets]="facets" [(ngModel)]="filters" />`;

// ------------------------------------------------------------------ guards

@Component({
  selector: 'ex-guards',
  imports: [SIFTLY],
  template: `
    <sift-search
      [facets]="facets"
      [theme]="theme()"
      [(tokens)]="tokens"
      [maxTokens]="4"
      [beforeAdd]="beforeAdd"
      [beforeRemove]="beforeRemove"
      (invalid)="note.set('Rejected: ' + $event.message)"
    />
    @if (pending(); as p) {
      <div class="confirm" role="alertdialog" aria-label="Confirm removal">
        <span>Remove <b>{{ p.token.facet }}: {{ p.token.value }}</b>?</span>
        <button type="button" class="btn btn--danger" (click)="answer(true)">Remove</button>
        <button type="button" class="btn" (click)="answer(false)">Keep</button>
      </div>
    }
    <p class="readout"><span>Guard says</span><code>{{ note() }}</code></p>
  `
})
export class GuardsExample {
  theme = demoTheme;
  facets: SiftFacet[] = [
    { key: 'workspace', label: 'Workspace', values: ['Main'] },
    { key: 'project', label: 'Project', values: ['Atlas', 'Beacon', 'Comet', 'Drift'] },
    {
      key: 'code',
      label: 'Code',
      description: 'Must look like AB-123',
      validate: (v) => (/^[A-Z]{2}-\d{3}$/.test(v) ? null : 'Use two capitals, a dash and three digits, e.g. AB-123.')
    }
  ];
  tokens = signal<SiftToken[]>(parseQuery('workspace: Main project: Atlas project: Comet', { facets: this.facets }));
  note = signal('The workspace chip is locked. Other removals ask first. Max 4 chips.');
  pending = signal<{ token: SiftToken; resolve: (ok: boolean) => void } | null>(null);

  beforeAdd = (t: SiftToken) => {
    if (t.value.toLowerCase().includes('test')) {
      this.note.set('beforeAdd refused a value containing "test".');
      return false;
    }
    this.note.set(`beforeAdd allowed ${t.facet}: ${t.value}`);
    return true;
  };

  beforeRemove = (t: SiftToken): boolean | Promise<boolean> => {
    if (t.facet === 'workspace') {
      this.note.set('beforeRemove: the workspace filter cannot be removed.');
      return false;
    }
    return new Promise<boolean>((resolve) => this.pending.set({ token: t, resolve }));
  };

  answer(ok: boolean) {
    const p = this.pending();
    this.pending.set(null);
    this.note.set(ok ? 'Removed after confirmation.' : 'Kept: the guard resolved false.');
    p?.resolve(ok);
  }
}

const GUARDS_CODE = `<sift-search
  [facets]="facets"
  [maxTokens]="4"
  [beforeAdd]="beforeAdd"
  [beforeRemove]="beforeRemove"
  (invalid)="toast($event.message)" />

// Sync or async; return false to cancel.
beforeRemove = (t: SiftToken) =>
  t.facet === 'workspace' ? false : this.dialog.confirm(\`Remove \${t.value}?\`);

// Per-facet validation
{ key: 'code', validate: v => /^[A-Z]{2}-\\d{3}$/.test(v) ? null : 'Use AB-123' }`;

// ----------------------------------------------------------------- theming

interface Preset {
  name: string;
  size: 'sm' | 'md' | 'lg';
  theme?: 'light' | 'dark';
  vars: Record<string, string>;
}

@Component({
  selector: 'ex-theming',
  imports: [SIFTLY],
  template: `
    <div class="row" role="radiogroup" aria-label="Theme preset">
      @for (p of presets; track p.name) {
        <button type="button" class="btn" role="radio" [attr.aria-checked]="p === preset()" [class.btn--on]="p === preset()" (click)="preset.set(p)">{{ p.name }}</button>
      }
    </div>
    <sift-search [facets]="facets" [tokens]="tokens" [size]="preset().size" [theme]="preset().theme ?? theme()" [style]="preset().vars" />
    <p class="readout"><span>CSS</span><code>{{ css() }}</code></p>
  `
})
export class ThemingExample {
  theme = demoTheme;
  facets: SiftFacet[] = [
    { key: 'type', values: ['Invoice', 'Receipt', 'Contract'] },
    { key: 'vendor', values: ['Northwind', 'Contoso'] }
  ];
  tokens = parseQuery('type: Invoice vendor: Northwind overdue', { facets: this.facets });
  presets: Preset[] = [
    { name: 'Default', size: 'md', vars: {} },
    { name: 'Violet, pill', size: 'md', vars: { '--sift-accent': '#6d28d9', '--sift-radius': '999px', '--sift-chip-radius': '999px' } },
    { name: 'Square, compact', size: 'sm', vars: { '--sift-radius': '2px', '--sift-chip-radius': '2px', '--sift-accent': '#1d4ed8' } },
    { name: 'Large', size: 'lg', vars: { '--sift-accent': '#b45309' } },
    { name: 'Dark', size: 'md', theme: 'dark', vars: {} }
  ];
  preset = signal(this.presets[1]);
  css = computed(() => {
    const p = this.preset();
    const vars = Object.entries(p.vars).map(([k, v]) => `${k}: ${v};`).join(' ');
    return `sift-search { ${vars || '/* defaults */'} }  size="${p.size}"${p.theme ? ` theme="${p.theme}"` : ''}`;
  });
}

const THEMING_CODE = `/* Any ancestor works: a page, a dialog, :root */
sift-search {
  --sift-accent: #6d28d9;
  --sift-radius: 999px;
  --sift-chip-radius: 999px;
  --sift-font: 'Inter', sans-serif;
}

<sift-search size="sm | md | lg" theme="light | dark | auto" />

/* All tokens: --sift-bg --sift-fg --sift-muted --sift-border --sift-accent
   --sift-chip-bg --sift-panel-bg --sift-active-bg --sift-danger --sift-height
   --sift-font-size --sift-radius --sift-chip-radius --sift-z … */`;

// --------------------------------------------------------------------- API

@Component({
  selector: 'ex-api',
  imports: [SIFTLY, JsonPipe],
  template: `
    <sift-search #s="siftSearch" [facets]="facets" [theme]="theme()" [readOnly]="readOnly()" [autosearch]="false" />
    <div class="row">
      <button type="button" class="btn" (click)="s.setQuery('env: production level: error timeout')">setQuery()</button>
      <button type="button" class="btn" (click)="s.addToken('level', 'warn')">addToken()</button>
      <button type="button" class="btn" (click)="s.startFacet('env')">startFacet('env')</button>
      <button type="button" class="btn" (click)="s.selectAll()">selectAll()</button>
      <button type="button" class="btn" (click)="s.clear()">clear()</button>
      <button type="button" class="btn" (click)="readOnly.set(!readOnly())">readOnly: {{ readOnly() }}</button>
    </div>
    <p class="readout"><span>getFilters()</span><code>{{ s.getFilters() | json }}</code></p>
  `
})
export class ApiExample {
  theme = demoTheme;
  readOnly = signal(false);
  facets: SiftFacet[] = [
    { key: 'env', values: ['production', 'staging', 'dev'] },
    { key: 'level', type: 'select', values: ['debug', 'info', 'warn', 'error'] }
  ];
}

const API_CODE = `<sift-search #s="siftSearch" [facets]="facets" />

s.setQuery('env: production level: error timeout');  // parse + replace
s.addToken('level', 'warn');      // runs validation and beforeAdd
s.removeToken(0);                 // by index or id
s.startFacet('env');              // opens a chip, cursor on its value
s.selectAll(); s.clear(); s.focus();
s.getQuery();                     // 'env: "production" level: "error" timeout'
s.getFilters();                   // { env: ['production'], level: ['error'], text: ['timeout'] }
s.runSearch();                    // emits (search) with trigger 'api'

// Without the component (server, worker, URL sync):
import { parseQuery, serializeQuery, groupTokens } from 'siftly-search';`;

export interface DemoExample {
  id: string;
  title: string;
  blurb: string;
  component: Type<unknown>;
  code: string;
}

export const EXAMPLES: DemoExample[] = [
  { id: 'basic', title: 'Basic setup', blurb: 'Facets in, a search event out. Type a field name followed by a colon, or pick from the list.', component: BasicExample, code: BASIC_CODE },
  { id: 'async', title: 'Server suggestions', blurb: 'Value sources can return a Promise or an Observable. Calls are debounced and stale answers are ignored.', component: AsyncExample, code: ASYNC_CODE },
  { id: 'templates', title: 'Custom chips and rows', blurb: 'Replace the chip, the dropdown row, the icon or the empty message with your own templates, and add buttons inside the box.', component: TemplatesExample, code: TEMPLATES_CODE },
  { id: 'forms', title: 'Angular forms', blurb: 'A full ControlValueAccessor: formControl and ngModel, disabled state, touched on blur. Bind chips or the query string.', component: FormsExample, code: FORMS_CODE },
  { id: 'guards', title: 'Guards and validation', blurb: 'Lock chips, confirm removals with an async guard, cap the number of filters and validate values per field.', component: GuardsExample, code: GUARDS_CODE },
  { id: 'theming', title: 'Theming', blurb: 'Every colour, radius and size is a CSS custom property. Light, dark and auto modes are built in.', component: ThemingExample, code: THEMING_CODE },
  { id: 'api', title: 'Programmatic API', blurb: 'Drive the box from code: restore saved searches, add chips from a chart click, read filters for your REST call.', component: ApiExample, code: API_CODE }
];
