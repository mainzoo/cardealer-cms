<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

## Project Rules & Conventions

- **Package & Script Runner:** Always use `bun` and `bunx` (`bun add`, `bun remove`, `bun run lint`, `bun run build`). Never use `npm`, `npx`, `yarn`, or `pnpm`. Keep `bun.lock` as the single lockfile.
- **Internationalization (`i18n`):** Use `next-intl` across `messages/en.json` and `messages/es.json` with matching keys and no hardcoded user-facing strings or unlocalized validation/error messages.
- **UI & Styling:** Use Base UI primitives, semantic OKLCH design tokens, and keep Next.js 16 (`cacheComponents: true`) compatibility (proper `<Suspense>` boundaries and dynamic `lang` handling).
- **Verification:** Run `bun run lint && bun run build` before finishing tasks or committing changes.

<!-- END:nextjs-agent-rules -->
