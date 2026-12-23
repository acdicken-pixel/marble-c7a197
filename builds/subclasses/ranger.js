// Subclass templates: Ranger (batch 2) (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Ranger (batch 2) ----------------
    "ranger:drakewarden": {
      // Drake Companion (3): the drake as a body (build.bodies), Draconic Essence from the sheet's
      // drakeElement ("lightning" by default; acid, cold, fire, lightning or poison). Its Bite takes the
      // ranger's bonus action (+3 + PB, 1d6 + PB piercing), +1d6 of its element from 7 (Bond of Fang and
      // Scale), 2d6 from 15 (Perfected Bond); uncommanded, it dodges. Infused Strikes: once a round 1d6
      // of its element on an ally's weapon hit, counted as the ranger's damage (as Alex's drake).
      step(k, s) {
        const r = k.n.ranger, el = k.sheet.drakeElement || "lightning";
        if (r < 3) return;
        s.buffs.push({ id: "drake", name: "Drake companion", components: [{ type: "auto", dmg: "1d6", dmgType: el, tag: "drake" }] });
        s.addons.push({ name: "Drake Bite", bonusAction: true, components: [{ type: "attack", count: 1, toHit: "{3 + pb}", dmg: "1d6+{pb}", tag: "drake", dmgType: "piercing", companion: true }]
          .concat(r >= 7 ? [{ type: "rider", on: "everyHit", tag: "drake", dmg: r >= 15 ? "2d6" : "1d6", dmgType: el }] : []) });
        // Drake's Breath (11): 30-ft cone, DEX save for half, 8d6 (10d6 at 15), once a day or a 3rd+ slot.
        if (r >= 11) {
          s.resources.drakesBreath = { name: "Drake's Breath", max: 1, refresh: "long" };
          s.options.push({ name: "Drake's Breath", slot: { min: 3, free: "drakesBreath" },
            components: [{ type: "save", area: "all", ability: "dex", onSave: "half", dc: "{8 + pb + wis}", dmg: r >= 15 ? "10d6" : "8d6", dmgType: ["acid", "cold", "fire", "lightning", "poison"] }] });
        }
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        const el = k.sheet.drakeElement || "lightning";
        // Out before each fight (a tick box), or summoned with its action: free once a day, then a slot.
        b.support.push({ id: "drakePrecast", name: "Drake summoned before combat", default: true });
        add(b, "bodies", { id: "drake", name: "Drake", tag: "drake", precast: "drakePrecast", position: "front", minLevel: at(3),
          ac: "{14 + pb}", hp: "{5 + 5 * ranger}", immune: [el], saves: { str: 3, dex: "{1 + pb}", con: 2, int: -1, wis: "{2 + pb}", cha: -1 },
          dodgeUnless: "Drake Bite", summon: { slot: 1, freePerDay: 1 } });
        add(b.defence, "resist", { type: el, minLevel: at(7) });   // Bond of Fang and Scale
        // Perfected Bond (15): Reflexive Resistance, PB a day, its reaction halves a hit.
        add(b, "reactions", { id: "reflexiveResistance", name: "Reflexive Resistance", kind: "halveHit", uses: "{pb}", minLevel: at(15) });
      },
      notes: ["Draconic Gift (languages, Thaumaturgy) and riding the drake aren't modelled; Reflexive Resistance is used on the ranger, not the drake."],
    },
    "ranger:hunter": {
      // Hunter's Prey (3): Colossus Slayer (+1d8 once a turn on a creature missing HP: taken as every
      // turn) rides each weapon turn; Horde Breaker (one more attack on a second creature next to it) is a
      // copy of each weapon turn without it. The engine picks turn by turn (the rules: after each rest).
      weapon(k, comps) {
        if (k.n.ranger >= 3) comps.push({ type: "rider", on: "firstHit", dmg: "1d8", tag: "weapon", colossus: true });
      },
      step(k, s) {
        const r = k.n.ranger;
        if (r < 3) return;
        s.options = s.options.concat(s.options.filter(o => (o.components || []).some(c => c.colossus)).map(o => Object.assign({}, o, {
          name: `${o.name} (Horde Breaker)`,
          components: o.components.filter(c => !c.colossus).concat(Object.assign({}, s.weaponAttack, { count: 1, others: 1, othersOnly: true })),
        })));
        // Superior Hunter's Prey (11): once a turn, Hunter's Mark's die also hits a second creature.
        const hm = s.buffs.find(x => x.id === "huntersMark");
        if (hm && r >= 11) hm.components = (hm.components || []).concat({ type: "auto", others: 1, afterHit: true, dmg: r >= 20 ? "1d10" : "1d6", dmgType: "force", spell: true });
      },
      build(k, b, at) {
        // Defensive Tactics (7), Multiattack Defense: a creature that hits it has Disadvantage on its other
        // attacks on it that turn (taken as one attack a round at Disadvantage, no reaction).
        add(b, "rescues", { id: "multiattackDefense", name: "Multiattack Defense", kind: "advantage", on: ["attackOnSelf"], uses: 999, minLevel: at(7) });
        // Superior Hunter's Defense (15): reaction, resistance to a hit's damage.
        add(b, "reactions", { id: "superiorHuntersDefense", name: "Superior Hunter's Defense", kind: "halveHit", minLevel: at(15) });
      },
      notes: ["Escape the Horde and Hunter's Lore aren't modelled."],
      changes: {
        "Hunter's Prey": ["built", "Colossus Slayer on every weapon turn (taken as every turn: a creature already hurt), Horde Breaker as a copy of each weapon turn: the engine picks turn by turn rather than after each rest."],
        "Defensive Tactics": ["partial", "Multiattack Defense taken as one attack on it a round at Disadvantage; Escape the Horde isn't modelled."],
      },
    },
    "ranger:beastMaster": {
      // Primal Companion (3): the sheet's primalBeast "land" (default) | "sea" | "sky" as a body: AC 13 +
      // WIS, HP 5 + 5 × Ranger level (sky 4 + 4 ×), Beast's Strike at the ranger's spell attack: 1d8 + 2 +
      // WIS (sea 1d6 + 2, sky 1d4 + 3), commanded with the bonus action; uncommanded, it dodges.
      step(k, s) {
        const r = k.n.ranger, beast = BEASTS[k.sheet.primalBeast || "land"] || BEASTS.land;
        if (r < 3) return;
        // Exceptional Training (7): its strikes may deal Force damage (the better type against each target).
        const strike = { type: "attack", count: r >= 11 ? 2 : 1, toHit: "{pb + wis}", dmg: `${beast.dmg}+{wis}`, tag: "beast", dmgType: r >= 7 ? [beast.type, "force"] : beast.type };
        // Bestial Fury (11): two strikes a command, and Hunter's Mark's die on its first hit while the mark is up.
        const comps = [strike].concat(r >= 11 ? [{ type: "rider", on: "firstHit", dmg: r >= 20 ? "1d10" : "1d6", dmgType: "force", tag: "beast", needsBuff: "huntersMark", spell: true }] : []);
        s.addons.push({ name: "Beast's Strike", bonusAction: true, components: comps });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        const beast = BEASTS[k.sheet.primalBeast || "land"] || BEASTS.land;
        b.support.push({ id: "beastPrecast", name: "Primal companion out before combat", default: true });
        // Primal Bond: + PB to its saves.
        add(b, "bodies", { id: "beast", name: beast.name, tag: "beast", precast: "beastPrecast", position: "front", minLevel: at(3),
          ac: "{13 + wis}", hp: beast.hp, saves: Object.fromEntries(Object.entries(beast.saves).map(([a, v]) => [a, `{${v} + pb}`])), dodgeUnless: "Beast's Strike" });
      },
      notes: ["The primal companion can't be brought back in a fight (reviving it takes a minute); the Attack action's attack given up to command it, the Land beast's charge and the Sea beast's grapple aren't modelled."],
      changes: {
        "Share Spells": ["skipped", "None of the templates' modelled Ranger spells target only the ranger, so there's nothing to share."],
      },
    },
    "ranger:gloomStalker": {
      // Iron Mind (7): WIS save proficiency (INT if it already has WIS).
      state(k) {
        if (k.n.ranger < 7) return;
        const first = window.DPR_CLASSES.CLASSES[k.first].saves;
        k.extraSaves = (k.extraSaves || []).concat(first.includes("wis") ? "int" : "wis");
      },
      step(k, s) {
        const r = k.n.ranger;
        if (r < 3) return;
        // Dread Ambusher (3): Dreadful Strike once a turn, +2d6 psychic (2d8 at 11), WIS mod a day.
        // Stalker's Flurry (11), Sudden Strike: the same damage to another creature next to the target.
        s.resources.dreadfulStrike = { name: "Dreadful Strike", max: "{Math.max(1, wis)}", refresh: "long" };
        const die = r >= 11 ? "2d8" : "2d6";
        s.addons.push({ name: "Dreadful Strike", cost: { dreadfulStrike: 1 }, components: [{ type: "rider", on: "firstHit", dmg: die, dmgType: "psychic", tag: "weapon" }]
          .concat(r >= 11 ? [{ type: "auto", others: 1, afterHit: true, dmg: die, dmgType: "psychic" }] : []) });
      },
      build(k, b, at) {
        // Shadowy Dodge (15): reaction, Disadvantage on an attack against it (the teleport isn't counted).
        add(b, "rescues", { id: "shadowyDodge", name: "Shadowy Dodge", kind: "advantage", on: ["attackOnSelf"], reaction: true, uses: 999, minLevel: at(15) });
      },
      notes: ["Dread Ambusher's initiative bonus and leap, Umbral Sight and Mass Fear aren't modelled."],
    },
    "ranger:feyWanderer": {
      // Dreadful Strikes (3): once a turn, +1d4 psychic on a weapon hit (1d6 at 11).
      weapon(k, comps) {
        if (k.n.ranger >= 3) comps.push({ type: "rider", on: "firstHit", dmg: k.n.ranger >= 11 ? "1d6" : "1d4", dmgType: "psychic", tag: "weapon" });
      },
      build(k, b, at) {
        // Fey Reinforcements (11): Summon Fey (always known from 9) free once a day, and without concentration.
        const sf = b.spells.find(r => r.id === "summonFey");
        if (sf && at(11) < 99) Object.assign(sf, { armaFrom: at(11), noConcFrom: at(11) });
        // Beguiling Twist (7): Advantage on saves against Charmed and Frightened; a reaction on a passed save, WIS save or Frightened.
        if (at(7) < 99) {
          add(b.defence, "condAdvantage", { conditions: ["charmed", "frightened"], minLevel: at(7) });
          add(b, "reactions", { id: "beguilingTwist", name: "Beguiling Twist", kind: "rebuke", trigger: "saved", share: 0.1, save: null, onFail: { id: "beguilingTwist", name: "Frightened", conditions: ["charmed", "frightened"], save: "wis", repeatSave: true, effect: { attackDis: true } }, minLevel: at(7) });
        }
      },
      notes: ["Fey Reinforcements' Summon Fey without concentration lasts the fight (its minute). Otherworldly Glamour and Misty Wanderer aren't modelled."],
      changes: {
        "Beguiling Twist": ["built", "The Advantage, and a reaction on a tenth of its passed saves (those against a charm or fear), its own only (built in the sweep)."],
        "Fey Reinforcements": ["built", "Summon Fey free once a day from Ranger 11, cast without concentration (built with batch 3)."],
      },
    },
    "ranger:horizonWalker": {
      // Distant Strike (11): with the Attack action, one more attack on a third creature (taken as one
      // more attack on another creature).
      weapon(k, comps, o) {
        const a = weaponAttack(k, comps);
        if (a && k.n.ranger >= 11 && !o.count) comps.push(Object.assign({}, a, { count: 1, others: 1, othersOnly: true }));
      },
      step(k, s) {
        // Planar Warrior (3): a bonus action, the next hit this turn adds 1d8 force (2d8 at 11).
        if (k.n.ranger >= 3) s.addons.push({ name: "Planar Warrior", bonusAction: true,
          components: [{ type: "rider", on: "firstHit", dmg: k.n.ranger >= 11 ? "2d8" : "1d8", dmgType: "force", tag: "weapon" }] });
      },
      build(k, b, at) {
        add(b, "reactions", { id: "spectralDefense", name: "Spectral Defense", kind: "halveHit", minLevel: at(15) });   // Spectral Defense (15)
      },
      notes: ["Planar Warrior's turning the hit's own damage into force isn't counted (only its extra die). Detect Portal and Ethereal Step aren't modelled."],
    },
    "ranger:monsterSlayer": {
      step(k, s) {
        // Slayer's Prey (3): a bonus action, the first hit each turn on that creature +1d6, until a rest.
        if (k.n.ranger >= 3) {
          s.buffs.push({ id: "slayersPrey", name: "Slayer's Prey", start: "cast", lasts: "rest", riders: [{ on: "firstHit", dmg: "1d6", tag: "weapon" }] });
          s.openers.push({ name: "Slayer's Prey", buff: "slayersPrey", cost: {}, turns: "any" });
        }
        // Magic-User's Nemesis (11): once a short rest.
        if (k.n.ranger >= 11) s.resources.nemesis = { name: "Magic-User's Nemesis", max: 1, refresh: "short" };
      },
      build(k, b, at) {
        // Supernatural Defense (7): +1d6 to its saves against the prey (taken as against everything,
        // once a round; a d6 added after a failed save turns the same saves as one added before).
        add(b, "rescues", { id: "supernaturalDefense", name: "Supernatural Defense", kind: "die", amount: 6, on: ["ownSave"], uses: 999, minLevel: at(7) });
        // Magic-User's Nemesis (11): a creature's spell fails on a WIS save, like Counterspell.
        b.counterFeature = { name: "Magic-User's Nemesis", resource: "nemesis", save: "wis", minLevel: at(11) };
        // Slayer's Counter (15): a reaction attack when the prey forces a save.
        add(b, "reactions", { id: "slayersCounter", name: "Slayer's Counter", kind: "attack", trigger: "saveForced", minLevel: at(15) });
        // Package AU (AU15): if that attack hits, the save succeeds: a failed save turned into a success with its hit chance (the same Reaction
        // as the attack above, so not charged again).
        add(b, "rescues", { id: "slayersCounterSave", name: "Slayer's Counter (save)", kind: "autoHit", on: ["ownSave"], chance: "hit", free: true, uses: 999, minLevel: at(15) });
      },
      notes: ["Slayer's Prey is taken as on the creature it fights. Hunter's Sense isn't modelled."],
      changes: { "Slayer's Counter": ["built", "The reaction attack when a creature forces a save, and the save passing when it hits (its hit chance; package AU)."] },
    },
    "ranger:swarmkeeper": {
      step(k, s) {
        const r = k.n.ranger;
        if (r < 3) return;
        // Gathered Swarm (3): once a turn on a hit, +1d6 piercing (1d8 at 11, Mighty Swarm); or from 11,
        // the push: STR save or moved 15 ft and, Large or smaller, knocked Prone. One a turn (exclusive).
        s.addons.push({ name: "Gathered Swarm", exclusive: "swarm", components: [{ type: "rider", on: "firstHit", dmg: r >= 11 ? "1d8" : "1d6", dmgType: "piercing" }] });
        if (r >= 11) s.addons.push({ name: "Mighty Swarm (Prone)", exclusive: "swarm",
          components: [zero({ id: "mightySwarm", name: "Mighty Swarm", save: "str", dc: "{8 + pb + wis}", turns: 1, effect: { prone: true, pushed: 15 } })] });   // AP19: moved 15 ft, then Prone
      },
      build(k, b, at) {
        // Swarming Dispersal (15): reaction, resistance to a hit, PB a day (the teleport isn't counted).
        add(b, "reactions", { id: "swarmingDispersal", name: "Swarming Dispersal", kind: "halveHit", uses: "{pb}", minLevel: at(15) });
      },
      notes: ["Gathered Swarm's push without Mighty Swarm and its move option, and Writhing Tide, aren't modelled."],
    },
    "ranger:winterWalker": {
      step(k, s) {
        const r = k.n.ranger;
        if (r < 3) return;
        // Frigid Explorer (3): Biting Cold (its cold damage ignores resistance: its weapon riders and its
        // spells) and Polar Strikes (+1d4 cold once a turn on a weapon hit, 1d6 at 11).
        s.spellDamage = [{ types: ["cold"], ignoreResist: true }];
        s.addons.push({ name: "Polar Strikes", components: [{ type: "rider", on: "firstHit", dmg: r >= 11 ? "1d6" : "1d4", dmgType: "cold", tag: "weapon", ignoreResist: ["cold"] }] });
        // Frozen Haunt (15): once a day with Hunter's Mark (taken as the day's first fight): 2d4 cold to the
        // creatures around it each turn, for a build that fights in melee (an archer's foes aren't within 15 ft).
        if (r >= 15) {
          s.resources.frozenHaunt = { name: "Frozen Haunt", max: 1, refresh: "long", slotRestore: 4 };   // restored with a level 4+ slot (package AU, Q8)
          s.buffs.push({ id: "frozenHaunt", name: "Frozen Haunt", cost: { frozenHaunt: 1 },
            components: k.ranged ? [] : [{ type: "auto", dmg: "2d4", dmgType: "cold", ignoreResist: ["cold"] }, { type: "auto", others: 2, dmg: "2d4", dmgType: "cold", ignoreResist: ["cold"] }] });
        }
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        add(b.defence, "resist", { type: "cold", minLevel: at(3) });
        // Hunter's Rime (3): casting Hunter's Mark gives 1d10 + Ranger level temporary HP.
        b.tempOnTurn = { match: "Hunter's Mark", amount: "{5.5 + ranger}" };
        add(b, "spells", { id: "fortifyingSoul", seat: 1, minLevel: at(7) });   // Fortifying Soul (7)
        // Frozen Haunt (15; package AU, AU16): while the form lasts, immune to Cold and to Grappled, Prone and Restrained.
        if (at(15) < 99) {
          b.defence.buffImmune = Object.assign({}, b.defence.buffImmune, { frozenHaunt: ["cold"] });
          b.defence.lateConditions = (b.defence.lateConditions || []).concat({ src: "frozenHaunt", conditions: ["grappled", "prone", "restrained"], minLevel: at(15) });
        }
        // Chilling Retribution (11): reaction when hit, WIS save or Stunned until the end of its next turn
        // (the creature's turn now ending counts as one), WIS mod a day.
        add(b, "reactions", { id: "chillingRetribution", name: "Chilling Retribution", kind: "rebuke", trigger: "hit", uses: "{Math.max(1, wis)}", minLevel: at(11),
          onFail: { id: "chillingRetribution", name: "Chilling Retribution", conditions: ["stunned"], save: "wis", dc: "{8 + pb + wis}", untilCasterTurn: true, effect: { advAll: true } } });
        // Package AP (AP4, 19 Dec 2026): a reaction on the creature's turn, Stunned "until the end of your next turn", which comes before its
        // next turn: it loses only that turn's attacks after the hit (not split mid-turn: not counted), and attacks on it have Advantage meanwhile.
      },
      notes: ["Hunter's Rime's temporary HP come with the turn that casts Hunter's Mark (counted when the turn hits). Frozen Haunt's moving through creatures is positions."],
      changes: { "Frozen Haunt": ["built", "The cold aura for builds that fight in melee (none for an archer), immunity to Cold, Grappled, Prone and Restrained while it lasts; once a day and again for a level 4+ slot when worth it (package AU)."] },
    },
  });
})();
