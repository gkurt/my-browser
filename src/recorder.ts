// Records a browser session for later review: every page's screen as Chrome's
// screencast delivers it, and every URL change. Frames go straight to disk, so
// whatever happens to the browser, everything up to that moment is kept. When the
// browser closes, the frames are encoded into one video per tab.
//
// Usage: recorder.mjs <browser-ws-url> <session-dir>   record until the browser closes
//        recorder.mjs --encode <session-dir>           encode frames left by a killed recorder
//
// Session dir layout:
//   frames/<ms since start>-<tab>.jpg   raw frames (deleted once encoded)
//   events.log                          "+MM:SS  <tab>  <url>" per navigation
//   tab-<tab>.mp4                       the video, one per tab, real-time pacing
//   recorder.pid                        present while recording

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { type CdpEvent, connect } from './cdp.ts';

const MAX_WIDTH = 1280;
const MAX_HEIGHT = 1280;
const FPS = 12;

const stamp = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `+${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

interface Frame {
  t: number;
  file: string;
}

// One video per tab. Each frame is held until the next one arrives, so the video
// runs in real time and its clock matches events.log and commands.log.
function encode(dir: string) {
  const framesDir = path.join(dir, 'frames');
  if (!fs.existsSync(framesDir)) return;
  const byTab = new Map<string, Frame[]>();
  for (const name of fs.readdirSync(framesDir).sort((a, b) => Number.parseInt(a) - Number.parseInt(b))) {
    const m = /^(\d+)-(\w+)\.jpg$/.exec(name);
    if (!m?.[1] || !m[2]) continue;
    const frames = byTab.get(m[2]) ?? [];
    frames.push({ t: Number(m[1]), file: path.join(framesDir, name) });
    byTab.set(m[2], frames);
  }
  // Hold the last frame until the browser closed (absent if the recorder was killed).
  const endedFile = path.join(dir, 'ended');
  const ended = fs.existsSync(endedFile) ? Number(fs.readFileSync(endedFile, 'utf8')) : 0;
  const keep = process.env['MY_BROWSER_REC_KEEP'] !== undefined;
  let ok = true;
  for (const [tab, frames] of byTab) {
    const first = frames[0];
    const last = frames.at(-1);
    if (!first || !last) continue;
    const list = path.join(dir, `tab-${tab}.ffconcat`);
    const end = ended > 0 ? ended : last.t + 1000;
    const lines = ['ffconcat version 1.0'];
    for (const [i, f] of frames.entries()) {
      const next = frames[i + 1]?.t ?? end;
      lines.push(`file '${f.file}'`, `duration ${((next - f.t) / 1000).toFixed(3)}`);
    }
    // ffmpeg guesses the final entry's length from the gap before it, so repeat
    // the last frame to give the real last frame its own duration, and cut the
    // video at the session end (-t below).
    lines.push(`file '${last.file}'`);
    fs.writeFileSync(list, `${lines.join('\n')}\n`);
    // Fit every frame into the first one's size (the encoder needs one size; a
    // resized window changes it), and start the video at the session start rather
    // than at the tab's first frame.
    const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', first.file]);
    const [w, h] = String(probe.stdout)
      .trim()
      .split(',')
      .map((n) => Math.floor(Number(n) / 2) * 2);
    const offset = (first.t / 1000).toFixed(3);
    const out = path.join(dir, `tab-${tab}.mp4`);
    // prettier-ignore
    const r = spawnSync('ffmpeg', [
      '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list,
      // Constant frame rate: variable-rate MP4s get a wrong duration in their
      // metadata, so players cut them short.
      '-vf', `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,tpad=start_duration=${offset}:color=black,fps=${FPS}`,
      '-t', (end / 1000).toFixed(3),
      '-c:v', 'libx264', '-crf', '30', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', out,
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    // MY_BROWSER_REC_KEEP=1 keeps the frames and frame lists, for debugging the encoder.
    if (r.status === 0) {
      if (!keep) fs.rmSync(list);
    } else {
      ok = false;
      fs.appendFileSync(path.join(dir, 'recorder.log'), `encode tab ${tab} failed: ${String(r.stderr)}\n`);
    }
  }
  if (ok && !keep) fs.rmSync(framesDir, { recursive: true, force: true });
}

if (process.argv[2] === '--encode') {
  encode(process.argv[3] ?? '');
  process.exit(0);
}

const [wsUrl = '', dir = ''] = process.argv.slice(2);
const framesDir = path.join(dir, 'frames');
fs.mkdirSync(framesDir, { recursive: true });
fs.writeFileSync(path.join(dir, 'recorder.pid'), String(process.pid));
const t0 = Date.now();
const tabs = new Map<string, string>(); // targetId -> short tab name
const tabName = (targetId: string) => {
  const known = tabs.get(targetId);
  if (known !== undefined) return known;
  const name = String(tabs.size + 1);
  tabs.set(targetId, name);
  return name;
};
const lastUrl = new Map<string, string>();
const event = (targetId: string, url: string) => {
  // Chrome's own UI (new-tab page, omnibox popup) isn't browsing.
  if (url.startsWith('chrome://') || lastUrl.get(targetId) === url) return;
  lastUrl.set(targetId, url);
  fs.appendFileSync(path.join(dir, 'events.log'), `${stamp(Date.now() - t0)}  tab ${tabName(targetId)}  ${url}\n`);
};

const sessionTarget = new Map<string, string>(); // sessionId -> targetId

const cdp = connect(wsUrl, onEvent);
// Nothing waits on replies here: a frame or a target can vanish at any moment.
const fire = (method: string, params?: object, sessionId?: string) => {
  cdp.send(method, params, sessionId).catch(() => {});
};

function onEvent(msg: CdpEvent) {
  switch (msg.method) {
    case 'Target.attachedToTarget': {
      const p = msg.params;
      if (p.targetInfo.type !== 'page') return;
      const { targetId, url } = p.targetInfo;
      sessionTarget.set(p.sessionId, targetId);
      event(targetId, url);
      fire('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: MAX_WIDTH, maxHeight: MAX_HEIGHT }, p.sessionId);
      return;
    }
    case 'Page.screencastFrame': {
      const p = msg.params;
      fire('Page.screencastFrameAck', { sessionId: p.sessionId }, msg.sessionId);
      const targetId = msg.sessionId === undefined ? undefined : sessionTarget.get(msg.sessionId);
      if (targetId === undefined) return;
      const file = path.join(framesDir, `${Date.now() - t0}-${tabName(targetId)}.jpg`);
      fs.writeFile(file, Buffer.from(p.data, 'base64'), () => {});
      return;
    }
    case 'Target.targetInfoChanged': {
      const { targetInfo } = msg.params;
      if (targetInfo.type === 'page') event(targetInfo.targetId, targetInfo.url);
      return;
    }
    case 'Target.targetDestroyed': {
      const { targetId } = msg.params;
      if (lastUrl.has(targetId)) event(targetId, '(tab closed)');
    }
  }
}

cdp.ws.addEventListener('open', () => {
  fire('Target.setDiscoverTargets', { discover: true });
  fire('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
});
cdp.ws.addEventListener('close', () => {
  // Let in-flight frame writes land before encoding.
  setTimeout(() => {
    fs.writeFileSync(path.join(dir, 'ended'), String(Date.now() - t0));
    fs.appendFileSync(path.join(dir, 'events.log'), `${stamp(Date.now() - t0)}  browser closed\n`);
    encode(dir);
    fs.rmSync(path.join(dir, 'recorder.pid'), { force: true });
    process.exit(0);
  }, 500);
});
