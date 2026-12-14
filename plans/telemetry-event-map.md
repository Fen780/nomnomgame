# Минимальная карта событий телеметрии — Hungry Cat

Только события, без которых нельзя ответить на вопросы ниже. Всё остальное
(предметы, пауза, монеты, экипировка скинов, закрытие магазина) намеренно
исключено. Итог: **10 событий**.

---

## 1. Вопросы → события

| #   | Вопрос                                                         | События                                          | Что показывает                                               |
| --- | -------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------ |
| 1   | Сколько игроков побеждают первого врага и какой тип цели чаще? | `encounter_started`, `encounter_finished`        | Старт — знаменатель и `goal_kind`, финиш — победа или смерть |
| 2   | От чего игроки чаще всего получают урон?                       | `damage_taken`                                   | Одно событие, источник различается полем `source`            |
| 3   | На какой фазе чаще заканчивается попытка?                      | `run_ended`                                      | Фаза, счёт и причина смерти                                  |
| 4   | Начинают ли игроки новую попытку после поражения?              | `run_ended`, `run_started`                       | Связка через `previous_run_id` и `attempt_number`            |
| 5   | Покупают ли игроки скины в магазине?                           | `shop_opened`, `skin_purchased`                  | Вход в магазин и успешная покупка                            |
| 6   | Доходят ли игроки до поздних фаз и побеждают ли?               | `phase_2_reached`, `phase_3_reached`, `game_won` | Достижение фаз и победа (фаза 3 + очки)                      |

---

## 2. Конверт

Добавляется к каждому событию, отдельных событий для этого не нужно.

| Свойство         | Тип            | Описание                         |
| ---------------- | -------------- | -------------------------------- |
| `event_name`     | string         | Имя события                      |
| `schema_version` | int            | `1`                              |
| `ts_ms`          | int            | `Date.now()`                     |
| `player_id`      | string         | Анонимный UUID из `localStorage` |
| `session_id`     | string         | UUID из `sessionStorage`         |
| `run_id`         | string \| null | UUID попытки                     |
| `app_version`    | string         | `package.json.version`           |
| `input_type`     | string         | `desktop` \| `touch`             |
| `persistent`     | bool           | Доступен ли `localStorage`       |

`persistent` важен для вопроса 5: при `false` покупка не сохранится.

---

## 3. События

### 3.1 `run_started`

Старт попытки: из меню или после рестарта.

| Свойство          | Тип            | Описание                                         |
| ----------------- | -------------- | ------------------------------------------------ |
| `source`          | string         | `menu_play` \| `restart_button` \| `restart_key` |
| `attempt_number`  | int            | Сквозной номер попытки игрока                    |
| `previous_run_id` | string \| null | Предыдущая попытка при рестарте                  |

### 3.2 `run_ended`

В `endGame()`, один раз за попытку.

| Свойство          | Тип    | Описание                              |
| ----------------- | ------ | ------------------------------------- |
| `phase`           | int    | `1` \| `2` \| `3`                     |
| `score`           | int    | Итоговый счёт                         |
| `elapsed_seconds` | int    | Длительность попытки                  |
| `cause`           | string | Источник смертельного урона           |
| `attempt_number`  | int    | Номер попытки                         |
| `outcome`         | string | `victory` \| `defeat` \| `unfinished` |

`cause` использует те же значения, что `damage_taken.source`.

`outcome` — надёжный признак победы: `victory` (фаза 3 и счёт ≥ порога победы),
`defeat` (фаза 3 так и не достигнута), `unfinished` (фаза 3 достигнута, но победа
не набрана). Победа никогда не выводится из факта завершения попытки.

### 3.3 `encounter_started`

В `startEncounter()`.

| Свойство          | Тип    | Описание                               |
| ----------------- | ------ | -------------------------------------- |
| `encounter_index` | int    | Номер встречи в попытке, с `1`         |
| `boss_id`         | string | Текстура босса, например `boss-garden` |
| `phase`           | int    | Фаза на старте                         |
| `goal_kind`       | string | `blaster` \| `combo` \| `order`        |
| `goal_target`     | int    | HP, цель комбо или количество еды      |

