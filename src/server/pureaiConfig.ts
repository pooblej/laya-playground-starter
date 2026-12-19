/**
 * Where this playground keeps its PureAI pairing, and how to read it.
 *
 * Why its own file: the public starter (shell/) pairs with only this and pureaiPair.ts, without the
 * relay. The key lives in ~/.laya/pureai.json, outside the project, so GitHub sync never sees it.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

/** Written by `node laya.mjs pair <code>` or the page's Connect box when this playground is paired through PureAI. */
export const PUREAI_FILE = path.join(os.homedir(), '.laya', 'pureai.json');

export type PureaiConfig = { server: string; device: string; key: string };

/** Allow HTTPS anywhere, or HTTP only on loopback for local development/testing. */
export function isAllowedPureaiUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.username || parsed.password) return false;
    if (parsed.protocol === 'https:') return Boolean(parsed.hostname);
    if (parsed.protocol === 'http:') {
      return ['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname.toLowerCase()); // URL keeps IPv6 hosts in brackets
    }
    return false;
  } catch {
    return false;
  }
}

export function pureaiConfig(): PureaiConfig | null {
  try {
    const c = JSON.parse(fs.readFileSync(PUREAI_FILE, 'utf8'));
    if (!c || typeof c.device !== 'string' || typeof c.key !== 'string') return null;
    if (c.server && (typeof c.server !== 'string' || !isAllowedPureaiUrl(c.server))) return null;
    return c;
  } catch {
    return null;
  }
}
