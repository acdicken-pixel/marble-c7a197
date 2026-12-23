// Subclass templates: Cleric (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Cleric ----------------
    "cleric:war": {
      step(k, s) {
        // War Priest (3): a bonus-action weapon attack, WIS mod uses, back on a short rest.
        if (k.n.cleric >= 3) {
          s.resources.warPriest = { name: "War Priest", max: "{Math.max(1, wis)}", refresh: "short" };
          s.addons.push({ name: "War Priest attack", cost: { warPriest: 1 }, bonusAction: true, components: [Object.assign({}, s.weaponAttack, { count: 1 })] });
        }
      },
      build(k, b, at) {
        // Guided Strike (3): Channel Divinity, +10 to a missed attack, its own or an ally's (reaction).
        add(b, "rescues", { id: "guidedStrike", name: "Guided Strike", kind: "bonus", amount: 10, on: ["ownAttack", "allyAttack"], reaction: "ally", resource: "cd", minLevel: at(3) });
        // A Channel Divinity left just before a short rest (one comes back) goes on Divine Spark's healing.
        add(b, "restHeals", { id: "divineSpark", name: "Divine Spark", rescue: "guidedStrike", dice: "{cleric >= 7 ? 2 : 1}d8+{wis}", minLevel: at(3) });
        add(b.defence, "resist", ...BPS.map(type => ({ type, minLevel: at(17) })));   // Avatar of Battle
        // War God's Blessing (6): Shield of Faith or Spiritual Weapon by Channel Divinity, without Concentration.
        cdFeature(b, "warGodsShield", at(6));
        const sw = b.spells.find(r => r.id === "spiritualWeapon");
        if (sw && at(6) < 99) Object.assign(sw, { free: "cd", noConcFrom: at(6) });
      },
      changes: { "War God's Blessing": ["built", "Spiritual Weapon's free casts take Channel Divinity, and all its casts lose Concentration from 6 (built in the sweep)."] },
    },
    "cleric:life": {
      build(k, b, at) {
        // Disciple of Life (3), Blessed Healer (6), Supreme Healing (17).
        b.healBonus = { plus: at(3), self: at(6), max: at(17) };
        cdFeature(b, "preserveLife", at(3));
      },
      changes: { "Preserve Life": ["built", "Taken as a third of 5 × Cleric level to each of the three most hurt."] },
    },
    "cleric:light": {
      step(k, s) {
        // Radiance of the Dawn (3): Channel Divinity, 30 ft, CON save, 2d10 + Cleric level radiant, half on a success.
        if (k.n.cleric >= 3) s.options.push({ name: "Radiance of the Dawn", cost: { cd: 1 }, addons: false,
          components: [{ type: "save", area: "all", ability: "con", onSave: "half", dc: "{8 + pb + wis}", dmg: "2d10+{cleric}", dmgType: "radiant" }] });
        // Corona of Light (17): a Magic action, WIS mod times a day: for the fight (a minute), Disadvantage on
        // saves against Radiance of the Dawn and its Fire and Radiant spells (+ 4 DC). Its own turn, so the
        // planner casts it when the rounds left make it worth more than that turn's damage.
        if (k.n.cleric >= 17) {
          s.resources.corona = { name: "Corona of Light", max: "{Math.max(1, wis)}", refresh: "long" };
          s.buffs.push({ id: "corona", name: "Corona of Light", start: "cast", dcBonus: 4, dcTypes: ["fire", "radiant"] });
          s.options.push({ name: "Corona of Light", cost: { corona: 1 }, startsBuff: "corona", addons: false, components: [] });
        }
      },
      build(k, b, at) {
        // Warding Flare (3): reaction, Disadvantage on an attack against it or an ally, WIS mod a day.
        // Improved Warding Flare (6; package AU, AU20): its uses back on a Short Rest too, and each gives the one attacked 2d6 + WIS temporary HP.
        add(b, "rescues", { id: "wardingFlare", name: "Warding Flare", kind: "advantage", on: ["attackOnSelf", "attackOnAlly"], reaction: true, uses: "{Math.max(1, wis)}", minLevel: at(3), maxLevel: at(6) - 1 },
          { id: "wardingFlare", name: "Warding Flare", kind: "advantage", on: ["attackOnSelf", "attackOnAlly"], reaction: true, uses: "{Math.max(1, wis)}", shortRest: "{Math.max(1, wis)}",
            onUse: { temp: "2d6+{wis}" }, minLevel: at(6) });
      },
      notes: ["Improved Warding Flare: uses back on a Short Rest, and 2d6 + WIS temporary HP to the one attacked (package AU)."],
      changes: {
        "Warding Flare": ["built", "The Disadvantage reaction; from 6 its uses back on a Short Rest and 2d6 + WIS temporary HP to the one attacked (package AU)."],
        "Corona of Light": ["built", "Disadvantage on those saves as + 4 DC, while it's up: a turn of its own (its Magic action), WIS mod times a day."],
      },
    },
    "cleric:trickery": {
      step(k, s) {
        // Invoke Duplicity (3): Channel Divinity, a bonus action: Advantage on its attacks (taken as
        // all of them: the duplicate stands next to its targets).
        if (k.n.cleric >= 3) {
          s.buffs.push({ id: "duplicity", name: "Invoke Duplicity", start: "cast", advantage: true });
          // Improved Duplicity (17): allies have Advantage on the creature it's next to, taken as the one it attacks.
          s.openers.push(Object.assign({ name: "Invoke Duplicity", buff: "duplicity", cost: { cd: 1 }, turns: "any" },
            k.n.cleric >= 17 ? { components: [zero({ id: "sharedDistraction", name: "Shared Distraction", turns: 3, effect: { advAll: true } })] } : {}));
        }
      },
      build(k, b, at) { add(b, "onTurn", { match: "Invoke Duplicity", name: "Healing Illusion", heal: "{cleric}", minLevel: at(17) }); },
      notes: ["Casting from the duplicate's space and Trickster's Transposition aren't modelled."],
      changes: {
        "Invoke Duplicity": ["partial", "Advantage on all its attacks for the fight (the duplicate taken as next to its targets), a bonus action and Channel Divinity the engine uses when it pays; casting from the duplicate's space skipped."],
        "Improved Duplicity": ["built", "Allies' Advantage on the creature it hits, for three of its turns; the healing when the turn starts, not when it ends (built in the sweep)."],
      },
    },
    "cleric:knowledge": {
      state(k) { if (k.n.cleric >= 6) k.extraSaves = (k.extraSaves || []).concat("int"); },   // Unfettered Mind
      step(k, s) {
        // Divine Foreknowledge (17): a bonus action, Advantage on its attacks for the fight, once a day.
        if (k.n.cleric >= 17) {
          s.resources.foreknowledge = { name: "Divine Foreknowledge", max: 1, refresh: "long", slotRestore: 6 };   // restored with a level 6+ slot (package AU, Q8)
          s.buffs.push({ id: "foreknowledge", name: "Divine Foreknowledge", start: "cast", advantage: true });
          s.openers.push({ name: "Divine Foreknowledge", buff: "foreknowledge", cost: { foreknowledge: 1 }, turns: "any" });
        }
      },
      // Divine Foreknowledge's saves (package AU, AU21): Advantage on them too while it's up.
      build(k, b, at) { add(b, "advSavesVs", { whileBuff: "foreknowledge", minLevel: at(17) }); },
      notes: ["Mind Magic isn't modelled. Divine Foreknowledge: the fight its plan spends it on (a once-a-day use goes to the day's fights by their XP, the hardest taking most), attacks and saves (package AU)."],
      changes: { "Divine Foreknowledge": ["built", "Advantage on its attacks and saves in the fight it's used, once a day and again for a level 6+ slot when the plan finds it worth the slot (package AU)."] },
    },
    "cleric:forge": {
      // Blessing of the Forge (3), sheet forgeBlessing: "armor" (default, +1 AC) | "weapon" (+1);
      // Soul of the Forge (6): +1 AC in heavy armour.
      state(k) {
        if (k.n.cleric < 3) return;
        if (k.sheet.forgeBlessing === "weapon") k.extraWeaponBonus = (k.extraWeaponBonus || 0) + 1;
        else k.extraAc = (k.extraAc || 0) + 1;
        if (k.n.cleric >= 6 && k.armorType === "heavy") k.extraAc = (k.extraAc || 0) + 1;
      },
      build(k, b, at) {
        add(b.defence, "resist", { type: "fire", minLevel: at(6) });
        if (at(17) < 99) add(b.defence, "immune", "fire");
        if (k.armorType === "heavy") add(b.defence, "resist", ...BPS.map(type => ({ type, minLevel: at(17) })));
      },
      notes: ["Saint of Forge and Fire's resistance is to non-magical weapons: taken as all bludgeoning, piercing and slashing."],
    },
    "cleric:grave": {
      // Pull of Death (3): once a turn +1d4 necrotic (1d6 at 11) on a creature already hurt (taken as every turn).
      weapon(k, comps) {
        if (k.n.cleric >= 3) comps.push({ type: "rider", on: "firstHit", dmg: k.n.cleric >= 11 ? "1d6" : "1d4", dmgType: "necrotic" });
      },
      build(k, b, at) {
        cdFeature(b, "pathToTheGrave", at(3));
        b.returnToLife = at(3);   // Return to Life (package AW): healing dice at their maximum on a member at 0 HP, Spare the Dying as a Bonus Action
        // Sentinel at Death's Door (6): reaction, halve a hit on itself or a bloodied ally, WIS mod a day.
        add(b, "reactions", { id: "sentinelAtDeathsDoor", name: "Sentinel at Death's Door", kind: "interception", halve: true, self: true, range: "party",
          uses: "{Math.max(1, wis)}", minLevel: at(6) });
        // Divine Reaper (17), Keeper of Souls: twice its Cleric level back when it drops a creature, once a rest.
        b.dropHeal = { amount: "{2 * cleric}", name: "Keeper of Souls", minLevel: at(17) };
      },
      // Package AU (AU22, AU23): Pull of Death on its spells too (once a turn, its weapon rider being the other way), and Enhanced Necromancy:
      // a single-target Necromancy spell of level 5 or lower, or a Grave Domain spell, on a second creature for a Channel Divinity use.
      step(k, s) {
        if (k.n.cleric >= 3) s.addons.push({ name: "Pull of Death (spell)", exclusive: "pullOfDeath", spellMod: { flat: k.n.cleric >= 11 ? "1d6" : "1d4" } });
        if (k.n.cleric >= 17) s.secondTarget = { school: "N", maxLevel: 5, spells: ["rayOfEnfeeblement", "vampiricTouch", "blight", "falseLife"], cost: { cd: 1 }, minLevel: 17 };
      },
      notes: ["Return to Life: healing dice at their maximum on a member at 0 HP, and Spare the Dying as a Bonus Action (package AW). Pull of Death on spells adds its die to the spell's roll (its type, not necrotic). Keeper of Souls' restoring with a level 6+ slot isn't taken: the slot's worth to a Cleric 17 (Heal: 70 HP) is more than 2 × Cleric level."],
      changes: {
        "Circle of Mortality": ["built", "Pull of Death on its weapon hits and its spells (once a turn; taken as every turn). Return to Life on members at 0 HP (package AW)."],
        "Divine Reaper": ["built", "Keeper of Souls heals the Cleric when it drops a creature, once a rest; Enhanced Necromancy's second target for a Channel Divinity use (package AU)."],
      },
    },
    "cleric:order": {
      // Order's Wrath (17): its Divine Strike curses the creature: the next ally hit adds 2d8 psychic.
      weapon(k, comps) {
        if (k.n.cleric >= 17 && (k.sheet.blessedStrikes || "divineStrike") === "divineStrike")
          comps.push(zero({ id: "ordersWrath", name: "Order's Wrath", effect: { nextHit: "2d8" }, turns: 1 }));
      },
      // Voice of Authority (3): a slotted spell on an ally lets that ally make a reaction attack (engine piece 5).
      build(k, b, at) {
        if (at(3) < 99) b.voiceOfAuthority = { minLevel: at(3) };
        cdFeature(b, "ordersDemand", at(3));
        // Embodiment of the Law (6): each enchantment spell on its list also as a bonus action.
        // (sim/spells.js makes these copies; it loads after the builds, so the list is named here.)
        if (at(6) < 99) for (const r of b.spells.slice()) if (["bless", "command", "holdPerson", "heroism", "calmEmotions", "holdMonster", "dominatePerson", "massSuggestion", "suggestion"].includes(r.id)) b.spells.push({ id: `${r.id}BA`, minLevel: at(6) });
      },
      changes: {
        "Voice of Authority": ["built", "A slotted spell on an ally lets the biggest damage dealer among its allies make a reaction attack (built with batch 4)."],
        "Order's Demand": ["built", "A WIS save or it loses its attacks on the party until it takes damage; the end of the Cleric's next turn isn't tracked (built in the sweep)."],
        "Embodiment of the Law": ["built", "Its enchantment spells also as a bonus action; its WIS-a-day limit isn't tracked (built in the sweep)."],
        "Order's Wrath": ["built", "Only when Blessed Strikes is Divine Strike (the default)."],
      },
    },
    "cleric:peace": {
      build(k, b, at) {
        // Emboldening Bond (3): PB creatures +1d4 once a turn on attacks and saves (like Bless), PB a day.
        add(b, "spells", { id: "emboldeningBond", seat: "{pb}", minLevel: at(3) });
        cdFeature(b, "balmOfPeace", at(3));
      },
      notes: ["Protective Bond and Expansive Bond (teleporting to take a hit) aren't modelled."],
    },
    "cleric:twilight": {
      build(k, b, at) {
        // Twilight Sanctuary (3); with Twilight Shroud's half cover from 17.
        cdFeature(b, "twilightSanctuary", at(3));
        b.spells[b.spells.length - 1].maxLevel = at(17) - 1;
        cdFeature(b, "twilightShroud", at(17));
      },
      notes: ["Vigilant Blessing (initiative), Eyes of Night and Steps of Night aren't modelled."],
    },
    "cleric:arcana": {
      build(k, b, at) { cdFeature(b, "fortifyingSpell", at(3)); },
      // Tenacious Spell (3; package AU, AU24): − 1d6 on a creature's next save against its spell after it saved: + 1.75 DC on the later turns'
      // saves of its lingering spells (3.5 on the half taken to have saved before).
      step(k, s) { if (k.n.cleric >= 3) s.spellDamage = (s.spellDamage || []).concat({ types: ALL_TYPES, laterDc: 1.75 }); },
      notes: ["Student of Arcana's Wizard cantrips are allowed by the build check; Dispelling Recovery isn't modelled yet."],
      changes: { "Modify Magic": ["built", "Fortifying Spell's temporary HP by Channel Divinity, as a free choice; Tenacious Spell as + 1.75 DC on its lingering spells' later saves (package AU)."] },
    },
  });
})();
