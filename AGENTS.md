# AGENTS.md

This file provides guidance to AI agents when working with code in this repository.

## Commands

```bash
bun dev            # Rebuild dist/ on change (bin/my-browser runs dist/, not src/)
bun run build      # Build dist/ once
bun run test       # Run all tests
bun check          # Type check (Bun's built-in checker, same errors as TypeScript 7 tsc)
bun fmt            # Format (Bun's built-in formatter)
bun run lint       # Lint + format check
bun run fix        # Lint autofix + format
bun run checks     # Everything: lint + type check + test
```

Prefer these commands over ad-hoc ones. `bun check` and `bun fmt` are Bun built-ins,
not scripts — never add a `check` or `fmt` script, it would shadow them. Before
finishing, run `bun run fix` then `bun run checks` — the linter, formatter and type
checker own all mechanical style rules. Fix the code; don't disable rules.

## Project Structure

- `bin/my-browser` — the CLI, in bash. Resolves the profile and project folder,
  launches Chrome through agent-browser, keeps the helpers running, and passes every
  other command through to agent-browser (swapping `scroll` and `keyboard type` for
  human-paced versions).
- `bin/my-browser-chrome` — what agent-browser runs as Chrome: real Chrome plus the
  flags `bin/my-browser` wrote to `<profile>.state/chrome-args`. Exists because
  agent-browser's `--args` splits on commas.
- `src/cdp.ts` — minimal Chrome DevTools Protocol client the helpers share.
- `src/stealth.ts` — long-running: gives headless pages, frames and workers headed
  Chrome's user agent and client hints, probed once per Chrome version.
- `src/recorder.ts` — long-running: screencast frames and URL changes to disk,
  encoded to one MP4 per tab with ffmpeg when the browser closes.
- `src/type.ts` + `src/keys.ts` — types text as real key events at a human pace.
- `test/cli.test.ts` — the CLI's profile/folder resolution, via `my-browser where`.
- `AGENTS.template.md` — shipped to users: the rules for agents driving
  `my-browser` in their projects. Not this repo's instructions.

## Architecture

- **Bash CLI, Node helpers.** The helpers are built by tsdown into `dist/*.mjs` and
  run with `node`, since users install with npm and may not have Bun. Node won't
  strip types under `node_modules`, so `dist/` is what ships; rebuild after changing
  `src/`.
- **Our own agent-browser.** `bin/my-browser` finds `node_modules/.bin/agent-browser`
  from the package folder upward and never uses one on `PATH`, so the version is
  the one `package.json` names.
- **Profiles live in the project** (`.my-browser/profiles/<name>`), found upward
  from the current folder, else at the git root, else here. The folder gets a
  `.gitignore` of `*` and mode 700: the cookies inside are live sessions, and
  agent-browser's mock keychain means they aren't Keychain-protected.
- **One agent-browser session per profile folder** (`mb-<name>-<cksum of path>`),
  since session names are global and Chrome locks a profile to one browser.
- **The fingerprint is tuned to match headed Chrome on this Mac** (display layout,
  window size, user agent, client hints). Any change to Chrome flags or the stealth
  overrides must be checked against headed Chrome before it ships.
- macOS only (`osascript` for displays, Chrome in `/Applications`). `where`, help
  and the tests work anywhere, so CI runs on Linux.

## Coding Conventions

- Prefer colocation.
- Avoid verbose code comments; write self-explanatory code. Comments are acceptable for:
  - Explaining complex logic, workarounds, or decisions
  - Documenting public APIs (functions, classes, modules)
  - TODO/FIXME notes
  - When the user specifically asks for comments
- Prefer early returns and guard clauses over nested conditionals.
- Check for existing utilities/hooks/components before creating new ones. Avoid duplication.
- Remove dead and commented-out code; don't preserve old APIs unless asked.
- Line endings are LF, on every OS. Scripts that write files must write LF too: on Windows, Python's text mode writes CRLF unless opened with `newline=''`.
- Don't edit `version` in `package.json` by hand; the release workflow bumps it from the changelog entries. Change it yourself only when the user asks.
- When moving or relocating code (functions, components, utilities), don't leave a re-export behind for backwards compatibility. Update every importer to point at the new location and delete the old definition, so there is a single source of truth.

## Commits

Commit after each milestone: once a coherent step works and `bun run checks`
passes, commit it before starting the next one. Don't save everything for a single
commit at the end.

Prefer committing on the currently checked out branch, unless specified otherwise.

## Documentation

When changing user-facing APIs, update all relevant docs in the same change:
docs pages, README.md, SKILL.md, AGENTS.md, llms.txt. Documentation must not go stale.