### 3.4 `encounter_finished`

В `winEncounter()` с `result: "won"`; в `endGame()` с `result: "player_died"`,
если бой был активен.

| Свойство          | Тип    | Описание               |
| ----------------- | ------ | ---------------------- |
| `encounter_index` | int    | Номер встречи          |
| `boss_id`         | string | Ключ босса             |
| `goal_kind`       | string | Тип цели               |
| `result`          | string | `won` \| `player_died` |

Отдельного «проигрыша боя» в игре нет: бой заканчивается победой или смертью.

### 3.5 `damage_taken`

В `takeHit()` и в `missFood()`.

| Свойство           | Тип    | Описание                                                                              |
| ------------------ | ------ | ------------------------------------------------------------------------------------- |
| `source`           | string | `falling_bomb` \| `falling_garbage` \| `boss_bomb` \| `boss_garbage` \| `missed_food` |
| `amount`           | int    | Снято жизней                                                                          |
| `lives_before`     | int    | Жизни до удара                                                                        |
| `lives_after`      | int    | Жизни после                                                                           |
| `phase`            | int    | Фаза                                                                                  |
| `encounter_active` | bool   | Идёт ли бой                                                                           |

Щит (`damage_blocked`) не входит: это не полученный урон, и на вопрос 2 он не отвечает.

### 3.6 `shop_opened`

Клик по магазину в меню.

| Свойство           | Тип      | Описание                                                   |
| ------------------ | -------- | ---------------------------------------------------------- |
| `coins_balance`    | int      | Баланс монет                                               |
| `affordable_count` | int      | Сколько закрытых скинов доступно по деньгам                |
| `catalog`          | object[] | `skin_id`, `price`, `owned`, `affordable` по каждому скину |

Снимок `catalog` нужен потому, что кнопки недоступных скинов `disabled` и клик по
ним не фиксируется. Это заменяет отдельное событие «неудачная покупка».

### 3.7 `skin_purchased`

В обработчике кнопки скина, если `buySkin()` вернул `true`.

| Свойство       | Тип    | Описание                      |
| -------------- | ------ | ----------------------------- |
| `skin_id`      | string | `demon-cat`, `bread-cat`, ... |
| `skin_price`   | int    | Цена                          |
| `coins_before` | int    | Баланс до                     |
| `coins_after`  | int    | Баланс после                  |

Параметр называется `skin_price`, а не `price`: Метрика трактует
`order_price`/`price` как **доход по цели**, поэтому такое значение не попадёт
в отчёт «Параметры целей», а будет учтено как выручка.

### 3.8 `phase_2_reached`

В `startPhase(2)`, когда счёт достиг `phases.phase2ScoreThreshold` (20).

| Свойство          | Тип | Описание               |
| ----------------- | --- | ---------------------- |
| `phase`           | int | `2`                    |
| `score`           | int | Счёт на переходе       |
| `elapsed_seconds` | int | Время с начала попытки |

### 3.9 `phase_3_reached`

В `startPhase(3)`, когда счёт достиг `phases.phase3ScoreThreshold` (60).

| Свойство          | Тип | Описание               |
| ----------------- | --- | ---------------------- |
| `phase`           | int | `3`                    |
| `score`           | int | Счёт на переходе       |
| `elapsed_seconds` | int | Время с начала попытки |

### 3.10 `game_won`

Победа: достигнута фаза 3 и счёт ≥ `phases.victoryScoreThreshold` (100).
Отправляется один раз за попытку; игра после победы не заканчивается.

| Свойство          | Тип | Описание             |
| ----------------- | --- | -------------------- |
| `phase`           | int | `3`                  |
| `score`           | int | Счёт в момент победы |
| `elapsed_seconds` | int | Время до победы      |

---

## 4. Жизненный цикл

