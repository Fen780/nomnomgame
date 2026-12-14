/**
 * Anonymous gameplay telemetry for Yandex.Metrica.
 *
 * The counter snippet lives in `index.html`; this module only sends goals with
 * `ym(counterId, "reachGoal", eventName, params)`. Every event is sent once at
 * the state transition that produced it, so callers must not repeat calls.
 *
 * Parameters are flat: Metrica accepts strings and numbers, so arrays are
 * joined and booleans become "true"/"false".
 */

const COUNTER_ID = 114793173;
const SCHEMA_VERSION = 1;
/** Keep in sync with package.json. */
const APP_VERSION = "1.0.0";

const PLAYER_KEY = "hungry-cat-player-id";
const SESSION_KEY = "hungry-cat-session-id";
const ATTEMPTS_KEY = "hungry-cat-attempts";

export type RunSource = "menu_play" | "restart_button" | "restart_key";

export type DamageSource =
  | "falling_bomb"
  | "falling_garbage"
  | "boss_bomb"
  | "boss_garbage"
  | "missed_food";

export type TelemetryEvent =
  | "run_started"
  | "run_ended"
  | "encounter_started"
  | "encounter_finished"
  | "damage_taken"
  | "shop_opened"
  | "skin_purchased"
  | "phase_2_reached"
  | "phase_3_reached"
  | "game_won";

type ParamValue = string | number | boolean | readonly (string | number)[];

declare global {
  interface Window {
    ym?: (
      counterId: number,
      action: string,
      goal?: string,
      params?: Record<string, string | number>,
    ) => void;
  }
}

function getStorage(kind: "local" | "session"): Storage | undefined {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    // Storage can be disabled by the browser or by privacy settings.
    return undefined;
  }
}

function createId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function readOrCreate(storage: Storage | undefined, key: string): string {
  try {
    const stored = storage?.getItem(key);
    if (stored) return stored;
    const created = createId();
    storage?.setItem(key, created);
    return created;
  } catch {
    return createId();
  }
}

const playerStorage = getStorage("local");
const persistent = playerStorage !== undefined;
const playerId = readOrCreate(playerStorage, PLAYER_KEY);
const sessionId = readOrCreate(getStorage("session"), SESSION_KEY);

function readAttempts(): number {
  try {
    const value = Number(playerStorage?.getItem(ATTEMPTS_KEY));
    return Number.isSafeInteger(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveAttempts(value: number): void {
  try {
    playerStorage?.setItem(ATTEMPTS_KEY, String(value));
  } catch {
    // The counter is only used for analytics, so losing it is harmless.
  }
}

let attemptNumber = readAttempts();
let currentRunId: string | null = null;
let lastRunId: string | null = null;

/** Starts a new run and returns the previous run id for the retry funnel. */
export function beginRun(): {
  attemptNumber: number;
  previousRunId: string | null;
} {
  attemptNumber += 1;
  saveAttempts(attemptNumber);
  const previousRunId = lastRunId;
  currentRunId = createId();
  return { attemptNumber, previousRunId };
}

/** Closes the current run without emitting an event (used when leaving to menu). */
export function endRun(): void {
  if (currentRunId) lastRunId = currentRunId;
  currentRunId = null;
}

function isTouchDevice(): boolean {
  return (
    window.matchMedia("(pointer: coarse)").matches ||
    navigator.maxTouchPoints > 0
  );
}

function flatten(
  params: Record<string, ParamValue>,
): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "boolean") result[key] = value ? "true" : "false";
    else if (typeof value === "string" || typeof value === "number")
      result[key] = value;
    else result[key] = value.join(",");
  }
  return result;
}

/** Dev builds always log; the built bundle logs with `?telemetry_debug=1`. */
const DEBUG =
  import.meta.env.DEV ||
  new URLSearchParams(window.location.search).get("telemetry_debug") === "1";

let missingCounterWarned = false;

/**
 * Sends one Metrica goal. Call it exactly once per state transition: the
 * function does not deduplicate repeated calls.
 */
export function track(
  event: TelemetryEvent,
  params: Record<string, ParamValue> = {},
): void {
  const payload: Record<string, ParamValue> = {
    schema_version: SCHEMA_VERSION,
    player_id: playerId,
    session_id: sessionId,
    attempt_number: attemptNumber,
    app_version: APP_VERSION,
    input_type: isTouchDevice() ? "touch" : "desktop",
    persistent,
    ...params,
  };
  if (currentRunId) payload.run_id = currentRunId;

  const flat = flatten(payload);
  if (DEBUG) console.debug("[telemetry]", event, flat);
  const send = window.ym;
  if (typeof send !== "function") {
    if (!missingCounterWarned) {
      missingCounterWarned = true;
      console.warn(
        `[telemetry] window.ym is missing, goal "${event}" was not sent. ` +
          "The Metrica snippet is blocked or not installed.",
      );
    }
    return;
  }
  send(COUNTER_ID, "reachGoal", event, flat);
}
