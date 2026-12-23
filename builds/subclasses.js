// Subclass templates, Phase B (class templates). Batch 1 (28 Oct 2026): Barbarian, Cleric, Rogue,
// each subclass in its newest printing (Adam: when printings conflict, the newest wins). The plan,
// feature by feature, is dpr/dist/phase-b-plan.html; every rule is in sim/assumptions.js.
//
// A sheet names a subclass on any of its class levels: classes: { 3: "barbarian:berserker" }.
// Each entry here hooks into builds/classes.js:
//   state(k)            extra numbers on the level state: k.extraAc, k.extraSaves [abilities],
//                       k.extraWeaponBonus, k.third (a third caster's ability: "int")
//   weapon(k, comps, o) adds riders or effects to the weapon turn's components (o: weaponParts' options)
//   step(k, s)          changes a level's step: s.vars, s.resources, s.options, s.buffs, s.addons,
//                       s.openers, s.round1 (k: that level's state)
//   build(k, b, at)     build-level fields: b.defence, b.heals, b.reactions, b.rescues, b.spells,
//                       b.featureUses, ...; at(level) = the character level the class reaches it
//                       (99: never), for minLevel
//   notes               what the template leaves out, shown with the build
//   changes             { "<feature name on the plan page>": [state, reason] } where the build differs
//                       from the Phase B plan (dpr/dist/phase-b-plan.html); state "built" | "partial" |
//                       "not yet" | "skipped". Other features take the plan's status (have / new →
//                       built, part → partial, skip → skipped). The review page shows both.
// Sheet choices (with defaults) are read from the sheet: rageOfTheWilds, powerOfTheWilds,
// stormAura, forgeBlessing, scionResist; batch 2: drakeElement ("lightning"), primalBeast ("land");
// batch 3: genieKind ("efreeti"), dragonElement ("fire"); batch 4: maneuvers, arcaneShots, runes, landType
// ("temperate"), starryForm ("archer"), spiritTotem ("bear"). New fields of batches 3 and 4 are in reference.js.
// Batch 2 (29 Oct 2026): Ranger, Paladin, Bard. New fields they use: step.afterSpell, step.spellWeapon,
// build.regen, build.onTurn, build.auraTurn, build.bardic, build.counterFeature, defence.auraImmune,
// defence.retaliate, auraResist choose / self, relentless uses, reactions with onFail / rebuke / transfer
// / range "party" / triggers hit, foeAttacks, saveForced, rescues kind subtract and damage (all in the
// header of builds/reference.js); state k.extraTraining, k.extraStyle, k.unarmedDice, k.anyList,
// k.extraCantrips (builds/classes.js).
//
// Housekeeping H7 (20 Dec 2026): this file is the shared part (the helpers, as window.DPR_SUB_KIT, and the empty table,
// window.DPR_SUBCLASS_FEATURES); each class's subclasses are in builds/subclasses/<class>.js, and Import P's additions in
// builds/subclasses/import_p.js, loaded after this file in that order (the table's order is the same as before the split).
(function () {
  "use strict";
  const BPS = ["bludgeoning", "piercing", "slashing"];
  const ALL_TYPES = BPS.concat("acid", "cold", "fire", "force", "lightning", "necrotic", "poison", "psychic", "radiant", "thunder");
  // Beast Master's primal companions (2024): Beast's Strike damage (plus WIS), HP, saves before Primal Bond's PB.
  const BEASTS = {
    land: { name: "Beast of the Land", dmg: "1d8+2", type: "slashing", hp: "{5 + 5 * ranger}", saves: { str: 2, dex: 2, con: 2, int: -1, wis: 2, cha: 0 } },
    sea: { name: "Beast of the Sea", dmg: "1d6+2", type: "piercing", hp: "{5 + 5 * ranger}", saves: { str: 2, dex: 2, con: 2, int: -1, wis: 2, cha: 0 } },
    sky: { name: "Beast of the Sky", dmg: "1d4+3", type: "slashing", hp: "{4 + 4 * ranger}", saves: { str: -2, dex: 3, con: 1, int: -1, wis: 2, cha: 0 } },
  };
  const rageBuff = s => s.buffs.find(b => b.id === "rage");
  const zero = (spec, extra) => Object.assign({ type: "rider", on: "firstHit", dmg: "0", onHit: spec }, extra);
  const weaponAttack = (k, comps) => comps.find(c => c.type === "attack" && c.tag === "weapon");
  const add = (b, key, ...items) => { b[key] = (b[key] || []).concat(items); };
  // A feature paid from Channel Divinity in the party simulator.
  const cdFeature = (b, id, minLevel) => { add(b, "spells", { id, minLevel }); b.featureUses = Object.assign({}, b.featureUses, { [id]: { resource: "cd" } }); };
  // Monk: the Martial Arts die's sides by level; the elements of Warrior of the Elements.
  const maDie = m => (m >= 17 ? 12 : m >= 11 ? 10 : m >= 5 ? 8 : 6);
  const ELEMENTS = ["acid", "cold", "fire", "lightning", "thunder"];
  // Battle Master: the sheet's manoeuvres known at this level (3, 5 at 7, 7 at 10, 9 at 15).
  const knownManeuvers = k => (k.sheet.maneuvers || ["tripAttack", "precisionAttack", "riposte", "menacingAttack", "sweepingAttack", "goadingAttack", "parry", "rally", "distractingStrike"])
    .slice(0, k.n.fighter >= 15 ? 9 : k.n.fighter >= 10 ? 7 : k.n.fighter >= 7 ? 5 : 3);
  // Circles that spend Wild Shape on their own feature: its uses as a pool (2, 3 at 6, 4 at 17; one back on a short rest).
  const wildShapePool = (k, s) => { s.resources.wsUses = { name: "Wild Shape uses", max: k.n.druid >= 17 ? 4 : k.n.druid >= 6 ? 3 : 2, refresh: 1 }; };
  // Those circles and Moon take the plain Wild Shape choice away from Druid 3 (Adam, 30 Oct).
  const noBeasts = (b, at) => { const ws = b.spells.find(r => r.id === "wildShape"); if (ws && at(3) < 99) ws.maxLevel = at(3) - 1; return ws; };
  // Package W (9 Dec 2026, W4): beast forms back for the circles that spend Wild Shape uses on a feature, as a choice paid from those uses.
  const beastsFromUses = (b, at) => { if (at(3) < 99) featureFrom(b, "wildShapeShared", "wsUses", at(3)); };
  // Circle of the Land's lands: their always-prepared spells and Nature's Ward resistance.
  const LANDS = {
    arid: { resist: "fire", spells: ["blur", "burningHands", "fireBolt", "fireball", "blight", "wallOfStone"] },
    polar: { resist: "cold", spells: ["fogCloud", "holdPerson", "rayOfFrost", "sleetStorm", "iceStorm", "coneOfCold"] },
    temperate: { resist: "lightning", spells: ["mistyStep", "shockingGrasp", "sleep", "lightningBolt", "freedomOfMovement", "treeStride"] },
    tropical: { resist: "poison", spells: ["acidSplash", "rayOfSickness", "web", "stinkingCloud", "polymorph", "insectPlague"] },
  };
  // A simulator feature paid from a build resource (amount a use).
  function featureFrom(b, id, resource, minLevel, amount) { add(b, "spells", { id, minLevel }); b.featureUses = Object.assign({}, b.featureUses, { [id]: amount ? { resource, amount } : { resource } }); }
  // Genie patrons' damage type (Genie's Wrath, Elemental Gift).
  const GENIE = { dao: "bludgeoning", djinni: "thunder", efreeti: "fire", marid: "cold" };
  // Bardic Inspiration as a pool the college spends (CHA mod, at least 1; back on a short rest from Bard 5).
  function bardicPool(k, s) { s.resources.bardic = { name: "Bardic Inspiration", max: "{Math.max(1, cha)}", refresh: k.n.bard >= 5 ? "short" : "long" }; }
  // A simulator feature paid with a Bardic die.
  function bardicFeature(b, id, minLevel) { add(b, "spells", { id, minLevel }); b.featureUses = Object.assign({}, b.featureUses, { [id]: { resource: "bardic" } }); }

  window.DPR_SUB_KIT = { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature };
  // Sim feature entries the subclasses use live in sim/spells.js (feature: true).
  window.DPR_SUBCLASS_FEATURES = {};
})();
