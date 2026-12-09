# Contributing to Siftly

Bug reports, feature requests and pull requests are welcome. Please open an issue or a discussion first for
anything larger than a small fix.

This Angular 22 workspace holds **Siftly**, the library, and a demo app that exercises it.

```
siftly/
├── projects/
│   ├── siftly/           the library (what you ship)
│   │   └── src/lib/
│   │       ├── sift-search.ts|html|css   the <sift-search> component
│   │       ├── sift-query.ts             parse/serialize the query string (pure TS)
│   │       ├── sift-templates.ts         siftToken, siftOption, siftEmpty, siftPrefix, siftSuffix
│   │       ├── sift.types.ts             public types and default labels
│   │       └── *.spec.ts                 Vitest unit tests
│   └── siftly-demo/      the demo and docs site (orders workbench, event log, 7 examples)
└── docs/screenshots/     product screenshots
```

User documentation is the [README](README.md). It is a copy of `projects/siftly/README.md` (the one npm shows)
plus a short development section; when you change one, change the other.

## Commands

```bash
npm install
npx ng serve siftly-demo          # demo at http://localhost:4200
npx ng test siftly --watch=false  # unit tests
npx ng build siftly               # publishable package in dist/siftly
npx ng build siftly-demo          # static demo site in dist/siftly-demo/browser
```

In development the demo imports the library **from source**: `tsconfig.json` maps `siftly` to
`projects/siftly/src/public-api.ts`, so edits reload live. To test the built package instead, point
that path at `./dist/siftly`.

## Before opening a pull request

- `npx ng test siftly --watch=false` passes
- `npx ng build siftly` builds without errors
- New behaviour has a test, and the README documents any new input, output or method

## Releasing (maintainer)

```bash
# bump "version" in projects/siftly/package.json, then:
npx ng build siftly
npm publish dist/siftly --access public --otp=<code>
```

By contributing you agree that your contribution is licensed under the [MIT licence](LICENSE).
