import { SiftSearch } from './sift-search';
import {
  SiftEmptyTemplate,
  SiftOptionTemplate,
  SiftPrefixTemplate,
  SiftSuffixTemplate,
  SiftTokenTemplate
} from './sift-templates';

/**
 * Everything in one import for standalone components:
 *   imports: [SIFTLY]
 * (NgModule apps can also list SIFTLY in an NgModule's `imports`.)
 */
export const SIFTLY = [
  SiftSearch,
  SiftTokenTemplate,
  SiftOptionTemplate,
  SiftEmptyTemplate,
  SiftPrefixTemplate,
  SiftSuffixTemplate
] as const;