```mermaid
flowchart TD
    A[run_started] --> B[encounter_started]
    B --> C[damage_taken]
    C --> D{lives zero}
    D -->|no| B
    D -->|yes| E[encounter_finished player_died]
    E --> F[run_ended outcome]
    B --> G[encounter_finished won]
    G --> B
    A -.score 20.-> P2[phase_2_reached]
    P2 -.score 60.-> P3[phase_3_reached]
    P3 -.score 100.-> W[game_won]
    W --> P3
    F --> H[run_started restart]
    F --> I[shop_opened]
    I --> J[skin_purchased]
```

---

## 5. Формулы метрик

### Q1. Первый враг и тип цели

```
first_boss_win_rate =
  distinct player_id с encounter_finished(encounter_index = 1, result = won)
  / distinct player_id с encounter_started(encounter_index = 1)
```

Дополнительно:

```
share(goal_kind) = count(encounter_started по goal_kind) / count(все encounter_started)
win_rate(goal_kind) = count(encounter_finished.result = won) / count(encounter_finished)
```

Тип цели выбирается равновероятно, поэтому ожидаемая доля каждого типа около 33%.
Практический вывод даёт не частота, а win rate по типу цели и по `boss_id`.

### Q2. Источники урона

```
share_damage(source) = count(damage_taken по source) / count(все damage_taken)
share_runs(source)   = count(distinct run_id с damage_taken по source)
                       / count(distinct run_id с run_started)
death_share(source)  = count(run_ended.cause = source) / count(run_ended)
```

### Q3. Фаза окончания

```
share_ended(phase) = count(run_ended.phase = p) / count(run_ended)
```

Дополнительно: медиана `score` и `elapsed_seconds` по фазам.

### Q4. Повторная попытка

```
retry_rate = count(distinct player_id с run_ended и следующим run_started)
             / count(distinct player_id с run_ended)
```

Связка: `run_started.previous_run_id = run_ended.run_id` либо
`attempt_number` увеличился на 1. Окно — та же сессия или 30 минут.
Разрез по `run_started.source` показывает, возвращаются ли через кнопку «Заново»
или через меню.

### Q5. Покупки скинов

```
shop_visit_rate = count(distinct player_id с shop_opened) / count(distinct player_id)
purchase_rate   = count(distinct player_id с skin_purchased) / count(distinct player_id с shop_opened)
```

Дополнительно: доля визитов с `affordable_count = 0`, распределение
`skin_purchased.skin_id`, средний `coins_balance` на входе в магазин.

### Q6. Фазы и победа

```
phase2_rate  = count(distinct player_id с phase_2_reached) / count(distinct player_id с run_started)
phase3_rate  = count(distinct player_id с phase_3_reached) / count(distinct player_id с run_started)
victory_rate = count(distinct player_id с game_won) / count(distinct player_id с run_started)
```

Победу надёжно отбирает отдельная цель `game_won` либо `run_ended.outcome = "victory"`.
`defeat` — игрок не достиг фазы 3, `unfinished` — достиг, но не набрал победу.
Победа никогда не подменяется любым завершением игры.

---

## 6. Точки внедрения

| Событие                              | Место                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `run_started`                        | [`GameScene.create()`](src/game/GameScene.ts:161), [`MenuScene` Play](src/game/MenuScene.ts:100) |
| `run_ended`                          | [`GameScene.endGame()`](src/game/GameScene.ts:1005)                                              |
| `encounter_started`                  | [`GameScene.startEncounter()`](src/game/GameScene.ts:519)                                        |
| `encounter_finished won`             | [`GameScene.winEncounter()`](src/game/GameScene.ts:564)                                          |
| `encounter_finished player_died`     | [`GameScene.endGame()`](src/game/GameScene.ts:1005) до `clearEncounter()`                        |
| `damage_taken`                       | [`GameScene.takeHit()`](src/game/GameScene.ts:920) и [`missFood()`](src/game/GameScene.ts:978)   |
| `phase_2_reached`, `phase_3_reached` | [`GameScene.startPhase()`](src/game/GameScene.ts:471)                                            |
| `game_won`                           | [`GameScene.checkVictory()`](src/game/GameScene.ts:508)                                          |
| `shop_opened`, `skin_purchased`      | [`MenuScene` магазин](src/game/MenuScene.ts:80)                                                  |

