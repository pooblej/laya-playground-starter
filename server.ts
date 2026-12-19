/**
 * Laya Playground Starter: the public shell.
 *
 * It does one job: pair this playground with the owner's PureAI account using a 6-digit code from the
 * PureAI app. Once paired it fetches the helper and its instructions into ~/.laya/ (src/server/fetchKit.ts),
 * so the playground's AI can reach the owner's PC with `node ~/.laya/laya.mjs`.
 * Everything else (choosing a PC, tool logs, pausing devices) lives in the PureAI app.
 */
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  askToReconnect,
  checkPageAccess,
  forgetPureai,
  pairWithCode,
  pureaiState,
  reconnectState,
} from './src/server/pureaiPair.ts';
import { fetchKit, fetchKitIfMissing, kitState } from './src/server/fetchKit.ts';

const PORT = 3000;

async function main() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'laya-playground-starter' });
  });

  // Every pairing route accepts only the page's own requests, and is off in published builds.
  const guard: express.RequestHandler = (req, res, next) => {
    const denied = checkPageAccess(req);
    if (denied) {
      res.status(403).json({ error: denied });
      return;
    }
    next();
  };
  const fail = (res: express.Response, status: number, error: unknown) =>
    res.status(status).json({ error: error instanceof Error ? error.message : String(error) });

  app.get('/api/laya/pureai/state', guard, (_req, res) => {
    res.json({ ...pureaiState(), ...kitState() });
  });

  app.post('/api/laya/pureai/pair', guard, async (req, res) => {
    try {
      await pairWithCode(req.body?.code);
      await fetchKit();
      res.json({ ok: true, ...kitState() });
    } catch (error) {
      fail(res, 400, error);
    }
  });

  app.post('/api/laya/pureai/reconnect', guard, async (_req, res) => {
    try {
      await askToReconnect();
      res.json({ ok: true, state: 'waiting' });
    } catch (error) {
      fail(res, 400, error);
    }
  });

  app.get('/api/laya/pureai/reconnect', guard, async (_req, res) => {
    const state = await reconnectState();
    if (state === 'approved') await fetchKit();
    res.json({ state });
  });

  app.post('/api/laya/kit/retry', guard, async (_req, res) => {
    await fetchKit();
    res.json(kitState());
  });

  app.post('/api/laya/pureai/forget', guard, (_req, res) => {
    forgetPureai();
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  fetchKitIfMissing();

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Laya Playground Starter on http://localhost:${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; shutting down gracefully...`);
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

void main();
