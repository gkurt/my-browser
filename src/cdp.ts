// A minimal Chrome DevTools Protocol client over the browser's WebSocket.

export interface TargetInfo {
  targetId: string;
  type: string;
  url: string;
}

/** The events the helpers listen to, by method. */
interface Events {
  'Target.attachedToTarget': { sessionId: string; targetInfo: TargetInfo; waitingForDebugger: boolean };
  'Target.targetInfoChanged': { targetInfo: TargetInfo };
  'Target.targetDestroyed': { targetId: string };
  'Page.screencastFrame': { sessionId: number; data: string };
}

export type CdpEvent = { [M in keyof Events]: { method: M; params: Events[M]; sessionId?: string } }[keyof Events];

interface Message {
  id?: number;
  result?: unknown;
  error?: { message: string };
  method?: string;
  params?: unknown;
  sessionId?: string;
}

interface Pending {
  method: string;
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
}

export interface Cdp {
  ws: WebSocket;
  /** Resolves once the socket is open; rejects if it errors or closes first. */
  opened: Promise<void>;
  /** Sends a command; the caller names the type of its result. */
  send: <T = unknown>(method: string, params?: object, sessionId?: string) => Promise<T>;
}

export function connect(url: string, onEvent: (event: CdpEvent) => void = () => {}): Cdp {
  const ws = new WebSocket(url);
  let nextId = 0;
  const pending = new Map<number, Pending>();

  ws.addEventListener('message', (e) => {
    const msg: Message = JSON.parse(String(e.data));
    if (msg.id === undefined) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Chrome sends each method with its own params
      if (msg.method !== undefined) onEvent(msg as CdpEvent);
      return;
    }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
    else p.resolve(msg.result);
  });

  const opened = new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => resolve());
    ws.addEventListener('error', () => reject(new Error(`can't connect to ${url}`)));
    ws.addEventListener('close', () => reject(new Error(`connection to ${url} closed`)));
  });
  // Callers that never await `opened` shouldn't crash on a rejection they ignore.
  opened.catch(() => {});

  const send = <T = unknown>(method: string, params: object = {}, sessionId?: string) =>
    new Promise<T>((resolve, reject) => {
      const id = ++nextId;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Chrome's reply to `method` has the shape the caller names
      pending.set(id, { method, resolve: (result) => resolve(result as T), reject });
      ws.send(JSON.stringify({ id, method, params, ...(sessionId !== undefined && { sessionId }) }));
    });

  return { ws, opened, send };
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