Минимальные правки в коде:

1. Новый `src/game/telemetry.ts`: `track()`, `player_id`, `session_id`, `run_id`,
   счётчик попыток, очередь и адаптер отправки. Без зависимостей и бэкенда.
2. `takeHit(kind, amount, source)` — обёртка `damage` в `startEncounter()` передаёт
   `boss_bomb` / `boss_garbage`, `onCatch()` — `falling_bomb` / `falling_garbage`.
   `BossFight` менять не нужно.
3. `scene.start("GameScene", { source })` и `scene.restart({ source })`, чтобы
   заполнить `run_started.source` и `previous_run_id`.
4. Счётчик `encounter_index` сбрасывается в `create()` и растёт в `startEncounter()`.
5. `startPhase()` шлёт `phase_2_reached` / `phase_3_reached`; `checkVictory()` один
   раз шлёт `game_won` при фазе 3 и счёте ≥ `phases.victoryScoreThreshold`;
   `run_ended` получает `outcome` (`victory` / `defeat` / `unfinished`).

---

## 7. Что сознательно не собираем

| Событие                        | Почему не нужно для вопросов                                   |
| ------------------------------ | -------------------------------------------------------------- |
| `session_started`              | Идентификаторы создаются лениво в конверте                     |
| `item_caught`, `item_missed`   | Не влияют на источники урона: пропуск еды уже в `damage_taken` |
| `powerup_collected`            | Не входит в вопросы                                            |
| `coins_earned`                 | Доход виден по `shop_opened.coins_balance`                     |
| `damage_blocked`               | Щит не наносит урон                                            |
| `skin_equipped`, `shop_closed` | Покупка важнее экипировки                                      |
| `skin_purchase_failed`         | Недоступные кнопки покрываются `catalog` в `shop_opened`       |
| `item_spawned`                 | Высокий объём, не нужен ни для одной метрики                   |
| `encounter_goal_progress`      | Балансный сэмпл, не входит в вопросы                           |

---

## 8. Ограничения

- **Тип цели равновероятен.** Ожидаемая частота каждого типа около 33%, поэтому
  вопрос «какой чаще» имеет смысл только в связке с win rate по типу.
- **Первый враг зависит от фазы.** Пул боссов: 2 в фазе 1, 4 во второй, 5 в третьей.
  `phase` и `boss_id` в `encounter_started` обязательны, иначе win rate смешается.
- **Смерть и победа в одном кадре.** `BossFight.update()` сначала разрешает урон,
  поэтому при равенстве HP и жизней фиксируется `player_died`.
- **Несколько вкладок.** Общий `player_id`, разные `session_id`; связывать через `run_id`.
- **Потеря событий при закрытии вкладки.** Нужен `sendBeacon` на `pagehide` и
  ограниченная очередь повторов, иначе часть `run_ended` не дойдёт.
- **Приватность.** Только анонимные идентификаторы, без персональных данных.

---

## 9. Интеграция с Яндекс.Метрикой

Счётчик **114793173**, сниппет подключён в [`index.html`](index.html:10).

### Отправка

[`src/game/telemetry.ts`](src/game/telemetry.ts:1) вызывает
`ym(114793173, "reachGoal", event_name, params)`. Каждое событие отправляется
один раз в точке перехода; повторной отправки и дедупликации нет.

### Цели, которые надо создать в интерфейсе Метрики

