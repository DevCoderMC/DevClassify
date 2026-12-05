# Project notes

JarDecompiler is a static React and TypeScript application. All archive processing happens in the browser and in a Web Worker.

- Keep processing client-side. Do not add a backend, upload path, analytics, telemetry or external processing API.
- Do not persist archive contents, reconstructed source or analysis results. Only interface preferences and consent may use `localStorage`.
- Monaco workers must stay bundled and local. Do not switch to a CDN loader.
- The built-in engine is the only available decompiler. CFR and Vineflower adapters must keep reporting unavailability instead of faking output.
- Partial decompilation must stay visible: warnings, per-method status and bytecode fallbacks.
- Run `npm run typecheck`, `npm test` and `npm run build` before finishing.
- Legal pages use bracketed placeholders. Do not invent operator details; Vercel is named only as hosting provider.
- Use real Umlaute in German text and plain keyboard punctuation in code and documents.
