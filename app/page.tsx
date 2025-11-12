"use client";

import { useEffect, useState } from "react";

type SchedulerStatus = {
  apiUrl: string;
  intervalMinutes: number;
  started: boolean;
  inFlight: boolean;
  nextRun: string | null;
  lastRun: string | null;
  lastStatus: number | null;
  lastError: string | null;
};

const POLL_INTERVAL_MS = 10_000;

type TriggerResponse = {
  triggered: boolean;
  message: string;
};

async function fetchSchedulerStatus(): Promise<SchedulerStatus> {
  const response = await fetch("/api/scheduler/status", {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Status request failed with ${response.status}`);
  }
  return (await response.json()) as SchedulerStatus;
}

export default function Home() {
  const [status, setStatus] = useState<SchedulerStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [runLoading, setRunLoading] = useState(false);
  const [runSuccess, setRunSuccess] = useState<string | null>(null);
  const [runFailure, setRunFailure] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    let timerId: ReturnType<typeof setInterval> | undefined;

    async function loadStatus() {
      try {
        const data = await fetchSchedulerStatus();
        if (!ignore) {
          setStatus(data);
          setError(null);
          setLoading(false);
        }
      } catch (err) {
        if (!ignore) {
          const message =
            err instanceof Error ? err.message : JSON.stringify(err);
          setError(message);
          setLoading(false);
        }
      }
    }

    void loadStatus();
    timerId = setInterval(loadStatus, POLL_INTERVAL_MS);

    return () => {
      ignore = true;
      if (timerId) clearInterval(timerId);
    };
  }, []);

  async function handleRunNow() {
    setRunLoading(true);
    setRunSuccess(null);
    setRunFailure(null);

    try {
      const response = await fetch("/api/scheduler/run", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      });

      let payload: TriggerResponse | null = null;
      try {
        payload = (await response.json()) as TriggerResponse;
      } catch {
        // ignore JSON parse errors
      }

      if (!response.ok || !payload?.triggered) {
        const message =
          payload?.message ?? `Manual run failed with ${response.status}`;
        throw new Error(message);
      }

      setRunSuccess(payload.message);

      try {
        const updated = await fetchSchedulerStatus();
        setStatus(updated);
        setError(null);
        setLoading(false);
      } catch (statusErr) {
        const message =
          statusErr instanceof Error
            ? statusErr.message
            : JSON.stringify(statusErr);
        setRunFailure(`Run succeeded but status fetch failed: ${message}`);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : JSON.stringify(err);
      setRunFailure(message);
    } finally {
      setRunLoading(false);
    }
  }

  function formatDateTime(value: string | null) {
    if (!value) return "-";
    try {
      return new Date(value).toLocaleString();
    } catch {
      return value;
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-zinc-950 px-6 py-12 text-center text-zinc-50">
      <h1 className="text-3xl font-semibold">Automatic Update Service</h1>
      <p className="max-w-xl text-lg text-zinc-300">
        This service calls your API automatically. Right now it is set to run
        every two minutes so you can test it quickly. Keep the server running
        and it will fire again at the time shown below.
      </p>

      <section className="w-full max-w-md rounded-3xl border border-white/10 bg-zinc-900 px-6 py-6 text-left shadow-lg shadow-black/30">
        <h2 className="text-lg font-semibold text-zinc-100">Scheduler status</h2>
        {loading ? (
          <p className="mt-3 text-sm text-zinc-400">Loading status…</p>
        ) : error ? (
          <p className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">
            {error}
          </p>
        ) : status ? (
          <>
            <dl className="mt-4 space-y-3 text-sm text-zinc-300">
              <div>
                <dt className="font-medium text-zinc-400">API URL</dt>
                <dd className="break-all text-zinc-100">{status.apiUrl}</dd>
              </div>
              <div>
                <dt className="font-medium text-zinc-400">Interval</dt>
                <dd>{status.intervalMinutes} minutes</dd>
              </div>
              <div>
                <dt className="font-medium text-zinc-400">Last run</dt>
                <dd>{formatDateTime(status.lastRun)}</dd>
              </div>
              <div>
                <dt className="font-medium text-zinc-400">Next run</dt>
                <dd>{formatDateTime(status.nextRun)}</dd>
              </div>
              <div>
                <dt className="font-medium text-zinc-400">Last response code</dt>
                <dd>{status.lastStatus ?? "-"}</dd>
              </div>
              <div>
                <dt className="font-medium text-zinc-400">Running now?</dt>
                <dd>{status.inFlight ? "Yes" : "No"}</dd>
              </div>
              {status.lastError ? (
                <div>
                  <dt className="font-medium text-red-300">Last error</dt>
                  <dd className="text-red-200">{status.lastError}</dd>
                </div>
              ) : null}
            </dl>

            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center">
              <button
                className="w-full rounded-full bg-white px-6 py-2 text-sm font-semibold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:bg-zinc-400/50 sm:w-auto"
                onClick={handleRunNow}
                disabled={runLoading}
              >
                {runLoading ? "Running…" : "Run update now"}
              </button>
              {runSuccess ? (
                <p className="text-center text-sm text-emerald-300 sm:text-left">
                  {runSuccess}
                </p>
              ) : null}
              {runFailure ? (
                <p className="text-center text-sm text-red-300 sm:text-left">
                  {runFailure}
                </p>
              ) : null}
            </div>
          </>
        ) : null}
      </section>

      <div className="rounded-2xl border border-white/10 bg-zinc-900 px-5 py-4 text-sm text-zinc-300">
        <p>
          Ready for daily automation? Restart with
          <code className="ml-2 rounded bg-zinc-800 px-2 py-1">
            SCHEDULE_INTERVAL_MINUTES
          </code>
        </p>
      </div>
    </main>
  );
}
