import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  booleanAttribute,
  computed,
  contentChild,
  effect,
  forwardRef,
  inject,
  input,
  model,
  numberAttribute,
  output,
  signal,
  untracked
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
  findFacet,
  groupTokens,
  isIsoDate,
  parseNumberValue,
  parseQuery,
  serializeQuery,
  siftId
} from './sift-query';
import {
  SiftEmptyTemplate,
  SiftOptionTemplate,
  SiftPrefixTemplate,
  SiftSuffixTemplate,
  SiftTokenTemplate,
  type SiftOptionContext,
  type SiftTokenContext
} from './sift-templates';
import {
  SIFT_DEFAULT_LABELS,
  type SiftFacet,
  type SiftGuard,
  type SiftLabels,
  type SiftMatcher,
  type SiftOption,
  type SiftSearchEvent,
  type SiftSubscribable,
  type SiftToken,
  type SiftTokenEvent,
  type SiftTokenUpdateEvent,
  type SiftValueFormat,
  siftWordStartMatcher
} from './sift.types';

/** A row in the dropdown. */
export type SiftRow =
  | { kind: 'facet'; facet: SiftFacet; label: string; group?: string }
  | { kind: 'value'; option: SiftOption; label: string; group?: undefined }
  | { kind: 'text'; value: string; label: string; group?: undefined };

export interface SiftInvalidEvent {
  facet: string;
  value: string;
  message: string;
}

let instanceCounter = 0;

function toOption(v: string | SiftOption): SiftOption {
  return typeof v === 'string' ? { value: v } : v;
}

function isSubscribable<T>(v: unknown): v is SiftSubscribable<T> {
  return !!v && typeof (v as SiftSubscribable<T>).subscribe === 'function';
}

function isPromise<T>(v: unknown): v is Promise<T> {
  return !!v && typeof (v as Promise<T>).then === 'function';
}

/**
 * `<sift-search>` — a faceted search box. Users build a query out of chips
 * ("status: Open", "customer: Acme", free text) with full keyboard support.
 *
 * Bind `[facets]`, listen to `(search)`, done. Everything else is optional.
 */
@Component({
  selector: 'sift-search',
  exportAs: 'siftSearch',
  imports: [NgTemplateOutlet],
  templateUrl: './sift-search.html',
  styleUrl: './sift-search.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SiftSearch), multi: true }],
  host: {
    class: 'sift',
    '[class.sift--open]': 'panelVisible()',
    '[class.sift--focused]': 'focused()',
    '[class.sift--readonly]': 'readOnly()',
    '[class.sift--disabled]': 'disabled()',
    '[attr.data-size]': 'size()',
    '[attr.data-theme]': 'theme()',
    '(focusin)': 'onFocusIn($event)',
    '(focusout)': 'onFocusOut($event)'
  }
})
export class SiftSearch implements ControlValueAccessor {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly uid = `sift-${++instanceCounter}`;
  readonly listId = `${this.uid}-list`;

  // ---------------------------------------------------------------- inputs

