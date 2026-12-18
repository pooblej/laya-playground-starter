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

export function pureaiConfig(): PureaiConfig | null {
  try {
    const c = JSON.parse(fs.readFileSync(PUREAI_FILE, 'utf8'));
    return c && typeof c.device === 'string' && typeof c.key === 'string' ? c : null;
  } catch {
    return null;
  }
}
