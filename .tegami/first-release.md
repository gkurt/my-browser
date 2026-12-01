---
packages:
  'my-browser': minor
---

### First release: agent-browser on a logged-in Chrome profile that looks and acts like you

`my-browser login <url>` opens a visible window to log in by hand; every later command runs headless on the same profile, with headed Chrome's fingerprint, real key presses and mouse-wheel scrolling, and a recording of the session. Profiles live in the project, in `.my-browser/profiles/<name>`.
