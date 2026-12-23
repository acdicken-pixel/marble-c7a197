// Subclass templates: Barbarian (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Barbarian ----------------
    "barbarian:berserker": {
      // Frenzy (3): with Reckless Attack while raging, rage-bonus d6s on the first Strength hit each turn.
      weapon(k, comps) {
        if (k.n.barbarian >= 3 && k.reckless) comps.push({ type: "rider", on: "firstHit", dmg: "{rageDmg}d6", needsBuff: "rage", needsReckless: true });
      },
      build(k, b, at) {
        // Mindless Rage (6): immune to Charmed and Frightened while raging.
        if (at(6) < 99) b.defence.lateConditions = (b.defence.lateConditions || []).concat({ src: "rage", conditions: ["charmed", "frightened"], minLevel: at(6) });
        // Retaliation (10): a reaction attack on a creature next to it that damages it.
        add(b, "reactions", { id: "retaliation", name: "Retaliation", kind: "attack", trigger: "damaged", minLevel: at(10) });
        // Intimidating Presence (14): once a day (the Rage use to restore it isn't counted).
        add(b, "spells", { id: "intimidatingPresence", seat: 1, minLevel: at(14) });
      },
    },
    "barbarian:wildHeart": {
      // Rage of the Wilds (3), sheet rageOfTheWilds: "bear" (default) | "wolf"; Eagle not modelled.
      // Power of the Wilds (14), sheet powerOfTheWilds: "ram" (default) | "lion"; Falcon not modelled.
      weapon(k, comps) {
        const s = k.sheet;
        if (k.n.barbarian >= 3 && s.rageOfTheWilds === "wolf")
          comps.push(zero({ id: "wolfRage", name: "Rage of the Wilds: Wolf", effect: { advAll: true }, selfPriced: true, turns: 1 }, { needsBuff: "rage" }));
        if (k.n.barbarian >= 14 && (s.powerOfTheWilds || "ram") === "ram")
          comps.push(zero({ id: "ramPower", name: "Power of the Wilds: Ram", maxSize: 3, effect: { prone: true } }, { needsBuff: "rage" }));
        if (k.n.barbarian >= 14 && s.powerOfTheWilds === "lion")
          comps.push(zero({ id: "lionPower", name: "Power of the Wilds: Lion", effect: { othersDis: true }, turns: 1 }, { needsBuff: "rage" }));
      },
      build(k, b) {
        if ((k.sheet.rageOfTheWilds || "bear") === "bear")
          b.defence.buffResist = { rage: BPS.concat("acid", "cold", "fire", "lightning", "poison", "thunder") };
      },
      notes: ["Rage of the Wilds: Bear or Wolf by sheet (the engine doesn't switch between fights); Eagle, Aspect of the Wilds, Nature Speaker and Falcon aren't modelled."],
      changes: {
        "Rage of the Wilds": ["built", "Bear or Wolf, fixed by the sheet's rageOfTheWilds (Bear by default; kept all day, Adam, 21 Dec 2026). Wolf is taken as Advantage for allies against the creatures it hits. Eagle is Dash and Disengage: movement only, no fight effect here."],
      },
    },
    "barbarian:worldTree": {
      // Battering Roots (10): Heavy or Versatile weapons also Topple.
      weapon(k, comps) {
        const a = weaponAttack(k, comps);
        if (a && k.n.barbarian >= 10 && !a.topple && (k.w.props.includes("heavy") || k.w.versatile)) a.topple = { dc: "{8 + pb + mod}" };
      },
      build(k, b, at) {
        // Vitality Surge (3): temp HP = Barbarian level on raging (taken as every fight); Life-Giving
        // Force: each of its turns while raging, an ally gains rage-bonus d6s of temp HP.
        b.fightTemp = { amount: "{barbarian}", minLevel: at(3) };
        b.allyTempEachTurn = { amount: "{rageDmg}d6", targets: 1, minLevel: at(3) };
      },
      notes: ["Branches of the Tree and Travel Along the Tree (teleports) aren't modelled; Battering Roots' reach isn't either."],
    },
    "barbarian:zealot": {
      step(k, s) {
        const rage = rageBuff(s);
        // Divine Fury (3): while raging, the first hit each turn +1d6 + half Barbarian level, necrotic or radiant.
        if (rage && k.n.barbarian >= 3) rage.riders = rage.riders.concat({ on: "firstHit", dmg: "1d6+{Math.floor(barbarian / 2)}", dmgType: ["necrotic", "radiant"], tag: "weapon" });
        // Rage of the Gods (14): when it rages, once a day: resistance to necrotic, psychic and radiant.
        if (k.n.barbarian >= 14) {
          s.resources.rageOfTheGods = { name: "Rage of the Gods", max: 1, refresh: "long" };
          s.buffs.push({ id: "rageOfTheGods", name: "Rage of the Gods", cost: { rageOfTheGods: 1 } });
        }
      },
      build(k, b, at) {
        // Warrior of the Gods (3): d12s (4, 5 at 6, 6 at 12, 7 at 17) as a bonus-action self-heal.
        add(b, "heals", { id: "warriorOfTheGods", name: "Warrior of the Gods", uses: "{barbarian >= 17 ? 7 : barbarian >= 12 ? 6 : barbarian >= 6 ? 5 : 4}", dice: "1d12", bonusAction: true, targets: "self", minLevel: at(3) });
        // Fanatical Focus (6): once a rage, reroll a failed save (the + rage bonus isn't counted).
        add(b, "rescues", { id: "fanaticalFocus", name: "Fanatical Focus", kind: "reroll", on: ["ownSave"], uses: "{rages}", minLevel: at(6) });
        // Zealous Presence (10): once a day (the Rage use to restore it isn't counted).
        add(b, "spells", { id: "zealousPresence", seat: 1, minLevel: at(10) });
        if (at(14) < 99) b.defence.buffResist = Object.assign({}, b.defence.buffResist, { rageOfTheGods: ["necrotic", "psychic", "radiant"] });
        // Revivification (14, package AW): in that form, a Reaction and a Rage use keep someone about to drop up at its Barbarian level in HP.
        if (at(14) < 99) b.revivification = { hp: "{barbarian}", minLevel: at(14) };
      },
      notes: ["Rage of the Gods' flight isn't modelled."],
    },
    "barbarian:ancestralGuardian": {
      // Ancestral Protectors (3): while raging, the first creature hit each turn has Disadvantage on
      // attacks against anyone else, who also take half its damage, until its next turn.
      weapon(k, comps) {
        if (k.n.barbarian >= 3) comps.push(zero({ id: "ancestralProtectors", name: "Ancestral Protectors", effect: { othersDis: true, othersHalf: true }, turns: 1 }, { needsBuff: "rage" }));
      },
      build(k, b, at) {
        // Spirit Shield (6): reaction, 2d6 (3d6 at 10, 4d6 at 14) off a hit on an ally within 30 ft.
        // Vengeful Ancestors (14): the attacker takes the damage it prevents.
        add(b, "reactions", { id: "spiritShield", name: "Spirit Shield", kind: "interception", range: "party", dice: "{barbarian >= 10 ? 3 : 2}d6", minLevel: at(6), maxLevel: at(14) - 1 },
          { id: "spiritShield", name: "Spirit Shield", kind: "interception", range: "party", dice: "4d6", reflect: "Vengeful Ancestors", minLevel: at(14) });
      },
      notes: ["Consult the Spirits isn't modelled."],
      changes: { "Vengeful Ancestors": ["built", "The attacker takes the 4d6 it prevents, as force (built in the sweep)."] },
    },
    "barbarian:battlerager": {
      step(k, s) {
        // Battlerager Armor (3): a bonus-action spike attack while raging, 1d4 + STR.
        if (k.n.barbarian >= 3) s.addons.push({ name: "Armour spikes", bonusAction: true,
          components: [{ type: "attack", count: 1, toHit: "{pb + mod}", dmg: "1d4+{mod}", tag: "weapon", dmgType: "piercing", needsBuff: "rage" }] });
      },
      build(k, b, at) {
        // Reckless Abandon (6): temp HP = CON mod when it uses Reckless Attack while raging (each turn).
        b.tempOnTurn = { match: "", amount: "{barbarian >= 6 ? Math.max(1, con) : 0}" };
        // Spiked Retribution (14): 3 piercing on a creature that hits it in melee.
        add(b.defence, "retaliate", { name: "Spiked Retribution", dmg: "3", dmgType: "piercing", melee: true, minLevel: at(14) });
      },
      notes: ["Dwarves only, checked when the sheet names a species. Battlerager Charge isn't modelled."],
      changes: { "Spiked Retribution": ["built", "3 piercing on a melee attacker, all fight: it isn't tied to being in a rage (built in the sweep)."] },
    },
    "barbarian:beast": {
      // Form of the Beast (3): the sheet's weapon "beastClaws", "beastBite" or "beastTail" while
      // raging; Claws make one more claw attack each Attack action.
      weapon(k, comps) {
        if (k.n.barbarian >= 3 && k.sheet.weapon === "beastClaws") comps.push(Object.assign({}, weaponAttack(k, comps), { count: 1, needsBuff: "rage" }));
      },
      step(k, s) {
        // Infectious Fury (10): on a hit, WIS save or 2d12 psychic, PB a day.
        if (k.n.barbarian >= 10) {
          s.resources.infectiousFury = { name: "Infectious Fury", max: "{pb}", refresh: "long" };
          s.addons.push({ name: "Infectious Fury", cost: { infectiousFury: 1 },
            components: [{ type: "rider", on: "firstHit", dmg: "2d12", dmgType: "psychic", save: { ability: "wis", dc: "{8 + pb + str}" } }] });
        }
      },
      build(k, b, at) {
        // Call the Hunt (14): allies + 1d6 once a turn; 5 temporary HP for each ally (three taken). PB a day, spread
        // over the day's fights (dayFights: PB 5 covers a four-fight day).
        add(b, "spells", { id: "callTheHunt", seat: "{pb}", minLevel: at(14) });
        b.fightTemp = { amount: "{Math.round(15 * Math.min(1, pb / dayFights))}", minLevel: at(14) };
        // Package AU (AU1; Adam, 21 Dec 2026, question 1 "A": the sheet's form, all day). Bite: once a turn, PB HP back when it damages a
        // creature while below half its HP. Tail: a Reaction when a creature within 10 ft hits it, + 1d8 to its AC against that attack.
        if (k.sheet.weapon === "beastBite") add(b, "selfHeals", { name: "Form of the Beast: Bite", hit: true, amount: "{pb}", bloodiedOnly: true, uses: null, minLevel: at(3) });
        if (k.sheet.weapon === "beastTail") add(b, "rescues", { id: "beastTail", name: "Form of the Beast: Tail", kind: "subtract", amount: 8, on: ["attackOnSelf"], reaction: true, uses: 999, whileBuff: "rage", minLevel: at(3) });
      },
      notes: ["The form is the sheet's weapon all day (beastClaws, beastBite, beastTail; Adam, 21 Dec 2026). Bestial Soul's movement isn't modelled."],
      changes: {
        "Form of the Beast": ["built", "The sheet's weapon picks the form (beastClaws, beastBite, beastTail), kept all day (Adam, 21 Dec 2026): Claws' extra attack, Bite's healing while Bloodied, Tail's reaction + 1d8 AC (package AU)."],
        "Call the Hunt": ["built", "Three allies, not CON mod; 15 temporary HP each fight while PB uses cover the day's fights (built in the sweep)."],
      },
    },
    "barbarian:stormHerald": {
      // Storm Aura (3), sheet stormAura: "sea" (default) | "desert" | "tundra". It works when it rages
      // and with its bonus action on later turns.
      step(k, s) {
        const env = k.sheet.stormAura || "sea", rage = rageBuff(s), b = k.n.barbarian;
        if (!rage || b < 3) return;
        s.vars.stormFlat = b >= 20 ? 6 : b >= 15 ? 5 : b >= 10 ? 4 : b >= 5 ? 3 : 2;
        s.vars.stormDice = b >= 20 ? 4 : b >= 15 ? 3 : b >= 10 ? 2 : 1;
        if (env === "desert") rage.components = (rage.components || []).concat(
          { type: "auto", dmg: "{stormFlat}", dmgType: "fire", bonusAction: true }, { type: "auto", others: 2, dmg: "{stormFlat}", dmgType: "fire", bonusAction: true });
        if (env === "sea") rage.components = (rage.components || []).concat(
          { type: "save", ability: "dex", onSave: "half", dc: "{8 + pb + con}", dmg: "{stormDice}d6", dmgType: "lightning", bonusAction: true });
      },
      // Raging Storm (14), Sea: when it hits a creature in its aura, its reaction: STR save or Prone.
      weapon(k, comps) {
        if (k.n.barbarian >= 14 && (k.sheet.stormAura || "sea") === "sea")
          comps.push(zero({ id: "ragingStormSea", name: "Raging Storm: Sea", save: "str", dc: "{8 + pb + con}", effect: { prone: true } }, { needsBuff: "rage" }));
      },
      build(k, b, at) {
        const env = k.sheet.stormAura || "sea", type = { desert: "fire", sea: "lightning", tundra: "cold" }[env];
        if (env === "tundra") b.allyTempEachTurn = { amount: "{barbarian >= 20 ? 6 : barbarian >= 15 ? 5 : barbarian >= 10 ? 4 : barbarian >= 5 ? 3 : 2}", targets: "party", minLevel: at(3) };
        // Storm Soul (6) and Shielding Storm (10: allies in its 10 ft aura, taken as its band).
        add(b.defence, "resist", { type, minLevel: at(6) });
        b.defence.auraResist = { name: "Shielding Storm", types: [type], otherShare: 0, minLevel: at(10) };
        // Raging Storm (14), Desert: reaction, fire = half Barbarian level on a creature that hits it (DEX save half).
        if (env === "desert") add(b, "reactions", { id: "ragingStorm", name: "Raging Storm", kind: "rebuke", dmg: "{Math.floor(barbarian / 2)}", save: "dex", noHalf: true, dmgType: "fire", minLevel: at(14) });
      },
      notes: ["Raging Storm's Tundra (speed 0) isn't modelled; Sea's reaction isn't charged against its other reactions."],
      changes: {
        "Shielding Storm": ["built", "Allies in its band (its 10 ft aura taken as the front or back line it fights in) share the resistance."],
        "Raging Storm": ["partial", "Desert (fire back at an attacker) and Sea (on its hit, STR save or Prone; built with batch 2) are built; Tundra (speed 0) needs positions."],
      },
    },
    "barbarian:wildMagic": {
      // Wild Surge (3), as an average of the d8 table (Adam, 30 Oct): the chance a rage has each lasting effect. One roll: 1 in 8.
      // Unstable Backlash (10) gives a second roll in a fight; Controlled Surge (14) takes the better of two each time.
      state(k) { if (k.n.barbarian >= 3) k.extraAc = (k.extraAc || 0) + (k.n.barbarian >= 14 ? 0.41 : k.n.barbarian >= 10 ? 0.23 : 0.125); },
      step(k, s) {
        const b = k.n.barbarian, rage = rageBuff(s);
        if (!rage || b < 3) return;
        // Two of the eight are a bonus action every turn: the spirit's 1d6 force and the bolt's 1d6 radiant.
        const share = b >= 14 ? 0.68 : b >= 10 ? 0.44 : 0.25;
        rage.components = (rage.components || []).concat({ type: "save", ability: "con", dc: "{8 + pb + con}", dmg: "1d6", dmgType: ["force", "radiant"], count: share, bonusAction: true });
      },
      build(k, b, at) {
        // Bolstering Magic (6): an ally +1d3 to attack rolls for 10 minutes (taken as +2), PB a day.
        add(b, "spells", { id: "bolsteringMagic", seat: "{pb}", minLevel: at(6) });
        // Unstable Backlash (10): its second roll a fight takes a reaction (after it's damaged or fails a save while raging).
        if (at(10) < 99) b.reactionReserve = { perFight: 1, name: "Unstable Backlash", minLevel: at(10) };
      },
      notes: ["Wild Surge is an average of its table: a share of + 1 AC and of a bonus-action 1d6, on its own side only. Shadowy Tendrils' one-off damage and temporary HP, retribution, the bolt's blinding, teleporting and difficult terrain aren't counted."],
      changes: {
        "Wild Surge": ["partial", "An average of the d8 table (Adam, 30 Oct): 1 in 8 of + 1 AC, 1 in 4 of a bonus-action 1d6 each turn (built in the sweep)."],
        "Unstable Backlash": ["partial", "Taken as a second roll in each fight: the shares rise to 23% and 44%. Its reaction is reserved, one a fight, spread over the rounds."],
        "Controlled Surge": ["partial", "Each roll the better of two: the shares rise to 41% and 68%."],
      },
    },
  });
})();
