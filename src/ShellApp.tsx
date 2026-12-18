import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Smartphone } from 'lucide-react';
import { PureaiConnectCard, forgetPureai } from './components/PureaiConnectCard';

/**
 * The public starter's only page: where to get the PureAI app, the "Connect through PureAI" box, then a short
 * "what next" once paired. Choosing a PC, seeing tool logs and pausing devices are in the PureAI app.
 */
const PLAY_URL = 'https://play.google.com/store/apps/details?id=cloud.pureai.app';
const PLAY_BADGE = 'https://play.google.com/intl/en_gb/badges/static/images/badges/en_badge_web_generic.png';
const UI = { 'X-Laya-UI': '1' };

interface State {
  paired: boolean;
  kit: 'ready' | 'missing' | 'fetching' | 'error';
  kitError: string;
}

function GetTheApp() {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Smartphone className="h-4 w-4 text-blue-600 dark:text-blue-400" /> Get the PureAI app
      </p>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
        You need the app and <strong>PureAI Plus</strong> to get a connection code.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <a href={PLAY_URL} target="_blank" rel="noopener noreferrer" aria-label="Get it on Google Play">
          <img src={PLAY_BADGE} alt="Get it on Google Play" className="h-14" />
        </a>
        <span className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          iPhone and iPad: coming soon to the App Store
        </span>
      </div>
      <p className="mt-2 text-[10px] text-slate-400">Google Play and the Google Play logo are trademarks of Google LLC.</p>
    </section>
  );
}

export default function ShellApp() {
  const [state, setState] = useState<State | null>(null);
  const [notPaired, setNotPaired] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/laya/pureai/state', { headers: UI });
      const data = await res.json();
      if (res.ok && data.paired) {
        setState(data);
        setNotPaired(false);
      } else {
        setState(null);
        setNotPaired(true);
      }
    } catch {
      setNotPaired(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // While the helper is still arriving, check again every 3 s.
  useEffect(() => {
    if (state?.kit !== 'fetching') return;
    const t = setTimeout(() => void load(), 3000);
    return () => clearTimeout(t);
  }, [state, load]);

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <header className="flex items-center gap-3">
        <img src="/pureai-logo.png" alt="" className="h-9 w-9 rounded-lg" />
        <div>
          <h1 className="font-display text-lg font-semibold">Laya Playground Starter</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Let this playground's AI use your PC, through PureAI.</p>
        </div>
      </header>

      {notPaired && (
        <>
          <PureaiConnectCard onConnected={load} />
          <GetTheApp />
        </>
      )}

      {state && (
        <section className="rounded-xl border border-emerald-600 bg-white p-4 dark:border-emerald-500 dark:bg-slate-900">
          <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" /> This playground is connected to your PureAI account.
          </p>

          {state.kit === 'ready' ? (
            <>
              <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                Make sure the bridge is running on your PC, then ask the AI to do something on your PC. It follows{' '}
                <span className="font-mono">LAYA.md</span>.
              </p>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-100 p-3 font-mono text-xs dark:bg-slate-950">
                node ~/.laya/laya.mjs status
              </pre>
            </>
          ) : state.kit === 'error' ? (
            <div className="mt-2 text-sm">
              <p className="text-red-600 dark:text-red-400">{state.kitError || 'Could not get the helper from PureAI.'}</p>
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/laya/kit/retry', { method: 'POST', headers: UI });
                  await load();
                }}
                className="mt-2 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Try again
              </button>
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Getting the helper from PureAI…</p>
          )}

          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Pick which PC to use, see what each tool ran, or pause this playground in the PureAI app.
          </p>
          <button
            type="button"
            onClick={async () => {
              await forgetPureai();
              await load();
            }}
            className="mt-3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Disconnect this playground
          </button>
        </section>
      )}
    </main>
  );
}
