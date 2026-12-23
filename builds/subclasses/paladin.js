// Subclass templates: Paladin (batch 2) (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Paladin (batch 2) ----------------
    "paladin:devotion": {
      step(k, s) {
        const p = k.n.paladin;
        // Sacred Weapon (3): Channel Divinity with the Attack action, + CHA to hit for the fight (as Adam's).
        // 2024: "one Melee weapon", so a bow-using Paladin gets nothing from it (30 Nov 2026).
        if (p >= 3 && !k.ranged) s.buffs.push({ id: "sacredWeapon", name: "Sacred Weapon", cost: { cd: 1 }, toHit: "{Math.max(1, cha)}", tag: "weapon" });
        // Holy Nimbus (20): a bonus action, once a day: CHA + PB radiant on each enemy starting its turn in
        // the aura (taken as the target and two others).
        if (p >= 20) {
          s.resources.holyNimbus = { name: "Holy Nimbus", max: 1, refresh: "long", slotRestore: 5 };   // restored with a level 5 slot (package AU, Q8)
          s.buffs.push({ id: "holyNimbus", name: "Holy Nimbus", start: "cast", components: [{ type: "auto", dmg: "{cha + pb}", dmgType: "radiant" }, { type: "auto", others: 2, dmg: "{cha + pb}", dmgType: "radiant" }] });
          s.openers.push({ name: "Holy Nimbus", buff: "holyNimbus", cost: { holyNimbus: 1 }, turns: "any" });
        }
      },
      build(k, b, at) {
        // Aura of Devotion (7): it and allies in its aura immune to Charmed (its band; the other one with
        // the Aura of Protection's share).
        b.defence.auraImmune = [].concat(b.defence.auraImmune || [], { name: "Aura of Devotion", conditions: ["charmed"], otherShare: "{paladin >= 18 ? 1 : 0.5}", minLevel: at(7) });
        // Smite of Protection (15): casting Divine Smite gives it and the allies in its band half cover
        // (+2 AC) until its next turn.
        add(b, "onTurn", { match: "Divine Smite", spell: "smiteOfProtection", hit: true, minLevel: at(15) });
        // Holy Nimbus' Holy Ward (20; package AU, AU9): Advantage on saves forced by a Fiend or an Undead while it's up.
        add(b, "advSavesVs", { types: ["fiend", "undead"], whileBuff: "holyNimbus", minLevel: at(20) });
      },
      notes: ["Holy Nimbus: its radiant damage, Holy Ward's Advantage against Fiends and Undead, and a second use for a level 5 slot when worth it (package AU)."],
      changes: {
        "Aura of Devotion": ["built", "Allies in its band (the other band with the Aura of Protection's share) are immune to Charmed while it stands."],
        "Smite of Protection": ["built", "A plan turn with Divine Smite that hits gives it and the allies in its band +2 AC until its next turn (party simulator)."],
        "Holy Nimbus": ["built", "The radiant damage (taken as the target and two others each round), Holy Ward's Advantage on saves against Fiends and Undead (their share of the fight), once a day and again for a level 5 slot when the plan finds it worth the slot (package AU)."],
      },
    },
    "paladin:glory": {
      build(k, b, at) {
        cdFeature(b, "inspiringSmite", at(3));   // Inspiring Smite (3)
        // Glorious Defense (15): reaction, + CHA to its or an ally's AC against an attack that hits, CHA mod a day.
        // Package AU (AU10): when the bonus makes the attack miss, one weapon attack against the attacker in the same Reaction (onMiss).
        add(b, "rescues", { id: "gloriousDefense", name: "Glorious Defense", kind: "subtract", flat: true, amount: "{Math.max(1, cha)}", on: ["attackOnSelf", "attackOnAlly"],
          reaction: true, uses: "{Math.max(1, cha)}", onMiss: "attack", minLevel: at(15) });
        // Living Legend (20): once a day for 10 minutes (taken as one fight of three rounds): a missed
        // attack hits once a turn, and a failed save rerolled (a reaction).
        add(b, "rescues", { id: "unerringStrike", name: "Living Legend: Unerring Strike", kind: "autoHit", on: ["ownAttack"], uses: 3, minLevel: at(20) },
          { id: "livingLegendSave", name: "Living Legend: Saving Throw Reroll", kind: "reroll", on: ["ownSave"], reaction: true, uses: 3, minLevel: at(20) });
      },
      notes: ["Peerless Athlete and Aura of Alacrity aren't modelled."],
      changes: {
        "Inspiring Smite": ["built", "A Channel Divinity choice in the party simulator taken as following the turn's smite (no action): 2d8 + Paladin level temporary HP, a third each to three allies."],
        "Glorious Defense": ["built", "+ CHA to AC against a hit (its or an ally's), and one weapon attack against the attacker when that makes it miss (package AU)."],
        "Living Legend": ["built", "Taken as one fight of three rounds a day: three missed attacks turned into hits, and three saves rerolled."],
      },
    },
    "paladin:ancients": {
      step(k, s) {
        // Elder Champion (20): a bonus action, once a day: 10 HP back at the start of each of its turns.
        if (k.n.paladin >= 20) {
          s.resources.elderChampion = { name: "Elder Champion", max: 1, refresh: "long", slotRestore: 5 };   // restored with a level 5 slot (package AU, Q8)
          // Package AU (AU11): Diminish Defiance, Disadvantage on saves against its spells (saveDis: the main target, its turn's spell saves;
          // the aura's creature in front of it), and Swift Spells (Q2 "A": each action spell also cast with the Bonus Action beside the
          // Attack action while it's up).
          s.buffs.push({ id: "elderChampion", name: "Elder Champion", start: "cast", saveDis: true });
          s.openers.push({ name: "Elder Champion", buff: "elderChampion", cost: { elderChampion: 1 }, turns: "any" });
          s.swiftSpells = { buff: "elderChampion", minLevel: 20 };
        }
      },
      build(k, b, at) {
        cdFeature(b, "naturesWrath", at(3));   // Nature's Wrath (3)
        // Aura of Warding (7): it and allies in its aura resist necrotic, psychic and radiant.
        if (at(7) < 99) b.defence.auraResist = { name: "Aura of Warding", types: ["necrotic", "psychic", "radiant"], self: true, otherShare: "{paladin >= 18 ? 1 : 0.5}", minLevel: at(7) };
        // Undying Sentinel (15): once a day, at 0 HP it drops to 1 instead and regains 3 × Paladin level.
        if (at(15) < 99) b.relentless = { from: at(15), hp: "{1 + 3 * paladin}", uses: 1, name: "Undying Sentinel" };
        add(b, "regen", { name: "Elder Champion", amount: 10, whileBuff: "elderChampion", minLevel: at(20) });
      },
      notes: ["Elder Champion: 10 HP each turn, Swift Spells and Diminish Defiance on its spells (its Channel Divinity's saves aren't told apart), a second use for a level 5 slot when worth it (package AU). Undying Sentinel's other benefits aren't combat."],
      changes: { "Elder Champion": ["built", "10 HP each turn; Swift Spells (an action spell with the Bonus Action beside the Attack action); Diminish Defiance on its spells' main target; once a day and again for a level 5 slot when worth it (package AU)."] },
    },
    "paladin:vengeance": {
      step(k, s) {
        // Vow of Enmity (3, 2024): with the Attack action (no bonus action), Channel Divinity: Advantage on
        // its attacks against the creature for a minute, the vow moving on when it drops (taken as the fight).
        if (k.n.paladin >= 3) s.buffs.push({ id: "vowOfEnmity", name: "Vow of Enmity", cost: { cd: 1 }, advantage: true, tag: "weapon" });
        if (k.n.paladin >= 20) {
          s.resources.avengingAngel = { name: "Avenging Angel", max: 1, refresh: "long" };
          s.buffs.push({ id: "avengingAngel", name: "Avenging Angel", start: "cast" });
          s.openers.push({ name: "Avenging Angel", buff: "avengingAngel", cost: { avengingAngel: 1 }, turns: "any" });
        }
      },
      build(k, b, at) {
        // Soul of Vengeance (15): a reaction attack when the vowed creature attacks.
        add(b, "reactions", { id: "soulOfVengeance", name: "Soul of Vengeance", kind: "attack", trigger: "foeAttacks", needsBuff: "vowOfEnmity", minLevel: at(15) });
        // Avenging Angel (20): its Frightful Aura, while up: an enemy starting its turn there WIS saves or is
        // Frightened (Disadvantage on its attacks; attacks on it with Advantage, ending when it takes
        // damage: taken as half of them).
        add(b, "auraTurn", { name: "Avenging Angel", whileBuff: "avengingAngel", minLevel: at(20),
          onFail: { id: "avengingAngel", name: "Avenging Angel (frightened)", conditions: ["frightened"], save: "wis", dc: "{8 + pb + cha}", magical: true, endsOnDamage: true, effect: { attackDis: true, advAll: 0.5 } } });
        // Package AP (AP11): "for 1 minute or until it takes any damage" (2024): ends on damage, no two-turn timer; the first hit on it ends it.
      },
      notes: ["Relentless Avenger (speed) and Avenging Angel's flight aren't modelled."],
      changes: {
        "Vow of Enmity": ["built", "2024 text: part of the Attack action, not a bonus action; Advantage on its weapon attacks for the fight."],
        "Avenging Angel": ["partial", "The Frightful Aura is built (in the party simulator; attacks on a frightened creature with Advantage taken as half of them, since the fear ends when it takes damage); flight skipped."],
      },
    },
    "paladin:conquest": {
      step(k, s) {
        // Invincible Conqueror (20): an action, once a day, a minute: resistance to all damage and one
        // more attack with the Attack action on its later turns; its weapon attacks crit on 19–20 (package AU, AU12: the buff's critOn).
        if (k.n.paladin >= 20) {
          s.resources.invincibleConqueror = { name: "Invincible Conqueror", max: 1, refresh: "long" };
          s.buffs.push({ id: "invincibleConqueror", name: "Invincible Conqueror", start: "cast", critOn: k.ranged ? undefined : 19, tag: "weapon",
            components: [Object.assign({}, s.weaponAttack, { count: 1, laterTurns: true })] });
          s.options.push({ name: "Invincible Conqueror", cost: { invincibleConqueror: 1 }, startsBuff: "invincibleConqueror", components: [] });
        }
      },
      build(k, b, at) {
        cdFeature(b, "conqueringPresence", at(3));   // Conquering Presence (3)
        // Guided Strike (3): Channel Divinity, +10 to its own missed attack.
        add(b, "rescues", { id: "guidedStrike", name: "Guided Strike", kind: "bonus", amount: 10, on: ["ownAttack"], resource: "cd", minLevel: at(3) });
        // Aura of Conquest (7): a creature Frightened by it (Conquering Presence, Fear) takes half its
        // Paladin level psychic at the start of its turns (in its aura: taken as always).
        add(b, "auraTurn", { name: "Aura of Conquest", dmg: "{Math.floor(paladin / 2)}", dmgType: "psychic", effects: ["conqueringPresence", "fear"], minLevel: at(7) });
        // Scornful Rebuke (15): a creature that hits it takes CHA mod psychic (no reaction).
        add(b.defence, "retaliate", { name: "Scornful Rebuke", dmg: "{Math.max(1, cha)}", dmgType: "psychic", minLevel: at(15) });
        if (at(20) < 99) b.defence.buffResist = Object.assign({}, b.defence.buffResist, { invincibleConqueror: ALL_TYPES });
      },
      notes: ["Aura of Conquest's speed 0 isn't modelled."],
      changes: { "Invincible Conqueror": ["built", "Resistance to all damage, the extra attack and crits on 19–20 with its melee weapon (package AU)."] },
    },
    "paladin:redemption": {
      build(k, b, at) {
        // Rebuke the Violent (3): Channel Divinity reaction, a creature that damaged an ally takes that
        // damage back (radiant; WIS save for half).
        add(b, "reactions", { id: "rebukeTheViolent", name: "Rebuke the Violent", kind: "rebuke", range: "party", dmg: "hit", save: "wis", resource: "cd", minLevel: at(3) });
        // Aura of the Guardian (7): reaction, it takes an ally's hit instead (an ally in its band).
        add(b, "reactions", { id: "auraOfTheGuardian", name: "Aura of the Guardian", kind: "interception", transfer: true, minLevel: at(7) });
        // Protective Spirit (15): 1d6 + half its Paladin level back each turn while below half HP.
        add(b, "regen", { name: "Protective Spirit", amount: "1d6+{Math.floor(paladin / 2)}", bloodied: true, minLevel: at(15) });
        // Emissary of Redemption (20): resistance to all damage from other creatures.
        add(b.defence, "resist", ...ALL_TYPES.map(type => ({ type, minLevel: at(20) })));
      },
      notes: ["Emissary of Peace isn't modelled; Emissary of Redemption's damage back and losing it by attacking aren't either. Protective Spirit heals at the start of its turn (the rules: the end)."],
      changes: {
        "Rebuke the Violent": ["built", "A reaction on a creature that damages an ally: the hit's damage back, WIS save for half, paid from Channel Divinity."],
        "Aura of the Guardian": ["built", "Interception for the whole hit, which lands on the paladin instead; valued as a third of the hit and used only on an ally with fewer HP left."],
      },
    },
    "paladin:crown": {
      build(k, b, at) {
        cdFeature(b, "turnTheTide", at(3));   // Turn the Tide (3)
        // Divine Allegiance (7): reaction, it takes an ally's hit instead (an ally next to it).
        add(b, "reactions", { id: "divineAllegiance", name: "Divine Allegiance", kind: "interception", transfer: true, minLevel: at(7) });
        // Unyielding Spirit (15): Advantage on saves against Paralyzed and Stunned.
        if (at(15) < 99) add(b.defence, "condAdvantage", { conditions: ["paralyzed", "stunned"], minLevel: at(15) });
        // Exalted Champion (20): once a day for an hour (taken as one fight): resistance to bludgeoning,
        // piercing and slashing (from non-magical weapons: taken as all).
        if (at(20) < 99) b.defence.buffResist = Object.assign({}, b.defence.buffResist, { exaltedChampion: BPS });
        // Package AU (AU13): Advantage on WIS saves for it and its allies within 30 ft (the party) while it's up.
        add(b, "advSavesVs", { abilities: ["wis"], whileBuff: "exaltedChampion", party: true, minLevel: at(20) });
        add(b, "deathSaves", { name: "Exalted Champion", adv: true, whileBuff: "exaltedChampion", others: true, minLevel: at(20) });   // its allies' (package AW)
      },
      step(k, s) {
        if (k.n.paladin >= 20) {
          s.resources.exaltedChampion = { name: "Exalted Champion", max: 1, refresh: "long" };
          s.buffs.push({ id: "exaltedChampion", name: "Exalted Champion", cost: { exaltedChampion: 1 } });
        }
      },
      notes: ["Exalted Champion: B/P/S resistance and Advantage on WIS saves for the party in one fight a day and on its allies' death saves (packages AU, AW)."],
      changes: {
        "Champion Challenge": ["skipped", "It only keeps creatures from moving away: positions (Adam, 30 Oct: a limit of the model)."],
        "Divine Allegiance": ["built", "As Aura of the Guardian: the whole hit moves to the paladin."],
        "Exalted Champion": ["built", "Its B/P/S resistance and Advantage on WIS saves for it and its allies (the party), in one fight a day (package AU)."],
      },
    },
    "paladin:watchers": {
      build(k, b, at) {
        cdFeature(b, "watchersWill", at(3));          // Watcher's Will (3)
        cdFeature(b, "abjureTheExtraplanar", at(3));  // Abjure the Extraplanar (3)
        // Vigilant Rebuke (15): a reaction, 2d8 + CHA force, when it passes an INT, WIS or CHA save (taken as 40% of its saves).
        add(b, "reactions", { id: "vigilantRebuke", name: "Vigilant Rebuke", kind: "rebuke", trigger: "saved", share: 0.4, dmg: "2d8+{cha}", dmgType: "force", minLevel: at(15) });
      },
      // Mortal Bulwark (20): a bonus action once a day, a fight: Advantage on five creature types, and each hit a banishing CHA save.
      step(k, s) {
        if (k.n.paladin < 20) return;
        const types = ["aberration", "celestial", "elemental", "fey", "fiend"];
        s.resources.mortalBulwark = { name: "Mortal Bulwark", max: 1, refresh: "long" };
        s.buffs.push({ id: "mortalBulwark", name: "Mortal Bulwark", start: "cast", advTypes: types });
        s.openers.push({ name: "Mortal Bulwark", buff: "mortalBulwark", cost: { mortalBulwark: 1 }, turns: "any" });
      },
      weapon(k, comps) {
        if (k.n.paladin >= 20) comps.push(zero({ id: "mortalBulwark", name: "Banished", save: "cha", dc: "{dc}", onlyTypes: ["aberration", "celestial", "elemental", "fey", "fiend"], magical: true, effect: { loseTurn: true, sendHome: true } }, { needsBuff: "mortalBulwark" }));   // package AQ (AQ2): banished to its plane, for good
      },
      notes: ["Aura of the Sentinel (initiative) isn't modelled."],
      changes: {
        "Watcher's Will": ["partial", "Advantage on INT, WIS and CHA saves taken as +2 on every save of three allies for the fight."],
        "Vigilant Rebuke": ["built", "On its own passed saves, 40% of them taken as mental; allies' saves aren't counted (built in the sweep)."],
        "Mortal Bulwark": ["built", "Advantage on the five types and banishing them on a failed CHA save; Truesight and the 5th-level slot to use it again aren't counted (built in the sweep)."],
      },
    },
    "paladin:nobleGenies": {
      // Genie's Splendor (3): unarmoured, AC 10 + DEX + CHA (a shield allowed).
      state(k) { if (k.n.paladin >= 3 && k.armorType === "none") k.unarmoredAc = (k.unarmoredAc || 0) + Math.max(0, k.m.cha); },
      step(k, s) {
        // Elemental Smite (3): right after Divine Smite, Channel Divinity: Efreeti's Fury (+2d4 fire, and
        // 2d4 fire to another creature), Dao's Crush (Grappled and Restrained: taken as for two of its
        // turns), Marid's Surge (STR save or Prone; the others in 10 ft and the push not counted).
        // Djinni's Escape (a teleport and B/P/S resistance to its next turn) isn't modelled.
        if (k.n.paladin < 3) return;
        s.afterSpell = [
          { spell: "divineSmite", name: "Efreeti's Fury", cost: { cd: 1 }, components: [{ type: "rider", on: "firstHit", dmg: "2d4", dmgType: "fire" }, { type: "auto", others: 1, afterHit: true, dmg: "2d4", dmgType: "fire" }] },
          { spell: "divineSmite", name: "Dao's Crush", cost: { cd: 1 }, components: [zero({ id: "daosCrush", name: "Dao's Crush", conditions: ["grappled", "restrained"], escape: { rate: 0.25 }, effect: { restrained: true, loseTurn: 0.25, notIncap: true } })] },   // AP19: Grappled (and Restrained) until it escapes
          // Package AU (AU14): the creatures of its choice in a 10-ft Emanation make the save too (one more besides the target).
          { spell: "divineSmite", name: "Marid's Surge", cost: { cd: 1 }, components: [zero({ id: "maridsSurge", name: "Marid's Surge", save: "str", dc: "{8 + pb + cha}", turns: 1, effect: { prone: true, pushed: 15 } }),
            { type: "save", ability: "str", dc: "{8 + pb + cha}", onSave: "none", dmg: "0", othersOnly: true, area: 1, onFail: { id: "maridsSurgeArea", name: "Marid's Surge (around it)", turns: 1, effect: { prone: true, pushed: 15 } } }] },   // AP19: pushed 15 ft, then Prone
        ];
      },
      build(k, b, at) {
        // Aura of Elemental Shielding (7): it and allies in its aura resist one of acid, cold, fire,
        // lightning or thunder, changed each turn: the one the creatures deal most of.
        if (at(7) < 99) b.defence.auraResist = { name: "Aura of Elemental Shielding", choose: ["acid", "cold", "fire", "lightning", "thunder"], self: true, otherShare: "{paladin >= 18 ? 1 : 0.5}", minLevel: at(7) };
        // Elemental Rebuke (15): reaction when hit, halve it, and the attacker DEX saves against 2d10 + CHA
        // (the best of acid, cold, fire, lightning, thunder), half on a success; CHA mod a day.
        add(b, "reactions", { id: "elementalRebuke", name: "Elemental Rebuke", kind: "halveHit", uses: "{Math.max(1, cha)}", minLevel: at(15),
          rebuke: { dmg: "2d10+{cha}", save: "dex", dmgType: ["acid", "cold", "fire", "lightning", "thunder"] } });
        // Noble Scion (20): Minor Wish, once a day for 10 minutes (taken as three uses): its reaction makes
        // its own or an ally's failed attack or save succeed.
        add(b, "rescues", { id: "minorWish", name: "Noble Scion: Minor Wish", kind: "autoHit", on: ["ownAttack", "allyAttack", "ownSave", "allySave"], reaction: true, uses: 3, minLevel: at(20) });
      },
      notes: ["Genie's Splendor doesn't stack with another Unarmored Defense (not checked). Noble Scion's flight isn't modelled."],
      changes: {
        "Elemental Smite": ["built", "Efreeti, Dao and Marid as Channel Divinity versions of each Divine Smite turn (the engine picks); Marid's save on one more creature in its Emanation (package AU). Djinni's Escape is a teleport (positions)."],
        "Noble Scion": ["partial", "Minor Wish taken as three uses a day (one fight); flight skipped."],
      },
    },
  });
})();
