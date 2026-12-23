// Subclass templates: Artificer (2025: Eberron: Forge of the Artificer; the Reanimator: Ravenloft: The Horrors Within) (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Artificer (2025: Eberron: Forge of the Artificer; the Reanimator: Ravenloft: The Horrors Within) ----------------
    // Adam, 23 Nov 2026 (the class's seven questions, all as Claude recommended). Each entry's limitations are in OPEN_QUESTIONS.md.
    "artificer:alchemist": {
      // Alchemical Savant (5): + INT to one damage roll of an acid, fire or poison spell; Chemical Mastery (15) Alchemical Eruption: + 2d8
      // (counted as the spell's own type) on such a spell once a turn.
      step(k, s) {
        const a = k.n.artificer;
        if (a >= 5) s.spellDamage = [{ types: ["acid", "fire", "poison"], flat: a >= 15 ? "{Math.max(1, int)}+2d8" : "{Math.max(1, int)}" }];
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        // Experimental Elixir (3): elixirs each morning (2, 3 at 5, 4 at 9, 5 at 15), drunk between fights; the rolled effect at its
        // average: the Healing sixth (2d8 + INT) as a pool for healing between fights. Swiftness, Resilience, Boldness, Flight and
        // Transformation aren't counted.
        add(b, "heals", { id: "elixirs", name: "Experimental Elixirs (their Healing share)", pool: "{(artificer >= 15 ? 5 : artificer >= 9 ? 4 : artificer >= 5 ? 3 : 2) * (9 + Math.max(1, int)) / 6}",
          betweenOnly: true, minLevel: at(3) });
        // Restorative Reagents (9): Lesser Restoration free INT times a day.
        add(b, "spells", { id: "lesserRestoration", seat: Math.max(1, k.m.int), source: "Restorative Reagents", minLevel: at(9) });
        // Chemical Mastery (15): resistance to acid and poison, immune to Poisoned.
        add(b.defence, "resist", { type: "acid", minLevel: at(15) }, { type: "poison", minLevel: at(15) });
        add(b.defence, "lateConditions", { conditions: ["poisoned"], minLevel: at(15) });
      },
      notes: ["Experimental Elixirs: only their Healing sixth is counted (between fights); the other five effects aren't. Chemical Mastery's free Tasha's Bubbling Cauldron isn't counted."],
    },
    "artificer:armorer": {
      // Arcane Armor, the Guardian model (Adam: as recommended): its Thunder Pulse (sheet weapon "thunderPulse", 1d8 thunder, 1d10 at 15)
      // with INT; Extra Attack (5); Improved Arsenal (9): + 1 to its attack and damage.
      state(k) {
        const a = k.n.artificer;
        // Armor Training (3): heavy armour.
        if (a >= 3) { const x = k.extraTraining || {}; k.extraTraining = Object.assign({}, x, { armor: (x.armor || []).concat("heavy") }); }
        if (a < 3 || k.sheet.weapon !== "thunderPulse") return;
        if (k.m.int >= k.mod) { k.ability = "int"; k.mod = k.m.int; }
        if (a >= 5) k.attacks = Math.max(k.attacks, 2);
        if (a >= 9) k.extraWeaponBonus = (k.extraWeaponBonus || 0) + 1;
        if (a >= 15) k.dice = "1d10";
      },
      // A creature the pulse hits has Disadvantage on attacks against anyone but the Armorer until its next turn.
      weapon(k, comps) {
        if (k.n.artificer >= 3 && k.sheet.weapon === "thunderPulse") comps.push(zero({ id: "thunderPulse", name: "Thunder Pulse", turns: 1, effect: { othersDis: true } }));
      },
      build(k, b, at) {
        // Defensive Field (3): while Bloodied, a bonus action for temporary HP equal to the Artificer level: counted as half of it at
        // each fight's start (it's Bloodied in about half of them; the bonus action's cost isn't counted).
        if (at(3) < 99) b.fightTemp = { amount: "{Math.round(artificer / 2)}", minLevel: at(3) };
      },
      notes: ["Guardian model only. Defensive Field counted as half its temporary HP at each fight's start. Armor Replication's extra armour item and Perfected Armor's pull-and-strike reaction aren't counted."],
    },
    "artificer:artillerist": {
      // Eldritch Cannon (3), the Force Ballista (Adam: as recommended): commanded with the bonus action, a ranged spell attack, 2d8 force
      // (3d8 from 9, Explosive Cannon); two cannons from 15 (Fortified Position). Arcane Firearm (5): + 1d8 to one damage roll of a spell.
      step(k, s) {
        const a = k.n.artificer;
        if (a < 3) return;
        s.addons.push({ name: "Eldritch Cannon: Force Ballista", bonusAction: true,
          components: [{ type: "attack", count: a >= 15 ? 2 : 1, toHit: "{dc - 8}", dmg: a >= 9 ? "3d8" : "2d8", dmgType: "force", tag: "cannon", companion: true }] });
        if (a >= 5) s.spellDamage = [{ types: ALL_TYPES, flat: "1d8" }];
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        // Out before each fight (a tick box), as the drake: made free once a day, again with a slot if destroyed.
        b.support.push({ id: "cannonPrecast", name: "Eldritch Cannon made before combat", default: true });
        const cannon = (id, name, minLevel) => ({ id, name, tag: "cannon", precast: "cannonPrecast", position: "back", minLevel, ac: 18, hp: "{5 * artificer}",
          saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, immune: ["poison", "psychic"], summon: { slot: 1, freePerDay: 1 } });
        add(b, "bodies", cannon("cannon", "Eldritch Cannon", at(3)));
        if (at(15) < 99) add(b, "bodies", cannon("cannon2", "Eldritch Cannon (second)", at(15)));
      },
      notes: ["Force Ballista only (its push isn't counted). Explosive Cannon's Detonate, Fortified Position's Cover, and the Protector and Flamethrower options aren't counted."],
    },
    "artificer:battleSmith": {
      // Battle Ready (3): INT for attacks with a magic weapon (Replicate Magic Item's +1 Weapon); Extra Attack (5).
      state(k) {
        const a = k.n.artificer;
        if (a < 3) return;
        // Weapon Knowledge (3): martial weapons.
        { const x = k.extraTraining || {}; k.extraTraining = Object.assign({}, x, { weapons: "martial" }); }
        if (((k.sheet.weaponBonus || 0) + (k.extraWeaponBonus || 0)) > 0 && k.m.int >= k.mod) { k.ability = "int"; k.mod = k.m.int; }
        if (a >= 5) k.attacks = Math.max(k.attacks, 2);
      },
      // Steel Defender (3): commanded with the bonus action, Force-Empowered Rend 1d8 + 2 + INT force at the spell attack; Arcane Jolt
      // (9): + 2d6 force (4d6 from 15) on a hit, INT times a day, once a turn.
      step(k, s) {
        const a = k.n.artificer;
        if (a < 3) return;
        s.addons.push({ name: "Force-Empowered Rend", bonusAction: true,
          components: [{ type: "attack", count: 1, toHit: "{dc - 8}", dmg: "1d8+2+{int}", dmgType: "force", tag: "defender", companion: true }] });
        if (a >= 9) {
          s.resources.arcaneJolt = { name: "Arcane Jolt", max: Math.max(1, k.m.int), refresh: "long" };
          s.addons.push({ name: "Arcane Jolt", cost: { arcaneJolt: 1 }, exclusive: "jolt", components: [{ type: "rider", on: "firstHit", dmg: a >= 15 ? "4d6" : "2d6", dmgType: "force" }] });
        }
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        b.support.push({ id: "defenderPrecast", name: "Steel Defender out before combat", default: true });
        // Import package B2 (Adam, 30 Nov 2026). Deflect Attack: the defender's reaction gives Disadvantage to an attack on an ally next to it
        // (as the Protection style), one a round, not the Artificer's own reaction. Arcane Jolt's Restorative Energy: 2d6 (4d6 from 15)
        // healing instead of the force, a simulator choice on a turn that jolts (sim/fight/choices.js).
        add(b, "rescues", { id: "deflectAttack", name: "Deflect Attack (Steel Defender)", kind: "advantage", on: ["attackOnAlly"], free: true, uses: 999, minLevel: at(3) });
        if (at(9) < 99) b.joltHeal = { dice: "{artificer >= 15 ? '4d6' : '2d6'}", minLevel: at(9) };
        add(b, "bodies", { id: "defender", name: "Steel Defender", tag: "defender", precast: "defenderPrecast", position: "front", minLevel: at(3),
          ac: "{12 + int}", hp: "{5 + 5 * artificer}", saves: { str: 2, dex: 1, con: 2, int: 0, wis: 0, cha: -2 }, immune: ["poison"],
          dodgeUnless: "Force-Empowered Rend", summon: { slot: 1 } });
      },
      notes: ["Extra Attack's option to swap an attack for the defender's Rend, the defender's Repair and Improved Deflection aren't counted. Deflect Attack and Arcane Jolt's healing are (import package B2)."],
    },
    "artificer:cartographer": {
      // Guided Precision (5): + INT to one damage roll of a spell once a turn (taken for any spell; by the text its own list's spells, or
      // attacks on a creature under its Faerie Fire).
      step(k, s) { if (k.n.artificer >= 5) s.spellDamage = [{ types: ALL_TYPES, flat: "{Math.max(1, int)}" }]; },
      build(k, b, at) {
        if (at(3) === 99) return;
        // Illuminated Cartography (3): Faerie Fire free INT times a day.
        add(b, "spells", { id: "faerieFire", seat: Math.max(1, k.m.int), source: "Illuminated Cartography", minLevel: at(3) });
        // Adventurer's Atlas (3): the party's map holders (1 + INT, the whole party) add 1d4 to Initiative: + 2.5 in the fixed order.
        b.partyInit = { amount: 2.5, minLevel: at(3) };
      },
      notes: ["Adventurer's Atlas taken as covering the whole party. Portal Jump, Ingenious Movement's teleport, Superior Atlas's Safe Haven and Unerring Path aren't counted."],
    },
    "artificer:reanimator": {
      // Reanimated Companion (3): commanded with the bonus action, Dreadful Swipe 1d4 + INT necrotic at the spell attack (1d6 from 5:
      // Strange Modifications' Ferocity, the template's choice).
      step(k, s) {
        const a = k.n.artificer;
        if (a < 3) return;
        s.addons.push({ name: "Dreadful Swipe", bonusAction: true,
          components: [{ type: "attack", count: 1, toHit: "{dc - 8}", dmg: `${a >= 5 ? "1d6" : "1d4"}+{int}`, dmgType: "necrotic", tag: "companion", companion: true }] });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        b.support.push({ id: "companionPrecast", name: "Reanimated Companion made before combat", default: true });
        add(b, "bodies", { id: "companion", name: "Reanimated Companion", tag: "companion", precast: "companionPrecast", position: "front", minLevel: at(3),
          ac: "{10 + int}", hp: "{5 + 5 * artificer}", saves: { str: 2, dex: 0, con: 2, int: -2, wis: 0, cha: -2 }, immune: ["poison"],
          dodgeUnless: "Dreadful Swipe", summon: { slot: 1, freePerDay: 1 } });
      },
      notes: ["Ferocity only (from 5); the companion's Death Burst, Jolt to Life, the other modifications, and Refined Reanimation aren't counted."],
    },
  });
})();
