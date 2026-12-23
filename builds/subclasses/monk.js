// Subclass templates: Monk (batch 4) (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Monk (batch 4) ----------------
    "monk:openHand": {
      step(k, s) {
        const m = k.n.monk;
        if (m < 3) return;
        s.vars.maDie = maDie(m);
        // Open Hand Technique (3): a Flurry hit: Topple (DEX save, Prone).
        const fl = s.addons.find(a => a.name === "Flurry of Blows");
        if (fl) s.addons.push(Object.assign({}, fl, { name: "Flurry of Blows (Topple)", components: fl.components.concat(zero({ id: "openHandTopple", name: "Open Hand: Topple", save: "dex", dc: "{8 + pb + wis}", effect: { prone: true } })) }));
        // Quivering Palm (17): 4 Focus on a hit, then an action to end it (taken as its action turn, the hit on an
        // earlier turn): CON save, 10d12 force, half on a success.
        if (m >= 17) s.options.push({ name: "Quivering Palm", cost: { focus: 4 }, addons: false, components: [{ type: "save", ability: "con", onSave: "half", dc: "{8 + pb + wis}", dmg: "10d12", dmgType: "force" }] });
      },
      build(k, b, at) {
        // Wholeness of Body (6): a bonus action, Martial Arts die + WIS back, WIS mod a day.
        add(b, "heals", { id: "wholenessOfBody", name: "Wholeness of Body", uses: "{Math.max(1, wis)}", dice: "1d{maDie}+{wis}", bonusAction: true, targets: "self", minLevel: at(6) });
      },
      notes: ["Addle and Push aren't modelled; Fleet Step is movement."],
    },
    "monk:mercy": {
      step(k, s) {
        const m = k.n.monk;
        if (m < 3) return;
        s.vars.maDie = maDie(m);
        // Hand of Harm (3): once a turn, 1 Focus: Martial Arts die + WIS necrotic. Physician's Touch (6): it also
        // Poisons until the end of its next turn. Flurry of Healing and Harm (11): free uses, WIS mod a day.
        const harm = { type: "rider", on: "firstHit", dmg: "1d{maDie}+{wis}", dmgType: "necrotic" };
        if (m >= 6) harm.onHit = { id: "handOfHarm", name: "Hand of Harm", turns: 1, effect: { poisoned: true } };   // AP3
        s.addons.push({ name: "Hand of Harm", cost: { focus: 1 }, exclusive: "harm", components: [harm] });
        if (m >= 11) {
          s.resources.freeHarm = { name: "Flurry of Healing and Harm", max: "{Math.max(1, wis)}", refresh: "long" };
          s.addons.push({ name: "Hand of Harm (free)", cost: { freeHarm: 1 }, exclusive: "harm", components: [harm] });
        }
      },
      build(k, b, at) { featureFrom(b, "handOfHealing", "focus", at(3)); },
      notes: ["Hand of Healing is taken as a bonus action; Physician's Touch's ending a condition isn't modelled. Hand of Ultimate Mercy is revival."],
    },
    "monk:shadow": {
      step(k, s) {
        const m = k.n.monk;
        if (m < 6) return;
        // Shadow Step (6): a bonus action, Advantage on its next attack this turn.
        const base = s.options[0], a = base.components[0];
        s.options.push(Object.assign({}, base, { name: `Shadow Step + ${base.name}`, bonusAction: true,
          components: [Object.assign({}, a, { count: 1, roll: "adv" }), Object.assign({}, a, { count: "{attacks - 1}" })].concat(base.components.slice(1)) }));
        // Improved Shadow Step (11): 1 Focus for an Unarmed Strike with it.
        if (m >= 11) s.options.push(Object.assign({}, base, { name: `Improved Shadow Step + ${base.name}`, bonusAction: true, cost: { focus: 1 },
          components: [Object.assign({}, a, { count: 2, roll: "adv" }), Object.assign({}, a, { count: "{attacks - 1}" })].concat(base.components.slice(1)) }));
      },
      build(k, b, at) {
        featureFrom(b, "shadowArts", "focus", at(3));
        featureFrom(b, "cloakOfShadows", "focus", at(17), 3);
      },
      notes: ["Shadow Arts counts only itself inside the Darkness."],
    },
    "monk:elements": {
      // Elemental Attunement (3): Unarmed Strikes may deal an element (the better type).
      weapon(k, comps) { const a = weaponAttack(k, comps); if (a && k.n.monk >= 3) a.dmgType = [].concat(a.dmgType, ELEMENTS); },
      step(k, s) {
        const m = k.n.monk;
        if (m < 3) return;
        s.vars.maDie = maDie(m);
        // Elemental Burst (6): 2 Focus, 20 ft sphere, DEX save, 3 Martial Arts dice (taken as the target and two others).
        if (m >= 6) s.options.push({ name: "Elemental Burst", cost: { focus: 2 }, components: [{ type: "save", area: 2, ability: "dex", onSave: "half", dc: "{8 + pb + wis}", dmg: "3d{maDie}", dmgType: ELEMENTS }] });
        if (m >= 17) s.addons.push({ name: "Elemental Epitome", components: [{ type: "rider", on: "firstHit", dmg: "1d{maDie}", dmgType: ELEMENTS }] });
      },
      build(k, b, at) {
        // Elemental Epitome (17): a resistance it picks: the type the creatures deal most of.
        if (at(17) < 99) b.defence.auraResist = { name: "Elemental Epitome", choose: ELEMENTS, self: true, selfOnly: true, minLevel: at(17) };
      },
      notes: ["Elemental Attunement's Focus isn't charged (it's only worth it against a resistance); its reach and push and Stride of the Elements aren't modelled."],
    },
    "monk:ascendantDragon": {
      weapon(k, comps) { const a = weaponAttack(k, comps); if (a && k.n.monk >= 3) a.dmgType = [].concat(a.dmgType, k.sheet.dragonElement || "fire"); },
      step(k, s) {
        const m = k.n.monk;
        if (m < 3) return;
        s.vars.maDie = maDie(m);
        // Breath of the Dragon (3): in place of an attack, a cone, 2 Martial Arts dice (3 at 17), PB a day.
        s.resources.dragonBreath = { name: "Breath of the Dragon", max: "{pb}", refresh: "long" };
        const base = s.options[0], el = k.sheet.dragonElement || "fire";
        s.options.push({ name: `Breath of the Dragon + ${base.name}`, cost: { dragonBreath: 1 },
          components: [Object.assign({}, base.components[0], { count: "{attacks - 1}" }), { type: "save", area: 2, ability: "dex", onSave: "half", dc: "{8 + pb + wis}", dmg: `${m >= 17 ? 3 : 2}d{maDie}`, dmgType: el }]
            .concat(m >= 17 ? [{ type: "auto", others: 2, dmg: "3d10", dmgType: el }] : []) });
      },
      build(k, b, at) {
        // Aspect of the Wyrm (11): allies near it resist its element.
        if (at(11) < 99) b.defence.auraResist = { name: "Aspect of the Wyrm", types: [k.sheet.dragonElement || "fire"], self: true, otherShare: 0, minLevel: at(11) };
      },
      notes: ["Wings Unfurled and Frightful Presence aren't modelled."],
    },
    "monk:astralSelf": {
      // Arms of the Astral Self (3): its strikes may deal force.
      weapon(k, comps) { const a = weaponAttack(k, comps); if (a && k.n.monk >= 3) a.dmgType = [].concat(a.dmgType, "force"); },
      step(k, s) {
        const m = k.n.monk;
        if (m < 3) return;
        s.vars.maDie = maDie(m);
        // Arms (3): 1 Focus, 10 minutes: WIS for its Unarmed Strikes. Body of the Astral Self (11): + a Martial Arts
        // die once a turn. Awakened Astral Self (17): three arm attacks.
        // Only summoned when WIS beats its weapon ability or the later features make it worth a Focus.
        if (k.m.wis > k.mod || m >= 11) s.buffs.push({ id: "astralArms", name: "Arms of the Astral Self", cost: { focus: 1 }, toHit: "{Math.max(0, wis - mod)}", tag: "weapon",
          riders: [{ on: "everyHit", dmg: "{Math.max(0, wis - mod)}", tag: "weapon" }].concat(m >= 11 ? [{ on: "firstHit", dmg: "1d{maDie}", tag: "weapon" }] : []),
          components: m >= 17 ? [Object.assign({}, s.weaponAttack, { count: 1 })] : [] });
        // Package AU (AU7): as the arms appear (the fight's first turn), each creature of its choice within 10 ft makes a DEX save at its
        // Focus DC or takes two Martial Arts dice of force (the main target and one more).
        if (k.m.wis > k.mod || m >= 11) s.addons.push({ name: "Arms of the Astral Self (appearing)", round1Only: true, needsBuff: "astralArms",
          components: [{ type: "save", ability: "dex", dc: "{8 + pb + wis}", onSave: "none", dmg: "2d{maDie}", dmgType: "force", area: 1 }] });
      },
      build(k, b, at) {
        add(b, "reactions", { id: "deflectEnergyAstral", name: "Body of the Astral Self", kind: "reduce", dice: "1d10+{wis}", minLevel: at(11) });
        if (at(17) < 99) b.defence.buffAc = Object.assign({}, b.defence.buffAc, { astralArms: "{monk >= 17 ? 2 : 0}" });
      },
      notes: ["Visage of the Astral Self and the reach aren't modelled."],
      changes: { "Arms of the Astral Self": ["built", "WIS for its strikes and force damage for one Focus a fight; the DEX save damage as they appear on the fight's first turn (package AU)."] },
    },
    "monk:drunkenMaster": {
      step(k, s) {
        // Intoxicated Frenzy (17): Flurry of Blows up to five strikes, on different creatures.
        const fl = s.addons.find(a => a.name === "Flurry of Blows");
        if (k.n.monk >= 17 && fl) fl.components = fl.components.concat(Object.assign({}, fl.components[0], { count: 2, others: 1, othersOnly: true }));
      },
      build(k, b, at) {
        // Tipsy Sway (6): 1 Focus when a creature misses it: its attack goes to another creature (taken as a reaction attack).
        add(b, "reactions", { id: "tipsySway", name: "Tipsy Sway", kind: "attack", trigger: "missed", resource: "focus", minLevel: at(6) });
        // Drunkard's Luck (11): Focus to cancel Disadvantage: taken as Advantage on a roll at 1 Focus.
        add(b, "rescues", { id: "drunkardsLuck", name: "Drunkard's Luck", kind: "advantage", on: ["ownAttack", "ownSave"], resource: "focus", minLevel: at(11) });
      },
      notes: ["Tipsy Sway's damage is taken as its own attack, not the creature's. Drunkard's Luck is taken as Advantage for 1 Focus (it costs 2 and only cancels Disadvantage): an overstatement."],
    },
    "monk:kensei": {
      state(k) { if (k.n.monk >= 3) k.extraAc = (k.extraAc || 0) + 2; },   // Agile Parry: + 2 AC after an Unarmed Strike (taken as every round)
      step(k, s) {
        const m = k.n.monk;
        if (m < 3) return;
        s.vars.maDie = maDie(m);
        // Kensei's Shot (3; package AU, AU8): a Bonus Action, + 1d4 to its ranged kensei weapon hits this turn.
        if (k.kensei && k.ranged) s.addons.push({ name: "Kensei's Shot", bonusAction: true, components: [{ type: "rider", on: "everyHit", dmg: "1d4", tag: "weapon" }] });
        if (m >= 6) s.addons.push({ name: "Deft Strike", cost: { focus: 1 }, components: [{ type: "rider", on: "firstHit", dmg: "1d{maDie}", tag: "weapon" }] });   // One with the Blade (6)
        // Sharpen the Blade (11): 3 Focus: + 3 to hit and damage for a minute.
        if (m >= 11) {
          s.buffs.push({ id: "sharpen", name: "Sharpen the Blade", start: "cast", toHit: 3, tag: "weapon", riders: [{ on: "everyHit", dmg: "3", tag: "weapon" }] });
          s.openers.push({ name: "Sharpen the Blade", buff: "sharpen", cost: { focus: 3 }, turns: "any" });
        }
      },
      build(k, b, at) { add(b, "rescues", { id: "unerringAccuracy", name: "Unerring Accuracy", kind: "reroll", on: ["ownAttack"], uses: 999, minLevel: at(17) }); },
      notes: ["Kensei weapons: the sheet's weapon, when it qualifies (package AU). The example fights unarmed."],
      changes: { "Path of the Kensei": ["built", "Kensei weapons (the sheet's weapon as a Monk weapon) and Kensei's Shot (package AU); Agile Parry taken as + 2 AC every round."] },
    },
    "monk:longDeath": {
      step(k, s) {
        // Touch of the Long Death (17): up to 10 Focus: CON save, 2d10 necrotic a point, half on a success (taken as 4 points).
        if (k.n.monk >= 17) s.options.push({ name: "Touch of the Long Death", cost: { focus: 4 }, components: [{ type: "save", ability: "con", onSave: "half", dc: "{8 + pb + wis}", dmg: "8d10", dmgType: "necrotic" }] });
      },
      build(k, b, at) {
        b.tempOnKill = { amount: "{Math.max(1, wis + monk)}", minLevel: at(3) };   // Touch of Death (3)
        featureFrom(b, "hourOfReaping", "focus", at(6));                            // Hour of Reaping (6)
        // Mastery of Death (11): 1 Focus to drop to 1 HP instead of 0 (taken as three times a day).
        if (at(11) < 99) b.relentless = { from: at(11), hp: 1, uses: 3, name: "Mastery of Death" };
      },
    },
    "monk:sunSoul": {
      step(k, s) {
        const m = k.n.monk;
        if (m < 3) return;
        s.vars.maDie = maDie(m);
        // Radiant Sun Bolt (3): a ranged spell attack with DEX, Martial Arts die radiant, with the Attack action; two more for 1 Focus.
        const bolt = { type: "attack", count: "{attacks}", toHit: "{pb + dex}", dmg: "1d{maDie}+{dex}", dmgType: "radiant", tag: "weapon" };
        s.options.push({ name: "Radiant Sun Bolt", components: [bolt] });
        s.addons.push({ name: "Sun Bolts (Focus)", bonusAction: true, cost: { focus: 1 }, components: [Object.assign({}, bolt, { count: 2 })] });
        // Searing Arc Strike (6): 2 Focus after the Attack action: Burning Hands (3d6, taken as the target and one other).
        if (m >= 6) s.addons.push({ name: "Searing Arc Strike", bonusAction: true, cost: { focus: 2 }, components: [{ type: "save", area: 1, ability: "dex", onSave: "half", dc: "{8 + pb + wis}", dmg: "3d6", dmgType: "fire" }] });
        // Searing Sunburst (11): an action, 20 ft sphere, CON save, 2d6 radiant, no damage on a success.
        if (m >= 11) s.options.push({ name: "Searing Sunburst", components: [{ type: "save", area: 2, ability: "con", dc: "{8 + pb + wis}", dmg: "2d6", dmgType: "radiant" }] });
      },
      build(k, b, at) {
        // Sun Shield (17): 5 + WIS radiant on a creature that hits it in melee (a reaction).
        add(b, "reactions", { id: "sunShield", name: "Sun Shield", kind: "rebuke", trigger: "hit", melee: true, dmg: "{5 + wis}", dmgType: "radiant", minLevel: at(17) });
      },
      notes: ["Searing Sunburst's extra Focus dice and Sun Shield's light aren't modelled."],
    },
  });
})();
