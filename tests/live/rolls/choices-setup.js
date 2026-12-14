// Live check for roll-dialog choices (Plan 4, Task 10): part 1, set up and open the dialog.
(async () => {
  const SCOPE = "build-n-action";
  async function fromPacks(name, type) {
    for (const pack of game.packs.filter((entry) => entry.documentName === "Item")) {
      const index = await pack.getIndex({ fields: ["type"] });
      const entry = index.find((row) => row.name === name && (!type || row.type === type));
      if (entry) return (await pack.getDocument(entry._id)).toObject();
    }
    throw new Error(`No compendium item "${name}"`);
  }
  const sword = await fromPacks("Longsword", "weapon");
  sword.system.equipped = true;
  sword.flags = {
    [SCOPE]: {
      blueprints: [
        {
          id: "LiveSmite0000001",
          schemaVersion: 2,
          name: "BNA Live Smite",
          img: "icons/svg/dice-target.svg",
          description: "<p>Radiant damage when you hit.</p>",
          enabled: true,
          sort: 0,
          nodes: [
            {
              id: "ev",
              kind: "event",
              type: "damageRoll",
              position: { x: 0, y: 0 },
              data: { reach: { mode: "self" } },
            },
            {
              id: "bonus",
              kind: "result",
              type: "rollBonus",
              position: { x: 300, y: 0 },
              data: {
                formula: "2d8",
                damageTypes: ["radiant"],
                common: {
                  optional: true,
                  choiceGroup: "",
                  cost: {
                    type: "slots",
                    subtype: "",
                    min: "1",
                    max: "5",
                    step: 1,
                    scales: true,
                    formula: "1d8",
                  },
                  limit: "none",
                  then: false,
                },
              },
            },
          ],
          edges: [{ id: "ev-out-bonus", source: "ev", sourcePin: "out", target: "bonus", targetPin: "in" }],
          flags: {},
        },
        {
          id: "LiveReminder0001",
          schemaVersion: 2,
          name: "BNA Live Reminder",
          img: "icons/svg/dice-target.svg",
          description: "<p>Undead take extra damage.</p>",
          enabled: true,
          sort: 1,
          nodes: [
            {
              id: "ev",
              kind: "event",
              type: "damageRoll",
              position: { x: 0, y: 0 },
              data: { reach: { mode: "self" } },
            },
            {
              id: "rem",
              kind: "result",
              type: "reminder",
              position: { x: 300, y: 0 },
              data: {
                audience: "auto",
                text: "Undead take extra damage.",
                common: {
                  optional: true,
                  choiceGroup: "",
                  cost: { type: "none", subtype: "", min: "1", max: "", step: 1, scales: false, formula: "" },
                  limit: "none",
                  then: false,
                },
              },
            },
          ],
          edges: [{ id: "ev-out-rem", source: "ev", sourcePin: "out", target: "rem", targetPin: "in" }],
          flags: {},
        },
      ],
    },
  };
  const hero = await Actor.implementation.create({
    name: "BNA Live Paladin",
    type: "character",
    system: { spells: { spell1: { value: 2, override: 2 }, spell2: { value: 1, override: 1 } } },
    items: [sword],
  });
  globalThis.bnaLiveActor = hero;
  const attack = hero.items.getName("Longsword").system.activities.getByType("attack")[0];
  globalThis.bnaLiveRoll = attack.rollDamage({}, {}, { create: false });
  return { actor: hero.uuid };
})();
