// Subclass templates: Sorcerer (batch 3) (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Sorcerer (batch 3) ----------------
    "sorcerer:divineSoul": {
      build(k, b, at) {
        // Favored by the Gods (3): + 2d4 to a failed attack or save (taken as + 5), once a short rest.
        add(b, "rescues", { id: "favoredByTheGods", name: "Favored by the Gods", kind: "bonus", amount: 5, on: ["ownAttack", "ownSave"], uses: 1, shortRest: 1, minLevel: at(3) });
        // Empowered Healing (6): healing dice below average rerolled once (engine piece 11).
        if (at(6) < 99) b.healBonus = Object.assign({}, b.healBonus, { reroll: at(6) });
        // Unearthly Recovery (18): a bonus action below half HP, half its HP back, once a day.
        add(b, "heals", { id: "unearthlyRecovery", name: "Unearthly Recovery", uses: 1, dice: "{Math.floor(hp / 2)}", bonusAction: true, targets: "self", minLevel: at(18) });
      },
      notes: ["Divine Magic: Cleric spells are allowed by the build check; the affinity spell is Cure Wounds (Good). Otherworldly Wings aren't modelled; Empowered Healing's Sorcery Point isn't charged."],
      changes: { "Empowered Healing": ["built", "Its healing spells' below-average dice rerolled once; the Sorcery Point it costs isn't charged."] },
    },
    "sorcerer:draconic": {
      state(k) {
        if (k.n.sorcerer < 3) return;
        // Draconic Resilience (3): + 1 HP a Sorcerer level; unarmoured AC 10 + DEX + CHA.
        k.extraHp = (k.extraHp || 0) + k.n.sorcerer;
        if (k.armorType === "none" && !k.shield) k.unarmoredAc = (k.unarmoredAc || 0) + Math.max(0, k.m.cha);
      },
      step(k, s) {
        // Elemental Affinity (6): + CHA on one damage roll of its spells of its element (the sheet's dragonElement).
        if (k.n.sorcerer >= 6) s.spellDamage = [{ types: [k.sheet.dragonElement || "fire"], flat: "{Math.max(1, cha)}" }];
      },
      build(k, b, at) {
        add(b.defence, "resist", { type: k.sheet.dragonElement || "fire", minLevel: at(6) });
        // Dragon Companion (18): Summon Dragon (prepared from 9) free once a day and without concentration.
        const sd = b.spells.find(r => r.id === "summonDragon");
        if (sd && at(18) < 99) Object.assign(sd, { armaFrom: at(18), noConcFrom: at(18) });
      },
      notes: ["Dragon Wings aren't modelled."],
      changes: { "Dragon Companion": ["built", "Summon Dragon free once a day and without concentration from 18 (built with batch 3)."] },
    },
    "sorcerer:wildMagic": {
      build(k, b, at) {
        // Tides of Chaos (3): Advantage on one roll, back after a surge (taken as twice a day).
        add(b, "rescues", { id: "tidesOfChaos", name: "Tides of Chaos", kind: "advantage", on: ["ownAttack", "ownSave"], uses: 2, minLevel: at(3) });
        // Bend Luck (6): reaction, 1 Sorcery Point: 1d4 off a creature's attack on the party, or onto an ally's attack or save.
        add(b, "rescues", { id: "bendLuck", name: "Bend Luck", kind: "subtract", amount: 4, on: ["attackOnSelf", "attackOnAlly"], reaction: true, resource: "sp", minLevel: at(6) },
          { id: "bendLuckAlly", name: "Bend Luck (ally)", kind: "die", amount: 4, on: ["allyAttack", "allySave"], reaction: true, resource: "sp", minLevel: at(6) });
      },
      notes: ["The surge table isn't modelled (a 1 in 20 roll on a mostly non-combat table). Bend Luck on creatures' saves isn't either."],
      changes: {
        "Wild Magic Surge": ["skipped", "A 1 in 20 roll after a slotted spell, on a table mostly about other things (Adam, 30 Oct)."],
        "Controlled Chaos": ["skipped", "Waits on Wild Magic Surge."],
        "Tamed Surge": ["skipped", "Waits on Wild Magic Surge."],
        "Bend Luck": ["built", "1d4 off creatures' attacks on the party (engine piece 6) or onto an ally's attack or save, for 1 Sorcery Point; creatures' saves aren't counted."],
      },
    },
    "sorcerer:aberrant": {
      step(k, s) {
        // Psionic Sorcery (6; import package B2): its Psionic Spells (level 1+) may be cast with Sorcery Points equal to their level (plan/build.js).
        if (k.n.sorcerer >= 6) s.psionicSpells = [].concat(...Object.values(((window.DPR_SUBCLASSES || {})["sorcerer:aberrant"] || {}).spells || {}));
        // Warping Implosion (18): an action, once a day: creatures within 30 ft STR save, 3d10 force, half on a success.
        if (k.n.sorcerer >= 18) {
          s.resources.warpingImplosion = { name: "Warping Implosion", max: 1, refresh: "long" };
          s.options.push({ name: "Warping Implosion", cost: { warpingImplosion: 1 }, components: [{ type: "save", area: "all", ability: "str", onSave: "half", dmg: "3d10", dmgType: "force" }] });
        }
      },
      build(k, b, at) {
        // Psychic Defenses (6): psychic resistance; Advantage on saves against Charmed and Frightened.
        add(b.defence, "resist", { type: "psychic", minLevel: at(6) });
        if (at(6) < 99) add(b.defence, "condAdvantage", { conditions: ["charmed", "frightened"], minLevel: at(6) });
      },
      notes: ["Telepathic Speech, Revelation in Flesh and Warping Implosion's pull aren't modelled."],
      changes: { "Psionic Sorcery": ["built", "Each Psionic Spell of level 1+ also has a version paid with Sorcery Points equal to its level, at that level (import package B2, Adam, 30 Nov 2026); in the party simulator's own casts it still takes a slot."] },
    },
    "sorcerer:clockwork": {
      // Trance of Order (14): a bonus action, one fight a day (or 5 Sorcery Points): a d20 under 10 counts as 10, taken as + 3
      // on its attack rolls, saves and concentration saves. Attacks on it losing Advantage isn't counted.
      step(k, s) {
        if (k.n.sorcerer < 14) return;
        s.resources.trance = { name: "Trance of Order", max: 1, refresh: "long" };
        s.buffs.push({ id: "tranceOfOrder", name: "Trance of Order", start: "cast", toHit: 3 });
        s.openers.push({ name: "Trance of Order", buff: "tranceOfOrder", cost: { trance: 1 }, turns: "any" },
          { name: "Trance of Order (5 SP)", buff: "tranceOfOrder", cost: { sp: 5 }, turns: "any", whenOut: "trance" });
      },
      build(k, b, at) {
        if (at(14) < 99) {
          b.defence.buffSave = Object.assign({}, b.defence.buffSave, { tranceOfOrder: 3 });
          b.defence.buffConc = Object.assign({}, b.defence.buffConc, { tranceOfOrder: 3 });
        }
        // Restore Balance (3): reaction, cancels Advantage on a roll, PB a day (taken as Disadvantage on an attack against the party).
        add(b, "rescues", { id: "restoreBalance", name: "Restore Balance", kind: "advantage", on: ["attackOnSelf", "attackOnAlly"], reaction: true, uses: "{pb}", minLevel: at(3) });
        featureFrom(b, "bastionOfLaw", "sp", at(6), 3);   // Bastion of Law (6), 3 Sorcery Points
        add(b, "spells", { id: "clockworkCavalcade", seat: 1, minLevel: at(18) });   // Clockwork Cavalcade (18)
      },
      notes: ["Restore Balance is taken as Disadvantage on an attack (it cancels Advantage, so it overstates when the attack had none)."],
      changes: {
        "Restore Balance": ["partial", "Taken as Disadvantage on an attack against it or an ally, PB a day: it can only cancel Advantage, so this overstates."],
        "Trance of Order": ["built", "A minimum roll of 10 taken as + 3 on attacks and saves, once a day or for 5 Sorcery Points; attacks on it losing Advantage isn't counted (built in the sweep)."],
      },
    },
    "sorcerer:shadow": {
      step(k, s) {
        // Umbral Form (18): once a day with Innate Sorcery (taken as the day's first fight): resistance to all but force and radiant.
        if (k.n.sorcerer >= 18) {
          s.resources.umbralForm = { name: "Umbral Form", max: 1, refresh: "long" };
          s.buffs.push({ id: "umbralForm", name: "Umbral Form", cost: { umbralForm: 1 } });
        }
      },
      build(k, b, at) {
        // Strength of the Grave (3): at 0 HP a CHA save (5 + the damage, taken as DC 15) leaves it at CHA mod + Sorcerer level, once a day.
        if (at(3) < 99) b.relentless = { from: at(3), hp: "{Math.max(1, cha + sorcerer)}", uses: 1, name: "Strength of the Grave", save: { ability: "cha", dc: 15 } };
        // Eyes of the Dark (3): its own Darkness, which it sees through.
        add(b, "spells", { id: "darknessShadow", minLevel: at(3) });
        // Beasts of Ill Omen (6): 3 Sorcery Points, Summon Beast with no slot and no concentration.
        // Package AU (AU37): cast with the Bonus Action (the turn keeps its action: bonusCast), and its creature's foe at Disadvantage on saves
        // against the Sorcerer's spells while it's out.
        add(b, "spells", { id: "summonBeast", cost: { sp: 3 }, noConc: true, bonusCast: true, saveDis: true, minLevel: at(6) });
        if (at(18) < 99) b.defence.buffResist = Object.assign({}, b.defence.buffResist, { umbralForm: ALL_TYPES.filter(t => t !== "force" && t !== "radiant") });
      },
      notes: ["Strength of the Grave's DC is taken as 15. Shadow Walk (a teleport) isn't modelled."],
      changes: {
        "Beasts of Ill Omen": ["built", "Summon Beast for 3 Sorcery Points with no slot and no concentration, cast with the Bonus Action beside the turn's action, and the creature it fights at Disadvantage on saves against its spells (package AU)."],
        "Umbral Form": ["built", "Once a day, taken as one fight: resistance to all but force and radiant."],
      },
    },
    "sorcerer:storm": {
      step(k, s) {
        // Heart of the Storm (6): a 1st+ level lightning or thunder spell also deals half its Sorcerer level to
        // creatures of its choice within 10 ft (taken as two others).
        if (k.n.sorcerer >= 6) s.afterSpell = [{ types: ["lightning", "thunder"], minSpellLevel: 1,
          components: [{ type: "auto", others: 2, dmg: "{Math.floor(sorcerer / 2)}", dmgType: ["lightning", "thunder"] }] }];
      },
      build(k, b, at) {
        add(b.defence, "resist", { type: "lightning", minLevel: at(6) }, { type: "thunder", minLevel: at(6) });
        // Storm's Fury (14): reaction when hit in melee, Sorcerer level lightning back (the push isn't counted).
        add(b, "reactions", { id: "stormsFury", name: "Storm's Fury", kind: "rebuke", trigger: "hit", melee: true, dmg: "{sorcerer}", dmgType: "lightning", minLevel: at(14) });
        if (at(18) < 99) b.defence.immune = (b.defence.immune || []).concat("lightning", "thunder");   // Wind Soul (18)
      },
      notes: ["Tempestuous Magic, Storm Guide and Wind Soul's flight aren't modelled."],
    },
    "sorcerer:spellfire": {
      step(k, s) {
        const n = k.n.sorcerer;
        if (n < 3) return;
        // Spellfire Burst (3): once a turn when it spends Sorcery Points (Metamagic), Radiant Fire: 1d4 fire or
        // radiant to a creature (1d8 at 14).
        const burst = { type: "auto", dmg: n >= 14 ? "1d8" : "1d4", dmgType: ["fire", "radiant"] };
        s.addons = s.addons.map(a => (a.metamagic && a.cost && a.cost.sp ? Object.assign({}, a, { components: (a.components || []).concat(burst) }) : a));
        if (s.quicken) s.quicken = Object.assign({}, s.quicken, { components: [burst] });
      },
      build(k, b, at) {
        // Package AU (AU35, AU36): Bolstering Flames in Radiant Fire's place when a member is Bloodied and worth it (the party simulator), and
        // Absorb Spells' 1d4 Sorcery Points back on a Counterspell that lands.
        b.bolsteringFlames = { temp: "{2.5 + cha + (sorcerer >= 14 ? sorcerer : 0)}", burst: "{sorcerer >= 14 ? 4.5 : 2.5}", minLevel: at(3) };
        b.absorbSpells = { minLevel: at(6) };
        // Crown of Spellfire (18): with Innate Sorcery, once a turn when hit, CHA mod Hit Dice off the damage.
        add(b, "reactions", { id: "burningLifeForce", name: "Burning Life Force", kind: "reduce", dice: "{Math.max(1, cha)}d6", whileBuff: "innate", minLevel: at(18) });
        if (at(18) < 99) b.defence.spellAvoid = { whileBuff: "innate", minLevel: at(18) };   // Spell Avoidance (package AV, AU42)
      },
      notes: ["Crown of Spellfire's flight isn't modelled; Burning Life Force doesn't spend its Hit Dice."],
      changes: {
        "Spellfire Burst": ["built", "Radiant Fire on turns that spend Sorcery Points on Metamagic, or Bolstering Flames' temporary HP in its place when a member is Bloodied and the HP are worth more (package AU)."],
        "Absorb Spells": ["built", "Counterspell always prepared; 1d4 Sorcery Points back when it lands (package AU)."],
        "Honed Spellfire": ["built", "Radiant Fire's 1d8; Bolstering Flames + Sorcerer level (package AU)."],
        "Crown of Spellfire": ["built", "Burning Life Force (Hit Dice off a hit) and Spell Avoidance (no damage on a success, half on a failure, on the share of save damage that is spells; package AV) while Innate Sorcery is up; the flight is positions."],
      },
    },
  });
})();