  /** Fields the user can filter on. */
  readonly facets = input<ReadonlyArray<SiftFacet>>([]);
  /** The chips. Two-way bindable: `[(tokens)]="filters"`. */
  readonly tokens = model<SiftToken[]>([]);
  /** Sets the chips from a query string, e.g. restored from the URL. */
  readonly query = input<string | undefined>(undefined);
  readonly placeholder = input<string | undefined>(undefined);
  /** Override any user-facing text (translation, rewording). */
  readonly labels = input<Partial<SiftLabels>>({});
  readonly readOnly = input(false, { transform: booleanAttribute });
  readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });
  /** Emit `(search)` after every add, edit and remove. Default true. */
  readonly autosearch = input(true, { transform: booleanAttribute });
  /** Open the field list as soon as the box gets focus. Default true. */
  readonly showFacetsOnFocus = input(true, { transform: booleanAttribute });
  /** Let users search text that isn't tied to a field. Default true. */
  readonly allowFreeText = input(true, { transform: booleanAttribute });
  /** Accept `key: value` for keys not in `facets`. Default false. */
  readonly allowUnknownFacets = input(false, { transform: booleanAttribute });
  /** Allow the same facet + value twice. Default false. */
  readonly allowDuplicates = input(false, { transform: booleanAttribute });
  /** Facet key used for free-text chips. */
  readonly remainderKey = input('text');
  /** Maximum number of chips in total. */
  readonly maxTokens = input<number | undefined>(undefined);
  /** Milliseconds to wait before calling an async value source. */
  readonly debounce = input(200, { transform: numberAttribute });
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  /** `auto` follows the OS colour scheme; default `light` so the box matches your app, not the OS. */
  readonly theme = input<'light' | 'dark' | 'auto'>('light');
  /** What `ngModel` / `formControl` holds: the chip array or the query string. */
  readonly valueFormat = input<SiftValueFormat>('tokens');
  /** How typed text matches facet names and static values. */
  readonly matcher = input<SiftMatcher>(siftWordStartMatcher);
  /** Called before a chip is added; return false to cancel. */
  readonly beforeAdd = input<SiftGuard<SiftToken> | undefined>(undefined);
  /** Called before a chip is removed; return false to cancel. */
  readonly beforeRemove = input<SiftGuard<SiftToken> | undefined>(undefined);
  /** Called before everything is cleared; return false to cancel. */
  readonly beforeClear = input<SiftGuard<SiftToken[]> | undefined>(undefined);
  /** Show keyboard hints at the bottom of the dropdown. */
  readonly showHints = input(true, { transform: booleanAttribute });
  readonly ariaLabel = input('Search filters');

  // --------------------------------------------------------------- outputs

  /** Run your search. Fires on Enter, and after changes when `autosearch` is on. */
  readonly search = output<SiftSearchEvent>();
  readonly tokenAdd = output<SiftTokenEvent>();
  readonly tokenRemove = output<SiftTokenEvent>();
  readonly tokenUpdate = output<SiftTokenUpdateEvent>();
  /** All chips were cleared; carries the removed chips. */
  readonly cleared = output<SiftToken[]>();
  /** The user picked a field and is about to type its value. */
  readonly facetSelect = output<SiftFacet>();
  /** Raw text in the input changed. */
  readonly textChange = output<string>();
  /** The serialized query changed. */
  readonly queryChange = output<string>();
  /** A value was rejected by type checking or `facet.validate`. */
  readonly invalid = output<SiftInvalidEvent>();
  readonly focused$ = output<void>({ alias: 'focused' });
  readonly blurred = output<void>();
  readonly panelOpen = output<boolean>();

  // ------------------------------------------------------ custom templates

  protected readonly tokenTpl = contentChild(SiftTokenTemplate);
  protected readonly optionTpl = contentChild(SiftOptionTemplate);
  protected readonly emptyTpl = contentChild(SiftEmptyTemplate);
  protected readonly prefixTpl = contentChild(SiftPrefixTemplate);
  protected readonly suffixTpl = contentChild(SiftSuffixTemplate);

  // ----------------------------------------------------------------- state

  protected readonly text = signal('');
  protected readonly draftFacet = signal<SiftFacet | null>(null);
  /** The chip being edited. It stays in `tokens()` (hidden) until the edit is committed. */
  protected readonly editing = signal<SiftToken | null>(null);
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly focused = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly asyncOptions = signal<SiftOption[] | null>(null);
  protected readonly loading = signal(false);
  protected readonly announcement = signal('');
  private readonly cvaDisabled = signal(false);

  readonly disabled = computed(() => this.disabledInput() || this.cvaDisabled());
  protected readonly locked = computed(() => this.disabled() || this.readOnly());
  protected readonly L = computed<SiftLabels>(() => ({ ...SIFT_DEFAULT_LABELS, ...this.labels() }));

  /** Chips other than the one being edited. */
  private readonly others = computed(() => {
    const id = this.editing()?.id;
    return id ? this.tokens().filter((t) => t.id !== id) : this.tokens();
  });

  /** Where the text input sits among the chips (just before the chip being edited). */
  protected readonly inputIndex = computed(() => {
    const id = this.editing()?.id;
    const i = id ? this.tokens().findIndex((t) => t.id === id) : -1;
    return i >= 0 ? i : this.tokens().length;
  });

  protected readonly currentPlaceholder = computed(() => {
    const f = this.draftFacet();
    if (f) return f.placeholder ?? (f.type === 'date' ? 'YYYY-MM-DD' : f.type === 'number' ? 'e.g. 100, >100, 10..20' : '');
    return this.tokens().length ? '' : this.placeholder() ?? this.L().placeholder;
  });

  protected readonly rows = computed<SiftRow[]>(() => {
    const term = this.text().trim();
    const facet = this.draftFacet();
    const match = this.matcher();
    const tokens = this.others();

    if (!facet) {
      if (!term && !this.showFacetsOnFocus()) return [];
      const facets = this.facets().filter((f) => {
        const used = tokens.filter((t) => t.facet === f.key).length;
        if (f.max != null && used >= f.max) return false;
        return match(term, f.label ?? f.key) || match(term, f.key);
      });
      // Keep the dropdown grouped: stable sort by first appearance of each group.
      const order = new Map<string, number>();
      facets.forEach((f) => order.has(f.group ?? '') || order.set(f.group ?? '', order.size));
      const rows: SiftRow[] = facets
        .map((f, i) => ({ f, i }))
        .sort((a, b) => order.get(a.f.group ?? '')! - order.get(b.f.group ?? '')! || a.i - b.i)
        .map(({ f }) => ({ kind: 'facet', facet: f, label: f.label ?? f.key, group: f.group }));
      if (term && this.allowFreeText()) rows.push({ kind: 'text', value: term, label: term });
      return rows;
    }

    const source = facet.values;
    let options: SiftOption[];
    if (typeof source === 'function') {
      options = this.asyncOptions() ?? [];
    } else {
      options = (source ?? []).map(toOption).filter((o) => match(term, o.label ?? o.value) || match(term, o.value));
    }
    if (!this.allowDuplicates()) {
      const used = new Set(tokens.filter((t) => t.facet === facet.key).map((t) => t.value.toLowerCase()));
      options = options.filter((o) => !used.has(o.value.toLowerCase()));
    }
    const rows: SiftRow[] = options.map((o) => ({ kind: 'value', option: o, label: o.label ?? o.value }));
    const exact = options.some((o) => o.value.toLowerCase() === term.toLowerCase() || (o.label ?? '').toLowerCase() === term.toLowerCase());
    if (term && !exact && facet.type !== 'select') rows.push({ kind: 'text', value: term, label: term });
    return rows;
  });

  protected readonly panelVisible = computed(() => this.open() && this.focused() && !this.locked());

  constructor() {
    // `[query]` input → chips.
    effect(() => {
      const q = this.query();
      if (q === undefined) return;
      untracked(() => {
        this.dropEdit();
        this.tokens.set(this.parse(q));
      });
    });

    // Async value sources, debounced; stale responses are dropped.
    effect((onCleanup) => {
      const facet = this.draftFacet();
      const term = this.text();
      if (!facet || typeof facet.values !== 'function') {
        untracked(() => {
          this.asyncOptions.set(null);
          this.loading.set(false);
        });
        return;
      }
      const fetcher = facet.values;
      let unsub: (() => void) | null = null;
      let alive = true;
      untracked(() => this.loading.set(true));
      const timer = setTimeout(() => {
        const done = (list: ReadonlyArray<string | SiftOption>) => {
          if (!alive) return;
          this.asyncOptions.set((list ?? []).map(toOption));
          this.loading.set(false);
        };
        const fail = (err: unknown) => {
          if (!alive) return;
          console.error('[siftly] value source failed for facet', facet.key, err);
          this.asyncOptions.set([]);
          this.loading.set(false);
        };
        try {
          const result = fetcher(term.trim(), facet);
          if (isSubscribable<ReadonlyArray<string | SiftOption>>(result)) {
            const sub = result.subscribe({ next: done, error: fail });
            unsub = () => sub.unsubscribe();
          } else if (isPromise<ReadonlyArray<string | SiftOption>>(result)) {
            result.then(done, fail);
          } else {
            done(result as ReadonlyArray<string | SiftOption>);
          }
        } catch (e) {
          fail(e);
        }
      }, untracked(() => this.debounce()));
      onCleanup(() => {
        alive = false;
        clearTimeout(timer);
        unsub?.();
      });
    });

    let wasOpen = false;
    effect(() => {
      const isOpen = this.panelVisible();
      if (isOpen !== wasOpen) {
        wasOpen = isOpen;
        untracked(() => this.panelOpen.emit(isOpen));
      }
    });
  }

  // ------------------------------------------------------------ public API

  /** Focuses the text input. */
  focus(): void {
    this.inputEl()?.focus();
  }

  /** The current query string. */
  getQuery(): string {
    return serializeQuery(this.tokens(), this.queryOptions());
  }

  /** Replaces all chips by parsing a query string. Does not emit `(search)`. */
  setQuery(query: string): void {
    this.cancelDraft();
    this.setTokens(this.parse(query));
  }

  /** `{ status: ['Open'], text: ['late'] }` — ready for a REST call. */
  getFilters(): Record<string, string[]> {
    return groupTokens(this.tokens());
  }

  /** Adds a chip programmatically. Resolves to false if a guard or validation refused it. */
  addToken(facet: string, value: string, options: { search?: boolean } = {}): Promise<boolean> {
    return this.commitToken(facet, value, options.search ?? false, false);
  }

  /** Removes a chip by id or index. */
  async removeToken(idOrIndex: string | number, options: { search?: boolean } = {}): Promise<boolean> {
    const list = this.tokens();
    const index = typeof idOrIndex === 'number' ? idOrIndex : list.findIndex((t) => t.id === idOrIndex);
    const token = list[index];
    if (!token) return false;
    const guard = this.beforeRemove();
    if (guard && !(await guard(token))) return false;
    if (this.editing()?.id === token.id) this.dropEdit();
    const next = this.tokens().filter((t) => t.id !== token.id);
    this.setTokens(next);
    this.selected.set(new Set());
    this.tokenRemove.emit({ token, index, tokens: next });
    this.say(`Removed ${this.facetLabel(token.facet)} ${token.value}`);
    if (options.search ?? this.autosearch()) this.runSearch('autosearch');
    return true;
  }

  /** Clears every chip and the input. Runs `beforeClear`, then emits `cleared` and `search`. */
  clear(): Promise<boolean> {
    return this.doClear(false);
  }

  /** Clear button and keyboard path: same as `clear()`, then focuses the input. */
  protected userClear(): Promise<boolean> {
    return this.doClear(true);
  }

  private async doClear(fromUser: boolean): Promise<boolean> {
    const prev = this.tokens();
    const guard = this.beforeClear();
    if (guard && prev.length && !(await guard(prev))) return false;
    this.cancelDraft();
    this.setText('');
    this.setTokens([]);
    this.selected.set(new Set());
    this.cleared.emit(prev);
    this.say('Cleared all filters');
    this.runSearch('clear');
    if (fromUser) this.focus();
    return true;
  }

  /** Emits `(search)` with the current chips. */
  runSearch(trigger: SiftSearchEvent['trigger'] = 'api'): void {
    const tokens = this.tokens();
    this.search.emit({
      query: this.getQuery(),
      tokens,
      text: tokens.filter((t) => t.facet === this.remainderKey()).map((t) => t.value).join(' '),
      trigger
    });
  }

  /** Selects every chip (same as Ctrl/Cmd+A in an empty input). */
  selectAll(): void {
    const tokens = this.tokens();
    if (!tokens.length) return;
    this.selected.set(new Set(tokens.map((t) => t.id)));
    this.focusChip(tokens[tokens.length - 1].id);
  }

  /** Opens chip `index` for editing. */
  editToken(index: number): void {
    if (this.locked()) return;
    const token = this.tokens()[index];
    if (!token) return;
    this.cancelDraft();
    this.editing.set(token);
    const facet = token.facet === this.remainderKey() ? null : findFacet(this.facets(), token.facet) ?? { key: token.facet };
    this.draftFacet.set(facet);
    this.selected.set(new Set());
    this.open.set(true);
    this.active.set(0);
    // The input element never moves in the DOM (CSS `order` places it visually),
    // so it keeps focus and can be updated synchronously.
    this.setText(token.value);
    const el = this.inputEl();
    el?.focus();
    el?.select();
  }

  /** Starts a chip for `facetKey` and puts the cursor on its value. */
  startFacet(facetKey: string): void {
    const facet = findFacet(this.facets(), facetKey);
    if (facet) this.selectFacet(facet);
    this.focus();
  }

  // ------------------------------------------------- ControlValueAccessor

  private onChange: (v: unknown) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: SiftToken[] | string | null): void {
    this.dropEdit();
    if (typeof value === 'string') this.tokens.set(this.parse(value));
    else this.tokens.set(Array.isArray(value) ? [...value] : []);
  }
  registerOnChange(fn: (v: unknown) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  // ------------------------------------------------------- template helpers

  protected facetLabel(key: string): string {
    if (key === this.remainderKey()) return this.L().freeText;
    const f = findFacet(this.facets(), key);
    return f?.label ?? key;
  }

  protected facetColor(key: string): string | null {
    if (key === this.remainderKey()) return null;
    const f = findFacet(this.facets(), key);
    if (f?.color) return f.color;
    let h = 0;
    for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 360;
    return `hsl(${h} 52% 42%)`;
  }

  protected optId(i: number): string {
    return `${this.uid}-opt-${i}`;
  }

  protected rowKey(row: SiftRow, i: number): string {
    return row.kind === 'facet' ? 'f:' + row.facet.key : row.kind === 'value' ? 'v:' + row.option.value : 't:' + i;
  }

  /** Splits a label into matched/unmatched parts for highlighting. */
  protected highlight(label: string): { t: string; m: boolean }[] {
    const words = this.text().trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [{ t: label, m: false }];
    const lower = label.toLowerCase();
    const marks = new Array<boolean>(label.length).fill(false);
    for (const w of words) {
      let from = 0;
      let idx: number;
      while ((idx = lower.indexOf(w, from)) !== -1) {
        if (idx === 0 || /[\s\-_]/.test(lower[idx - 1])) {
          for (let k = idx; k < idx + w.length; k++) marks[k] = true;
          break;
        }
        from = idx + 1;
      }
    }
    const parts: { t: string; m: boolean }[] = [];
    for (let i = 0; i < label.length; i++) {
      const last = parts[parts.length - 1];
      if (last && last.m === marks[i]) last.t += label[i];
      else parts.push({ t: label[i], m: marks[i] });
    }
    return parts;
  }

  protected tokenContext(token: SiftToken, index: number): SiftTokenContext {
    return {
      $implicit: token,
      facet: findFacet(this.facets(), token.facet),
      label: this.facetLabel(token.facet),
      selected: this.selected().has(token.id),
      readOnly: this.locked(),
      remove: () => void this.removeToken(token.id),
      edit: () => this.editToken(index)
    };
  }

  protected optionContext(row: SiftRow, i: number): SiftOptionContext {
    const option = row.kind === 'value' ? row.option : row.kind === 'text' ? { value: row.value } : undefined;
    const facet = row.kind === 'facet' ? row.facet : undefined;
    return {
      $implicit: facet ?? option!,
      kind: row.kind,
      label: row.label,
      facet,
      option,
      active: i === this.active(),
      term: this.text()
    };
  }

  // ---------------------------------------------------------- interaction

  protected onFocusIn(event: FocusEvent): void {
    const onInput = (event.target as HTMLElement | null)?.classList.contains('sift-input');
    if (onInput && (this.showFacetsOnFocus() || this.draftFacet())) this.open.set(true);
    if (this.focused()) return;
    this.focused.set(true);
    this.focused$.emit();
  }

  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && this.host.nativeElement.contains(next)) return;
    this.focused.set(false);
    this.open.set(false);
    this.selected.set(new Set());
    if (this.editing()) this.cancelDraft();
    this.onTouched();
    this.blurred.emit();
  }

  /** Clicking empty space in the box focuses the input. */
  protected onBoxMouseDown(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest('.sift-chip, button, input')) return;
    event.preventDefault();
    this.selected.set(new Set());
    this.focus();
    this.open.set(true);
  }

  protected onPanelMouseDown(event: MouseEvent): void {
    // Keep focus in the input while clicking options, but let the date picker take focus.
    if (!(event.target as HTMLElement).closest('input')) event.preventDefault();
  }

  protected onInput(value: string): void {
    this.text.set(value);
    this.error.set(null);
    this.selected.set(new Set());
    this.open.set(true);
    this.active.set(0);
    this.textChange.emit(value);

    // Typing "field:" turns the text into a field chip (VisualSearch behaviour).
    if (!this.draftFacet()) {
      const m = /^\s*("[^"]+"|'[^']+'|[^:]+?)\s*:\s*(.*)$/.exec(value);
      if (m) {
        const key = m[1].replace(/^["']|["']$/g, '');
        const facet = findFacet(this.facets(), key) ?? (this.allowUnknownFacets() && key ? { key } : undefined);
        if (facet) {
          this.selectFacet(facet);
          this.setText(m[2]);
        }
      }
    }
  }

  protected onInputKeydown(e: KeyboardEvent): void {
    const el = e.target as HTMLInputElement;
    const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
    const rows = this.rows();
    const text = this.text();

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!this.open()) this.open.set(true);
        else if (rows.length) this.active.set((this.active() + 1) % rows.length);
        this.scrollActive();
        return;
      case 'ArrowUp':
        e.preventDefault();
        if (rows.length) this.active.set((this.active() - 1 + rows.length) % rows.length);
        this.scrollActive();
        return;
      case 'Enter': {
        if (e.isComposing) return;
        e.preventDefault();
        const row = rows[this.active()];
        if (this.panelVisible() && row && (text.trim() || this.draftFacet())) {
          void this.pickRow(row);
        } else if (this.draftFacet() && text.trim()) {
          void this.commitValue(text);
        } else if (!this.draftFacet() && text.trim() && this.allowFreeText()) {
          void this.commitToken(this.remainderKey(), text.trim(), false).then((ok) => ok && this.runSearch('enter'));
        } else if (!this.draftFacet()) {
          this.runSearch('enter');
        }
        return;
      }
      case 'Tab': {
        if (e.shiftKey || this.locked()) return;
        const row = rows[this.active()];
        if (this.panelVisible() && row && text.trim()) {
          e.preventDefault();
          void this.pickRow(row);
        } else if (this.draftFacet() && text.trim()) {
          e.preventDefault();
          void this.commitValue(text);
        }
        return;
      }
      case 'Escape':
        if (this.panelVisible()) {
          e.preventDefault();
          this.open.set(false);
        } else if (this.draftFacet() || this.editing()) {
          e.preventDefault();
          this.cancelDraft();
        } else if (text) {
          e.preventDefault();
          this.setText('');
        }
        return;
      case 'Backspace':
        if (!atStart) return;
        if (this.draftFacet()) {
          e.preventDefault();
          this.cancelDraft();
          this.open.set(true);
        } else if (this.inputIndex() > 0) {
          e.preventDefault();
          this.selectChipAt(this.inputIndex() - 1);
        }
        return;
      case 'ArrowLeft':
        if (atStart && !this.draftFacet() && this.inputIndex() > 0) {
          e.preventDefault();
          this.selectChipAt(this.inputIndex() - 1);
        }
        return;
      case 'a':
      case 'A':
        if ((e.ctrlKey || e.metaKey) && !text && this.tokens().length) {
          e.preventDefault();
          this.selectAll();
        }
        return;
    }
  }

  protected onChipKeydown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement;
    if (!target.classList.contains('sift-chip')) return;
    const tokens = this.tokens();
    const index = tokens.findIndex((t) => t.id === target.dataset['tokenId']);
    if (index < 0) return;
    const sel = this.selected();

    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        if (index > 0) this.selectChipAt(index - 1);
        return;
      case 'ArrowRight':
        e.preventDefault();
        if (index < tokens.length - 1) this.selectChipAt(index + 1);
        else this.toInput();
        return;
      case 'Home':
        e.preventDefault();
        this.selectChipAt(0);
        return;
      case 'End':
        e.preventDefault();
        this.toInput();
        return;
      case 'Backspace':
      case 'Delete': {
        e.preventDefault();
        if (this.locked()) return;
        if (sel.size > 1 && sel.size === tokens.length) {
          void this.userClear();
          return;
        }
        const after = e.key === 'Backspace' ? index - 1 : index;
        void this.removeToken(tokens[index].id).then((ok) => {
          if (!ok) return;
          const left = this.tokens();
          if (left.length && after >= 0 && after < left.length) this.selectChipAt(after);
          else this.toInput();
        });
        return;
      }
      case 'Enter':
      case 'F2':
        e.preventDefault();
        this.editToken(index);
        return;
      case 'Escape':
      case 'Tab':
        if (e.key === 'Tab' && e.shiftKey) return;
        e.preventDefault();
        this.toInput();
        return;
      case 'a':
      case 'A':
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          this.selectAll();
          return;
        }
    }
    // Typing on a chip continues typing in the input.
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      this.toInput();
      this.setText(this.text() + e.key);
      this.onInput(this.text());
    }
  }

  protected onChipClick(event: MouseEvent, token: SiftToken): void {
    if (this.locked()) return;
    const sel = new Set(event.shiftKey || event.ctrlKey || event.metaKey ? this.selected() : []);
    if (sel.has(token.id)) sel.delete(token.id);
    else sel.add(token.id);
    this.selected.set(sel);
    this.open.set(false);
    this.focusChip(token.id);
  }

  async pickRow(row: SiftRow): Promise<void> {
    if (row.kind === 'facet') {
      this.selectFacet(row.facet);
      this.focus();
    } else if (row.kind === 'value') {
      await this.commitValue(row.option.value);
    } else if (this.draftFacet()) {
      await this.commitValue(row.value);
    } else {
      await this.commitToken(this.remainderKey(), row.value);
    }
  }

  protected async commitValue(value: string): Promise<void> {
    const facet = this.draftFacet();
    if (!facet) return;
    await this.commitToken(facet.key, value.trim());
  }

  // ------------------------------------------------------------- internals

  private selectFacet(facet: SiftFacet): void {
    const used = this.others().filter((t) => t.facet === facet.key).length;
    if (facet.max != null && used >= facet.max) {
      this.error.set(this.L().limitReached.replace('{max}', String(facet.max)));
      return;
    }
    this.draftFacet.set(facet);
    this.setText('');
    this.error.set(null);
    this.open.set(true);
    this.active.set(0);
    this.facetSelect.emit(facet);
  }

  private validate(facetKey: string, value: string): string | null {
    if (facetKey === this.remainderKey()) return null;
    const facet = findFacet(this.facets(), facetKey);
    if (!facet) return null;
    if (facet.type === 'number' && !parseNumberValue(value)) return this.L().invalidNumber;
    if (facet.type === 'date' && !isIsoDate(value)) return this.L().invalidDate;
    if (facet.type === 'select' && Array.isArray(facet.values)) {
      const ok = facet.values.map(toOption).some((o) => o.value === value);
      if (!ok) return `Pick one of the listed values for ${facet.label ?? facet.key}.`;
    }
    return facet.validate?.(value) ?? null;
  }

  /**
   * Adds a chip, or replaces the chip being edited. `fromUser` is false for the
   * public API: then it never touches the edit in progress, focus or the dropdown.
   */
  private async commitToken(facetKey: string, value: string, search = this.autosearch(), fromUser = true): Promise<boolean> {
    if (!value) return false;
    const message = this.validate(facetKey, value);
    if (message) {
      if (fromUser) this.error.set(message);
      this.invalid.emit({ facet: facetKey, value, message });
      return false;
    }
    // Only a user commit can finish an edit, and only if that chip still exists.
    const current = fromUser ? this.editing() : null;
    const editing = current && this.tokens().some((t) => t.id === current.id) ? current : null;
    const others = editing ? this.tokens().filter((t) => t.id !== editing.id) : this.tokens();
    const max = this.maxTokens();
    if (!editing && max != null && others.length >= max) {
      if (fromUser) this.error.set(`You can add up to ${max} filters.`);
      return false;
    }
    const dup = others.some((t) => t.facet === facetKey && t.value.toLowerCase() === value.toLowerCase());
    if (dup && !this.allowDuplicates()) {
      if (fromUser) this.error.set('That filter is already in the search.');
      return false;
    }

    const token: SiftToken = editing ? { ...editing, facet: facetKey, value } : { id: siftId(), facet: facetKey, value };
    if (!editing) {
      const guard = this.beforeAdd();
      if (guard && !(await guard(token))) return false;
    }
    const list = this.tokens();
    const next = editing ? list.map((t) => (t.id === editing.id ? token : t)) : [...list, token];
    const index = next.findIndex((t) => t.id === token.id);
    if (editing) this.editing.set(null);
    this.setTokens(next);
    if (fromUser) this.resetDraft();
    if (editing) {
      if (editing.value !== value || editing.facet !== facetKey) {
        this.tokenUpdate.emit({ token, previous: editing, index, tokens: next });
      }
    } else {
      this.tokenAdd.emit({ token, index, tokens: next });
    }
    this.say(`Added ${this.facetLabel(facetKey)} ${value}`);
    if (search) this.runSearch('autosearch');
    if (fromUser) {
      this.open.set(this.showFacetsOnFocus());
      this.focus();
    }
    return true;
  }

  private resetDraft(): void {
    this.draftFacet.set(null);
    this.setText('');
    this.error.set(null);
    this.active.set(0);
  }

  private cancelDraft(): void {
    this.editing.set(null); // the chip never left tokens(), so nothing to restore
    this.resetDraft();
  }

  /** Abandons an edit because the chips were replaced from outside. */
  private dropEdit(): void {
    if (!this.editing()) return;
    this.editing.set(null);
    this.resetDraft();
  }

  private setTokens(next: SiftToken[]): void {
    this.tokens.set(next);
    const q = serializeQuery(next, this.queryOptions());
    this.queryChange.emit(q);
    this.onChange(this.valueFormat() === 'query' ? q : next);
  }

  private setText(value: string): void {
    this.text.set(value);
    const el = this.inputEl();
    if (el && el.value !== value) el.value = value;
  }

  private queryOptions() {
    return { facets: this.facets(), remainderKey: this.remainderKey(), strict: !this.allowUnknownFacets() };
  }

  private parse(q: string): SiftToken[] {
    return parseQuery(q, this.queryOptions());
  }

  private inputEl(): HTMLInputElement | null {
    return this.host.nativeElement.querySelector<HTMLInputElement>('.sift-input');
  }

  private selectChipAt(index: number): void {
    const token = this.tokens()[index];
    if (!token || token.id === this.editing()?.id) {
      this.toInput();
      return;
    }
    this.selected.set(new Set([token.id]));
    this.open.set(false);
    this.focusChip(token.id);
  }

  private focusChip(id: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(`[data-token-id="${CSS.escape(id)}"]`)?.focus();
  }

  private toInput(): void {
    this.selected.set(new Set());
    this.focus();
  }

  private scrollActive(): void {
    queueMicrotask(() => {
      const el = this.host.nativeElement.querySelector(`#${this.optId(this.active())}`);
      if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
    });
  }

  private say(message: string): void {
    this.announcement.set(message);
  }
}
