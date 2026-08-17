# Domain docs

This repo is **single-context** — one site, one domain vocabulary, no monorepo split. There is no
`CONTEXT-MAP.md` and there should not be one.

## Where things live

| What                          | Where                    | Status                   |
| ----------------------------- | ------------------------ | ------------------------ |
| Architecture decision records | `docs/adr/`              | Created, currently empty |
| Feature plans and design docs | `docs/plans/`            | In active use, 6 files   |
| Domain language               | `CONTEXT.md` (repo root) | Does not exist yet       |

## ADRs — `docs/adr/`

For decisions that constrain future work and whose reasoning isn't recoverable from the diff. Write
one when a choice closes off alternatives someone would otherwise reasonably reopen.

Decisions already made that were never written down, and are worth backfilling if the question comes
up again:

- Netlify → Cloudflare Workers for hosting.
- Explicit `slug:` frontmatter as the URL source of truth, decoupled from filenames.
- Astro 7 with no adapter — pure static output rather than SSR or hybrid.
- oxlint/oxfmt over ESLint/Prettier.

## Plans — `docs/plans/`

Naming convention, already established: `YYYY-MM-DD-<feature-name>.md`, one file per feature. Larger
efforts split into `-design` / `-implementation` / `-verification` files sharing a date and name
stem, as the blogroll work did.

Plans are the de-facto design-doc home here and predate `docs/adr/`. The distinction: a plan says
_what we're going to build and how_; an ADR says _why we chose this and what it rules out_. A plan
goes stale once shipped; an ADR stays true.

## CONTEXT.md

Not present. `rubber-duck` creates and fills it lazily as domain terms get resolved during real
work — it is not something to write up front. Don't scaffold an empty one.
