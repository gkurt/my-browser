## my-browser@0.2.0

### `my-browser start-page <url>` sets a page that `login` and a bare `open` go to

It's kept per profile; `my-browser start-page` prints it, `--clear` removes it, and `my-browser where` shows it. A URL after `login` or `open` still wins. Without one, `login` opens a blank page as before, and a bare `open` stops and says how to set it.

## my-browser@0.1.0

### First release: agent-browser on a logged-in Chrome profile that looks and acts like you

`my-browser login <url>` opens a visible window to log in by hand; every later command runs headless on the same profile, with headed Chrome's fingerprint, real key presses and mouse-wheel scrolling, and a recording of the session. Profiles live in the project, in `.my-browser/profiles/<name>`.
