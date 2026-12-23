// Subclass templates: Wizard (batch 3) (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Wizard (batch 3) ----------------
    "wizard:evoker": {
      step(k, s) {
        const w = k.n.wizard;
        if (w < 3) return;
        // Potent Cantrip (3): half damage on a missed or saved damage cantrip. Empowered Evocation (10): + INT
        // on one damage roll of its evocation spells.
        s.spellDamage = [{ cantripHalf: true }].concat(w >= 10 ? [{ school: "V", flat: "{Math.max(1, int)}" }] : []);
        // Overchannel (14): a spell cast with a slot of levels 1-5 deals its maximum damage that turn, a higher slot's dice too. Once a day
        // (package AX, question 4, Adam, 22 Dec 2026: "A for all"): a second use costs 2d12 necrotic a slot level, so none.
        if (w >= 14) {
          s.resources.overchannel = { name: "Overchannel", max: 1, refresh: "long" };
          s.addons.push({ name: "Overchannel", cost: { overchannel: 1 }, spellMod: { max: "spell", maxSlot: 5 } });
        }
      },
      notes: ["Sculpt Spells needs nothing (areas never hit allies here). Overchannel is used once a day (a second use costs it 2d12 necrotic a slot level)."],
      changes: { "Overchannel": ["full", "Once a day, a spell cast with a level 1–5 slot deals its maximum damage that turn. Not used again for its necrotic cost."] },
    },
    "wizard:abjurer": {
      build(k, b, at) {
        // Arcane Ward (3; import package B2, Adam, 30 Nov 2026): 2 × Wizard level + INT, made in the morning, its own pool (not temporary
        // HP: it takes damage first, then temporary HP); its damage carries between fights (sim/fight/day.js), + 2 × level for each
        // Abjuration spell cast with a slot in a fight, and topped up between fights with the lowest slot when below half and worth it.
        b.arcaneWard = { max: "{2 * wizard + int}", minLevel: at(3) };
        // Projected Ward (6): reaction, the ward takes an ally's hit, spending the same ward HP (ward: true).
        add(b, "reactions", { id: "projectedWard", name: "Projected Ward", kind: "interception", range: "party", dice: "{2 * wizard + int}", ward: true, minLevel: at(6) });
        // Spell Breaker (10): a Counterspell's slot isn't spent when it fails.
        b.counterRefund = { minLevel: at(10) };
        // Spell Resistance (14): Advantage on saves against spells.
        b.defence.spellResist = { minLevel: at(14) };
        b.defence.spellDamageResist = { minLevel: at(14) };   // Resistance to spells' damage (package AV, AU41)
      },
      notes: ["Arcane Ward: made in the morning, carried between fights, recharged by Abjuration spells cast with a slot in the party simulator's own casts and reactions (Shield, Absorb Elements, Counterspell...; not the plan's damage spells), topped up between fights by a slot. Spell Resistance's resistance to spell damage isn't modelled."],
      changes: {
        "Arcane Ward": ["built", "Made in the morning (2 × Wizard level + INT), carried between fights and recharged by Abjuration spells cast with a slot (import package B2; a stale note fixed in package AU)."],
        "Projected Ward": ["partial", "Once a fight, the ward's HP off an ally's hit."],
        "Spell Breaker": ["built", "2024 text: Counterspell and Dispel Magic prepared; Counterspell's slot kept when it fails."],
        "Spell Resistance": ["built", "Advantage on saves against creatures' spells, and Resistance to the share of their damage that is spells (package AV)."],
      },
    },
    "wizard:diviner": {
      build(k, b, at) {
        // Portent (3): two d20s a day (three at 14). Taken as one a day (1.5 at 14) that makes its own or an
        // ally's attack or save succeed, and one that makes an attack on the party miss.
        add(b, "rescues", { id: "portentHigh", name: "Portent (high die)", kind: "autoHit", on: ["ownAttack", "allyAttack", "ownSave", "allySave"], uses: "{wizard >= 14 ? 1.5 : 1}", minLevel: at(3) },
          { id: "portentLow", name: "Portent (low die)", kind: "subtract", flat: true, amount: 20, on: ["attackOnSelf", "attackOnAlly"], uses: "{wizard >= 14 ? 1.5 : 1}", minLevel: at(3) },
          // Import package B1, B7 (Adam, 30 Nov 2026): the same low die (its uses shared, the same id) on a creature's save against its own or an
          // ally's save spell, the fight's strongest creature without Legendary Resistance: it fails. The simulator weighs it as it does Silvery Barbs.
          { id: "portentLow", name: "Portent (low die, a creature's save)", kind: "forceFail", on: ["enemySave"], uses: "{wizard >= 14 ? 1.5 : 1}", minLevel: at(3) });
      },
      notes: ["Portent's low die goes on an enemy attack or on a creature's save against a party save spell (it fails), whichever the simulator finds worth more. Expert Divination: a Divination spell from a 2nd-level slot or higher gives back a slot one level lower (5th at most), taken as always expended. The Third Eye isn't modelled."],
      // Expert Divination (6): the plan's variants (plan/build.js) give a slot back for a Divination spell from a 2nd-level slot or higher.
      step(k, s) { if (k.n.wizard >= 6) s.expertDivination = true; },
      changes: {
        "Portent": ["built", "Taken as a high die (an own or ally attack or save succeeds) and a low die a day: an attack on the party misses, or a creature fails its save against a party save spell (import package B1), the simulator choosing."],
        "Greater Portent": ["partial", "The third die, split between the two uses."],
        "Expert Divination": ["partial", "A slot one level lower (5th at most) back for each Divination spell from a 2nd-level slot or higher, taken as always expended."],
      },
    },
    "wizard:illusionist": {
      build(k, b, at) {
        // Phantasmal Creatures (6): Summon Beast and Summon Fey always prepared, each free once a day as an illusion with half HP.
        for (const id of ["summonBeast", "summonFey"]) { const r = b.spells.find(x => x.id === id); if (r && at(6) < 99) Object.assign(r, { armaFrom: at(6), halfHp: true }); }
        // Illusory Self (10): reaction, an attack on it misses, once a short rest.
        add(b, "rescues", { id: "illusorySelf", name: "Illusory Self", kind: "subtract", flat: true, amount: 20, on: ["attackOnSelf"], reaction: true, uses: 1, shortRest: 1, minLevel: at(10) });
      },
      notes: ["The illusory summons always have half HP here (also when cast with a slot). Improved Illusions and Illusory Reality aren't modelled."],
    },
    "wizard:bladesinger": {
      state(k) {
        if (k.n.wizard < 3) return;
        // Training in War and Song (3): melee martial weapons without Two-Handed or Heavy.
        k.extraTraining = { weapons: Object.values(window.DPR_CLASSES.WEAPONS).filter(w => w.cat === "martial" && !w.props.includes("ranged") && !w.props.includes("twoHanded") && !w.props.includes("heavy")).map(w => w.name) };
        if (k.n.wizard >= 6) k.attacks = Math.max(k.attacks, 2);   // Extra Attack (6)
      },
      step(k, s) {
        const w = k.n.wizard;
        if (w < 3) return;
        // Bladesong (3): a bonus action (round 1), INT mod a day, with no armour, shield or two-handed attack: INT
        // for its weapon's attack and damage (Bladework), + INT AC and concentration saves (defence, piece 13).
        if (k.armorType === "none" && !k.shield && !k.twoHanded) {
          s.resources.bladesong = { name: "Bladesong", max: "{Math.max(1, int)}", refresh: "long" };
          s.buffs.push({ id: "bladesong", name: "Bladesong", cost: { bladesong: 1 }, bonusAction: true, toHit: "{Math.max(0, int - mod)}", tag: "weapon",
            riders: [{ on: "everyHit", dmg: "{Math.max(0, int - mod)}", tag: "weapon" }] });
        }
        // Extra Attack (6): a cantrip in place of one attack; Song of Victory (14): after an action spell, a bonus-action weapon attack.
        s.spellWeapon = { cantrip: w >= 6 ? {} : null, battleMagic: w >= 14 ? {} : null };
      },
      build(k, b, at) {
        b.defence.buffAc = Object.assign({}, b.defence.buffAc, { bladesong: "{Math.max(1, int)}" });
        b.defence.buffConc = Object.assign({}, b.defence.buffConc, { bladesong: "{Math.max(1, int)}" });
        // Song of Defense (10): reaction while singing, a spell slot takes 5 × its level off the damage (taken as a 2nd-level slot, 10).
        add(b, "reactions", { id: "songOfDefense", name: "Song of Defense", kind: "reduce", dice: "10", slot: 2, whileBuff: "bladesong", minLevel: at(10) });
      },
      notes: ["Song of Defense is taken as a 2nd-level slot for 10. Bladesong's speed and Acrobatics aren't modelled."],
      changes: { "Song of Defense": ["built", "Reaction while Bladesong is up: a 2nd-level slot takes 10 off a hit."] },
    },
    "wizard:war": {
      step(k, s) {
        // Power Surge (6): once a turn, + half its Wizard level force on a spell's damage; one a day, one more after a short rest.
        if (k.n.wizard >= 6) {
          s.resources.powerSurge = { name: "Power Surge", max: 1, refresh: 1 };
          s.addons.push({ name: "Power Surge", cost: { powerSurge: 1 }, spellMod: { flat: "{Math.floor(wizard / 2)}" } });
        }
      },
      build(k, b, at) {
        // Arcane Deflection (3): reaction, + 2 AC against a hit or + 4 to a failed save (only cantrips its next turn:
        // not charged); Deflecting Shroud (14): using it deals half its Wizard level force to up to three creatures.
        const shroud = at(14) < 99 ? { onUse: { dmg: "{wizard >= 14 ? Math.floor(wizard / 2) : 0}", dmgType: "force", creatures: 3 } } : {};
        add(b, "rescues", Object.assign({ id: "arcaneDeflection", name: "Arcane Deflection", kind: "subtract", flat: true, amount: 2, on: ["attackOnSelf"], reaction: true, uses: 999, minLevel: at(3) }, shroud),
          // Package AU (AU40): Deflecting Shroud on the save use too.
          Object.assign({ id: "arcaneDeflectionSave", name: "Arcane Deflection (save)", kind: "bonus", amount: 4, on: ["ownSave"], reaction: true, uses: 999, minLevel: at(3) }, shroud));
        // Durable Magic (10): + 2 AC and saves while concentrating.
        b.defence.concDefence = { name: "Durable Magic", ac: 2, saves: 2, minLevel: at(10) };
      },
      notes: ["Arcane Deflection's limit to cantrips on its next turn isn't charged. Tactical Wit isn't modelled; Power Surge's damage takes the spell's type."],
      changes: {
        "Arcane Deflection": ["built", "Reaction: + 2 AC after a hit or + 4 to a failed save; the cantrip-only next turn isn't charged."],
        "Deflecting Shroud": ["built", "Half its Wizard level force to up to three creatures on each Arcane Deflection, the AC use and the save use (package AU)."],
      },
    },
    "wizard:chronurgy": {
      step(k, s) { if (k.n.wizard >= 6) s.resources.stasis = { name: "Momentary Stasis", max: "{Math.max(1, int)}", refresh: "long" }; },
      build(k, b, at) {
        // Chronal Shift (3): reaction, a creature rerolls an attack or save, twice a day (an ally's failed one, or a creature's success).
        add(b, "rescues", { id: "chronalShift", name: "Chronal Shift", kind: "forceReroll", on: ["attackOnSelf", "attackOnAlly", "enemySave"], reaction: true, uses: 2, minLevel: at(3) },
          { id: "chronalShift", name: "Chronal Shift (ally)", kind: "reroll", on: ["ownAttack", "allyAttack", "ownSave", "allySave"], reaction: true, uses: 2, minLevel: at(3) });
        featureFrom(b, "momentaryStasis", "stasis", at(6));   // Momentary Stasis (6)
        // Convergent Future (14): reaction, a roll succeeds or fails as it chooses (taken as once a day: the exhaustion after).
        add(b, "rescues", { id: "convergentFuture", name: "Convergent Future", kind: "autoHit", on: ["ownAttack", "allyAttack", "ownSave", "allySave"], reaction: true, uses: 1, minLevel: at(14) },
          { id: "convergentFuture", name: "Convergent Future (attack on the party)", kind: "subtract", flat: true, amount: 20, on: ["attackOnSelf", "attackOnAlly"], reaction: true, uses: 1, minLevel: at(14) });
      },
      notes: ["Temporal Awareness and Arcane Abeyance aren't modelled; Convergent Future is taken as once a day (each use costs a level of exhaustion)."],
    },
    "wizard:graviturgy": {
      step(k, s) {
        // Event Horizon (14): an action, concentration, once a day: hostile creatures starting their turn within 30 ft
        // STR save, 2d10 force (half on a success; speed 0 not counted).
        if (k.n.wizard >= 14) {
          s.resources.eventHorizon = { name: "Event Horizon", max: 1, refresh: "long" };
          s.buffs.push({ id: "eventHorizon", name: "Event Horizon", start: "cast", concentration: true,
            components: [{ type: "save", area: "all", ability: "str", onSave: "half", dmg: "2d10", dmgType: "force" }] });
          s.options.push({ name: "Event Horizon", cost: { eventHorizon: 1 }, startsBuff: "eventHorizon", components: [] });
        }
      },
      build(k, b, at) {
        // Violent Attraction (10): reaction, + 1d10 on an ally's weapon hit, INT mod a day.
        add(b, "rescues", { id: "violentAttraction", name: "Violent Attraction", kind: "damage", amount: 10, on: ["allyAttack"], reaction: true, uses: "{Math.max(1, int)}", minLevel: at(10) });
      },
      notes: ["Adjust Density and Gravity Well need positions; Event Horizon's restoring with a 3rd+ slot and its speed effects aren't modelled."],
    },
    "wizard:scribes": {
      step(k, s) {
        // Awakened Spellbook (3): its spells' damage may take a type another of its spells deals (the best one).
        if (k.n.wizard < 3) return;
        const lib = window.DPR_SPELLS || {};
        const types = [...new Set((k.sheet.spells || []).map(r => lib[typeof r === "string" ? r : r.id]).filter(Boolean).flatMap(g => [].concat((g.dpr || {}).dmgType || [])))];
        if (types.length) s.spellDamage = [{ altTypes: types }];
      },
      notes: ["Wizardly Quill, Manifest Mind, Master Scrivener and One with the Word aren't modelled."],
    },
  });
})();
