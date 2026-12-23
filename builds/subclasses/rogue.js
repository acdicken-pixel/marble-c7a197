// Subclass templates: Rogue (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Rogue ----------------
    "rogue:thief": {
      // Thief's Reflexes (17): two turns in each fight's first round.
      step(k, s) { if (k.n.rogue >= 17) s.round1 = Object.assign({}, s.round1, { extraTurn: true }); },
      notes: ["Fast Hands, Second-Story Work, Supreme Sneak and Use Magic Device aren't modelled."],
    },
    "rogue:assassin": {
      step(k, s) {
        if (k.n.rogue < 3) return;
        // Assassinate (3): round 1, Advantage against creatures that haven't acted (taken as half of
        // them), and a Sneak Attack hit adds the Rogue level. Death Strike (17): round 1, a Sneak
        // Attack hit makes it CON save or the attack's damage is doubled (package AU, AU17: the weapon's damage, the Sneak Attack and
        // Assassinate's bonus again, not only the Sneak Attack dice).
        const riders = [{ on: "firstHit", dmg: "{rogue}", sneak: true }], wa = s.weaponAttack;
        if (k.n.rogue >= 17) riders.push({ on: "firstHit", dmg: `{sa}d6+{rogue}${wa && wa.dmg ? `+${wa.dmg}` : ""}`, sneak: true, save: { ability: "con", dc: "{8 + pb + dex}" } });
        s.round1 = Object.assign({}, s.round1, { buffs: [{ buff: { id: "assassinate", name: "Assassinate", riders }, share: 1 },
          { buff: { id: "assassinateAdv", name: "Assassinate (Advantage)", advantage: true }, share: 0.5 }] });
      },
      notes: ["Envenom Weapons (13) adds 2d6 poison to the Poison Cunning Strike. Death Strike doubles the whole attack's damage (package AU)."],
      changes: { "Death Strike": ["built", "On a Sneak Attack hit in round 1, a failed CON save doubles the attack's damage: the weapon's, the Sneak Attack's and Assassinate's (package AU)."] },
    },
    "rogue:arcaneTrickster": {
      state(k) { if (k.n.rogue >= 3) k.third = Object.assign({}, k.third, { rogue: "int" }); },
      // Versatile Trickster (13): Trip also on one other creature near the hand, taken as a second chance on the first
      // effect's rider: a Prone rider on another creature, by the same DEX save.
      step(k, s) {
        if (k.n.rogue >= 13) for (const o of s.options) if (/Cunning Strike: Trip/.test(o.name)) o.components = o.components.concat({ type: "save", ability: "dex", dc: "{8 + pb + dex}", dmg: "0", area: 1, onFail: { id: "versatileTrickster", name: "Prone (Versatile Trickster)", maxSize: 3, effect: { prone: true } } });
        if (k.n.rogue >= 17) s.resources.spellThief = { name: "Spell Thief", max: 1, refresh: "long" };
      },
      build(k, b, at) { if (at(17) < 99) b.counterFeature = { name: "Spell Thief", resource: "spellThief", save: "int", minLevel: at(17) }; },
      notes: ["Mage Hand Legerdemain and Magical Ambush aren't modelled."],
      changes: {
        "Versatile Trickster": ["built", "Cunning Strike's Trip also tries one other creature, on a DEX save, on any turn with a hit or not (built in the sweep)."],
        "Spell Thief": ["built", "Stops one creature's spell a day, on its INT save. Casting the stolen spell is left out: the creature model doesn't say which spell a creature cast (Adam, 21 Dec 2026, AU question 3)."],
      },
    },
    "rogue:soulknife": {
      step(k, s) {
        const r = k.n.rogue;
        if (r < 3) return;
        s.vars.psiDie = r >= 17 ? 12 : r >= 11 ? 10 : r >= 5 ? 8 : 6;
        s.resources.psi = { name: "Psionic Energy dice", max: "{2 * pb}", refresh: 1 };
        // Psychic Blades (3): the sheet's weapon "psychicBlade"; a second 1d4 blade as a bonus action.
        if (k.sheet.weapon === "psychicBlade") s.addons.push({ name: "Second psychic blade", bonusAction: true,
          components: [{ type: "attack", count: 1, toHit: "{pb + mod}", dmg: "1d4", tag: "weapon", dmgType: "psychic" }] });
        // Rend Mind (17): a Sneak Attack hit, WIS save or Stunned (repeating), once a day.
        if (r >= 17) {
          s.resources.rendMind = { name: "Rend Mind", max: 1, refresh: "long" };
          const base = s.options[0];
          s.options.push(Object.assign({}, base, { name: `${base.name} (Rend Mind)`, cost: Object.assign({}, base.cost, { rendMind: 1 }),
            components: base.components.map(c => (c.sneak ? Object.assign({}, c, { onHit: { id: "rendMind", conditions: ["stunned"], name: "Rend Mind", save: "wis", dc: "{8 + pb + dex}", repeatSave: true, effect: { loseTurn: true, advAll: true } } }) : c)) }));
        }
      },
      build(k, b, at) {
        // Homing Strikes (9): a missed attack + an energy die.
        add(b, "rescues", { id: "homingStrikes", name: "Homing Strikes", kind: "die", amount: "{psiDie}", on: ["ownAttack"], resource: "psi", minLevel: at(9) });
        // Psychic Veil (13; package AR, AR10): before the day's hardest fight, once a day.
        b.psychicVeil = { minLevel: at(13) };
      },
      notes: ["The second blade adds no ability modifier (as an off-hand Light attack). Psychic Teleportation isn't modelled; Psychic Veil before the day's hardest fight (package AR)."],
      changes: {
        "Psychic Blades": ["built", "The sheet's weapon psychicBlade (1d6 psychic, finesse, Vex); the bonus-action 1d4 blade adds no ability modifier."],
        "Psychic Veil": ["built", "Package AR (AR10): Invisible before the day's hardest fight, once a day, until it first deals damage or forces a save."],
      },
    },
    "rogue:phantom": {
      step(k, s) {
        if (k.n.rogue < 3) return;
        // Wails from the Grave (3): after Sneak Attack, half its dice (rounded up) as necrotic to a
        // second creature, DEX mod a day; Death's Friend (17): the first creature takes it too.
        // Tokens of the Departed (9): two soul trinkets a day, each a free Wails (Death's Knell).
        s.resources.wails = { name: "Wails from the Grave", max: k.n.rogue >= 9 ? "{Math.max(1, dex) + 2}" : "{Math.max(1, dex)}", refresh: "long" };
        const comps = [{ type: "auto", others: 1, afterHit: true, dmg: "{Math.ceil(sa / 2)}d6", dmgType: "necrotic" }];
        if (k.n.rogue >= 17) comps.push({ type: "rider", on: "firstHit", dmg: "{Math.ceil(sa / 2)}d6", dmgType: "necrotic" });
        s.addons.push({ name: "Wails from the Grave", cost: { wails: 1 }, components: comps });
      },
      build(k, b, at) {
        add(b, "spells", { id: "ghostWalk", seat: 1, minLevel: at(13) });
        // Life Essence: Advantage on CON saves while it has a soul trinket.
        if (at(9) < 99) b.defence.advSavesFrom = Object.assign({}, b.defence.advSavesFrom, { con: at(9) });
        add(b, "deathSaves", { name: "Tokens of the Departed", adv: true, minLevel: at(9) });   // package AW
      },
      notes: ["Voice of Death isn't modelled; Ghost Walk counts its Disadvantage on attacks against it."],
      changes: {
        "Tokens of the Departed": ["built", "RHW: Advantage on CON and death saves, and two trinkets a day as two more Wails from the Grave; Spirit Query isn't modelled (built in the sweep)."],
        "Death's Friend": ["partial", "Wails also hit the first creature; a trinket back each fight waits on Tokens of the Departed."],
      },
    },
    "rogue:inquisitive": {
      step(k, s) {
        // Insightful Fighting (3): a bonus action, Sneak Attack against that creature without Advantage
        // or an ally next to it (the opposed check taken as succeeding).
        // A choice: its bonus action on a turn, when Sneak Attack would otherwise miss out.
        if (k.n.rogue >= 3) {
          s.buffs.push({ id: "insightful", name: "Insightful Fighting", start: "cast", sneakFree: true });
          s.openers.push({ name: "Insightful Fighting", buff: "insightful", cost: {}, turns: "any" });
        }
      },
      weapon(k, comps) {
        // Eye for Weakness (17): +3d6 Sneak Attack against the creature it read.
        if (k.n.rogue >= 17) comps.push({ type: "rider", on: "firstHit", dmg: "3d6", sneak: true, needsBuff: "insightful" });
      },
      notes: ["Insightful Fighting is taken as working every fight (its opposed check isn't rolled)."],
      changes: { "Insightful Fighting": ["built", "A bonus action the engine takes when Sneak Attack would otherwise miss out; its opposed check is taken as succeeding."] },
    },
    "rogue:mastermind": {
      // Master of Tactics (3): the Help action as a bonus action at 30 ft.
      build(k, b, at) { if (at(3) < 99) add(b, "helps", { id: "masterOfTactics", name: "Master of Tactics (Help)", uses: 600, minLevel: at(3) }); },
      notes: ["Misdirection and the social features aren't modelled."],
      changes: { "Misdirection": ["skipped", "It needs a creature next to it giving cover: positions (Adam, 30 Oct: a limit of the model)."] },
    },
    "rogue:scout": {
      // Ambush Master (13): the first creature it hits in round 1: attacks on it have Advantage until its next turn.
      weapon(k, comps) { if (k.n.rogue >= 13) comps.push(zero({ id: "ambushMaster", name: "Ambush Master", onlyRound: 1, turns: 1, effect: { advAll: true } })); },
      step(k, s) {
        // Sudden Strike (17): a bonus-action attack with a second Sneak Attack on a different creature.
        if (k.n.rogue >= 17) s.addons.push({ name: "Sudden Strike", bonusAction: true,
          components: [Object.assign({}, s.weaponAttack, { count: 1, others: 1, othersOnly: true, dmg: `${s.weaponAttack.dmg}+{sa}d6` })] });
      },
      notes: ["Skirmisher, Survivalist and Superior Mobility are movement."],
      changes: {
        "Ambush Master": ["built", "Attacks on the creature it hits in round 1 have Advantage until its next turn; Advantage on Initiative isn't counted (built in the sweep)."],
        "Sudden Strike": ["built", "Its damage, with the second Sneak Attack, counts as damage to other creatures."],
      },
    },
    "rogue:swashbuckler": {
      // Rakish Audacity (3): Sneak Attack with no ally near when no other creature is next to it.
      build(k, b, at) {
        if (at(3) < 99) b.sneakAlone = true;
        add(b, "rescues", { id: "masterDuelist", name: "Master Duelist", kind: "advantage", on: ["ownAttack"], uses: 1, shortRest: 1, minLevel: at(17) });
        add(b, "spells", { id: "panache", seat: 6, minLevel: at(9) });   // Panache (9): once a fight at most
      },
      notes: ["Rakish Audacity is taken as working whenever no one else fights on the front line."],
      changes: {
        "Rakish Audacity": ["partial", "Sneak Attack counts even with no one else on the front line (no positions to check that no other creature is next to it); the CHA to initiative skipped."],
        "Panache": ["built", "An action, a choice like a spell: a WIS save stands in for the contested check, and the goad lasts the fight (built in the sweep)."],
      },
    },
    "rogue:scionOfTheThree": {
      weapon(k, comps) {
        // Dread Incarnate (17): Sneak Attack dice of 1 or 2 count as 3.
        if (k.n.rogue >= 17) for (const c of comps) if (c.sneak) c.dice = { min: 3 };
      },
      build(k, b, at) {
        // Dread Allegiance (3), sheet scionResist (default "necrotic").
        add(b.defence, "resist", { type: k.sheet.scionResist || "necrotic", minLevel: at(3) });
        // Dread Allegiance's cantrip (package AU, AU19): the god of the sheet's scionResist (psychic: Bane, Minor Illusion; poison: Bhaal,
        // Blade Ward; necrotic: Myrkul, Chill Touch). Minor Illusion has no fight effect.
        const cantrip = ({ poison: "bladeWard", necrotic: "chillTouch" })[k.sheet.scionResist || "necrotic"];
        if (cantrip && at(3) < 99) add(b, "spells", { id: cantrip, source: "subclass", minLevel: at(3) });
        // Bloodthirst (3): reaction melee attack when an enemy becomes bloodied, INT mod a day.
        // Aura of Malevolence (13): INT mod more around it, taken as on one creature (die: a mean of INT mod).
        const die = Math.max(1, 2 * k.m.int - 1);
        add(b, "reactions", { id: "bloodthirst", name: "Bloodthirst", kind: "attack", trigger: "bloodied", uses: "{Math.max(1, int)}", minLevel: at(3), maxLevel: at(13) - 1 },
          { id: "bloodthirst", name: "Bloodthirst", kind: "attack", trigger: "bloodied", uses: "{Math.max(1, int)}", die, minLevel: at(13) });
      },
      notes: ["Strike Fear (9) adds the Terrify Cunning Strike. Dread Allegiance's cantrip from the god its scionResist names (package AU)."],
      changes: {
        "Dread Allegiance": ["built", "The resistance from the sheet's scionResist (necrotic by default) and that god's cantrip (Chill Touch, Blade Ward; Minor Illusion has no fight effect; package AU)."],
        "Bloodthirst": ["built", "Its trigger is taken as one creature becoming bloodied every other round while any stand."],
        "Aura of Malevolence": ["built", "INT mod on one creature with each Bloodthirst that hits, not everything near it (built in the sweep)."],
      },
    },
  });
})();
