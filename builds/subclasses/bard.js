// Subclass templates: Bard (batch 2) (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Bard (batch 2) ----------------
    // Bardic Inspiration (engine piece 16): a "bardic" pool (CHA mod, back on a short rest from Bard 5)
    // for colleges that spend the dice themselves. Those that spend them on the party simulator's choices
    // (Glamour, Lore, Eloquence, Moon) keep giving dice before each fight (taken off that pool); those
    // whose dice go into the damage plan (Swords, Whispers) start with that support off.
    "bard:glamour": {
      step(k, s) { if (k.n.bard >= 3) bardicPool(k, s); if (k.n.bard >= 14) s.resources.unbreakableMajesty = { name: "Unbreakable Majesty", max: 1, refresh: "short" }; },
      build(k, b, at) {
        add(b, "spells", { id: "beguilingMagic", seat: 1, minLevel: at(3) });     // Beguiling Magic (3)
        bardicFeature(b, "mantleOfInspiration", at(3));                           // Mantle of Inspiration (3)
        add(b, "spells", { id: "mantleOfMajesty", seat: 3, minLevel: at(6) });    // Mantle of Majesty (6)
        add(b, "spells", { id: "unbreakableMajesty", minLevel: at(14) });          // Unbreakable Majesty (14)
        b.featureUses = Object.assign({}, b.featureUses, { unbreakableMajesty: { resource: "unbreakableMajesty" } });
      },
      changes: {
        "Beguiling Magic": ["partial", "Once a day, added to an enchantment or illusion spell cast with a slot that turn (the spell's `after`); restoring it with a Bardic die isn't counted."],
        "Mantle of Majesty": ["partial", "A bonus-action Command (Grovel) with no slot, taken as three casts once a day; the Command spell is always prepared."],
        "Unbreakable Majesty": ["partial", "Taken as Disadvantage on attacks against it for the fight, once a short rest."],
      },
    },
    "bard:lore": {
      // Magical Discoveries (6): two spells from any class's list (the build check allows them).
      state(k) { if (k.n.bard >= 6) k.anyList = true; },
      step(k, s) { if (k.n.bard >= 3) bardicPool(k, s); },
      build(k, b, at) {
        // Cutting Words (3): reaction, a Bardic die off a creature's attack roll that hits (or off its
        // damage: as interception for any ally, itself included).
        add(b, "rescues", { id: "cuttingWords", name: "Cutting Words", kind: "subtract", amount: "{bardDie}", on: ["attackOnSelf", "attackOnAlly"], reaction: true, resource: "bardic", minLevel: at(3) });
        add(b, "reactions", { id: "cuttingWordsDamage", name: "Cutting Words (damage)", kind: "interception", range: "party", self: true, dice: "1d{bardDie}", resource: "bardic", minLevel: at(3) });
        // Peerless Skill (14): a Bardic die on its own missed attack (a die not expended when it still fails isn't counted).
        add(b, "rescues", { id: "peerlessSkill", name: "Peerless Skill", kind: "die", amount: "{bardDie}", on: ["ownAttack"], resource: "bardic", minLevel: at(14) });
      },
      notes: ["Cutting Words on a creature's check to escape the party's hold, with a die to spare (package AX); not on other checks."],
    },
    "bard:valor": {
      state(k) {
        // Martial Training (3): Martial weapons, medium armour and shields. Extra Attack (6).
        if (k.n.bard >= 3) k.extraTraining = { weapons: "martial", armor: ["medium"], shield: true };
        if (k.n.bard >= 6) k.attacks = Math.max(k.attacks, 2);
      },
      step(k, s) {
        // Extra Attack (6): a cantrip in place of one attack; Battle Magic (14): after an action spell, a
        // bonus-action weapon attack (engine piece 9).
        s.spellWeapon = { cantrip: k.n.bard >= 6 ? {} : null, battleMagic: k.n.bard >= 14 ? {} : null };
      },
      build(k, b, at) {
        // Combat Inspiration (3): an ally with its die may add it to a weapon hit's damage, or to its AC
        // against an attack that hits (a reaction).
        if (at(3) < 99) b.bardic = { damage: true, ac: true, minLevel: at(3) };
      },
    },
    "bard:dance": {
      state(k) {
        if (k.n.bard < 3) return;
        // Dazzling Footwork (3), with no armour and no shield: Unarmored Defense 10 + DEX + CHA, and
        // Unarmed Strikes with DEX dealing the Bardic die + DEX (Bardic Damage).
        if (k.armorType === "none" && !k.shield) k.unarmoredAc = (k.unarmoredAc || 0) + Math.max(0, k.m.cha);
        if (k.w.cat === "unarmed" && k.armorType === "none" && !k.shield) {
          if (k.m.dex > k.m[k.ability]) { k.ability = "dex"; k.mod = k.m.dex; }
          k.dice = `1d${k.n.bard >= 15 ? 12 : k.n.bard >= 10 ? 10 : k.n.bard >= 5 ? 8 : 6}`;
          k.unarmedDice = true;
        }
      },
      step(k, s) {
        // Agile Strikes (3): spending a Bardic die (giving Inspiration with the bonus action) also makes an
        // Unarmed Strike: taken as the dice it gives allies before each fight, given in the fight instead.
        if (k.n.bard >= 3 && k.unarmedDice) {
          s.resources.agileStrikes = { name: "Agile Strikes (Bardic Inspiration given in the fight)", max: "{Math.max(1, cha)}", refresh: k.n.bard >= 5 ? "short" : "long" };
          s.addons.push({ name: "Bardic Inspiration + Unarmed Strike (Agile Strikes)", bonusAction: true, cost: { agileStrikes: 1 }, components: [Object.assign({}, s.weaponAttack, { count: 1 })] });
        }
      },
      build(k, b, at) {
        // Leading Evasion (14): Evasion for itself (allies next to it aren't counted).
        if (at(14) < 99) b.defence.evasion = { minLevel: Math.min((b.defence.evasion || {}).minLevel || 99, at(14)) };
      },
      notes: ["Inspiring Movement and Tandem Footwork aren't modelled."],
    },
    "bard:creation": {
      step(k, s) {
        // Animating Performance (6): its bonus action commands the Dancing Item's slam (its spell attack,
        // 1d10 + PB force); uncommanded, the item dodges.
        if (k.n.bard >= 6) s.addons.push({ name: "Dancing Item", bonusAction: true, components: [{ type: "attack", count: 1, toHit: "{pb + cha}", dmg: "1d10+{pb}", tag: "dancingItem", dmgType: "force" }] });
      },
      build(k, b, at) {
        // Mote of Potential (3): an ally's die used on an attack also deals its roll as thunder to the target (CON save).
        if (at(3) < 99) b.bardic = { mote: true, minLevel: at(3) };
        if (at(6) === 99) return;
        // The Dancing Item (AC 16, HP 10 + 5 × Bard level): made with an action, free once a day or with a 3rd+ slot.
        b.support.push({ id: "itemPrecast", name: "Dancing Item animated before combat", default: false });
        add(b, "bodies", { id: "dancingItem", name: "Dancing Item", tag: "dancingItem", precast: "itemPrecast", position: "front", minLevel: at(6),
          ac: 16, hp: "{10 + 5 * bard}", immune: ["poison", "psychic"], saves: { str: 4, dex: 2, con: 3, int: -3, wis: 0, cha: -2 },
          dodgeUnless: "Dancing Item", summon: { slot: 3, freePerDay: 1 } });
      },
      notes: ["Performance of Creation and Creative Crescendo (items) aren't modelled."],
      changes: { "Mote of Potential": ["built", "Its thunder on the target of an attack it helps and one creature next to it, and the temporary HP (the die + CHA) on a save it helps (package AU); the check use has no fight effect."] },
    },
    "bard:eloquence": {
      step(k, s) { if (k.n.bard >= 3) bardicPool(k, s); },
      build(k, b, at) {
        bardicFeature(b, "unsettlingWords", at(3));   // Unsettling Words (3)
        // Unfailing Inspiration (6): a die that didn't help isn't lost (taken as each die lasting 1.5 uses);
        // Infectious Inspiration (14): a die that helped passes a free one on, CHA mod a day.
        if (at(3) < 99) b.bardic = { keep: `{bard >= 6 ? 1.5 : 1}`, extraUses: `{bard >= 14 ? Math.max(1, cha) : 0}`, minLevel: at(3) };
      },
      notes: ["Silver Tongue isn't modelled."],
      changes: {
        "Unfailing Inspiration": ["partial", "Taken as each die an ally holds lasting 1.5 uses."],
        "Infectious Inspiration": ["partial", "Taken as CHA mod more dice a day for allies before fights."],
      },
    },
    "bard:swords": {
      state(k) {
        // Bonus Proficiencies (3): medium armour and the scimitar; Fighting Style (3): Dueling or Two-Weapon
        // Fighting (the sheet's fightingStyle); Extra Attack (6).
        if (k.n.bard >= 3) { k.extraTraining = { weapons: ["Scimitar"], armor: ["medium"] }; k.extraStyle = ["dueling", "twoWeaponFighting"]; }
        if (k.n.bard >= 6) k.attacks = Math.max(k.attacks, 2);
      },
      step(k, s) {
        const n = k.n.bard;
        if (n < 3) return;
        bardicPool(k, s);
        // Blade Flourish (3): on a hit, a Bardic die: its roll as damage (Defensive and Mobile), or as damage
        // to the target and another creature next to it (Slashing). One a turn. Master's Flourish (14): a d6
        // in place of spending a die.
        const fl = (name, die, cost) => ({ name, exclusive: "flourish", cost, components: [{ type: "rider", on: "firstHit", dmg: die, tag: "weapon" }]
          .concat(/Slashing/.test(name) ? [{ type: "auto", others: 1, afterHit: true, dmg: die }] : []) });
        s.addons.push(fl("Defensive Flourish", "1d{bardDie}", { bardic: 1 }), fl("Slashing Flourish", "1d{bardDie}", { bardic: 1 }));
        if (n >= 14) s.addons.push(fl("Defensive Flourish (Master's Flourish)", "1d6", {}), fl("Slashing Flourish (Master's Flourish)", "1d6", {}));
      },
      build(k, b, at) {
        const bi = b.support.find(x => x.id === "bardic"); if (bi && k.n.bard >= 3) bi.default = false;
        // Defensive Flourish's AC (package AU, AU26): the die's roll on its AC until its next turn, on a turn that flourishes defensively and hits.
        add(b, "onTurn", { match: "Defensive Flourish", spell: "defensiveFlourish", hit: true, self: true, minLevel: at(3) });
      },
      notes: ["Bardic Inspiration before fights starts off: its dice go to Blade Flourish (ticking it gives allies dice the plan also spends). Mobile Flourish's push isn't counted (it's the same damage)."],
      changes: { "Blade Flourish": ["built", "Its damage (Defensive, Mobile), Slashing's second creature, and Defensive Flourish's AC until its next turn (package AU)."] },
    },
    "bard:whispers": {
      step(k, s) {
        const n = k.n.bard;
        if (n < 3) return;
        bardicPool(k, s);
        // Psychic Blades (3): on a weapon hit, a Bardic die: 2d6 psychic (3d6 at 5, 5d6 at 10, 8d6 at 15), once a turn.
        s.addons.push({ name: "Psychic Blades", cost: { bardic: 1 }, components: [{ type: "rider", on: "firstHit", dmg: `${n >= 15 ? 8 : n >= 10 ? 5 : n >= 5 ? 3 : 2}d6`, dmgType: "psychic", tag: "weapon" }] });
      },
      build(k, b, at) {
        const bi = b.support.find(x => x.id === "bardic");
        if (bi && at(3) < 99) bi.default = false;
        // Words of Terror (3) isn't used in a fight: it needs a minute's conversation with a humanoid alone (vault, Adam 26 Nov 2026).
        add(b, "spells", { id: "shadowLore", seat: 1, minLevel: at(14) });         // Shadow Lore (14)
      },
      notes: ["Bardic Inspiration before fights starts off: its dice go to Psychic Blades (ticking it gives allies dice the plan also spends). Mantle of Whispers isn't modelled. Words of Terror isn't a fight feature (a minute's conversation alone)."],
    },
    // College of Spirits (RHW, the newest printing; import C1, Adam, 30 Nov 2026: "New books: add them").
    "bard:spirits": {
      step(k, s) {
        const n = k.n.bard;
        if (n < 3) return;
        bardicPool(k, s);
        // Spirits from Beyond (3), Controlled Channeling: a Bardic die channels a chosen spirit (bonus action, taken as before the fight: it
        // stays channeled until a rest), unleashed with a Magic action. The spirit's number must be at most the die's size; the planner
        // picks among the damaging ones: Sharpshooter (2), Trickster (7), Arsonist (9), Brute (11). Their DC is the Bard's spell DC.
        const die = n >= 15 ? 12 : n >= 10 ? 10 : n >= 5 ? 8 : 6, dice = m => `${m}d{bardDie}`;
        const unleash = (name, num, comps) => { if (die >= num) s.options.push({ name: `Unleash spirit: ${name}`, cost: { bardic: 1 }, components: comps }); };
        unleash("Sharpshooter", 2, [{ type: "auto", count: 1, dmg: "1d{bardDie}+{cha}", dmgType: "force" }]);
        unleash("Trickster", 7, [{ type: "save", ability: "wis", onSave: "half", dc: "{dc}", dmg: dice(2), dmgType: "psychic" }]);
        unleash("Arsonist", 9, [{ type: "save", ability: "dex", onSave: "half", dc: "{dc}", dmg: dice(4), dmgType: "fire" }]);
        unleash("Brute", 11, [{ type: "save", area: "all", ability: "str", onSave: "half", dc: "{dc}", dmg: dice(3), dmgType: "thunder",
          onFail: { id: "spiritBrute", name: "Spirits from Beyond: Brute", save: "str", dc: "{dc}", effect: { prone: true } } }]);
        // Power from Beyond (6): + 1d6 to one damage roll of a Bard spell cast with a slot, once a turn.
        if (n >= 6) s.spellDamage = (s.spellDamage || []).concat({ types: ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"], flat: "1d6", slotOnly: true });
      },
      build(k, b, at) {
        // The dice go to the spirits: Bardic Inspiration before fights starts off (ticking it gives allies dice the plan also spends).
        const bi = b.support.find(x => x.id === "bardic");
        if (bi && at(3) < 99) bi.default = false;
        // Spiritual Manifestation (6): Spirit Guardians always prepared (the data's subclass spells), once a day with no slot.
        const sg = b.spells.find(r => r.id === "spiritGuardians");
        if (sg && at(6) < 99) Object.assign(sg, { armaFrom: at(6) });
        // Its Cover (package AU, AU27): cast this way once a Short Rest, it and the allies in the Emanation (its band) have Cover (+ 2 AC) while
        // the spell is up: on a turn its plan casts Spirit Guardians, in one fight of each stretch between rests.
        if (at(6) < 99) add(b, "onTurn", { match: "Spirit Guardians", spell: "spiritualManifestation", share: "{1 / Math.max(1, restFights)}", minLevel: at(6) });
      },
      notes: ["Bardic Inspiration before fights starts off: its dice go to the unleashed spirits (Sharpshooter, Trickster, Arsonist, Brute; the planner picks). Guiding Whispers, the Trickster's Charmed, the other spirits (healing, teleport, Advantage, temporary HP, invisibility, fear), Spiritual Manifestation's Cover, Power from Beyond on healing and Mystical Connection aren't counted."],
      changes: {
        "Spirits from Beyond": ["partial", "Controlled Channeling: the damaging spirits unleashed with a Magic action and a Bardic die, the die's size limiting which (the channel taken as before the fight)."],
        "Empowered Channeling": ["built", "Power from Beyond's 1d6 on a slotted spell's damage; Spirit Guardians free once a day; its Cover (+ 2 AC) for it and its band in one fight a stretch between rests (package AU)."],
      },
    },
    "bard:moon": {
      // Primal Lore (3): a Druid cantrip (the build check allows Druid cantrips).
      state(k) { if (k.n.bard >= 3) k.extraCantrips = ["druid"]; },
      step(k, s) { if (k.n.bard >= 3) bardicPool(k, s); },
      build(k, b, at) {
        // Moon's Inspiration (3), Inspired Eclipse: giving a die as a bonus action turns it Invisible until its
        // next turn; Eventide's Splendor (14): the inspired ally too.
        bardicFeature(b, "inspiredEclipse", at(3));
        b.spells[b.spells.length - 1].maxLevel = at(14) - 1;
        bardicFeature(b, "inspiredEclipseSplendor", at(14));
        // Package AU (AU28, AU29): Lunar Vitality on its healing spells; Blessing of Moonlight (fails: creatures failing the beam's save a round,
        // taken as 0.6: the beam's one creature at a typical save).
        b.lunarVitality = { minLevel: at(3) };
        b.moonlight = { fails: 0.6, minLevel: at(6) };
      },
      notes: ["Inspired Eclipse's teleport and Vibrance of the Full Moon aren't modelled; the die given with Inspired Eclipse isn't counted for the ally. Lunar Vitality and Blessing of Moonlight from package AU."],
      changes: {
        "Moon's Inspiration": ["built", "Inspired Eclipse's Invisibility as a bonus-action choice paid with a Bardic die; Lunar Vitality, a die on its healing spells when it has one to spare (package AU). The teleport is positions."],
        "Blessing of Moonlight": ["built", "Moonbeam always prepared; 2d4 to the most hurt ally for each creature failing its save, on one Moonbeam a day (package AU)."],
      },
    },
  });
})();
