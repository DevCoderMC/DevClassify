# JarDecompiler

A browser-based Java decompiler and deobfuscation workbench. Load a JAR, ZIP or a single `.class` file, parse the class format, reconstruct readable Java, review obfuscation signals and export a project. Everything runs on the device.

Developed and coded by DevCoder.

## What it does

- Accepts `.jar`, `.zip` and `.class` files through the File API.
- Validates archives before extraction: entry count, per-entry size, total uncompressed size, compression ratio (ZIP-bomb guard), encryption and ZIP64 rejection.
- Parses the class file format directly: constant pool, fields, methods, attributes, signatures, annotations and bytecode.
- Decodes the full JVM instruction set, builds basic blocks and a control-flow graph, runs symbolic stack dataflow with merge variables and reconstructs structured Java statements.
- Reports a status per class and per method. Methods that cannot be structured are marked, receive a warning and fall back to a commented bytecode listing with an `UnsupportedOperationException`.
- Runs a static deobfuscation analysis: short names, synthetic and bridge members, reflection, process execution, network APIs, native methods, suspicious strings, Java versions and entry points. Produces a score, findings with confidence and reversible rename suggestions.
- Reconstructs a Maven and Gradle project with sources, resources, `pom.xml`, `build.gradle`, a report, an archive summary and a rename map. The project can be downloaded as a ZIP.
- Provides a Monaco editor with tabs, syntax highlighting, search, folding, configurable font size, tab size, word wrap, minimap and line numbers.
- Processes archives in a dedicated Web Worker with progress phases and a working cancel action.
- Switches between English and German, dark and light themes, and stores only interface preferences and the cookie choice.

## Privacy model

There is no backend, no API, no database, no account system, no analytics, no telemetry and no advertising. The application is a static site.

- Archives are read in the browser and processed in memory inside a Web Worker.
- Archive contents and reconstructed source are never uploaded, never written to `localStorage`, IndexedDB, Cache Storage or the Origin Private File System, and are discarded when the tab is reloaded or closed.
- `localStorage` is used only for interface settings (`jardecompiler.settings.v1`) and the storage choice (`jardecompiler.consent.v1`), and only after the choice allows preferences. Choosing "Essential only" removes stored preferences and keeps the app in memory for the current tab.
- All Monaco workers are bundled and loaded from the same origin. No CDN, no external font and no third-party script is requested.
- Production responses set a strict Content Security Policy. See `vercel.json`.

Archives you load are processed as data only. The application never executes classes from the archive.

## Decompiler scope and honest limitations

The built-in engine is a real decompiler written in TypeScript. It is not a wrapper around CFR or Vineflower, and it does not fabricate output.

What works reliably:

- Sequential code, arithmetic, field access, method calls, constructors, arrays and casts.
- `if`/`else`, `while`, `do`/`while`, `for` loops, `switch` tables and lookups, ternaries and boolean short-circuit expressions.
- Enums including constant arguments recovered from `<clinit>`, records with component headers, nested and anonymous classes.
- Try/catch regions in common shapes, debug local variable names when present, and lambda bodies as separate synthetic methods.

Known limitations:

- Complex `finally` handling can produce partial output. Some methods are marked instead of guessed.
- Irreducible control flow, `jsr`/`ret`, monitor instructions and incompatible stack merges at join points can stop structuring for a method.
- Captured lambda state and `invokedynamic` bootstraps other than supported lambda and record patterns may be incomplete.
- Generics are reconstructed from signatures where possible, but erased or obfuscated signatures degrade to raw types.
- Reconstructed source is not guaranteed to compile unchanged. Formatting, local names, annotations and some modifiers can differ from the original.
- Libraries referenced by the archive are not included.

Every method that falls back is marked in the generated source and in the class warnings, with the original bytecode listed as comments.

## Engines

The engine selector in Settings lists three entries:

| Engine | Runs in this build | Reason |
| --- | --- | --- |
| Built-in TypeScript engine | Yes | Default and only decompiler that executes here. |
| CFR adapter | No | CFR is a JVM application. A static browser build has no JVM or local process access. |
| Vineflower adapter | No | Vineflower is distributed as a JVM tool and needs a JVM runtime. |

The adapters exist so the interface and documentation are explicit about availability. They never claim to have produced output. Selecting an unavailable engine is not possible; the reason is shown in the UI.

