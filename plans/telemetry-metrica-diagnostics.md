# Telemetry → Yandex.Metrica: diagnosis and fix plan

Counter: **114793173** — the same ID is used by the snippet in
[`index.html`](index.html:33) and by [`telemetry.ts`](src/game/telemetry.ts:12).

Deployed build: `https://fen780.github.io/nomnomgame/`
(repo `Fen780/nomnomgame`, workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)).

## 1. Evidence collected

Live test of the **deployed** build with `?_ym_debug=2`, clicked **Играть**,
read the counter's own console output:

```text
Reach goal. Counter: 114793173. Goal id: run_started.   Params: [object Object]
Reach goal. Counter: 114793173. Goal id: damage_taken.  Params: [object Object]   (x10)
Reach goal. Counter: 114793173. Goal id: run_ended.     Params: [object Object]
```

Account side: **visitors data exists** in «Посетители», but **no goal data
anywhere**.

Conclusion: the browser sends the hits to the correct counter with the correct
identifiers, and the hits reach the server (pageviews are counted). Therefore
the JS integration is fine and the gap is in **goal accounting**: Metrica
records an achievement only if a goal of type **Целевое событие** with the exact
identifier already exists on that same counter **at the moment of the hit**.

> The debugger is not proof of anything: it prints every `reachGoal` call even
> when no matching goal exists.

### Follow-up: `shop_opened` verified on the deployed build

Second live test, same deployed build with `?_ym_debug=2`, clicked «Магазин»:

```text
Reach goal. Counter: 114793173. Goal id: shop_opened. Params: [object Object]
```

So the shop event works in production. The same bundle contains
`encounter_started` / `encounter_finished` in the same `GameScene`, and all their
parameters are always defined — `profile.texture`, `phase`, `fight.goalKind`
([`bossFight.ts`](src/game/bossFight.ts:138)) and `fight.goalTarget`
([`bossFight.ts`](src/game/bossFight.ts:142), always a number) — so
[`flatten()`](src/game/telemetry.ts:132) cannot throw there and the call always
reaches `ym`.

Conclusion: the missing goal rows are **missing data, not broken code**. Metrica
lists only goals that have at least one achievement in the selected period, and
the observed `1 / 1 / 9` matches exactly one short run (start, nine coalesced
damage hits, death) — not a session with a shop visit and a won boss. That
session happened either before the goals were created (no retroactive data) or
before the current deployment.

## 2. Most likely causes, in order

1. **Goals were created after the test run.** Goal statistics are not
   retroactive — collection starts a few minutes after creation. Everything
   played before that is lost forever.
2. **Настройка → Фильтры → «Не учитывать мои визиты» is enabled.** Your visits
   are dropped server-side while the debugger keeps showing them. This is
   exactly why the docs recommend testing in Incognito.
3. **Identifier mismatch by an invisible character** — trailing space, different
   case, Cyrillic letter instead of Latin. The debugger output hides it.
4. **The goals belong to a different counter** — e.g. a second counter created
   for the course. The counter in `reachGoal` must be the one owning the goal.
5. **Report lag / visit not finalised** — «Достижение целей» updates a few
   minutes after the hit; a visit still open in a tab is not final.

## 3. Decisive 5-minute check

Run these in order; stop at the first step that changes the picture.

1. **Smoke test the pipeline.** Open the deployed game in a normal tab,
   DevTools console, run:
   ```js
   ym(114793173, "reachGoal", "test_goal");
   ```
   Create a goal with identifier `test_goal` first. If `test_goal` gets an
   achievement within a few minutes, delivery and the counter are fine and the
   problem is in the ten goal definitions. If it does not, the account/counter
   pair is wrong.
2. **Clean-room test.** Turn off «Не учитывать мои визиты», or do the whole test
   in an Incognito window: open the game, click **Играть**, play, close the tab.
   Wait a few minutes and check «Конверсии → Достижение целей».
3. **Compare identifiers byte-for-byte.** In the debugger console the goal id is
   printed exactly as sent. Copy that string into the goal settings, or
   re-create one goal by pasting it. Do not retype.
4. **Check the creation date** of the goals against the date of the test visit.
5. **Confirm the counter.** While the goal list is open, the URL must contain
   `id=114793173`. A goal created on another counter never matches.
6. **Check the report.** «Отчёты → Конверсии → Достижение целей», period
   «Сегодня» and «Последние 7 дней», no segments, no filters.