| Идентификатор цели   | Когда срабатывает                   |
| -------------------- | ----------------------------------- |
| `run_started`        | Старт или рестарт попытки           |
| `run_ended`          | Жизни закончились                   |
| `encounter_started`  | Появился босс                       |
| `encounter_finished` | Босс побеждён или игрок погиб в бою |
| `damage_taken`       | Игрок потерял жизни                 |
| `phase_2_reached`    | Достигнута фаза 2 (20 очков)        |
| `phase_3_reached`    | Достигнута фаза 3 (60 очков)        |
| `game_won`           | Победа: фаза 3 и порог очков        |
| `shop_opened`        | Открыт магазин                      |
| `skin_purchased`     | Куплен скин                         |

Имена целей должны совпадать посимвольно, иначе события не попадут в отчёт.

### Плоские параметры

Метрика принимает строки и числа, поэтому:

- массивы склеиваются через запятую;
- булевы значения отправляются как `"true"` / `"false"`;
- нельзя использовать зарезервированные `price` и `order_price` — это доход по
  цели, а не параметр события;
- снимок `catalog` заменён на `affordable_count`, `affordable_skins`
  (список `skin_id` через запятую), `owned_count`, `equipped_skin`;
- `run_id` отсутствует у событий вне попытки;
- `player_id` — `localStorage`, `session_id` — `sessionStorage`,
  `attempt_number` — `localStorage`.

### Как проверить

1. `pnpm run dev`, открыть игру.
2. В консоли DevTools в dev-режиме каждое событие печатается как
   `[telemetry] event_name { ... }`. В собранной версии логи включаются
   параметром `?telemetry_debug=1`.
3. На вкладке Network искать запросы к `mc.yandex.ru/collect`.
4. В Метрике: «Цели» → проверить, что все десять целей созданы, затем
   «Отчёты → Конверсии → Достижение целей».

### Требования к настройке целей

| Поле в интерфейсе | Значение                                            |
| ----------------- | --------------------------------------------------- |
| Тип цели          | **Целевое событие**                                 |
| Условие           | **совпадает**                                       |
| Идентификатор     | строка из таблицы выше, символ в символ             |
| Счётчик           | **114793173** — тот же, что в `index.html` и в коде |

Откройте «Цели» и убедитесь, что в адресе страницы есть `id=114793173`: цель,
созданная на другом счётчике, с вызовом `reachGoal` не совпадёт.

### Почему отладчик показывает событие, а отчёты — нет

Отладочная панель (`?_ym_debug=2`) печатает **любой** вызов `reachGoal`, даже
если цели с таким идентификатором в счётчике нет. «Видно в отладчике» ничего
не доказывает.

Метрика засчитывает цель, только если:

1. цель типа «Целевое событие» с точно совпадающим идентификатором уже создана
   **на этом счётчике**;
2. цель существовала **в момент события** — задним числом данные не появятся,
   сбор начинается через несколько минут после создания цели;
3. визит не исключён фильтрами: «Настройка → Фильтры → Не учитывать мои визиты»
   и фильтры по IP/URL;
4. запросы `mc.yandex.ru/collect` не блокируются adblock, антивирусом, прокси
   или файлом `hosts`.

Ограничения из документации Метрики: одно достижение одной цели — не чаще раза
в секунду, до 400 достижений онлайн-целей за визит, отчёт «Достижение целей»
обновляется через несколько минут.

### Порядок диагностики

1. Дымовой тест: в консоли на странице игры выполнить
   `ym(114793173, 'reachGoal', 'test_goal')` и создать цель `test_goal`.
   Достижение появилось — доставка и счётчик в порядке, проблема в семи целях.
2. Чистый тест: отключить «Не учитывать мои визиты» или пройти всё в инкогнито,
   затем сыграть и закрыть вкладку.
3. Сравнить идентификаторы посимвольно: в отладчике печатается строка ровно в
   том виде, в каком она ушла. Скопировать её в настройки цели, не набирать
   руками.
4. Сверить дату создания целей с датой тестового визита.
5. Проверить период и отсутствие сегментов в отчёте.

Если счётчик заблокирован или сниппет не загрузился, `track()` один раз
предупреждает в консоли `[telemetry] window.ym is missing` вместо молчаливого
пропуска события.
