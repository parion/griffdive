# Debug console

> Part of the Griffdive docs set. Index: [`AGENTS.md`](../../AGENTS.md).

Test controls for the host of a dive, usually a developer or an agent: jump to any moment of a
crusade, pick the exact draw, and bend the scaling. It works in rooms and solo crusades, and is
never available in production.

### Turning it on

| Where | How |
| --- | --- |
| `pnpm dev` | always on |
| A local production build, e2e | `NUXT_PUBLIC_DEBUG_UI=1` at run time |
| Staging and review apps | set in `fly.staging.toml` / `fly.review.toml` |
| Production | never |

`shared/debug-access.ts` owns the gate. The server needs the flag **and**, on Fly, an app named
`*-staging` or `pr-<n>-*`; otherwise `DEBUG` is refused as an unknown action. The browser's check
only decides whether to offer the controls. Solo crusades run in the browser, so that check is the
only one they have.

Open the console from the session menu (**Debug console**) or add `?debug` to the dive's URL. Once a
command has run, a **Debug** tab stays on the left edge for the host and squadmates see **Debug run**.
The mark never clears.

### Driving it from a script

Where the console is allowed, a dive page exposes `window.griffdiveDebug`:

```js
griffdiveDebug.run({ op: 'bots', count: 3 })
griffdiveDebug.run({ op: 'scenario', scenario: { scene: 'pacts', seed: 7, difficulty: 9, misfortuneId: 'noEagles' } })
griffdiveDebug.state() // the current DiveState
```

The panel's **Last command** shows the JSON for whatever you last clicked. The same scenario on the
same state always gives the same dive.

### Commands (`DebugCommand` in `shared/engine/types.ts`)

| `op` | Does |
| --- | --- |
| `scenario` | Rebuilds the current mission and plays it up to `scene`. Omitted `misfortuneId`, `frontId` and `strainId` roll from `seed`; other omitted fields keep the crusade's own. `strainId: null` means no strain. A strain sets its own front. `acceptRisk: false` skips the directive and strain and swears no pacts |
| `tune` | Merges overrides: `extraValor`, `pactOffer`, `pactIds`, `draftOptions`, `lootTier`, `haulMultiplier`, `honorsEveryMission` |
| `resetTuning` | Back to the normal rules |
| `bots` | Seats or removes bot divers up to `count` |
| `playBots` | Each bot swears its pacts, banks loot or gives up an item, whichever it owes |
| `purse` | A diver's credits, reward tokens and owed Field Promotions |
| `rerolls` | The squad's wheel reroll tokens |
| `kit` | `add` / `remove` an item, `everything`, or `surplus` (starting kit and support pack) |

Scenes, in order: `spin`, `decision`, `strain`, `deal`, `pacts`, `diving`, `debrief`, `draft`,
`banked`, `cleared`, `forfeit`, `achieved`. Worth knowing:

- Changing `variant` or `mode` relaunches the crusade with fresh kits.
- `strain` always uses an operation's first mission; `cleared` its last, at difficulty 9 or below;
  `achieved` the last mission of difficulty 10.
- A directive the squad cannot field is skipped, as the real rule refuses it.
- `forfeit` hands gear to any diver with nothing to lose, or the failure would resolve at once.

### Rules for changing it

- The logic lives in `shared/engine/debug.ts` and plays real actions through `reduce`. Don't
  hand-build a phase: a scenario must land on a state a squad could reach.
- Overrides sit on `DiveState.debug` and are read by the selector or reducer case that owns the
  rule. Without `debug` every rule must behave exactly as before.
- Commands come off the wire: clamp or ignore every field.
- Bots (`DiverState.bot`) always count as online, are never marked away and never take host.
- A debugged crusade is left out of the gameplay metrics, and a fork drops its overrides and bots.
- A new phase needs a scene; a new tunable worth testing by hand needs a `DebugTuning` field and a
  control in `app/components/debug/DebugConsole.vue`.
