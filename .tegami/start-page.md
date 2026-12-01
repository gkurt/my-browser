---
packages:
  'my-browser': minor
---

### `my-browser start-page <url>` sets a page that `login` and a bare `open` go to

It's kept per profile; `my-browser start-page` prints it, `--clear` removes it, and `my-browser where` shows it. A URL after `login` or `open` still wins. Without one, `login` opens a blank page as before, and a bare `open` stops and says how to set it.
