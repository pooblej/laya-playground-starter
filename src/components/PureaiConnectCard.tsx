import { useCallback, useEffect, useRef, useState } from 'react';
import { Link2 } from 'lucide-react';
import { CollapsibleSection } from './CollapsibleSection';

/**
 * Connect this playground through PureAI with a 6-digit code from the PureAI app ("Connect a playground").
 * The app's server pairs and keeps the key outside the project (src/server/pureaiPair.ts); nothing to run in a shell.
 * A reset workspace (key gone, .laya-device kept) asks the owner to approve it in their app instead.
 */
interface PureaiState {
  paired: boolean;
  canReconnect: boolean;
  waiting: boolean;
}

const UI = { 'X-Laya-UI': '1' };

export function PureaiConnectCard({
  onConnected,
  connected = false,
  embedded = false,
}: {
  onConnected: () => Promise<void>;
  connected?: boolean;
  embedded?: boolean;
}) {
  const [state, setState] = useState<PureaiState | null>(null);
  const [unavailable, setUnavailable] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(false);
  const polling = useRef(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/laya/pureai/state', { headers: UI });
      const data = await res.json();
      if (!res.ok) {
        setUnavailable(data.error || 'PureAI pairing is not available here.');
        return;
      }
      setState(data);
      if (data.waiting) setAsking(true);
    } catch (err) {
      setUnavailable(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // While the owner is asked to approve a reconnect, check every 3 s.
  useEffect(() => {
    if (!asking || polling.current) return;
    polling.current = true;
    let stop = false;
    const tick = async () => {
      while (!stop) {
        await new Promise((ok) => setTimeout(ok, 3000));
        if (stop) break;
        try {
          const res = await fetch('/api/laya/pureai/reconnect', { headers: UI });
          const data = await res.json();
          if (data.state === 'approved') {
            setAsking(false);
            await onConnected();
            break;
          }
          if (data.state === 'denied') {
            setError('The owner denied it. Make a new code in the PureAI app ("Connect a playground").');
            setAsking(false);
            break;
          }
          if (data.state === 'expired' || data.state === 'none') {
            setError('Nobody approved in time. Ask again, or type a new code.');
            setAsking(false);
            break;
          }
        } catch {
          // keep waiting: the preview server may be restarting
        }
      }
      polling.current = false;
    };
    void tick();
    return () => {
      stop = true;
    };
  }, [asking, onConnected]);

  const pair = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/laya/pureai/pair', {
        method: 'POST',
        headers: { ...UI, 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Pairing did not work.');
      setCode('');
      setState((prev) => (prev ? { ...prev, paired: true, canReconnect: false, waiting: false } : prev));
      await onConnected();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const askAgain = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/laya/pureai/reconnect', { method: 'POST', headers: UI });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not ask PureAI.');
      setAsking(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (unavailable) {
    if (embedded) {
      return <p className="text-xs text-slate-600 dark:text-slate-400">{unavailable}</p>;
    }
    return (
      <CollapsibleSection
        title="Connect through PureAI"
        meta="Unavailable"
        icon={<Link2 className="h-4 w-4 text-slate-400" />}
        connected={connected}
      >
        <p className="text-xs text-slate-600 dark:text-slate-400">{unavailable}</p>
      </CollapsibleSection>
    );
  }

  if (!state) {
    return embedded ? (
      <p className="text-xs text-slate-500 dark:text-slate-400">Checking PureAI pairing…</p>
    ) : null;
  }

  if (state.paired) {
    if (embedded) {
      return (
        <p className="text-xs leading-relaxed text-emerald-800 dark:text-emerald-400">
          This playground is paired with PureAI. Waiting for your PC installer (Step 1) to connect…
        </p>
      );
    }
    return null;
  }

  const body = (
    <>
      <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
        In the PureAI app tap <strong>Connect a playground</strong> and type the 6-digit code here. No tunnel, token, or secrets.
      </p>

      {asking ? (
        <p className="mt-3 rounded-md bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
          Waiting for you to tap <strong>Approve</strong> in the PureAI app…
        </p>
      ) : (
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void pair();
          }}
        >
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            aria-label="6-digit code from the PureAI app"
            className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-base tracking-widest text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? 'Connecting…' : 'Connect'}
          </button>
          {state.canReconnect && (
            <button
              type="button"
              onClick={() => void askAgain()}
              disabled={busy}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              This workspace was reset: ask to reconnect
            </button>
          )}
        </form>
      )}
      {error && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
    </>
  );

  if (embedded) return body;

  return (
    <CollapsibleSection
      title="Connect through PureAI"
      meta="6-digit pairing code · No tunnel or secrets"
      icon={<Link2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
      borderTone="blue"
      connected={connected}
    >
      {body}
    </CollapsibleSection>
  );
}

/** "Forget this PureAI connection" for the connected card. */
export async function forgetPureai(): Promise<void> {
  await fetch('/api/laya/pureai/forget', { method: 'POST', headers: UI });
}