## 4. Code audit result (client side is correct)

| Check                                         | Result                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Counter ID matches the snippet                | ✅ `114793173`                                                                                                                                                                                                                                                                                                                                                                                                  |
| Goal identifiers match the 10 planned events  | ✅ exact strings                                                                                                                                                                                                                                                                                                                                                                                                |
| Signature `ym(id, "reachGoal", name, params)` | ✅ correct                                                                                                                                                                                                                                                                                                                                                                                                      |
| Params are flat strings/numbers               | ✅ [`flatten()`](src/game/telemetry.ts:132)                                                                                                                                                                                                                                                                                                                                                                     |
| One call per state transition                 | ✅ [`create()`](src/game/GameScene.ts:161), [`startEncounter()`](src/game/GameScene.ts:519), [`winEncounter()`](src/game/GameScene.ts:564), [`takeHit()`](src/game/GameScene.ts:920), [`missFood()`](src/game/GameScene.ts:978), [`endGame()`](src/game/GameScene.ts:1005), [`startPhase()`](src/game/GameScene.ts:471), [`checkVictory()`](src/game/GameScene.ts:508), [`MenuScene`](src/game/MenuScene.ts:80) |

Defects found while auditing (not the cause of empty reports, but real):

- **Reserved parameter collision.** `skin_purchased` sends `price`. Metrica
  documents `order_price` / `price` as the **goal revenue** field, not a custom
  parameter, so the value is read as revenue and never appears in
  «Параметры целей». Rename to `skin_price`.
- **Silent no-op.** `window.ym?.(...)` does nothing when the counter is blocked
  or the snippet is missing, with no console signal.
- **No logs on the deployed build.** Logging is gated by
  `import.meta.env.DEV`, so the GitHub Pages bundle is silent.

## 5. Planned code changes (minimal)

1. [`src/game/MenuScene.ts`](src/game/MenuScene.ts:108): `price` → `skin_price`.
2. [`src/game/telemetry.ts`](src/game/telemetry.ts:149) in `track()`:
   - warn once in the console when `window.ym` is unavailable;
   - log the payload when the URL contains `?telemetry_debug=1` (works in the
     built bundle, unlike `import.meta.env.DEV`).
3. [`plans/telemetry-event-map.md`](plans/telemetry-event-map.md:271): document
   the exact goal setup (type, condition, identifier), the `price` reserved
   field, the «Не учитывать мои визиты» caveat, the no-retroactive-data rule,
   and the check procedure from §3.
4. [`src/game/GameScene.ts`](src/game/GameScene.ts:471): emit `phase_2_reached` /
   `phase_3_reached` in `startPhase()`, emit `game_won` once in `checkVictory()`
   (phase 3 and `score ≥ phases.victoryScoreThreshold`), and add `outcome`
   (`victory` / `defeat` / `unfinished`) to `run_ended` in `endGame()`.

## 6. Observations from the live run (not telemetry bugs)

- `encounter_started` / `encounter_finished` did not fire in a ~25 s run: the
  first boss arrives late, so Q1 (first-boss win rate) has few samples in short
  sessions.
- The run ended after 10 `damage_taken` with `source: missed_food` in ~25 s.
  Metrica records one achievement per goal at most once per second, so very
  frequent `damage_taken` bursts can be silently coalesced.

## 7. Victory and phase goals

Victory in this game is a milestone, not a game end: the run is **won** when the
player reaches **phase 3** and `score ≥ phases.victoryScoreThreshold` (100). The
game keeps going after the win, so a won run still ends later with `run_ended`.

- `phase_2_reached` / `phase_3_reached` are the funnel steps for phase progress.
- `game_won` is the **dedicated victory goal**. Victory must be selected with
  `game_won` or `run_ended.outcome = "victory"`; it is **never** inferred from an
  arbitrary `run_ended`.
- `run_ended.outcome` is `victory` (won), `defeat` (never reached phase 3) or
  `unfinished` (reached phase 3 but below the victory score).

Create **ten** goals on the counter, matching the identifiers in
[`plans/telemetry-event-map.md`](plans/telemetry-event-map.md:285): the original
seven plus `phase_2_reached`, `phase_3_reached`, `game_won`.

## 8. Out of scope

No `sendBeacon` queue, no retries, no extra abstraction: `tag.js` already sends
each `reachGoal` hit immediately, and pageviews prove delivery works.
