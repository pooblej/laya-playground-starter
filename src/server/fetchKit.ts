/**
 * After pairing, fetch the playground's helper (laya.mjs) and its full instructions (LAYA.md) from PureAI.
 *
 * Why: the public starter carries only the pairing box. Everything the playground's AI needs to use the
 * owner's PC arrives once it is paired, into ~/.laya/ (outside the project, so it is never synced to
 * GitHub with the playground's code). Each request is signed with the playground's own key, the same
 * way scripts/laya.mjs signs its calls, so PureAI can hand the files only to paired, paid-up accounts.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PUREAI_FILE, pureaiConfig } from './pureaiConfig.ts';

const DIR = path.dirname(PUREAI_FILE);
const FILES = ['laya.mjs', 'LAYA.md'] as const;

export type KitState = 'ready' | 'missing' | 'fetching' | 'error';
let state: KitState = 'missing';
let lastError = '';

export function kitState() {
  if (state !== 'fetching') state = FILES.every((f) => fs.existsSync(path.join(DIR, f))) ? 'ready' : state === 'error' ? 'error' : 'missing';
  return { kit: state, kitError: state === 'error' ? lastError : '' };
}

async function signedGet(pathname: string): Promise<Buffer> {
  const cfg = pureaiConfig();
  if (!cfg) throw new Error('This playground is not paired yet.');
  const ts = String(Math.floor(Date.now() / 1000));
  const hash = crypto.createHash('sha256').update('').digest('hex');
  const sig = crypto.createHmac('sha256', cfg.key).update(['GET', pathname, ts, cfg.device, hash].join('\n')).digest('hex');
  const base = (cfg.server || 'https://www.pureai.cloud').replace(/\/+$/, '');
  if (!/^https:\/\//i.test(base) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(base)) {
    throw new Error('PureAI server URL must use HTTPS (or localhost for local development).');
  }
  const res = await fetch(base + pathname, {
    headers: { 'X-Lookout-Ts': ts, 'X-Lookout-Person': cfg.device, 'X-Lookout-Sig': sig },
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 401) throw new Error('This playground is no longer connected: disconnect and type a new code from the PureAI app.');
  if (res.status === 403) throw new Error('The Playground Agent needs PureAI Plus on this account.');
  if (res.status === 423) throw new Error('This playground is paused: resume it in the PureAI app, then try again.');
  if (!res.ok) throw new Error('PureAI said ' + res.status + ' for ' + pathname + '.');
  return Buffer.from(await res.arrayBuffer());
}

/** Download both files; each is written whole (temp file, then rename) so a broken download never half-replaces one. */
export async function fetchKit(): Promise<void> {
  if (state === 'fetching') return;
  state = 'fetching';
  try {
    fs.mkdirSync(DIR, { recursive: true });
    for (const name of FILES) {
      const data = await signedGet('/v1/start/pc/kit/' + name);
      if (!data.length) throw new Error('PureAI sent an empty ' + name + '.');
      const tmp = path.join(DIR, '.' + name + '.part');
      fs.writeFileSync(tmp, data);
      fs.renameSync(tmp, path.join(DIR, name));
    }
    state = 'ready';
    lastError = '';
  } catch (err) {
    state = 'error';
    lastError = err instanceof Error ? err.message : String(err);
  }
}

/** On start: a paired playground whose workspace lost the files gets them again. */
export function fetchKitIfMissing(): void {
  if (pureaiConfig() && kitState().kit !== 'ready') void fetchKit();
}
