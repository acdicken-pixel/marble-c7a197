// Subclass templates: Druid (batch 4) (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Druid (batch 4) ----------------
    "druid:moon": {
      step(k, s) {
        const d = k.n.druid;
        if (d < 3) return;
        Object.assign(s.vars, { moonCr: Math.max(1, Math.floor(d / 3)), moonTemp: 3 * d, moonAc: 13 + k.m.wis, moonConWis: d >= 6 ? k.m.wis : 0 });   // moonConWis: Increased Toughness (6), WIS on CON saves in form (package V, D5)
      },
      build(k, b, at) {
        // Circle Forms (3), Improved Circle Forms (6), Lunar Form (14): the Wild Shape turns replaced, same uses.
        const ws = noBeasts(b, at);
        if (ws) {
          add(b, "spells", { id: "moonShape", seat: "{wsDay}", shortRest: 1, minLevel: at(3), maxLevel: at(6) - 1 }, { id: "moonShapeRadiant", seat: "{wsDay}", shortRest: 1, minLevel: at(6), maxLevel: at(14) - 1 },
            { id: "moonShapeLunar", seat: "{wsDay}", shortRest: 1, minLevel: at(14) });
        }
        // Moonlight Step (10): Advantage on one attack, WIS mod a day; the teleport isn't modelled.
        add(b, "rescues", { id: "moonlightStep", name: "Moonlight Step", kind: "advantage", on: ["ownAttack"], uses: "{Math.max(1, wis)}", minLevel: at(10) });
      },
      notes: ["Forms show only in the party simulator: on the DPR page a Moon Druid is a caster (Adam, 30 Oct). Casting its circle spells in form isn't modelled."],
      changes: {
        "Moonlight Step": ["built", "Advantage on one attack, WIS mod a day, without its bonus action; the teleport isn't modelled (built in the sweep)."],
        "Circle Forms": ["built", "In the party simulator: forms up to CR Druid level ÷ 3 (at least 1), AC at least 13 + WIS, 3 × Druid level temporary HP."],
        "Improved Circle Forms": ["built", "Radiant damage in form; WIS on CON saves in form (package V, D5: sim/fight/transform.js, moonConWis)."],
        "Lunar Form": ["built", "+ 2d10 radiant once a turn on a form attack; the teleport with an ally is skipped."],
      },
    },
    "druid:land": {
      step(k, s) {
        const d = k.n.druid;
        if (d < 3) return;
        wildShapePool(k, s);
        // Land's Aid (3): a Wild Shape use, 10 ft sphere, CON save, 2d6 necrotic (3d6 at 10, 4d6 at 14), half on a success;
        // one ally heals the same dice (build.onTurn).
        s.options.push({ name: "Land's Aid", cost: { wsUses: 1 }, components: [{ type: "save", area: 2, ability: "con", onSave: "half", dc: "{8 + pb + wis}", dmg: `${d >= 14 ? 4 : d >= 10 ? 3 : 2}d6`, dmgType: "necrotic" }] });
        if (d >= 6) s.arcaneRecovery = true;   // Natural Recovery (6): slots back on a short rest, like Arcane Recovery
        // Natural Recovery's free cast (package AU, AU31): one of its level 1+ circle spells with no slot, once a Long Rest (a pool they share).
        if (d >= 6) s.resources.naturalRecovery = { name: "Natural Recovery (a free circle spell)", max: 1, refresh: "long" };
      },
      build(k, b, at) {
        noBeasts(b, at); beastsFromUses(b, at);
        // Circle of the Land's spells by the sheet's landType (temperate by default).
        const land = LANDS[k.sheet.landType || "temperate"];
        b.spells = b.spells.filter(r => !r.subclass || land.spells.includes(r.id));
        // Each level 1+ circle spell also castable free from the shared Natural Recovery pool, from 6 (the planner picks which).
        if (at(6) < 99) {
          const lib = (typeof window !== "undefined" && window.DPR_SPELLS) || {};
          for (const r of b.spells.filter(x => x.subclass && (lib[x.id] || {}).level > 0)) b.spells.push({ id: r.id, freePool: "naturalRecovery", source: "subclass", minLevel: Math.max(at(6), r.minLevel || 1) });
        }
        add(b, "onTurn", { match: "Land's Aid", name: "Land's Aid", heal: "{druid >= 14 ? 4 : druid >= 10 ? 3 : 2}d6", minLevel: at(3) });
        // Nature's Ward (10): immune to Poisoned; a resistance by land.
        add(b.defence, "resist", { type: land.resist, minLevel: at(10) });
        if (at(10) < 99) b.defence.lateConditions = (b.defence.lateConditions || []).concat({ conditions: ["poisoned"], minLevel: at(10) });
        featureFrom(b, "naturesSanctuary", "wsUses", at(14));
      },
      notes: ["Land's spells by the sheet's landType (arid, polar, temperate, tropical). Natural Recovery's free circle spell from package AU."],
      changes: { "Natural Recovery": ["built", "Slots back on a short rest, and one free circle spell a Long Rest (the planner picks which; package AU)."] },
    },
    "druid:sea": {
      step(k, s) {
        const d = k.n.druid;
        if (d < 3) return;
        wildShapePool(k, s);
        // Wrath of the Sea (3): a Wild Shape use, 10 minutes: as it starts and with the bonus action on later turns,
        // CON save or WIS mod d6 cold on a creature.
        const hit = { type: "save", ability: "con", dc: "{8 + pb + wis}", dmg: "{Math.max(1, wis)}d6", dmgType: "cold" };
        s.buffs.push({ id: "wrathOfTheSea", name: "Wrath of the Sea", start: "cast", components: [Object.assign({}, hit, { bonusAction: true })] });
        s.openers.push({ name: "Wrath of the Sea", buff: "wrathOfTheSea", cost: { wsUses: 1 }, turns: "any", components: [hit] });
      },
      build(k, b, at) {
        noBeasts(b, at); beastsFromUses(b, at);
        // Stormborn (10): cold, lightning and thunder resistance in the emanation.
        if (at(10) < 99) {
          b.defence.buffResist = Object.assign({}, b.defence.buffResist, { wrathOfTheSea: ["cold", "lightning", "thunder"] });
          b.defence.buffResistFrom = Object.assign({}, b.defence.buffResistFrom, { wrathOfTheSea: at(10) });
        }
      },
      notes: ["Wrath of the Sea's push, Aquatic Affinity and Stormborn's flight aren't modelled."],
      changes: {
        "Oceanic Gift": ["skipped", "Moving the emanation onto an ally is positions (Adam, 30 Oct: a limit of the model)."],
      },
    },
    "druid:stars": {
      step(k, s) {
        const d = k.n.druid;
        if (d < 3) return;
        wildShapePool(k, s);
        // Twinkling Constellations (10; package AU, AU32, question 6 "A"): the constellation changes each turn by rule, so from 10 the Archer's
        // arrow is on every turn (Chalice and Dragon are added in build()).
        const form = d >= 10 ? "archer" : k.sheet.starryForm || "archer", dice = d >= 10 ? 2 : 1;
        // Starry Form (3): a bonus action, a Wild Shape use, 10 minutes. Archer: a radiant spell attack as it starts and with
        // the bonus action on later turns, 1d8 + WIS (2d8 at 10).
        const arrow = { type: "attack", count: 1, toHit: "{dc - 8}", dmg: `${dice}d8+{wis}`, dmgType: "radiant", tag: "starry" };
        s.buffs.push({ id: "starryForm", name: "Starry Form", start: "cast", components: form === "archer" ? [Object.assign({}, arrow, { bonusAction: true })] : [] });
        s.openers.push({ name: "Starry Form", buff: "starryForm", cost: { wsUses: 1 }, turns: "any", components: form === "archer" ? [arrow] : [] });
      },
      build(k, b, at) {
        noBeasts(b, at); beastsFromUses(b, at);
        // Star Map (3): Guiding Bolt free WIS mod times a day, then with slots.
        const gb = b.spells.find(r => r.id === "guidingBolt");
        if (gb) Object.assign(gb, { arma: true, armaMax: "{Math.max(1, wis)}" });
        const form = k.sheet.starryForm || "archer";
        // Chalice: a slotted heal also heals 1d8 + WIS (2d8 at 10). Dragon: concentration saves of at least 10 (taken as + 3).
        // From 10 (Twinkling Constellations, package AU): Chalice on the turns it heals, Dragon while it concentrates, the Archer otherwise.
        if (form === "chalice" || at(10) < 99) b.healExtra = { dice: "{druid >= 10 ? 2 : 1}d8+{wis}", whileBuff: "starryForm", minLevel: form === "chalice" ? at(3) : at(10) };
        if (form === "dragon" || at(10) < 99) b.defence.buffConc = Object.assign({}, b.defence.buffConc, { starryForm: form === "dragon" ? 3 : `{level >= ${at(10)} ? 3 : 0}` });
        // Cosmic Omen (6): WIS mod a day: half Weal, half Woe (rolled each day).
        add(b, "rescues", { id: "cosmicWeal", name: "Cosmic Omen: Weal", kind: "die", amount: 6, on: ["ownAttack", "allyAttack", "ownSave", "allySave"], reaction: true, uses: "{Math.max(1, wis) / 2}", minLevel: at(6) },
          { id: "cosmicWoe", name: "Cosmic Omen: Woe", kind: "subtract", amount: 6, on: ["attackOnSelf", "attackOnAlly"], reaction: true, uses: "{Math.max(1, wis) / 2}", minLevel: at(6) });
        // Full of Stars (14): B/P/S resistance in Starry Form.
        if (at(14) < 99) {
          b.defence.buffResist = Object.assign({}, b.defence.buffResist, { starryForm: BPS });
          b.defence.buffResistFrom = Object.assign({}, b.defence.buffResistFrom, { starryForm: at(14) });
        }
      },
      notes: ["Starry Form's constellation by the sheet's starryForm (archer, chalice, dragon): fixed, not changed each turn at 10. The Archer or Dragon may never be opened by the DPR plan when a turn pays better. Guidance and the Dragon's checks and flight aren't modelled."],
      changes: {
        "Starry Form": ["partial", "One constellation by the sheet; Dragon's minimum 10 taken as + 3 on concentration saves."],
        "Twinkling Constellations": ["built", "2d8; the constellation changed each turn by rule (Adam, 21 Dec 2026): Chalice on healing turns, Dragon's + 3 on concentration saves, the Archer's arrow otherwise (its arrow kept on turns it holds concentration: a small overstatement). The Dragon's flight is positions."],
      },
    },
    "druid:dreams": {
      build(k, b, at) {
        // Balm of the Summer Court (3): a pool of Druid level d6s, bonus-action heals (taken as its average in HP, spent as needed).
        // Package AU (AU33): 1 temporary HP per die spent (a die is 3.5 of the pool's HP).
        add(b, "heals", { id: "balmOfTheSummerCourt", name: "Balm of the Summer Court", pool: "{Math.floor(3.5 * druid)}", bonusAction: true, targets: "ally", tempPerHp: 1 / 3.5, minLevel: at(3) });
      },
      notes: ["Hearth of Moonlight and Shadow, Hidden Paths and Walker in Dreams aren't modelled (rest, movement)."],
      changes: { "Balm of the Summer Court": ["built", "The healing pool, and 1 temporary HP per die spent (package AU)."] },
    },
    "druid:shepherd": {
      step(k, s) { if (k.n.druid >= 3) s.resources.spiritTotem = { name: "Spirit Totem", max: 1, refresh: "short" }; },
      build(k, b, at) {
        // Spirit Totem (3), the sheet's spiritTotem: bear (default), hawk, unicorn; once a short rest.
        const totem = k.sheet.spiritTotem || "bear";
        if (totem === "bear") featureFrom(b, "bearTotem", "spiritTotem", at(3));
        if (totem === "hawk") add(b, "rescues", { id: "hawkTotem", name: "Spirit Totem: Hawk", kind: "advantage", on: ["ownAttack", "allyAttack"], reaction: true, resource: "spiritTotem", minLevel: at(3) });
        if (totem === "unicorn") b.healExtra = { dice: "{druid}", minLevel: at(3) };
        // Mighty Summoner (6): 2 HP per Hit Die on its Beasts and Fey (a summon's Hit Dice taken as the spell's level).
        // Guardian Spirit (10): half its Druid level back each round on them, the Totem taken as there.
        // spells: the summon spells whose creature is a Beast or a Fey (by spell, not the creature's name:
        // Giant Insect's is a Beast with neither word in it).
        const beastsAndFey = ["summonBeast", "summonFey", "giantInsect"];
        if (at(6) < 99) b.summonHp = { perSlot: 2, spells: beastsAndFey, minLevel: at(6) };
        if (at(10) < 99) b.summonRegen = { amount: "{Math.floor(druid / 2)}", spells: beastsAndFey, minLevel: at(10) };
      },
      notes: ["The Unicorn's healing is taken as always up (Druid level on a slotted heal). Speech of the Woods and Faithful Summons aren't modelled."],
      changes: {
        "Spirit Totem": ["partial", "Bear (temporary HP), Hawk (one Advantage a rest) or Unicorn (Druid level on a slotted heal) by the sheet."],
        "Mighty Summoner": ["built", "2 HP per Hit Die on Summon Beast, Summon Fey and Giant Insect, Hit Dice taken as the spell's level (built in the sweep)."],
        "Guardian Spirit": ["built", "Half its Druid level on them each round, in every fight (built in the sweep)."],
      },
    },
    "druid:spores": {
      step(k, s) {
        const d = k.n.druid;
        if (d < 3) return;
        wildShapePool(k, s);
        // Symbiotic Entity (3): an action, a Wild Shape use: 4 × Druid level temporary HP, + 1d6 necrotic on melee weapon hits.
        s.buffs.push({ id: "symbiotic", name: "Symbiotic Entity", start: "cast", riders: [{ on: "everyHit", dmg: "1d6", dmgType: "necrotic", tag: "weapon" }] });
        s.options.push({ name: "Symbiotic Entity", cost: { wsUses: 1 }, startsBuff: "symbiotic", components: [] });
        // Spreading Spores (10): the halo's damage on a creature each round in the cube, in place of the halo's reaction.
        // Package AU (AU34): Symbiotic Entity rolls the halo's die twice (Spreading Spores works only while it's up, so always two dice).
        if (d >= 10) s.buffs[s.buffs.length - 1].components = [{ type: "save", ability: "con", dc: "{8 + pb + wis}", dmg: `2d${d >= 14 ? 10 : 8}`, dmgType: "necrotic" }];
      },
      build(k, b, at) {
        noBeasts(b, at); beastsFromUses(b, at);
        add(b, "onTurn", { match: "Symbiotic Entity", name: "Symbiotic Entity", temp: "{4 * druid}", minLevel: at(3) });
        // Halo of Spores (3): reaction, 1d4 necrotic (1d6 at 6, 1d8 at 10, 1d10 at 14) unless a CON save.
        // Package AU (AU34): while Symbiotic Entity is up the die is rolled twice (two reactions by its plan's share: one while, one outside it).
        add(b, "reactions", { id: "haloOfSpores", name: "Halo of Spores", kind: "rebuke", dmg: "1d{druid >= 14 ? 10 : druid >= 10 ? 8 : druid >= 6 ? 6 : 4}", save: "con", noHalf: true, dmgType: "necrotic", unlessBuff: "symbiotic", minLevel: at(3), maxLevel: at(10) - 1 },
          { id: "haloOfSporesSymbiotic", name: "Halo of Spores (Symbiotic Entity)", kind: "rebuke", dmg: "2d{druid >= 6 ? 6 : 4}", save: "con", noHalf: true, dmgType: "necrotic", whileBuff: "symbiotic", minLevel: at(3), maxLevel: at(10) - 1 });
        // Fungal Body (14): can't be blinded, frightened or poisoned; crits on it count as normal hits.
        if (at(14) < 99) {
          b.defence.lateConditions = (b.defence.lateConditions || []).concat({ conditions: ["blinded", "frightened", "poisoned"], minLevel: at(14) });
          b.defence.noCrit = { minLevel: at(14) };
        }
      },
      notes: ["Halo of Spores is taken as a reaction on a creature that damages it; its die doubled while Symbiotic Entity is up (package AU)."],
      changes: {
        "Symbiotic Entity": ["built", "The temporary HP, + 1d6 necrotic, and the Halo's die rolled twice (package AU)."],
        "Spreading Spores": ["built", "From 10 the halo's damage hits one creature each round while Symbiotic Entity is up, and its reaction stops, on every fight's cube (built in the sweep)."],
      },
    },
    "druid:wildfire": {
      step(k, s) {
        const d = k.n.druid;
        if (d < 3) return;
        wildShapePool(k, s);   // package W, W5: the spirit and the beast forms spend Wild Shape uses
        // Summon Wildfire Spirit (3): its bonus action commands Flame Seed (its spell attack, 1d6 + PB fire); uncommanded, it dodges.
        s.addons.push({ name: "Flame Seed", bonusAction: true, components: [{ type: "attack", count: 1, toHit: "{dc - 8}", dmg: "1d6+{pb}", dmgType: "fire", tag: "wildfireSpirit" }] });
        // Enhanced Bond (6): + 1d8 on one fire damage roll of its spells.
        if (d >= 6) s.spellDamage = [{ types: ["fire"], flat: "1d8" }];
      },
      build(k, b, at) {
        noBeasts(b, at); beastsFromUses(b, at);
        if (at(3) === 99) return;
        b.support.push({ id: "spiritOut", name: "Wildfire Spirit summoned before combat", default: true });
        add(b, "bodies", { id: "wildfireSpirit", name: "Wildfire Spirit", tag: "wildfireSpirit", precast: "spiritOut", precastCost: { wsUses: 1 }, position: "front", minLevel: at(3),
          ac: 13, hp: "{5 + 5 * druid}", saves: { str: -1, dex: 2, con: 2, int: 0, wis: 0, cha: -2 }, immune: ["fire"], dodgeUnless: "Flame Seed" });
        if (at(6) < 99) b.healExtra = { dice: "1d8", minLevel: at(6) };
        add(b, "spells", { id: "cauterizingFlames", seat: "{pb}", minLevel: at(10) });
      },
      notes: ["The spirit is summoned before each fight (a Wild Shape use each, package W), so no creature is near for its 2d6 on arrival. Enhanced Bond applies whether or not the spirit stands."],
      changes: { "Summon Wildfire Spirit": ["built", "The spirit as a body with Flame Seed, out before each fight for a Wild Shape use (package W); its arrival damage can't land before the fight (package AU: a stale note fixed)."] },
    },
  });
})();
