## The browser

This project uses a real, logged-in account through `my-browser`. Everything you
do there should look like the owner using the site themselves, at a person's
pace. Losing the account to a lock or ban is far worse than a task taking longer.

Always go through `my-browser`, never `agent-browser` directly. It uses the
logged-in profile in `.my-browser/` and makes headless Chrome look like normal
Chrome.

```bash
my-browser open https://example.com   # any agent-browser command works
my-browser snapshot -i
my-browser stop                       # when you're done
```

- Logged out, or the site asks for a password, a 2FA code or "verify it's you"?
  Stop and ask the owner to run `my-browser login <url>` and log in themselves.
  Never type credentials.
- CAPTCHA, "unusual activity" or a rate-limit notice? Stop everything, report
  what you saw, and don't retry today. Never try to solve or get around it.
- One browser at a time, one tab.
- Never touch `.my-browser/`: don't read, copy, edit or delete anything in it.
  Recordings of every session are kept there; when you finish a task, say which
  session folder it's in (`my-browser where` shows where they go).

### Pace

Pause with the browser, for random durations. People are never evenly spaced.

```bash
my-browser wait $((1500 + RANDOM % 3500))   # 1.5-5s: between ordinary actions
my-browser wait $((4000 + RANDOM % 8000))   # 4-12s: after a page loads, before acting
```

- After opening a page, pause as if reading it before you click anything. Long
  pages deserve 10-30s.
- Before submitting anything you wrote, pause as if re-reading it (5-15s).
- Every 10-15 actions, take a longer break (30-90s), or just scroll.
- Never fire commands back to back: no `batch` of clicks, no loops over a list
  without pauses between each.

### Moving around

- Get places by clicking, the way a person would. Typing a URL is fine now and
  then, but not for every step.
- Scroll in small, uneven steps with pauses, then wait:
  `my-browser scroll down $((300 + RANDOM % 500))`. Never `mouse wheel`,
  `scrollintoview`, `press PageDown` or JavaScript scrolling.
- Move the mouse now and then, inside the window (1200 wide):
  `my-browser mouse move $((200 + RANDOM % 800)) $((150 + RANDOM % 600)) --human`
- Hover over things before clicking them sometimes.

### Typing

- Click the field, then `my-browser keyboard type "..."`. It types with real key
  presses at a human pace.
- Never use `fill`, `type <sel>`, `keyboard inserttext` or `press` for text.
  `press` is only for single keys like Enter or Escape.
- Type long text in a few chunks with short waits between.

### Ask first

Anything that posts, sends, buys, deletes, follows or changes settings: show the
owner exactly what you're about to do and wait for a yes. Reading needs no
approval.
