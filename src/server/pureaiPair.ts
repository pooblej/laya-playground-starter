/**
 * PureAI pairing from the Laya page itself (no shell command needed).
 *
 * Why: AI Studio's agent refuses to download and run a helper, and nobody should have to type
 * commands to connect. The owner makes a code in the PureAI app ("Connect a playground") and types
 * it into the Pair Wizard; this server pairs with PureAI and saves the playground's key exactly
 * where `scripts/laya.mjs` and the relay already look (~/.laya/pureai.json, outside the project,
 * so GitHub sync never sees it). From then on the page's Run on PC, Gemini's `node scripts/laya.mjs`
 * and the relay all go through PureAI.
 *
 * A reset workspace loses ~/.laya but keeps ./.laya-device (the id only, not a secret): the page
 * can then ask PureAI to reconnect, and the owner taps Approve in their app.
 *
 * Safety: the routes in server.ts accept only the page's own requests (X-Laya-UI header) and are
 * off in published (production) builds, like the automatic pairing.
 */
import fs from 'fs';
import path from 'path';
import type { Request } from 'express';
import { PUREAI_FILE, isAllowedPureaiUrl, pureaiConfig } from './pureaiConfig.ts';

const PUREAI_URL = (process.env.LAYA_PUREAI_URL || 'https://www.pureai.cloud').replace(/\/+$/, '');
const DEVICE_FILE = path.join(process.cwd(), '.laya-device');
const ASK_MS = 10 * 60 * 1000;

let pending: { ask: string; poll: string; until: number } | null = null;

export function checkPageAccess(req: Request): string | null {
  if (req.headers['x-laya-ui'] !== '1') return 'Missing X-Laya-UI header.';
  if (process.env.NODE_ENV === 'production') return 'Pairing is off in published (production) builds.';
  return null;
}

function platform(): string {
  const e = process.env;
  if (e.REPL_ID || e.REPLIT_DEV_DOMAIN) return 'replit';
  if (e.CODESPACES) return 'codespaces';
  return 'aistudio';
}

function playgroundName(): string {
  const names: Record<string, string> = { aistudio: 'AI Studio', replit: 'Replit', codespaces: 'Codespaces' };
  return (names[platform()] + ' · ' + path.basename(process.cwd())).slice(0, 40);
}

function readDeviceId(): string {
  try {
    const id = fs.readFileSync(DEVICE_FILE, 'utf8').trim();
    return /^[0-9a-f]{16}$/.test(id) ? id : '';
  } catch {
    return '';
  }
}

function save(server: string, device: string, key: string) {
  const safeServer = typeof server === 'string' && isAllowedPureaiUrl(server) ? server.replace(/\/+$/, '') : '';
  if (!safeServer) {
    throw new Error('PureAI server URL must use HTTPS.');
  }
  const dir = path.dirname(PUREAI_FILE);
  fs.mkdirSync(dir, { recursive: true });
  const tmpFile = path.join(dir, `.pureai.json.${process.pid}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify({ server: safeServer, device, key }, null, 2), { mode: 0o600 });
  try {
    fs.chmodSync(tmpFile, 0o600);
  } catch {
    // Windows filesystems ignore POSIX chmod
  }
  fs.renameSync(tmpFile, PUREAI_FILE);
  try {
    fs.writeFileSync(DEVICE_FILE, device + '\n'); // the id only: lets a reset workspace ask to reconnect
  } catch {
    // a read-only project folder only loses the reconnect shortcut
  }
}

async function post(pathname: string, body: unknown) {
  if (!isAllowedPureaiUrl(PUREAI_URL)) {
    throw new Error('LAYA_PUREAI_URL must use HTTPS (or localhost for local development).');
  }
  let res: Response;
  try {
    res = await fetch(PUREAI_URL + pathname, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    throw new Error('Could not reach PureAI at ' + PUREAI_URL + ' (' + (err as Error).message + ').');
  }
  const data: any = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/** What the page shows: paired, or a reset workspace that can ask to reconnect, or neither. */
export function pureaiState() {
  return {
    paired: Boolean(pureaiConfig()),
    canReconnect: !pureaiConfig() && Boolean(readDeviceId()),
    waiting: Boolean(pending && pending.until > Date.now()),
    server: PUREAI_URL,
  };
}

export async function pairWithCode(raw: unknown): Promise<void> {
  const code = String(raw ?? '').replace(/[\s-]/g, '');
  if (!/^\d{6}$/.test(code)) throw new Error('Type the 6-digit code from the PureAI app ("Connect a playground").');
  const r = await post('/v1/start/pc/pair', { code, name: playgroundName(), platform: platform() });
  if (!r.ok || !r.data.key) throw new Error(r.data.error || 'PureAI said ' + r.status);
  if (r.data.role && r.data.role !== 'playground') {
    throw new Error('That is a code for a PC. In the PureAI app use "Connect a playground" instead.');
  }
  save(r.data.server || PUREAI_URL, r.data.device, r.data.key);
  pending = null;
}

export async function askToReconnect(): Promise<void> {
  const device = readDeviceId();
  if (!device) throw new Error('This workspace was never paired: type a code from the PureAI app instead.');
  const r = await post('/v1/start/pc/reconnect', { device, name: playgroundName() });
  if (!r.ok || !r.data.ask) throw new Error(r.data.error || 'PureAI said ' + r.status);
  pending = { ask: r.data.ask, poll: r.data.poll, until: Date.now() + ASK_MS };
}

/** waiting | approved | denied | expired | none */
export async function reconnectState(): Promise<string> {
  if (!pending) return 'none';
  if (pending.until < Date.now()) {
    pending = null;
    return 'expired';
  }
  let st: any = {};
  try {
    const res = await fetch(PUREAI_URL + '/v1/start/pc/reconnect/' + pending.ask, {
      headers: { 'X-Lpg-Poll': pending.poll },
      signal: AbortSignal.timeout(20_000),
    });
    st = await res.json().catch(() => ({}));
  } catch {
    return 'waiting';
  }
  if (st.state === 'approved' && st.key) {
    save(st.server || PUREAI_URL, st.device, st.key);
    pending = null;
    return 'approved';
  }
  if (st.state === 'denied' || st.state === 'expired') {
    pending = null;
    return st.state;
  }
  return 'waiting';
}

/** Forget this playground's key here (the owner can also remove it in the PureAI app). */
export function forgetPureai(): void {
  fs.rmSync(PUREAI_FILE, { force: true });
  pending = null;
}
