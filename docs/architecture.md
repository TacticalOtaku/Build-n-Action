# Build-n-Action architecture

A map of the code for anyone extending it. Supported platform: Foundry VTT 14.369–14.371, dnd5e 6.1.0–6.1.2; Midi QOL (`14.7.0+`), DAE (`14.6.11+`), and Tidy 5e Sheet (`15.2.0`) optional. The public API and hooks are listed in [README.md](../README.md).

## Layers

```text
src/
  module.ts          composition root: settings, library, region behavior, header controls,
                     then (at ready) socket, saves, roll hooks, choice panel, reactions, triggers, api.ready
  core/              pure logic without Foundry globals, unit tested with Vitest
    blueprint/       blueprint types, factory, normalization, validation
    counters/        counter store readers, target lookup, substitution
    data/            MODULE_SCOPE / BLUEPRINT_NAME constants and safe data accessors
    engine/          compile, interpreter, evaluators, lint, reasons
    facts/           pure actor/item/roll fact types and helpers
    graph/           path enumeration, cycle/upstream checks
    ids/             random IDs and "<parent>.Blueprint.<id>" UUID helpers
    model/           blueprint, facts, reasons, schema types
    phrase/          human-readable rule sentence generator
    presets/         built-in D&D 5e preset templates
    registry/        event, check, result, choice, and field schemas
    storage/         flag layout (repository) and world library helpers
    testing/         pure fixture builders for tests
    i18n.ts, log.ts  localization interface and module logger
  runtime/           pure roll-time coordination without Foundry globals
    editor/          EditorHost contract (`host-types.ts`) and drag/drop parsing
    facts/           roll facts builder, trait tree expansion, DAE effect state helpers
    play/            unified roll/reaction coordinator (`play.ts`), resource planner, socket transport types
    roll/            dice/modifier resolution, reach checks, riders, roll-config shims
  foundry/           everything that touches Foundry and dnd5e
    editor/          ApplicationV2 editor window (`app.ts`), Shadow DOM mount (`mount.tsx`), host, counters
    library/         world library storage and Active Effect status adapters
    play/            roll/reaction hooks, candidate collector, aura geometry, RegionBehavior, choice panel
    sync/            document flag cache/updates, counter sync, riders, settings, socket RPC
    api.ts           public `BuildNAction` API and integration compatibility checks
    header.ts        sheet header menu and title-bar button integration (including Tidy 5e)
    styles.css       roll dialog, reaction prompt, and active marker styling
  ui/                React 19 + @xyflow/react visual editor (`canvas/`, `chrome/`, `drawer/`, `fx/`,
                     `inspector/`, `lint/`, `palette/`, `shared/`, `state/`, `testing/`, `theme/`)
  build/             `module.json` manifest generator (`manifest.ts`) and release ZIP builder
  lang/              `en.json`, `ru.json` copied to `lang/` in the built package
assets/fonts/        subsetted local `.woff2` fonts (`Onest`, `Unbounded`, `JetBrains Mono`) and OFL notices
playground/          standalone editor running on mock `EditorHost` data
tests/live/          browser-console verification suites (`rolls/`, `reactions/`, `ui/`, `deprecation-audit.js`)
```

The dependency direction stays one-way: `ui` -> `runtime` / `core`; `foundry` -> `runtime` -> `core`. Nothing outside `foundry/` imports Foundry globals, and the React UI communicates with Foundry only through `EditorHost` (`src/runtime/editor/host-types.ts`).

## Data

Blueprints live in `flags.build-n-action.blueprints` on actors, items, active effects, and regions (including `Region` documents created by `dnd5e` placed activity templates). The world library is stored in the `library` world setting and edited only by GMs.

## Changes on other clients

Document updates that a player's client lacks permission to perform are routed to an active GM over socket `module.build-n-action` (`src/foundry/sync/socket.ts`) with a 15-second timeout. Incoming requests are validated in `src/foundry/sync/requests.ts` before execution so players can only modify documents they own or creatures on their viewed scene. Turn, region, and rest triggers and demanded saves require a connected GM.

## Checks

`npm run check` runs TypeScript (`tsc --noEmit`), ESLint, Vite module build (`vite.module.config.ts`), and Vitest. `npm run playground:build` builds the standalone playground, and `~/.local/bin/deslop-please --lang ts` checks module cycles and cohesion. Live Foundry verification scripts live under `tests/live/` (`rolls/`, `reactions/`, `ui/`).
