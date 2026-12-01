# my-browser

[agent-browser](https://www.npmjs.com/package/agent-browser) on a persistent,
logged-in Chrome profile, for agents that use your own accounts on sites that
watch for bots.

- **Stays logged in.** You log in once by hand in a visible window; the cookies
  stay in a Chrome profile inside your project, and every later run reuses it.
- **Headless looks like headed.** Headless Chrome gets your real user agent and
  client hints, your Mac's display layout and Chrome's default window size,
  instead of the giveaways headless Chrome normally has.
- **Acts like a hand on a mouse and keyboard.** `scroll` sends real wheel ticks
  at an uneven pace, `keyboard type` sends real key presses at a typing pace
  (with the odd typo fixed), and clicks travel along a human path.
- **Records everything.** Each browser launch gets a folder with a video per
  tab, every URL visited and every command run, all on one clock.

macOS only, with Google Chrome in `/Applications`. Needs Node 22+ and `ffmpeg`
(for the videos). agent-browser comes with it as a dependency; my-browser always
runs that copy, never one you installed globally.

## Install

```bash
brew install ffmpeg
npm install -g my-browser
```

## Use

```bash
my-browser login https://github.com/login   # visible window: log in by hand
my-browser stop

my-browser open https://github.com          # headless, still logged in
my-browser snapshot -i
my-browser keyboard type "hello"            # real key presses
my-browser scroll down 400                  # real wheel ticks
my-browser stop
```

Any agent-browser command works; my-browser passes it through.

### Start page

Set a page once per profile, and `login` and a bare `open` go there:

```bash
my-browser start-page https://github.com   # set it
my-browser login                           # visible window on github.com
my-browser open                            # headless, on github.com
my-browser start-page                      # print it
my-browser start-page --clear              # back to none
```

`login` without a start page opens a blank page; `open` without one stops and
says how to set it. A URL after either still wins.

### Profiles

A profile is one Chrome profile: one set of logged-in accounts. It can hold
logins for many sites at once. The default one is called `default`; pick another
with `--profile` or `MY_BROWSER_PROFILE`:

```bash
my-browser --profile work login https://mail.google.com
MY_BROWSER_PROFILE=work my-browser open https://mail.google.com
```

Profiles live in the project, not in your home folder:

```
<project>/.my-browser/
  .gitignore                  "*": nothing in here is ever committed
  profiles/<name>/            the Chrome profile (cookies, storage)
  profiles/<name>.state/      my-browser's own files for that profile, and its start page
  recordings/<date>/<time>-<headless|headed>/
```

The project is the nearest folder above the current one that has a
`.my-browser` folder, else the git repository root, else the current folder.
`my-browser where` prints what it resolved to.

Only one browser can use a profile at a time (Chrome locks it). Give things that
run at the same time their own profiles.

### Settings

| Environment             | Default                  |                                                     |
| ----------------------- | ------------------------ | --------------------------------------------------- |
| `MY_BROWSER_PROFILE`    | `default`                | profile name, or a path to any profile folder       |
| `MY_BROWSER_HOME`       | found as above           | the `.my-browser` folder to use                     |
| `MY_BROWSER_RECORDINGS` | `.my-browser/recordings` | where recordings go; `off` for none                 |
| `MY_BROWSER_HEADED`     |                          | `1` runs in a visible window                        |
| `MY_BROWSER_REC_KEEP`   |                          | `1` keeps the raw frames after encoding (debugging) |

### Recordings

```
recordings/<date>/<time>-<mode>/
  tab-<n>.mp4      video of each tab, in real time from the session start
  events.log       +MM:SS  tab N  <url>
  commands.log     +MM:SS  <command>  -> exit N
```

The video is written when the browser closes; until then the raw frames sit in
`frames/`. If the browser dies before that, the next launch encodes them.

## Security

The profile holds live session cookies, which are as good as your passwords on
those sites. agent-browser runs Chrome with a mock keychain, so the cookies are
not protected by your macOS Keychain: anyone who can read the folder can use
your sessions. my-browser creates `.my-browser` readable only by you and ignored
by git. Don't copy it into backups, synced folders or other machines you don't
trust.

my-browser never types a password. Logging in is always done by you, by hand.

## Telling your agents

Copy [AGENTS.template.md](AGENTS.template.md) into your project's `AGENTS.md`
(or `CLAUDE.md`) and add the site's own limits.

## Development

```bash
bun i
bun run build    # dist/, which bin/my-browser runs
bun link         # put this checkout's my-browser on your PATH
bun run checks   # lint, type check, tests
```

See [AGENTS.md](AGENTS.md) for how the pieces fit together.
