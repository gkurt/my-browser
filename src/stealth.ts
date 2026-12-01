// Keeps headless Chrome's client hints identical to headed Chrome for as long as
// the browser runs.
//
// bin/my-browser-chrome launches headless Chrome with --user-agent set to the real
// Chrome string (headless says "HeadlessChrome"). That flag is the only way to
// reach service workers, but it also blanks the high-entropy client hints
// (navigator.userAgentData, sec-ch-ua-full-version-list, ...). This puts them
// back: it re-applies the same user-agent *with* the real client-hint metadata
// on every page, frame and worker, before their scripts run.
//
// Overrides live on our CDP sessions, so this process must stay alive while the
// browser runs; it exits on its own when the browser closes.
//
// Usage: stealth.mjs <browser-ws-url> <state-dir> <chrome-path>

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { type CdpEvent, connect, messageOf, sleep, type TargetInfo } from './cdp.ts';

const [wsUrl = '', stateDir = '', chromePath = ''] = process.argv.slice(2);
const readyFile = path.join(stateDir, 'stealth.ready');

const log = (...a: string[]) => fs.appendFileSync(path.join(stateDir, 'stealth.log'), `${new Date().toISOString()} ${a.join(' ')}\n`);

interface Brand {
  brand: string;
  version: string;
}

interface UserAgentMetadata {
  brands: Brand[];
  fullVersionList: Brand[];
  fullVersion: string;
  platform: string;
  platformVersion: string;
  architecture: string;
  model: string;
  mobile: boolean;
  bitness: string;
  wow64: boolean;
  formFactors: string[];
}

// The real client-hint values, cached per Chrome version. The session browser
// can't tell us (its --user-agent flag blanks them), so ask a throwaway headless
// Chrome without the flag, on a localhost page (high-entropy hints only exist
// in secure contexts).
async function readMetadata(version: string): Promise<UserAgentMetadata> {
  const cacheFile = path.join(stateDir, `ua-metadata-${version}.json`);
  if (fs.existsSync(cacheFile)) {
    const cached: UserAgentMetadata = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    return cached;
  }

  const server = http.createServer((_, res) => res.end('<!doctype html><title>probe</title>'));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'my-browser-probe-'));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('probe server has no port');
  const serverPort = address.port;
  const chrome = spawn(
    chromePath,
    ['--headless', '--remote-debugging-port=0', `--user-data-dir=${dataDir}`, '--no-first-run', `http://127.0.0.1:${serverPort}/`],
    { stdio: 'ignore' },
  );
  try {
    const portFile = path.join(dataDir, 'DevToolsActivePort');
    for (let i = 0; !fs.existsSync(portFile) || !fs.readFileSync(portFile, 'utf8').includes('\n'); i++) {
      if (i > 100) throw new Error('probe Chrome never started');
      await sleep(100);
    }
    const [port, wsPath] = fs.readFileSync(portFile, 'utf8').trim().split('\n');
    const probe = connect(`ws://127.0.0.1:${port}${wsPath}`);
    await probe.opened;
    const { targetInfos } = await probe.send<{ targetInfos: TargetInfo[] }>('Target.getTargets');
    const page = targetInfos.find((t) => t.type === 'page');
    if (!page) throw new Error('probe Chrome has no page');
    const { sessionId } = await probe.send<{ sessionId: string }>('Target.attachToTarget', { targetId: page.targetId, flatten: true });
    const evaluate = async <T>(expression: string) =>
      (await probe.send<{ result: { value: T } }>('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId))
        .result.value;
    for (let i = 0; !(await evaluate<boolean>(`location.protocol === 'http:' && document.readyState === 'complete'`)); i++) {
      if (i > 100) throw new Error('probe page never loaded');
      await sleep(50);
    }
    const v = await evaluate<
      Omit<UserAgentMetadata, 'fullVersion'> & { uaFullVersion: string }
    >(`navigator.userAgentData.getHighEntropyValues(
      ['architecture', 'bitness', 'formFactors', 'fullVersionList', 'model', 'platformVersion', 'uaFullVersion', 'wow64'])`);
    if ((v.brands?.length ?? 0) === 0 || (v.fullVersionList?.length ?? 0) === 0)
      throw new Error(`probe returned no brands: ${JSON.stringify(v)}`);
    probe.ws.close();
    const md: UserAgentMetadata = {
      brands: v.brands,
      fullVersionList: v.fullVersionList,
      fullVersion: v.uaFullVersion,
      platform: v.platform,
      platformVersion: v.platformVersion,
      architecture: v.architecture,
      model: v.model,
      mobile: v.mobile,
      bitness: v.bitness,
      wow64: v.wow64,
      formFactors: v.formFactors,
    };
    fs.writeFileSync(cacheFile, JSON.stringify(md, null, 2));
    return md;
  } finally {
    // Let Chrome finish writing its profile before deleting it.
    const exited = new Promise((r) => chrome.once('exit', r));
    chrome.kill();
    await Promise.race([exited, sleep(5000)]);
    server.close();
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5 });
  }
}

let override: { userAgent: string; userAgentMetadata: UserAgentMetadata } | undefined;

const { ws, send, opened } = connect(wsUrl, (msg: CdpEvent) => {
  if (msg.method === 'Target.attachedToTarget') onAttached(msg.params).catch((err: unknown) => log('attach error', messageOf(err)));
});
ws.addEventListener('close', () => {
  fs.rmSync(readyFile, { force: true });
  process.exit(0);
});

type AttachedToTarget = Extract<CdpEvent, { method: 'Target.attachedToTarget' }>['params'];

async function onAttached({ sessionId, targetInfo, waitingForDebugger }: AttachedToTarget) {
  const { type } = targetInfo;
  const resume = async () => {
    if (waitingForDebugger) await send('Runtime.runIfWaitingForDebugger', {}, sessionId).catch(() => {});
  };
  if (type === 'page' || type === 'iframe') {
    try {
      await send('Emulation.setUserAgentOverride', override, sessionId);
      // Catch this page's own workers and out-of-process iframes.
      await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sessionId);
    } catch (err) {
      log(`patch ${type} failed:`, messageOf(err));
    }
    return resume();
  }
  // A paused service worker doesn't answer until it's resumed, so don't wait
  // for the reply; the override is queued ahead of the resume either way.
  if (type.endsWith('worker'))
    send('Network.setUserAgentOverride', override, sessionId).catch((err: unknown) => log(`patch ${type} failed:`, messageOf(err)));
  return resume();
}

try {
  await opened;
  const version = await send<{ userAgent: string; product: string }>('Browser.getVersion');
  const userAgent = version.userAgent.replace('HeadlessChrome/', 'Chrome/');
  override = { userAgent, userAgentMetadata: await readMetadata(version.product.split('/')[1] ?? '') };
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  fs.writeFileSync(readyFile, String(process.pid));
  log('ready', userAgent);
} catch (err) {
  log('startup failed:', messageOf(err));
  process.exit(1);
}
