 const DEFAULT_INTERVAL_MINUTES = Number.parseFloat(
  process.env.SCHEDULE_INTERVAL_MINUTES ?? "2"
);
const DEFAULT_API_URL =
  process.env.SCHEDULED_API_URL ??
  "https://jsonplaceholder.typicode.com/todos/1";

const MINUTES_TO_MS = 60_000;

type SchedulerState = {
  intervalMs: number;
  apiUrl: string;
  timer?: NodeJS.Timeout;
  started: boolean;
  inFlight: boolean;
  nextRun?: Date;
  lastRun?: Date;
  lastStatus?: number;
  lastError?: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __AUTO_UPDATE_SCHEDULER__: SchedulerState | undefined;
}

function getSchedulerState(): SchedulerState {
  if (!globalThis.__AUTO_UPDATE_SCHEDULER__) {
    globalThis.__AUTO_UPDATE_SCHEDULER__ = {
      intervalMs: Math.max(DEFAULT_INTERVAL_MINUTES, 0.01) * MINUTES_TO_MS,
      apiUrl: DEFAULT_API_URL,
      started: false,
      inFlight: false,
    };
  }

  return globalThis.__AUTO_UPDATE_SCHEDULER__;
}

async function runTask(state: SchedulerState, source: "auto" | "manual" = "auto") {
  if (state.inFlight) {
    return;
  }

  state.inFlight = true;
  const startedAt = new Date();

  try {
    console.info(
      `[scheduler] (${source}) Calling ${state.apiUrl} at ${startedAt.toISOString()}`
    );

    const response = await fetch(state.apiUrl, {
      cache: "no-store",
    });

    state.lastStatus = response.status;

    if (!response.ok) {
      const body = await response.text();
      throw new Error(
        `Request failed with status ${response.status}. Body: ${body}`
      );
    }

    state.lastError = undefined;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : JSON.stringify(error);
    state.lastError = message;
    console.error(
      `[scheduler] (${source}) Error calling ${state.apiUrl}: ${message}`
    );
  } finally {
    state.lastRun = new Date();
    state.inFlight = false;
    scheduleNext(state);
  }
}

function scheduleNext(state: SchedulerState) {
  if (state.timer) {
    clearTimeout(state.timer);
  }

  const delay = Math.max(state.intervalMs, MINUTES_TO_MS / 60); // at least 1 second
  const nextRun = new Date(Date.now() + delay);
  state.nextRun = nextRun;

  state.timer = setTimeout(() => {
    void runTask(state);
  }, delay);

  console.info(
    `[scheduler] Next call scheduled for ${nextRun.toISOString()} (in ${Math.round(
      delay / 1000
    )}s)`
  );
}

export type SchedulerStatus = {
  apiUrl: string;
  intervalMinutes: number;
  started: boolean;
  inFlight: boolean;
  nextRun: string | null;
  lastRun: string | null;
  lastStatus: number | null;
  lastError: string | null;
};

export function ensureScheduler(config?: {
  intervalMinutes?: number;
  apiUrl?: string;
}) {
  const state = getSchedulerState();

  if (typeof config?.intervalMinutes === "number") {
    state.intervalMs = Math.max(config.intervalMinutes, 0.01) * MINUTES_TO_MS;
  }

  if (typeof config?.apiUrl === "string") {
    state.apiUrl = config.apiUrl;
  }

  if (!state.started) {
    state.started = true;
    void runTask(state);
  }

  return state;
}

export function getSchedulerStatus(): SchedulerStatus {
  const state = getSchedulerState();

  return {
    apiUrl: state.apiUrl,
    intervalMinutes: Number((state.intervalMs / MINUTES_TO_MS).toFixed(3)),
    started: state.started,
    inFlight: state.inFlight,
    nextRun: state.nextRun?.toISOString() ?? null,
    lastRun: state.lastRun?.toISOString() ?? null,
    lastStatus: state.lastStatus ?? null,
    lastError: state.lastError ?? null,
  };
}

export type TriggerResult = {
  triggered: boolean;
  message: string;
};

export async function triggerSchedulerRun(): Promise<TriggerResult> {
  const state = ensureScheduler();

  if (state.inFlight) {
    return {
      triggered: false,
      message: "Scheduler run already in progress.",
    };
  }

  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = undefined;
  }

  await runTask(state, "manual");

  return {
    triggered: true,
    message: "Scheduler run executed immediately.",
  };
}


