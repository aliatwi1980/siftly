import { Directive, TemplateRef, inject } from '@angular/core';
import type { SiftFacet, SiftOption, SiftToken } from './sift.types';

/** Context for a custom chip: `<ng-template siftToken let-token let-facet="facet" let-remove="remove">`. */
export interface SiftTokenContext {
  $implicit: SiftToken;
  facet: SiftFacet | undefined;
  /** Facet label, or the free-text label for free text. */
  label: string;
  selected: boolean;
  readOnly: boolean;
  remove: () => void;
  edit: () => void;
}

/** Context for a custom dropdown row. */
export interface SiftOptionContext {
  /** A facet (when picking a field) or an option (when picking a value). */
  $implicit: SiftFacet | SiftOption;
  kind: 'facet' | 'value' | 'text';
  /** The text to display for this row. */
  label: string;
  /** Set when `kind === 'facet'`. */
  facet: SiftFacet | undefined;
  /** Set when `kind === 'value'` or `'text'`. */
  option: SiftOption | undefined;
  active: boolean;
  /** The text the user has typed, for highlighting. */
  term: string;
}

/** Context for the empty-dropdown message. */
export interface SiftEmptyContext {
  $implicit: string;
  kind: 'facet' | 'value';
}

/** Replaces the chip rendering. */
@Directive({ selector: 'ng-template[siftToken]' })
export class SiftTokenTemplate {
  readonly template = inject<TemplateRef<SiftTokenContext>>(TemplateRef);
  static ngTemplateContextGuard(_d: SiftTokenTemplate, ctx: unknown): ctx is SiftTokenContext {
    return true;
  }
}

/** Replaces each dropdown row. */
@Directive({ selector: 'ng-template[siftOption]' })
export class SiftOptionTemplate {
  readonly template = inject<TemplateRef<SiftOptionContext>>(TemplateRef);
  static ngTemplateContextGuard(_d: SiftOptionTemplate, ctx: unknown): ctx is SiftOptionContext {
    return true;
  }
}

/** Replaces the "no suggestions" message. */
@Directive({ selector: 'ng-template[siftEmpty]' })
export class SiftEmptyTemplate {
  readonly template = inject<TemplateRef<SiftEmptyContext>>(TemplateRef);
  static ngTemplateContextGuard(_d: SiftEmptyTemplate, ctx: unknown): ctx is SiftEmptyContext {
    return true;
  }
}

/** Replaces the leading search icon (e.g. with a saved-search menu). */
@Directive({ selector: 'ng-template[siftPrefix]' })
export class SiftPrefixTemplate {
  readonly template = inject<TemplateRef<void>>(TemplateRef);
}

/** Adds content after the input, before the clear button (e.g. a "Save search" button). */
@Directive({ selector: 'ng-template[siftSuffix]' })
export class SiftSuffixTemplate {
  readonly template = inject<TemplateRef<void>>(TemplateRef);
}
