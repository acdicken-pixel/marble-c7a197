// Subclass templates: Import P (step 3a; World of Warcraft, 3f-2) (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  // ---------------- Import P, step 3a (Adam, 6 Dec 2026; rulings R1-R8 in OPEN_QUESTIONS.md) ----------------
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    "monk:mysticArts": {
      // Spellcasting (3): a third caster from the Sorcerer list, with WIS (R3: the book's suggested spells on the template).
      state(k) {
        if (k.n.monk >= 3) { k.third = Object.assign({}, k.third, { monk: "wis" }); k.thirdList = Object.assign({}, k.thirdList, { monk: "sorcerer" }); }
      },
      step(k, s) {
        const m = k.n.monk;
        // Mystic Fighting Style (6): one Unarmed Strike of the Attack action becomes Thunderclap (each creature within 5 feet: CON save
        // or the cantrip's thunder dice), when the sheet knows it; the planner takes it only when it's worth more than the strike.
        const knows = id => (k.sheet.spells || []).some(r => (typeof r === "string" ? r : r.id) === id);
        if (m >= 6 && knows("thunderclap") && s.weaponAttack) {
          const dice = k.L >= 17 ? 4 : k.L >= 11 ? 3 : k.L >= 5 ? 2 : 1, n = Number(s.weaponAttack.count) || 2;
          s.options.push({ name: "Attack, one strike a Thunderclap (Mystic Fighting Style)", components: [Object.assign({}, s.weaponAttack, { count: Math.max(1, n - 1) }),
            { type: "save", ability: "con", dc: "{8 + pb + wis}", dmg: `${dice}d6`, dmgType: "thunder", area: 1, spell: true }] });
        }
      },
      notes: ["Mystic Focus (turning slots and Focus Points into each other), Focused Strike (11: Disadvantage on saves against its spells after Stunning Strike) and Improved Mystic Fighting Style (17: a spell in place of two Flurry strikes) aren't counted. Thunderclap's area is taken as one more creature."],
    },
    "sorcerer:lunar": {
      // A 2014 subclass on the 2024 Sorcerer: its level 1 features arrive at 3 (R1). Its phase: sheet lunarPhase (R4; Crescent by default).
      step(k, s) {
        const so = k.n.sorcerer, phase = k.sheet.lunarPhase || "crescent";
        if (so < 3) return;
        // Lunar Boons (6): the Metamagic discount, PB times a day: taken as that many more sorcery points a day.
        if (so >= 6 && s.resources.sp) { const m = s.resources.sp.max; s.resources.sp = Object.assign({}, s.resources.sp, { max: typeof m === "number" ? `{${m} + pb}` : `{(${String(m).replace(/^\{|\}$/g, "")}) + pb}` }); }
        // Moon Fire: Sacred Flame on two creatures within 5 feet of each other.
        const dice = k.L >= 17 ? 4 : k.L >= 11 ? 3 : k.L >= 5 ? 2 : 1;
        s.options.push({ name: "Sacred Flame (Moon Fire, two creatures)", components: [{ type: "save", ability: "dex", dc: "{8 + pb + cha}", dmg: `${dice}d8`, dmgType: "radiant", area: 1, spell: true }] });
        // Lunar Phenomenon (18): a bonus action, once a long rest, the phase's power: New Moon 3d10 necrotic on creatures within 30 feet (DEX save).
        if (so >= 18 && phase === "newMoon") {
          s.resources.lunarPhenomenon = { name: "Lunar Phenomenon", max: 1, refresh: "long" };
          s.addons.push({ name: "Lunar Phenomenon (New Moon)", cost: { lunarPhenomenon: 1 }, bonusAction: true,
            components: [{ type: "save", ability: "dex", dc: "{8 + pb + cha}", dmg: "3d10", dmgType: "necrotic", area: "all", noHalf: true }] });
        }
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        const phase = k.sheet.lunarPhase || "crescent";
        // Lunar Embodiment: the phase's level 1 spell once a long rest without a slot (Full Moon Shield, New Moon Ray of Sickness, Crescent Color Spray).
        add(b, "spells", { id: { full: "shield", newMoon: "rayOfSickness", crescent: "colorSpray" }[phase], seat: 1, source: "Lunar Embodiment", minLevel: at(3) });
        // Lunar Empowerment (14): Crescent, resistance to necrotic and radiant.
        if (phase === "crescent") add(b.defence, "resist", { type: "necrotic", minLevel: at(14) }, { type: "radiant", minLevel: at(14) });
      },
      notes: ["A 2014 subclass on the 2024 Sorcerer: its level 1 features arrive at 3. Lunar Boons' discount is taken as PB more sorcery points a day; Waxing and Waning's other free phase spells and phase changes aren't counted. Lunar Empowerment's Full and New Moon benefits (light, Stealth) and Lunar Phenomenon's Full and Crescent powers (blinding light with a heal, a teleport) aren't counted."],
    },
    "warlock:vestige": {
      // Vestige Spells (3): one Cleric domain's list, sheet vestigeSpells (R5; Light by default).
      choiceDefault: "light",
      step(k, s) {
        const w = k.n.warlock, type = { undead: "necrotic", celestial: "radiant", fiend: "fire" }[k.sheet.vestigeType || "undead"];
        if (w < 3) return;
        // Vestige Companion (3): a Bonus Action commands its Vestige's Strike (spell attack, 1d6 + 3 + CHA of its type, reach 5 ft or 60 ft).
        s.addons.push({ name: "Vestige's Strike", bonusAction: true, components: [{ type: "attack", count: 1, toHit: "{atk}", dmg: "1d6+3+{cha}", dmgType: type, tag: "vestige" }] });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        const kind = k.sheet.vestigeType || "undead", type = { undead: "necrotic", celestial: "radiant", fiend: "fire" }[kind];
        b.support.push({ id: "vestigeOut", name: "Vestige Companion with it", default: true });
        // The vestige as a body (as the drake), from the book's stat block: AC 13 + CHA, HP 4 + 4 × Warlock level, its saves + PB; it Dodges unless commanded.
        add(b, "bodies", { id: "vestige", name: "Vestige Companion", tag: "vestige", precast: "vestigeOut", position: "back", minLevel: at(3),
          ac: "{13 + cha}", hp: "{4 + 4 * warlock}", saves: { str: "{pb - 5}", dex: "{pb + 2}", con: "{pb}", int: "{pb + 2}", wis: "{pb + 2}", cha: "{pb + 3}" },
          resist: [type], dodgeUnless: "Vestige's Strike" });
        // Vestige Power (6): resistance to the vestige's type while within 30 feet of it.
        add(b.defence, "resist", { type, minLevel: at(6) });
      },
      notes: ["The vestige's condition immunities (charmed, frightened, prone) aren't counted. The vestige's Divine Power (Cursed Invocation, Healing Touch, Fiendish Swap), Vestige Recovery (10) and Semblance of Life (14) aren't counted; Vestige Power's resistance is taken as always (it stays within 30 feet)."],
    },
    "ranger:hollowWarden": {
      step(k, s) {
        const r = k.n.ranger;
        if (r < 3) return;
        // Wrath of the Wild (3): a bonus action and a Favored Enemy use (shared with the free Hunter's Mark): for the fight, the form.
        // Started as Rage is, with round 1's bonus action while a use is left: what it gives is defence and fear, which the damage
        // planner can't weigh as an opener (R2's "when worth it" is the simulator's AC, fear and reaction count).
        s.buffs.push({ id: "wrathOfTheWild", name: "Wrath of the Wild", cost: { favoredEnemy: 1 }, bonusAction: true });
      },
      weapon(k, comps) {
        // Rot and Violence (11), Strangling Roots: a weapon hit in the form also applies Sap (Disadvantage on its next attack).
        if (k.n.ranger >= 11) comps.push(zero({ id: "stranglingRoots", name: "Strangling Roots (Sap)", effect: { sap: true } }, { needsBuff: "wrathOfTheWild", tag: "weapon" }));   // AP22: Sap, its next attack only
        // Ancient Might (15), Ominous Strikes: + WIS on a hit against a Frightened creature: taken as the share its Unnerving Aura frightens (about half).
        if (k.n.ranger >= 15) comps.push({ type: "rider", on: "everyHit", dmg: "{Math.max(1, wis) / 2}", needsBuff: "wrathOfTheWild", tag: "weapon" });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        // Ancient Armor: + 1 AC in the form (+ 2 from Ranger 11).
        b.defence.buffAc = Object.assign({}, b.defence.buffAc, { wrathOfTheWild: "{ranger >= 11 ? 2 : 1}" });
        // Prowling Retribution: a reaction opportunity attack when a creature within 5 feet damages it or an ally, in the form.
        add(b, "reactions", { id: "prowlingRetribution", name: "Prowling Retribution", kind: "attack", trigger: "anyHitNearby", needsBuff: "wrathOfTheWild", minLevel: at(3) });
        // Unnerving Aura: at the start of each of its turns in the form, creatures in 10 feet WIS save or are Frightened until its next turn.
        add(b, "auraTurn", { name: "Unnerving Aura", whileBuff: "wrathOfTheWild", minLevel: at(3),
          onFail: { id: "unnervingAura", conditions: ["frightened"], name: "Unnerving Aura (frightened)", save: "wis", dc: "{8 + pb + wis}", magical: true, turns: 1, effect: { attackDis: true } } });
        // Hungering Might (7): + WIS to CON saves; once a turn on a hit in the form while Bloodied, 1d10 + WIS back (taken at its turn's start).
        if (at(7) < 99) {
          b.defence.saves = Object.assign({}, b.defence.saves, { con: `{sv_con + (level >= ${at(7)} ? Math.max(1, wis) : 0)}` });
          add(b, "regen", { name: "Hungering Might", amount: "1d10+{Math.max(1, wis)}", bloodied: true, whileBuff: "wrathOfTheWild", minLevel: at(7) });
        }
        // Persistent Wrath (15): at 0 HP in the form, HP become twice its Ranger level, once a day.
        if (at(15) < 99) b.relentless = { from: at(15), hp: "{2 * ranger}", uses: 1, name: "Persistent Wrath" };
      },
      notes: ["Wrath of the Wild spends a Favored Enemy use, so the free Hunter's Marks and the form share them. Menacing Aura (11: no healing or reactions for a frightened creature) isn't counted; Ominous Strikes is taken at half its WIS (the share of creatures the aura frightens); Hungering Might's heal at the start of its turn rather than on the hit; Persistent Wrath whether or not the form is up. Timeless (Exhaustion) has no effect here."],
    },
    "warlock:undead": {
      step(k, s) {
        const w = k.n.warlock;
        if (w < 3) return;
        // Form of Dread (3): a bonus action, CHA mod times a day: started as Rage is, with round 1's bonus action while a use is left
        // (its worth is fear and toughness, which the damage planner can't weigh as an opener). Its riders go on any attack roll it
        // hits with (Eldritch Blast too): Frightful Avatar, once a turn, WIS save or Frightened until the end of its next turn;
        // Dreaded Necrosis (6), once a turn, the hit's damage made necrotic (Arcane Necrosis) rolls one more die (a d10).
        s.resources.formOfDread = { name: "Form of Dread", max: "{Math.max(1, cha)}", refresh: "long" };
        s.buffs.push({ id: "formOfDread", name: "Form of Dread", cost: { formOfDread: 1 }, bonusAction: true,
          riders: [{ on: "firstHit", dmg: "0", onHit: { id: "frightfulAvatar", conditions: ["frightened"], name: "Frightful Avatar", save: "wis", dc: "{8 + pb + cha}", magical: true, effect: { attackDis: true }, turns: 1 } }]   // AP3
            .concat(w >= 6 ? [{ on: "firstHit", dmg: "1d10", dmgType: "necrotic", ignoreResist: ["necrotic"] }] : []) });
        // Grave Touched (6): Arcane Necrosis, its necrotic ignores Resistance, and once a turn a damage spell becomes necrotic.
        if (w >= 6) s.spellDamage = (s.spellDamage || []).concat({ types: ["necrotic"], ignoreResist: true });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        // Facsimile of Life: 1d10 + Warlock level temporary HP when it transforms (taken in each fight).
        b.fightTemp = { amount: "{5.5 + warlock}", perDay: "{Math.max(1, cha)}", minLevel: at(3) };
        // Fearless Form: immune to Frightened in the form.
        b.defence.immuneConditions = Object.assign({}, b.defence.immuneConditions, { formOfDread: ((b.defence.immuneConditions || {}).formOfDread || []).concat("frightened") });
        // Necrotic Husk (10): Resistance to necrotic; Unholy Resuscitation: at 0 HP, HP become twice its Warlock level, once a short rest.
        add(b.defence, "resist", { type: "necrotic", minLevel: at(10) });
        if (at(10) < 99) b.relentless = { from: at(10), hp: "{2 * warlock}", uses: 1, name: "Unholy Resuscitation" };
        // Superior Dread (14): Resistance to bludgeoning, piercing and slashing in the form.
        if (at(14) < 99) b.defence.buffResist = Object.assign({}, b.defence.buffResist, { formOfDread: BPS.slice() });
      },
      notes: ["Facsimile of Life's temporary HP are spread over the day's fights by its CHA-modifier uses. Arcane Necrosis's damage-type change and Dreaded Necrosis count on one hit a turn; Unholy Resuscitation's 30-foot burst and its Exhaustion level aren't counted, and it's taken once a day. Necrotic immunity in the form (10), Ghostly Flight and Profane Casting (14) have no effect here."],
    },
    "wizard:conjurer": {
      build(k, b, at) {
        const lib = window.DPR_SPELLS || {}, summons = Object.keys(lib).filter(id => lib[id].school === "C" && lib[id].dpr && lib[id].dpr.kind === "summon");
        // Durable Summons (6): a Conjuration summon gets twice its Wizard level in temporary HP, with Resistance to most damage while they
        // last: taken as four times its Wizard level in HP (the temporary HP, doubled by the resistance).
        if (at(6) < 99) b.summonHp = { flat: "{4 * wizard}", spells: summons, minLevel: at(6) };
        // Focused Conjuration (10): taking damage can't break its concentration on Conjuration spells.
        if (at(10) < 99) b.defence.buffConc = Object.assign({}, b.defence.buffConc, Object.fromEntries(summons.map(id => [`gen:${id}`, "{level >= " + at(10) + " ? 99 : 0}"])));
      },
      notes: ["Benign Transposition and Distant Transposition (teleports) have no effect here (R8). Durable Summons' resistance is taken as doubling its temporary HP. Splintered Summons (14: two summons at half HP) isn't counted."],
    },
    "wizard:enchanter": {
      step(k, s) {
        // Hypnotic Presence (3): INT-modifier uses a day, a feature choice (sim/spells.js hypnoticPresence).
        if (k.n.wizard >= 3) s.resources.hypnoticPresence = { name: "Hypnotic Presence", max: "{Math.max(1, int)}", refresh: "long" };
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        featureFrom(b, "hypnoticPresence", "hypnoticPresence", at(3));
        // Instinctive Charm (10): once a long rest, a reaction when a creature hits it: WIS save or the attack misses. Taken as Disadvantage on that attack.
        add(b, "rescues", { id: "instinctiveCharm", name: "Instinctive Charm", kind: "advantage", on: ["attackOnSelf"], reaction: true, uses: 1, minLevel: at(10) });
      },
      notes: ["Split Enchantment (6: one more target on an Enchantment spell) isn't counted yet. Instinctive Charm is taken as Disadvantage on one attack a day (its save and the redirected attack aren't). Enchanting Conversationalist counts in the skills; Alter Memories has no combat effect (R8)."],
    },
    "wizard:necromancer": {
      step(k, s) {
        // Grave Power (6): Overwhelming Necrosis, its Wizard spells' damage ignores Resistance to necrotic.
        if (k.n.wizard >= 6) s.spellDamage = (s.spellDamage || []).concat({ types: ["necrotic"], ignoreResist: true });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        // Necromancy Spellbook (3): Resistance to necrotic.
        add(b.defence, "resist", { type: "necrotic", minLevel: at(3) });
        // Undead Thralls (6): Animate Dead free once a day, each cast one level higher; its undead + INT mod + half its Wizard level HP and
        // + INT mod necrotic on each hit.
        if (at(6) < 99) b.undeadBoost = { hp: "{Math.max(0, int) + Math.floor(wizard / 2)}", dmg: "{Math.max(1, int)}", free: true, up: 1, minLevel: at(6) };
      },
      notes: ["The undead familiar's attack and Undead Vitality's healing aren't counted. Harvest Undead (10) and Death's Master (14) aren't counted. Withering Strike's necrotic is counted with the undead's own damage type."],
    },
    "wizard:transmuter": {
      build(k, b, at) {
        if (at(3) === 99) return;
        // Transmuter's Stone (3): proficiency in CON saves, and Resistance to the type the creatures deal most of among acid, cold,
        // fire, lightning, poison and thunder (R7); Potent Stone (10): Mighty Build too, Advantage on STR saves.
        b.defence.saves = Object.assign({}, b.defence.saves, { con: `{sv_con + (level >= ${at(3)} ? pb : 0)}` });
        b.defence.auraResist = { name: "Transmuter's Stone", choose: ["acid", "cold", "fire", "lightning", "poison", "thunder"], self: true, otherShare: 0, minLevel: at(3) };
        if (at(10) < 99) b.defence.advSaves = (b.defence.advSaves || []).concat({ ability: "str", minLevel: at(10) });
        // Shape-Shifter (10): Polymorph once a day without a slot.
        add(b, "spells", { id: "polymorph", seat: 1, source: "Shape-Shifter", minLevel: at(10) });
      },
      notes: ["Wondrous Alteration's free Alter Self, Empowered Transmutation and Master Transmuter have no combat effect here (R7), apart from Panacea's heal, which isn't counted. The Stone's Darkvision and Speed options aren't counted."],
    },
    // Import P 3e (Adam, 6 Dec 2026, rulings F1-F3): 2014 subclasses on the 2024 classes; level 1-2 features arrive at 3 (R1).
    "cleric:nature": {
      state(k) { if (k.n.cleric >= 3) { const x = k.extraTraining || {}; k.extraTraining = Object.assign({}, x, { armor: (x.armor || []).concat("heavy") }); } },
      weapon(k, comps) {
        // Divine Strike (8): once a turn, a weapon hit + 1d8 cold, fire or lightning (2d8 at 14), beside Blessed Strikes (R1).
        if (k.n.cleric >= 8) comps.push({ type: "rider", on: "firstHit", dmg: k.n.cleric >= 14 ? "2d8" : "1d8", dmgType: ["cold", "fire", "lightning"], tag: "weapon" });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        // Charm Animals and Plants (2), and with Master of Nature (17) the charmed fight for the party.
        cdFeature(b, "charmAnimalsAndPlants", at(3));
        const ch = b.spells.find(r => r.id === "charmAnimalsAndPlants"); if (ch && at(17) < 99) ch.maxLevel = at(17) - 1;
        if (at(17) < 99) cdFeature(b, "charmAnimalsAndPlantsMaster", at(17));
        // Dampen Elements (6): a reaction, resistance to one hit of acid, cold, fire, lightning or thunder for itself or a creature within 30 feet.
        add(b, "reactions", { id: "dampenElements", name: "Dampen Elements", kind: "interception", transfer: false, self: true, range: "party", halve: true, types: ["acid", "cold", "fire", "lightning", "thunder"], minLevel: at(6) });
      },
      notes: ["A 2014 domain on the 2024 Cleric: level 1-2 features at 3. Acolyte of Nature's Druid cantrip is the sheet's, its skill counts in the skills. Charm Animals and Plants only on beasts and plants; with Master of Nature they fight for the party. Divine Strike beside Blessed Strikes (R1)."],
    },
    "cleric:death": {
      state(k) { if (k.n.cleric >= 3) { const x = k.extraTraining || {}; k.extraTraining = Object.assign({}, x, { weapons: "martial" }); } },
      step(k, s) {
        const c = k.n.cleric;
        if (c < 3) return;
        // Reaper (1): a single-target Necromancy cantrip on two creatures within 5 feet: Toll the Dead and Chill Touch, a second creature.
        const dice = k.L >= 17 ? 4 : k.L >= 11 ? 3 : k.L >= 5 ? 2 : 1, knows = id => (k.sheet.spells || []).some(r => (typeof r === "string" ? r : r.id) === id);
        if (knows("tollTheDead")) s.options.push({ name: "Toll the Dead (Reaper, two creatures)", components: [{ type: "save", ability: "wis", dc: "{8 + pb + wis}", dmg: `${dice}d12`, dmgType: "necrotic", area: 1, spell: true, ignoreResist: c >= 6 ? ["necrotic"] : undefined }] });
        // Touch of Death (2): Channel Divinity, a melee hit + 5 + twice its Cleric level necrotic.
        s.addons.push({ name: "Touch of Death", cost: { cd: 1 }, components: [{ type: "rider", on: "firstHit", dmg: `${5 + 2 * c}`, dmgType: "necrotic", tag: "weapon", ignoreResist: c >= 6 ? ["necrotic"] : undefined }] });
        // Inescapable Destruction (6): its cleric spells' necrotic ignores resistance.
        if (c >= 6) s.spellDamage = (s.spellDamage || []).concat({ types: ["necrotic"], ignoreResist: true });
      },
      weapon(k, comps) {
        if (k.n.cleric >= 8) comps.push({ type: "rider", on: "firstHit", dmg: k.n.cleric >= 14 ? "2d8" : "1d8", dmgType: "necrotic", tag: "weapon" });
      },
      notes: ["A 2014 domain on the 2024 Cleric: level 1-2 features at 3. Reaper: Toll the Dead on two creatures (the sheet's Necromancy cantrip). Improved Reaper (17: a single-target Necromancy spell of levels 1-5 on two) isn't counted yet. Divine Strike beside Blessed Strikes (R1)."],
    },
    "paladin:oathbreaker": {
      step(k, s) {
        const p = k.n.paladin;
        // Dread Lord (20): an action, once a long rest, a minute: its gloom; a bonus action each later turn, a 3d10 + CHA necrotic spell attack.
        if (p >= 20) {
          s.resources.dreadLord = { name: "Dread Lord", max: 1, refresh: "long" };
          s.buffs.push({ id: "dreadLord", name: "Dread Lord", start: "cast", components: [{ type: "attack", count: 1, toHit: "{pb + cha}", dmg: "3d10+{cha}", dmgType: "necrotic", bonusAction: true, laterTurns: true }] });
          s.options.push({ name: "Dread Lord", cost: { dreadLord: 1 }, startsBuff: "dreadLord", components: [] });
        }
      },
      weapon(k, comps, o) {
        // Aura of Hate (7): + CHA (at least 1) to its melee weapon damage (its fiends' and undead's too: build.auraOfHate).
        if (k.n.paladin >= 7 && !k.ranged) comps.push({ type: "rider", on: "everyHit", dmg: "{Math.max(1, cha)}", tag: "weapon" });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        cdFeature(b, "dreadfulAspect", at(3));
        if (at(7) < 99) b.auraOfHate = { amount: "{Math.max(1, cha)}", minLevel: at(7) };
        // Supernatural Resistance (15): resistance to bludgeoning, piercing and slashing from nonmagical weapons: taken as creatures' weapon attacks (all B/P/S here).
        for (const t of BPS) add(b.defence, "resist", { type: t, minLevel: at(15) });
        if (at(20) < 99) {
          b.dreadLordShadow = { buff: "dreadLord", minLevel: at(20) };
          // The gloom: a creature frightened of it (Dreadful Aspect) takes 4d10 psychic at the start of its turn in the aura.
          add(b, "auraTurn", { name: "Dread Lord", dmg: "4d10", dmgType: "psychic", effects: ["dreadfulAspect"], whileBuff: "dreadLord", minLevel: at(20) });
        }
      },
      notes: ["Control Undead has no effect here (no enemy undead to take). Supernatural Resistance taken as resistance to all B/P/S (creatures' weapons). Aura of Hate: its CHA on the party's fiend and undead pets and summons' melee attacks too, the strongest Oathbreaker's only."],
    },
    // ---------------- Import P 3f-2 (Adam, 6 Dec 2026, rulings C1-C9): World of Warcraft's subclasses ----------------
    "barbarian:elements": {
      step(k, s) {
        const b = k.n.barbarian;
        if (b < 3) return;
        const rd = b >= 16 ? 4 : b >= 9 ? 3 : 2, dc = "{8 + pb + con}", ov = b >= 14;
        // Raging Elements (3): with Rage's bonus action and later bonus actions while raging (needsBuff). The primed follow-up (the next
        // damage of another type) isn't counted: the same turn seldom deals that type. Elemental Overload (14): Lightning Bolt leaps to a
        // second creature; Lava Burst sets it and another burning (two of their turns of 1d4).
        const el = (name, comps) => s.addons.push({ name, bonusAction: true, needsBuff: "rage", exclusive: "ragingElements", components: comps });
        // The primed follow-up (Import P 3f-2 fixes): each option is primed by another (Icefury primes fire for Lava Burst, Lava Burst lightning
        // for Lightning Bolt, Lightning Bolt cold for Icefury), so a rotation gets its die each turn after the first: half the time (the last
        // turn's option landing and being the right one).
        const prime = (dmg, t) => ({ type: "auto", dmg: `{${dmg} / 2}`, dmgType: t });
        el("Icefury", [{ type: "attack", count: 1, toHit: "{pb + con}", dmg: `${rd}d8`, dmgType: "cold", spell: true,
          onHit: ov ? { id: "icefuryOverload", name: "Icefury (Overload)", turns: 1, effect: { dmgMinus: rd * 4.5 / 2 / 2 } } : undefined }, prime(3.5, "cold")]);
        el("Lava Burst", [{ type: "save", ability: "dex", dc, dmg: `${rd}d4`, dmgType: "fire", onSave: "half", spell: true }, prime(5.5, "fire")].concat(ov ? [{ type: "auto", dmg: "2d4", dmgType: "fire" }, { type: "auto", others: 1, dmg: "2d4", dmgType: "fire" }] : []));
        el("Lightning Bolt", [{ type: "save", ability: "dex", dc, dmg: `${rd}d6`, dmgType: "lightning", onSave: "half", spell: true }, prime(4.5, "lightning")].concat(ov ? [{ type: "save", ability: "dex", dc, others: 1, dmg: `${rd}d6`, dmgType: "lightning", onSave: "half", spell: true }] : []));
      },
      build(k, b, at) {
        // Primordial Bond (10): resistance to cold, fire and lightning while raging.
        if (at(10) < 99) b.defence.buffResist = Object.assign({}, b.defence.buffResist, { rage: [].concat((b.defence.buffResist || {}).rage || [], "cold", "fire", "lightning") });
      },
      notes: ["Raging Elements' follow-up as half its die on each option (a rotation); Icefury's Overload as its target's damage rolls lower until the Barbarian's next turn (half the roll, over its two attacks). Echo of the Elements' spells have no effect here."],
    },
    "barbarian:spiritualGuardian": {
      step(k, s) {
        const rage = rageBuff(s), b = k.n.barbarian;
        // Spiritual Protectors (3), each hit while raging: Strike (+ 1d4 cold, fire or lightning) or Distract (Disadvantage on its attacks against
        // others until its next turn): alternatives (the plan takes Strike; the simulator weighs Distract's turns). Hinder isn't counted.
        if (rage && b >= 3) {
          s.addons.push({ name: "Spiritual Protectors: Strike", needsBuff: "rage", exclusive: "spiritualProtectors", components: [{ type: "rider", on: "everyHit", dmg: "1d4", dmgType: ["cold", "fire", "lightning"], tag: "weapon" }] });
          s.addons.push({ name: "Spiritual Protectors: Distract", needsBuff: "rage", exclusive: "spiritualProtectors",
            components: [{ type: "rider", on: "everyHit", dmg: "0", tag: "weapon", onHit: { id: "spiritDistract", name: "Spiritual Protectors: Distract", turns: 1, effect: { othersDis: true } } }] });
        }
      },
      weapon(k, comps) {
        // Spirits' Fury (14): an 18-20 on a melee attack: one more attack, once a turn (15% an attack).
        if (k.n.barbarian >= 14 && !k.ranged && comps[0]) comps.push(Object.assign({}, comps[0], { count: "{Math.min(1, 0.15 * attacks)}", needsBuff: "rage" }));
      },
      build(k, b, at) {
        // Spirit Shield (6): a reaction while raging, an ally within 30 feet takes Rage-damage d6 less.
        add(b, "reactions", { id: "spiritShield", name: "Spirit Shield", kind: "interception", range: "party", dice: "{rageDmg}d6", needsBuff: "rage", minLevel: at(6) });
      },
      notes: ["Spiritual Protectors: Strike or Distract on its hits (the simulator weighs Distract by the value slider); Hinder isn't counted. Consult the Spirits has no effect here."],
    },
    "cleric:discipline": {
      step(k, s) {
        const c = k.n.cleric;
        if (c < 3) return;
        // Holy Bolt (3): Channel Divinity, a bonus action, 2d10 + WIS radiant spell attack (its heal: build.onTurn).
        const bolt = n => ({ type: "attack", count: n, toHit: "{dc - 8}", dmg: "2d10+{wis}", dmgType: "radiant", spell: true });
        s.addons.push({ name: "Holy Bolt", bonusAction: true, cost: { cd: 1 }, exclusive: "holyBolt", components: [bolt(1)] });
        // Ultimate Penitence (17), Ascending Volley: a slot as part of it, one more bolt a slot level.
        if (c >= 17) for (const L of [3, 5]) s.addons.push({ name: `Holy Bolt (Ascending Volley, L${L} slot)`, bonusAction: true, cost: { cd: 1, [`slot${L}`]: 1 }, exclusive: "holyBolt", components: [bolt(1 + L)] });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        add(b, "onTurn", { match: "Holy Bolt", hit: true, name: "Holy Bolt (healing)", heal: "1d10+{wis}", minLevel: at(3) });
        // Atonement (3): its level 1+ spell heals bless their targets until the end of its next turn; its slot spells then heal each the slot level.
        b.atonement = { minLevel: at(3) };
        cdFeature(b, "luminousBarrier", at(6));
      },
      notes: ["Atonement on the creatures its spells healed since its last turn, on its slot turns (taken as damaging). Luminous Barrier on two allies; its resistance taken as twice the temporary HP. Ascending Step has no effect here."],
    },
    "cleric:shadow": {
      step(k, s) {
        const c = k.n.cleric;
        if (c < 3) return;
        // Shadowform (3): Channel Divinity, a bonus action, a minute: + 1d6 to one damage roll of its psychic or necrotic slot spells.
        s.buffs.push({ id: "shadowform", name: "Shadowform", cost: { cd: 1 }, bonusAction: true });
        s.addons.push({ name: "Void Empowerment", needsBuff: "shadowform", spellMod: { flat: "1d6", types: ["psychic", "necrotic"], slotOnly: true } });
        // Devouring Plague (3): a creature failing its save takes 1d10 necrotic (taken against the spell's WIS save), it heals that; WIS a day.
        s.resources.devouringPlague = { name: "Devouring Plague", max: Math.max(1, k.m.wis), refresh: "long" };
        s.addons.push({ name: "Devouring Plague", cost: { devouringPlague: 1 }, needsSave: true, copySave: true, components: [{ type: "save", ability: "wis", dc: "{dc}", dmg: "1d10", dmgType: "necrotic" }] });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        add(b, "selfHeals", { name: "Devouring Plague", match: "Devouring Plague", amount: "1d10", share: 0.5, minLevel: at(3) });
        // Dispersion (6): a reaction on being hit, resistance (taken as that hit halved), once a short rest.
        add(b, "reactions", { id: "dispersion", name: "Dispersion", kind: "halveHit", disperse: true, uses: 1, shortRest: 1, minLevel: at(6) });
        // Vampiric Embrace (17): Shadowform's d6 heals an ally too.
        add(b, "onTurn", { match: "Void Empowerment", name: "Vampiric Embrace", heal: "1d6", minLevel: at(17) });
      },
      notes: ["Devouring Plague against the spell's own save. Dispersion halves the hit, then its next turn is lost and half its Hit Dice heal it (its resistance to later hits that round isn't counted). Shadow Stealth has no effect here."],
    },
    "monk:mysticBrews": {
      step(k, s) {
        const m = k.n.monk;
        if (m < 3) return;
        const ua = DPR_CLASSES.levelState(Object.assign({}, k.sheet, { weapon: "unarmed", offhand: null }), k.L);
        const strike = c => Object.assign(DPR_CLASSES.weaponParts(ua, { count: c })[0], { tag: "weapon" });
        // Drunken Technique (3): Patient Defense (1 Focus: Disengage and Dodge) + an Unarmed Strike; Intoxicated Frenzy (17): + a strike on two
        // creatures it passes, DEX save or Prone. The Dodge: build.onTurn on itself.
        const frenzy = m >= 17 ? [Object.assign(strike(2), { onHit: { id: "intoxicatedFrenzy", name: "Intoxicated Frenzy", save: "dex", dc: "{8 + pb + wis}", effect: { prone: true } } })] : [];
        s.addons.push({ name: "Patient Defense (Drunken Technique)", cost: { focus: 1 }, bonusAction: true, components: [strike(1)].concat(frenzy) });
        // Mystic Brew (6): one drink each rest (sheet mysticBrew; two at 17): Cinnamon Dragon a Magic action cone, 4 Martial Arts dice fire + Poisoned.
        const brews = [].concat(k.sheet.mysticBrew || "cinnamonDragon").slice(0, m >= 17 ? 2 : 1);
        if (m >= 6 && brews.includes("cinnamonDragon")) {
          const md = m >= 17 ? 12 : m >= 11 ? 10 : m >= 5 ? 8 : 6;
          s.resources.cinnamonDragon = { name: "Cinnamon Dragon", max: 1, refresh: "short" };
          s.options.push({ name: "Cinnamon Dragon", cost: { cinnamonDragon: 1 }, components: [{ type: "save", ability: "dex", dc: "{8 + pb + wis}", dmg: `4d${md}`, dmgType: "fire", onSave: "half", area: 2,
            onFail: { id: "cinnamonDragon", name: "Cinnamon Dragon (Poisoned)", turns: 1, effect: { poisoned: true } } }] });
        }
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        add(b, "onTurn", { match: "Patient Defense", spell: "cunningDiversion", self: true, name: "Patient Defense (Dodge)", minLevel: at(3) });
        // Redirect Attack (6): an enemy's melee miss turned on another creature next to it, a reaction and 1 Focus (taken as its strike).
        add(b, "reactions", { id: "redirectAttack", name: "Redirect Attack", kind: "attack", trigger: "missed", resource: "focus", minLevel: at(6) });
        const brews = [].concat(k.sheet.mysticBrew || "cinnamonDragon").slice(0, k.n.monk >= 17 ? 2 : 1);
        // Heavenly Spirit: two resistances (necrotic and psychic: the commonest of its four here).
        if (brews.includes("heavenlySpirit")) for (const t of ["necrotic", "psychic"]) add(b.defence, "resist", { type: t, minLevel: at(6) });
        // Refreshing Dip (6): a Martial Arts die more on each heal it receives (a pool of WIS + half its Monk level dice: enough for a day's heals).
        if (brews.includes("refreshingDip")) b.healedBonus = b.healedBonus || { amount: `{(${k.n.monk >= 17 ? 12 : k.n.monk >= 11 ? 10 : 8} + 1) / 2}`, minLevel: at(6) };
        // Drunkard's Luck (11): Heroic Inspiration whenever it lacks it on a save: a reroll on each failed save.
        if (brews.includes("drunkardsLuck")) add(b, "rescues", { id: "drunkardsLuck", name: "Drunkard's Luck", kind: "reroll", on: ["ownSave"], uses: 999, minLevel: at(11) });
        // Stumbling Monk (11): Patient Defense's Dodge free after another bonus action (Flurry of Blows).
        if (brews.includes("stumblingMonk")) add(b, "onTurn", { match: "Flurry of Blows", spell: "cunningDiversion", self: true, name: "Stumbling Monk (Dodge)", minLevel: at(11) });
      },
      notes: ["Patient Defense with Drunken Technique as a bonus-action choice (its Dodge on the Monk until its next turn). Mystic Brew a sheet option (mysticBrew: cinnamonDragon, heavenlySpirit, refreshingDip, drunkardsLuck, stumblingMonk; two at 17): Blue Lightning isn't counted; Refreshing Dip a die on each heal it receives; Drunkard's Luck a reroll on each failed save; Heavenly Spirit's two resistances taken as necrotic and psychic. Redirect Attack's hit taken as the Monk's own strike."],
    },
    "paladin:holy": {
      build(k, b, at) {
        if (at(3) === 99) return;
        cdFeature(b, "beaconOfLight", at(3));
        // Lightbringer's Aura (7): + 1d6 on its heals (most of them go to a Bloodied ally in its aura).
        if (at(7) < 99) b.healExtra = { dice: "1d6", bloodied: true, layOnHands: true, minLevel: at(7) };
        // Infusion of Light (15): its radiant spell damage refills Lay on Hands: taken as the pool doubled.
        for (const h of b.heals || []) if (h.id === "layOnHands" && at(15) < 99) h.pool = "{5 * paladin * (paladin >= 15 ? 2 : 1)}";
        // Holy Deliverance (20): a bonus action, 10 minutes, once a long rest and again on a 5th-level slot: allies starting Bloodied in the aura
        // heal CHA + PB; taken as three of the day's fights.
        if (at(20) < 99) b.auraRegen = { name: "Holy Deliverance", amount: "{cha + pb}", share: "{Math.min(1, 3 / Math.max(1, dayFights || 4))}", otherShare: 1, minLevel: at(20) };
      },
      notes: ["Lightbringer's Aura's die on its spell heals and Lay on Hands on a Bloodied target; Infusion of Light as Lay on Hands doubled; Holy Deliverance in three of the day's fights."],
    },
    "rogue:swashbucklerWoW": {
      build(k, b, at) {
        // Rakish Audacity (3): Sneak Attack alone next to it; + CHA to initiative.
        if (at(3) < 99) { b.sneakAlone = true; b.defence.init = typeof b.defence.init === "string" ? `{(${b.defence.init.replace(/^\{|\}$/g, "")}) + (level >= ${at(3)} ? Math.max(0, cha) : 0)}` : b.defence.init; }
      },
      weapon(k, comps) {
        // Master Duelist (17): another attack after its Sneak Attack, when alone next to the target.
        if (k.n.rogue >= 17 && comps[0] && (k.w.props.includes("finesse") || k.ranged)) comps.push(Object.assign({}, comps[0], { count: 1 }));
      },
      notes: ["Rakish Audacity as the XGE Swashbuckler's (no one else on the front line); Goad and Parrying Stance as Cunning Strikes; Awe (Charmed only against the Rogue) and Invigorate aren't counted. Master Duelist's extra attack taken on every Sneak Attack turn."],
    },
    "paladin:ebonBlade": {
      step(k, s) {
        const p = k.n.paladin;
        if (p < 3) return;
        const rune = k.sheet.ebonBladeSpells || "blood";
        // Runic Power (3): right after Rune Strike, a Channel Divinity: Blood heals the necrotic dealt (selfHeals), Frost 2d6 cold on it and an enemy near it.
        s.afterSpell = (s.afterSpell || []).concat(
          rune === "frost" || p >= 20 ? [{ spell: "runeStrike", name: "Runic Power: Frost", cost: { cd: 1 }, components: [{ type: "auto", dmg: "2d6", dmgType: "cold" }, { type: "auto", others: 1, dmg: "2d6", dmgType: "cold" }] }] : [],
          // Unholy: the target − 1d6 on its next save until the end of its next turn (an effect turn the simulator weighs).
          rune === "unholy" || p >= 20 ? [{ spell: "runeStrike", name: "Runic Power: Unholy", cost: { cd: 1 }, components: [{ type: "rider", on: "firstHit", dmg: "0", onHit: { id: "runicUnholy", name: "Runic Power: Unholy", turns: 1, effect: { saveMod: 3.5 } } }] }] : []);
        // Runic Mastery (15), Frost: in place of an attack, an 8d6 cold cone, DEX save, half on a success; once a day (two from 20: Aspect of the Horsemen).
        if (p >= 15 && (rune === "frost" || p >= 20)) {
          s.resources.runicMastery = { name: "Runic Mastery", max: p >= 20 ? 2 : 1, refresh: "long" };
          const w = s.weaponAttack;
          s.options.push({ name: "Runic Mastery: Frost", cost: { runicMastery: 1 }, components: [Object.assign({}, w, { count: "{attacks - 1}" }), { type: "save", ability: "dex", dc: "{dc}", dmg: "8d6", dmgType: "cold", onSave: "half", area: 2 }] });
        }
        // Runeforging, Unholy: its necrotic ignores resistance (weapon, Paladin spells and features).
        if (rune === "unholy") s.spellDamage = (s.spellDamage || []).concat({ types: ["necrotic"], ignoreResist: true });
      },
      weapon(k, comps) {
        const rune = k.sheet.ebonBladeSpells || "blood";
        if (k.n.paladin < 3) return;
        if (rune === "unholy") {
          for (const c of comps) if (c.dmgType === "necrotic") c.ignoreResist = ["necrotic"];
          // Unholy: a Heavy weapon's first hit each turn + CHA necrotic.
          if (k.w.props.includes("heavy")) comps.push({ type: "rider", on: "firstHit", dmg: "{Math.max(1, cha)}", dmgType: "necrotic", tag: "weapon", ignoreResist: ["necrotic"] });
        }
        // Frost: the Light property's extra attack + 1d4 cold on a hit.
        if (rune === "frost" && k.off) comps.push({ type: "rider", on: "firstHit", dmg: "1d4", dmgType: "cold", tag: "weapon" });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        const rune = k.sheet.ebonBladeSpells || "blood";
        // Blood: temporary HP of CHA + Paladin level after a long rest and on each kill: taken as each fight.
        if (rune === "blood") { b.fightTemp = b.fightTemp || { amount: "{Math.max(0, cha) + paladin}", minLevel: at(3) }; add(b, "selfHeals", { name: "Runic Power: Blood", match: "Rune Strike", hit: true, amount: "2d8", resource: "cd", minLevel: at(3) }); }
        // Aura of Deathly Endurance (7): it and allies in its aura resist cold, necrotic and psychic.
        if (at(7) < 99 && !b.defence.auraResist) b.defence.auraResist = { name: "Aura of Deathly Endurance", types: ["cold", "necrotic", "psychic"], self: true, otherShare: "{paladin >= 18 ? 1 : 0.5}", minLevel: at(7) };
        // Runic Mastery (15), Blood: a reaction, an ally's hit lowered by its Paladin level (it loses as much: not counted).
        if (at(15) < 99 && (rune === "blood" || at(20) < 99)) add(b, "reactions", { id: "runicMasteryBlood", name: "Runic Mastery: Blood", kind: "interception", range: "party", dice: "{paladin}", uses: 1, selfCost: true, minLevel: at(15) });
        // Runic Mastery (15), Unholy: one Summon Undead a day without concentration.
        if (at(15) < 99 && (rune === "unholy" || at(20) < 99)) add(b, "spells", { id: "summonUndead", noConc: true, via: "Runic Mastery", seat: 1, minLevel: at(15) });
      },
      notes: ["The rune a sheet option (ebonBladeSpells: blood, frost, unholy; its spells too). Blood's temporary HP each fight (the kills); Blood's Runic Power heal on Rune Strike turns, paid from Channel Divinity; Runic Mastery Blood costs it the HP it saves; Unholy's Summon Undead without concentration once a day (taken without its slot; its temporary HP and extra damage not counted); Unholy Runic Power's − 1d6 on a save isn't counted (it adds no damage: the plan never takes it)."],
    },
    "ranger:demonHunter": {
      step(k, s) {
        const r = k.n.ranger;
        if (r < 3) return;
        // Soul Fragments (3): WIS (+ 1 at 13, + 2 at 17) a day; one back on a kill (a reaction): taken as one each short rest.
        // Soul Shatter (15): a fragment at initiative when it has none: taken as two more a day (the fights it runs dry in).
        s.resources.soulFragment = { name: "Soul Fragments", max: Math.max(1, k.m.wis) + (r >= 17 ? 2 : r >= 13 ? 1 : 0) + (r >= 15 ? 2 : 0), refresh: 1 };
        // Soul Cleave: once a turn, an attack swapped for a 10-foot emanation, DEX save, 1d12 + WIS psychic (2d12 at 15); it heals WIS.
        const w = s.weaponAttack;
        if (w && !k.ranged) s.options.push({ name: "Soul Cleave", cost: { soulFragment: 1 }, components: [Object.assign({}, w, { count: "{attacks - 1}" }),
          { type: "save", ability: "dex", dc: "{dc}", dmg: `${r >= 15 ? 2 : 1}d12+{wis}`, dmgType: "psychic", area: 2 }] });
        // Warglaive Mastery (11): 1 fragment, a bonus action: Throw Glaive with no slot (1d8 slashing + 1d8 fire, a ricochet to a second creature).
        if (r >= 11) s.addons.push({ name: "Warglaive Mastery (Throw Glaive)", bonusAction: true, cost: { soulFragment: 1 },
          components: [{ type: "attack", count: 1, toHit: "{dc - 8}", dmg: "1d8", dmgType: "slashing", spell: true }, { type: "rider", on: "everyHit", dmg: "1d8", dmgType: "fire", spell: true },
            { type: "attack", count: 1, others: 1, toHit: "{dc - 8}", dmg: "1d8", dmgType: "slashing", spell: true }] });
        // Torment (7): once a turn on a hit against its Hunter's Mark target, + 1d8 fire (Chaos Strike); the mark's taunt below.
        const hm = s.buffs.find(b => b.id === "huntersMark");
        if (hm && r >= 7) hm.riders = (hm.riders || []).concat({ on: "firstHit", dmg: "1d8", dmgType: "fire", onHit: { id: "torment", name: "Torment", turns: 1, effect: { othersDis: true } } });
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        add(b, "selfHeals", { name: "Soul Cleave", match: "Soul Cleave", amount: "{Math.max(1, wis)}", minLevel: at(3) });
        // Disrupt (11): Counterspell from 2 soul fragments (taken as one use of the pool).
        if (at(11) < 99) b.counterFeature = b.counterFeature || { name: "Disrupt", resource: "soulFragment", cost: 2, save: "con", minLevel: at(11) };
      },
      notes: ["Soul fragments regained on kills taken as one each short rest; Disrupt two fragments; Soul Shatter's initiative fragment as two more a day. The spell column a sheet option (demonHunterSpells). Double Jump and Spectral Sight have no effect here; Soul Shatter's fragment at initiative isn't counted."],
    },
    "barbarian:giant": {
      // Elemental Cleaver (6): while raging, the infused weapon's hits + 1d6 (2d6 at 14) of the chosen type (acid, cold, fire,
      // lightning or thunder): the best against each target, as it can change the type with a bonus action.
      step(k, s) {
        const rage = rageBuff(s), b = k.n.barbarian;
        if (rage && b >= 6) rage.riders = rage.riders.concat({ on: "everyHit", dmg: b >= 14 ? "2d6" : "1d6", dmgType: ["acid", "cold", "fire", "lightning", "thunder"], tag: "weapon" });
      },
      notes: ["Giant's Havoc: Crushing Throw adds nothing in 2024 (Rage Damage already counts on any Strength attack, thrown ones too); Giant Stature's and Demiurgic Colossus's reach and size don't change the expected damage here. Elemental Cleaver's weapon type change isn't counted, only its extra die. Mighty Impel moves a creature: no combat effect here (R8). Giant Power's cantrip has no combat effect."],
    },
    "cleric:tempest": {
      // A 2014 domain on the 2024 Cleric (R1): its level 1 and 2 features arrive at Cleric 3.
      // Bonus Proficiencies (1): martial weapons and heavy armour.
      state(k) {
        if (k.n.cleric >= 3) { const x = k.extraTraining || {}; k.extraTraining = Object.assign({}, x, { weapons: "martial", armor: (x.armor || []).concat("heavy") }); }
      },
      step(k, s) {
        // Destructive Wrath (2): Channel Divinity to deal maximum lightning or thunder damage: one such spell damage roll at its maximum.
        if (k.n.cleric >= 3) s.addons.push({ name: "Destructive Wrath", cost: { cd: 1 }, spellMod: { max: true, maxTypes: ["lightning", "thunder"] } });
      },
      weapon(k, comps) {
        // Divine Strike (8): once on each of its turns, a weapon hit + 1d8 thunder (2d8 at 14); beside the 2024 class's Blessed Strikes (R1: both, as written).
        if (k.n.cleric >= 8) comps.push({ type: "rider", on: "firstHit", dmg: k.n.cleric >= 14 ? "2d8" : "1d8", dmgType: "thunder", tag: "weapon" });
      },
      build(k, b, at) {
        // Wrath of the Storm (1): reaction when a creature within 5 feet hits it: DEX save, 2d8 lightning or thunder, half on a success; WIS mod a day.
        add(b, "reactions", { id: "wrathOfTheStorm", name: "Wrath of the Storm", kind: "rebuke", dmg: "2d8", save: "dex", dc: "{8 + pb + wis}", dmgType: ["lightning", "thunder"], uses: "{Math.max(1, wis)}", minLevel: at(3) });
      },
      notes: ["A 2014 domain on the 2024 Cleric: its level 1 and 2 features arrive at 3. Divine Strike is kept beside Blessed Strikes (both, as written; Adam, 6 Dec 2026). Thunderbolt Strike's push and Stormborn's flight have no combat effect here (R8)."],
    },
  });
})();
