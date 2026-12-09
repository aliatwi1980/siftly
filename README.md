# advancedSearch: the Siftly workspace

This Angular 22 workspace holds **Siftly**, a reusable faceted search component, and a demo app that exercises it.

```
advancedSearch/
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

Library documentation: [projects/siftly/README.md](projects/siftly/README.md).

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

## Publishing

```bash
npx ng build siftly
cd dist/siftly
npm publish            # a public package; or `npm pack` to produce a .tgz for private sales
```

Siftly is free and open source under the [MIT licence](LICENSE). Before publishing, fill in `version`,
`repository` and `homepage` in `projects/siftly/package.json`.
