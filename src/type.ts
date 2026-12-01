// Types text into the focused element of the page the way a hand on a keyboard
// does.
//
// agent-browser's `keyboard type` fires only input events, every key in the same
// millisecond and with no keydown or keyup, which no keyboard produces. This
// sends real key events over CDP instead, as a US Mac keyboard would: keydown,
// keypress, input and keyup per key, each key held down for a moment, Shift
// pressed for capitals and symbols, about 35-40 words a minute with quicker keys
// inside a word, a beat between words, a longer one after punctuation, a pause to
// think now and then, and the odd typo fixed with Backspace. Characters without a
// key on that keyboard (emoji, accented letters) go in the way the emoji picker or
// an input method inserts them.
//
// Usage: type.mjs <browser-ws-url> <page-url> <text>

import { connect, messageOf, sleep, type TargetInfo } from './cdp.ts';
import { KEYS, neighbour } from './keys.ts';

const [wsUrl = '', pageUrl = '', text = ''] = process.argv.slice(2);

const between = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));

const SHIFT = 8;

async function main() {
  const browser = connect(wsUrl);
  await browser.opened;
  const { targetInfos } = await browser.send<{ targetInfos: TargetInfo[] }>('Target.getTargets');
  const pages = targetInfos.filter((t) => t.type === 'page');
  const page = pages.find((t) => t.url === pageUrl) ?? (pages.length === 1 ? pages[0] : undefined);
  if (!page) throw new Error(`no tab at ${pageUrl}`);
  const { sessionId } = await browser.send<{ sessionId: string }>('Target.attachToTarget', { targetId: page.targetId, flatten: true });
  const input = (params: object) => browser.send('Input.dispatchKeyEvent', params, sessionId);

  // One key, held down for a moment, with Shift around it if it needs one.
  async function press(key: string, code: string, vk: number, keyText: string, shift: boolean) {
    if (shift) {
      await input({ type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: SHIFT, location: 1 });
      await sleep(between(30, 90));
    }
    const modifiers = shift ? SHIFT : 0;
    const base = { key, code, windowsVirtualKeyCode: vk, modifiers };
    await input(keyText ? { type: 'keyDown', text: keyText, unmodifiedText: keyText, ...base } : { type: 'rawKeyDown', ...base });
    await sleep(between(50, 120));
    await input({ type: 'keyUp', ...base });
    if (shift) {
      await sleep(between(20, 70));
      await input({ type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 0, location: 1 });
    }
  }

  async function type(c: string) {
    if (c === '\n') return press('Enter', 'Enter', 13, '\r', false);
    const k = KEYS.get(c);
    if (k) return press(c, k.code, k.vk, c, k.shift);
    await browser.send('Input.insertText', { text: c }, sessionId);
  }

  // Code points, so an emoji goes in whole rather than as two halves.
  let prev = '';
  for (const [i, c] of Array.from(text).entries()) {
    if (i > 0) {
      let gap = between(60, 190);
      if (prev === ' ') gap += between(60, 260);
      else if ('.,!?:;'.includes(prev)) gap += between(200, 600);
      else if (prev === '\n') gap += between(400, 1200);
      if (Math.random() < 1 / 18) gap += between(400, 1200);
      await sleep(gap);
    }
    // Now and then a finger hits the key next door, notices, and fixes it.
    const slip = /[a-z]/i.test(c) && Math.random() < 1 / 45 ? neighbour(c) : null;
    if (slip !== null) {
      await type(slip);
      await sleep(between(250, 700));
      await press('Backspace', 'Backspace', 8, '', false);
      await sleep(between(120, 300));
    }
    await type(c);
    prev = c;
  }
  browser.ws.close();
}

main().catch((e: unknown) => {
  console.error(`my-browser type: ${messageOf(e)}`);
  process.exit(1);
});