## Architecture

```
src/
  core/
    archive/zip.ts            ZIP validation, extraction, manifest, limits
    classfile/                Modified UTF-8 reader, descriptor/signature parsers,
                              constant pool, attributes, class model
    bytecode/opcodes.ts       Opcode table and instruction metadata
    decompiler/
      variables.ts            Local slots, parameter names, merge variables
      simulator.ts            Symbolic stack machine over basic blocks
      structurer.ts           CFG, dominance, if/loops/switch/try reconstruction
      ast.ts                  Statement and expression nodes
      emitter.ts              Java source emission and bytecode fallback
      engine.ts               Engine registry and class decompilation entry point
    deobfuscation/index.ts    Static analysis, scoring, rename suggestions
    project/reconstruct.ts    Maven/Gradle project, reports, ZIP export
    worker/                   Worker protocol and processing pipeline
  app/
    components/               Layout, upload, editor, report, consent, legal shell
    pages/                    Dashboard, processing, explorer, settings, about, legal
    state/                    Settings, consent and in-memory session providers
    lib/                      Worker client, formatting, Monaco bootstrap
tests/
  decompiler.test.ts          Real fixture pipeline, project export and archive reads
  fixtures/                   Generated sample JAR, ZIP and class file
scripts/make-samples.sh       Regenerates the fixtures with javac and jar
public/                       Favicon, Open Graph image, robots, sitemap
```

Processing flow:

1. `File` -> `arrayBuffer()` in the main thread.
2. Buffer is transferred to `decompile.worker.ts`.
3. `readArchive` validates and extracts entries.
4. `parseClassFile` builds a class model for every `.class` entry.
5. `decompileClass` parses bytecode, simulates the stack, structures control flow and emits Java.
6. `analyzeClasses` runs the deobfuscation analysis.
7. `reconstructProject` builds the downloadable project in the worker.
8. The result is structured-cloned back to the main thread and kept in React state for the session.

## Development

Requirements:

- Node.js 20 or newer. Tested with Node 22.
- npm.
- Optional: a JDK for regenerating the sample fixtures. Tested with Java 25 (`javac`, `jar`).

```bash
npm install
npm run dev          # Vite dev server
npm run typecheck    # TypeScript project build check
npm test             # Vitest, real sample archives
npm run build        # Typecheck and production build into dist/
npm run preview      # Serve the production build locally
npm run samples      # Regenerate tests/fixtures with javac and jar
```

The sample archives contain a small demo package and an `obf` package with short names so the analysis has something real to report. They are generated from `scripts/make-samples.sh`, not downloaded.

## Production deployment

`vercel.json` configures:

- Vite framework detection, `npm run build`, output `dist`.
- SPA fallback from any route to `/index.html`, so `/explorer` and the legal pages work on refresh.
- Strict security headers:
  - `default-src 'self'`
  - `script-src 'self'`
  - `style-src 'self' 'unsafe-inline'` (Monaco injects styles)
  - `img-src 'self' data: blob:`
  - `font-src 'self' data:`
  - `connect-src 'self'`
  - `worker-src 'self' blob:`
  - `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`
  - `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`,
    `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`
- Immutable caching for hashed assets.

Deploy with the Vercel CLI or by importing the repository:

```bash
npm run build
npx vercel --prod
```

No server, function, database or environment variable is required.

## Before publishing

The legal text and SEO placeholders must be completed by the operator:

- Replace `[Full legal name or company name]`, address, contact, register and VAT placeholders in `/imprint`.
- Review the hosting, retention and transfer placeholders in `/privacy` and adapt the legal bases to the actual deployment. Vercel is named only as the hosting provider.
- Review liability, governing law and jurisdiction placeholders in `/terms`.
- Replace `https://example.com` in `index.html`, `public/robots.txt` and `public/sitemap.xml` with the real production origin.
- Have the final legal texts reviewed for the target jurisdiction.

## Technology

React 18, TypeScript 5.7, Vite 6, Monaco Editor, fflate, Lucide, Tailwind CSS 4 and Vitest. The class-file parser, bytecode decoder, dataflow simulator, control-flow structurer, source emitter, deobfuscation analysis and project builder are original code in this repository.

## Attribution

Developed and coded by DevCoder. Made with care for people who need to understand what a JAR actually contains.

## License

MIT. See `LICENSE`.
