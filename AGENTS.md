<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# IMG.

Read `CONTEXT.md` for the domain language, and `docs/adr/` for decisions already settled.

Workspace state lives in one Zustand store (`src/lib/workspace/store.ts`). Its actions are events that update every coupled slice at once and guard their own transitions against `mode` — add behaviour there rather than putting state back into components.

Logic that can be pure is pure and tested: the turn and crop maths (`src/lib/img/geometry.ts`), the grid's operations (`src/lib/img/images.ts`), the resize maths (`src/lib/img/resize.ts`), output planning (`src/lib/img/plan.ts`) and the JPEG metadata surgery (`src/lib/img/jpeg.ts`). `npm test` runs them.

Pixels are moved in exactly one place: `src/lib/img/pipeline.ts`, inside a worker. If a feature needs to draw, it belongs there.

Nothing may reach the network at runtime. `connect-src 'self'` is enforced in `next.config.ts` and is the product, not hardening — a dependency that fetches from a CDN is a dependency this app cannot take. Vendor it in `scripts/vendor-assets.mjs` instead.
