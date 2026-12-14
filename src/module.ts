import "./foundry/styles.css";
import { MODULE_SCOPE } from "./core/data/constants";
import { createApi, validateIntegrations } from "./foundry/api";
import { registerHeaderControls } from "./foundry/header";
import { registerAuraPreviews } from "./foundry/play/aura-preview";
import { registerLibrary } from "./foundry/library/library";
import { loadTraitTrees } from "./foundry/play/collect";
import { receiveTrigger, registerPlayHooks } from "./foundry/play/play";
import { registerRegionBehavior, registerRegionBehaviorSync } from "./foundry/play/region-behavior";
import { registerSettings } from "./foundry/sync/settings";
import { registerSocket } from "./foundry/sync/socket";
import { log } from "./core/log";

const api = createApi();

Object.assign(globalThis, { BuildNAction: api });

Hooks.once("init", () => {
  registerSettings();
  registerLibrary();
  registerRegionBehavior();
  registerHeaderControls();
  const module = game.modules.get(MODULE_SCOPE);
  if (module) module.api = api;
});

Hooks.once("ready", () => {
  registerAuraPreviews();
  registerSocket(receiveTrigger);
  validateIntegrations();
  registerPlayHooks();
  registerRegionBehaviorSync();
  loadTraitTrees().catch((error) => log.warn("could not load language and tool trees", error));
  Hooks.callAll(`${MODULE_SCOPE}.ready`, api);
});
