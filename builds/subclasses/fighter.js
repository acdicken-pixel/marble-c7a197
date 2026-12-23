// Subclass templates: Fighter (batch 4) (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Fighter (batch 4) ----------------
    "fighter:battleMaster": {
      step(k, s) {
        const f = k.n.fighter;
        if (f < 3) return;
        // Combat Superiority (3): d8s (d10 at 10, d12 at 18), 4 (5 at 7, 6 at 15), back on a short rest.
        s.vars.sd = f >= 18 ? 12 : f >= 10 ? 10 : 8;
        s.resources.superiority = { name: "Superiority dice", max: f >= 15 ? 6 : f >= 7 ? 5 : 4, refresh: "short" };
        const dc = "{8 + pb + mod}", list = knownManeuvers(k);
        // One manoeuvre on a hit each turn; Relentless (15): once a turn a d8 in place of a die.
        // payOnHit (package S): a manoeuvre is used when it hits, so its die is spent only on a turn that hits.
        const add1 = (name, die, cost, comps) => s.addons.push({ name, cost, exclusive: "maneuver", payOnHit: true, components: comps(die) });
        const on = {
          tripAttack: d => [{ type: "rider", on: "firstHit", dmg: d, onHit: { id: "tripAttack", name: "Trip Attack", save: "str", dc, maxSize: 3, effect: { prone: true } } }],
          menacingAttack: d => [{ type: "rider", on: "firstHit", dmg: d, onHit: { id: "menacingAttack", name: "Menacing Attack", conditions: ["frightened"], save: "wis", dc, turns: 1, effect: { attackDis: true } } }],   // AP3
          goadingAttack: d => [{ type: "rider", on: "firstHit", dmg: d, onHit: { id: "goadingAttack", name: "Goading Attack", save: "wis", dc, turns: 1, effect: { othersDis: true } } }],   // AP3
          distractingStrike: d => [{ type: "rider", on: "firstHit", dmg: d, onHit: { id: "distractingStrike", name: "Distracting Strike", turns: 1, effect: { advAll: 0.5 } } }],
          sweepingAttack: d => [{ type: "rider", on: "firstHit", dmg: "0" }, { type: "auto", others: 1, afterHit: true, dmg: d }],
          // Pushing Attack (import package B2, Adam: its die only, the push needs positions).
          pushingAttack: d => [{ type: "rider", on: "firstHit", dmg: d }],
          // Mortal Strike (World of Warcraft, Import P 3f-3): + the die on a hit (no healing for the target has no effect here).
          mortalStrike: d => [{ type: "rider", on: "firstHit", dmg: d }],
        };
        // Feinting Attack (package AU, AU3): a Bonus Action and a die, Advantage on one attack this turn and + the die if it hits (taken on the turn's first hit).
        if (list.includes("feintingAttack")) s.addons.push({ name: "Feinting Attack", bonusAction: true, advOne: true, cost: { superiority: 1 }, components: [{ type: "rider", on: "firstHit", dmg: "1d{sd}" }] });
        // Heroic Leap (World of Warcraft): a bonus action and a die, STR save, the die on creatures within 5 feet where it lands, half on a success.
        if (list.includes("heroicLeap")) s.addons.push({ name: "Heroic Leap", bonusAction: true, cost: { superiority: 1 }, components: [{ type: "save", ability: "str", dc, dmg: "1d{sd}", dmgType: "bludgeoning", onSave: "half", area: 2 }] });
        for (const [id, comps] of Object.entries(on)) if (list.includes(id)) {
          const label = id.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase());
          add1(label, "1d{sd}", { superiority: 1 }, comps);
          if (f >= 15) add1(`${label} (Relentless)`, "1d8", {}, comps);
        }
      },
      build(k, b, at) {
        const list = knownManeuvers(Object.assign({}, k, { n: Object.assign({}, k.n, { fighter: 20 }) }));
        const has = id => list.includes(id);
        if (has("precisionAttack")) add(b, "rescues", { id: "precisionAttack", name: "Precision Attack", kind: "die", amount: "{sd}", on: ["ownAttack"], resource: "superiority", opportunity: "1d{sd}", minLevel: at(3) });
        if (has("riposte")) add(b, "reactions", { id: "riposte", name: "Riposte", kind: "attack", trigger: "missed", resource: "superiority", die: 8, opportunity: "1d{sd}", minLevel: at(3) });
        if (has("parry")) add(b, "reactions", { id: "parry", name: "Parry", kind: "reduce", dice: "1d{sd}+{mod}", resource: "superiority", minLevel: at(3) });
        if (has("rally")) featureFrom(b, "rally", "superiority", at(3));
        // Import package B2 (Adam, 30 Nov 2026): simulator choices, each a superiority die. Bait and Switch (no action: + the die to the AC of
        // the ally most attacked, or its own), Evasive Footwork (bonus action: + the die to its own AC), Commander's Strike (one of its
        // attacks given to the ally whose one attack is worth most, + the die; that ally's reaction). Ambush: + the die to initiative each
        // fight while dice are left beyond the plan's own use (sim/fight/setup.js).
        for (const id of ["baitAndSwitch", "evasiveFootwork", "commandersStrike"]) if (has(id)) featureFrom(b, id, "superiority", at(3));
        if (has("ambush")) b.ambush = { minLevel: at(3) };
        // World of Warcraft (Import P 3f-3): the shouts as simulator choices (a bonus action and a die); Warding Maneuver a reaction for
        // itself or an ally next to it, the die on AC then resistance if it still hits (taken as the hit halved).
        for (const id of ["battleShout", "demoralizingShout"]) if (has(id)) featureFrom(b, id, "superiority", at(3));
        if (has("wardingManeuver")) add(b, "reactions", { id: "wardingManeuver", name: "Warding Maneuver", kind: "interception", self: true, range: "party", halve: true, acDie: "{fighter >= 18 ? 6.5 : fighter >= 10 ? 5.5 : 4.5}", resource: "superiority", minLevel: at(3) });
      },
      notes: ["Manoeuvres come from the sheet's maneuvers (first three at 3, five at 7, seven at 10, nine at 15). Pushing Attack counts its die (the push needs positions). Lunging, Commanding Presence and Tactical Assessment aren't modelled (movement and checks)."],
      changes: { "Combat Superiority": ["built", "Every maneuver with a fight effect, from the sheet's maneuvers: Feinting Attack (package AU) and Commander's Strike (import package B2) included. Distracting's Advantage taken as half of the attacks that follow; Lunging, Commanding Presence and Tactical Assessment are movement and checks."] },
    },
    "fighter:champion": {
      // Improved Critical (3): crits on 19–20 (Superior Critical, 15: 18–20).
      weapon(k, comps) { if (k.n.fighter >= 3) for (const c of comps) if (c.type === "attack" && c.tag === "weapon") c.critOn = k.n.fighter >= 15 ? 18 : 19; },
      build(k, b, at) {
        // Heroic Warrior (10): Heroic Inspiration at the start of each turn it has none: a reroll a round.
        add(b, "rescues", { id: "heroicWarrior", name: "Heroic Warrior", kind: "reroll", on: ["ownAttack", "ownSave"], uses: 999, minLevel: at(10) });
        // Survivor (18): 5 + CON HP back at the start of each turn while bloodied.
        add(b, "regen", { name: "Survivor", amount: "{5 + con}", bloodied: true, minLevel: at(18) });
        // Its Defy Death (package AW): Advantage on death saves, and an 18 or 19 counts as a 20.
        add(b, "deathSaves", { name: "Survivor", adv: true, critOn: 18, minLevel: at(18) });
      },
      notes: ["Remarkable Athlete's Advantage counts on Athletics checks to escape (package AX). Additional Fighting Style: a list in the sheet's fightingStyle."],
    },
    "fighter:eldritchKnight": {
      state(k) { if (k.n.fighter >= 3) k.third = Object.assign({}, k.third, { fighter: "int" }); },
      // Eldritch Strike (10): a weapon hit: Disadvantage on its next save against its spell (until its next turn).
      weapon(k, comps) { if (k.n.fighter >= 10) comps.push(zero({ id: "eldritchStrike", name: "Eldritch Strike", turns: 1, effect: { saveDis: true } })); },
      // War Magic (7); Improved War Magic (18): a level 1 or 2 spell in place of two attacks.
      step(k, s) { if (k.n.fighter >= 7) s.spellWeapon = { cantrip: {}, battleMagic: null, improved: k.n.fighter >= 18 ? {} : null }; },
      notes: ["War Bond and Arcane Charge aren't modelled."],
      changes: { "Improved War Magic": ["built", "XPHB: a level 1 or 2 action spell in place of two attacks (built in the sweep)."] },
    },
    "fighter:psiWarrior": {
      step(k, s) {
        const f = k.n.fighter;
        if (f < 3) return;
        // Psionic Power (3): 2 × PB energy dice, d6 (d8 at 5, d10 at 11, d12 at 17), one back on a short rest.
        s.vars.psiDie = f >= 17 ? 12 : f >= 11 ? 10 : f >= 5 ? 8 : 6;
        s.resources.psi = { name: "Psionic Energy dice", max: "{2 * pb}", refresh: 1 };
        const strike = { type: "rider", on: "firstHit", dmg: "1d{psiDie}+{int}", dmgType: "force" };
        s.addons.push({ name: "Psionic Strike", cost: { psi: 1 }, exclusive: "psi", components: [strike] });
        // Telekinetic Thrust (7): after Psionic Strike, STR save or Prone.
        if (f >= 7) s.addons.push({ name: "Psionic Strike + Telekinetic Thrust", cost: { psi: 1 }, exclusive: "psi",
          components: [Object.assign({}, strike, { onHit: { id: "telekineticThrust", name: "Telekinetic Thrust", save: "str", dc: "{8 + pb + int}", effect: { prone: true } } })] });
      },
      build(k, b, at) {
        add(b, "reactions", { id: "protectiveField", name: "Protective Field", kind: "interception", range: "party", self: true, dice: "1d{psiDie}+{int}", resource: "psi", minLevel: at(3) });
        add(b.defence, "resist", { type: "psychic", minLevel: at(10) });   // Guarded Mind (10)
        add(b, "spells", { id: "bulwarkOfForce", seat: 1, minLevel: at(15) });
        add(b, "spells", { id: "telekinesis", armaFrom: at(18), minLevel: at(18) });   // Telekinetic Master (18)
      },
      notes: ["Telekinetic Movement, Psi-Powered Leap and Telekinetic Master's bonus-action attack aren't modelled."],
    },
    "fighter:banneret": {
      step(k, s) { if (k.n.fighter >= 3) s.resources.groupRecovery = { name: "Group Recovery", max: 1, refresh: "short" }; },
      build(k, b, at) {
        featureFrom(b, "groupRecovery", "groupRecovery", at(3));
        b.spells[b.spells.length - 1].maxLevel = at(7) - 1;
        featureFrom(b, "groupRecoveryTactics", "groupRecovery", at(7));
        // Rallying Surge (10): Action Surge lets CHA mod allies make a reaction attack (engine piece 5).
        add(b, "onTurn", { match: "Action Surge", name: "Rallying Surge", allyAttacks: "{Math.max(1, cha)}", minLevel: at(10) });
        // Shared Resilience (15): reaction, an Indomitable use rerolls an ally's failed save (its bonus not counted).
        add(b, "rescues", { id: "indomitable", name: "Shared Resilience", uses: "{fighter >= 17 ? 3 : fighter >= 13 ? 2 : 1}", kind: "reroll", on: ["allySave"], reaction: true, minLevel: at(15) });
        // Inspiring Commander (18): immune to Charmed and Frightened.
        if (at(18) < 99) b.defence.lateConditions = (b.defence.lateConditions || []).concat({ conditions: ["charmed", "frightened"], minLevel: at(18) });
      },
      notes: ["Knightly Envoy, Rallying Surge's move and the wider areas at 18 aren't modelled."],
      changes: { "Team Tactics": ["built", "The allies of Group Recovery have Advantage on attacks and saves until its next turn."] },
    },
    "fighter:arcaneArcher": {
      step(k, s) {
        const f = k.n.fighter;
        if (f < 3) return;
        // Arcane Shot (3): once a turn on a ranged weapon hit, INT mod a short rest; die d6 (d8 at 10, d10 at 15, d12 at 18).
        s.vars.shotDie = f >= 18 ? 12 : f >= 15 ? 10 : f >= 10 ? 8 : 6;
        // Ever-Ready Shot (AU, 10): one use back at each Initiative: one more for each fight between short rests
        // (restFights, the day's longest stretch).
        s.resources.arcaneShot = { name: "Arcane Shot", max: f >= 10 ? "{Math.max(1, int) + restFights}" : "{Math.max(1, int)}", refresh: "short" };
        const dc = "{8 + pb + int}", n = f >= 18 ? 6 : f >= 15 ? 5 : f >= 10 ? 4 : f >= 7 ? 3 : 2;
        const SHOTS = {
          banishing: ["Banishing Arrow", "1d{shotDie}", "psychic", { save: "cha", turns: 1, effect: { loseTurn: true, banished: true } }],   // package AQ (AQ4)
          beguiling: ["Beguiling Arrow", "2d{shotDie}", "psychic", { save: "wis", turns: 1, conditions: ["charmed"], effect: { othersDis: true } }],
          bursting: ["Bursting Arrow", "2d{shotDie}", "force", null],
          // Package AP (AP10, 19 Dec 2026; XGE, the AU printing's arrows aren't in the library): Enfeebling halves its weapon damage to the start
          // of the archer's next turn; Grasping is no condition (−10 ft and damage when it moves: not counted); Shadow blinds beyond 5 ft only
          // (Disadvantage on its ranged attacks, Advantage for the party's: half each, for the ranged share).
          enfeebling: ["Enfeebling Arrow", "2d{shotDie}", "necrotic", { save: "con", turns: 1, effect: { halfDmg: true } }],
          grasping: ["Grasping Arrow", "1d{shotDie}", "slashing", null],
          shadow: ["Shadow Arrow", "1d{shotDie}", "psychic", { save: "wis", turns: 1, conditions: ["blinded"], effect: { attackDis: 0.5, advAll: 0.5 } }],
        };
        for (const id of (k.sheet.arcaneShots || ["bursting", "banishing", "grasping", "enfeebling", "shadow", "beguiling"]).slice(0, n)) {
          const [name, dmg, type, spec] = SHOTS[id] || [];
          if (!name) continue;
          const comps = [Object.assign({ type: "rider", on: "firstHit", dmg, dmgType: type }, spec ? { onHit: Object.assign({ id, name, dc }, spec) } : {})];
          if (id === "bursting") comps.push({ type: "auto", others: 2, afterHit: true, dmg, dmgType: type });
          s.addons.push({ name, cost: { arcaneShot: 1 }, exclusive: "arcaneShot", components: comps });
        }
        // Piercing Shot and Seeking Shot (AU; package AU, AU4): no attack roll for one of the Attack action's arrows; a DEX save at the
        // Arcane Shot DC for the arrow's damage + two Arcane Shot dice (piercing; force for Seeking, taken as the arrow's type), half on a
        // success. Piercing's 30-ft line catches one creature more. Turn options (the arrow is no longer an attack roll), from the sheet's
        // arcaneShots like the others.
        const wa = s.weaponAttack, picked = (k.sheet.arcaneShots || ["bursting", "banishing", "grasping", "enfeebling", "shadow", "beguiling"]).slice(0, n);
        if (wa && k.ranged) for (const [id, name, extra] of [["piercing", "Piercing Shot", { area: 1 }], ["seeking", "Seeking Shot", {}]]) {
          if (!picked.includes(id)) continue;
          const rest = typeof wa.count === "number" ? wa.count - 1 : String(wa.count === undefined ? 1 : wa.count).replace(/^\{?(.*?)\}?$/, "{($1) - 1}");
          s.options.push({ name: `${k.w.name} + ${name}`, cost: { arcaneShot: 1 }, components: [Object.assign({}, wa, { count: rest }),
            Object.assign({ type: "save", ability: "dex", dc, onSave: "half", dmg: `${wa.dmg}+2d{shotDie}`, dmgType: wa.dmgType, tag: "weapon" }, extra)] });
        }
      },
      build(k, b, at) {
        // Curving Shot (7): a bonus action after a miss: taken as a reroll of one missed attack a round.
        add(b, "rescues", { id: "curvingShot", name: "Curving Shot", kind: "reroll", on: ["ownAttack"], uses: 999, minLevel: at(7) });
        // Masterful Shots (18): reaction, a ranged attack on a creature that misses it.
        add(b, "reactions", { id: "masterfulShots", name: "Masterful Shots", kind: "attack", trigger: "missed", minLevel: at(18) });
      },
      notes: ["Arcane Shot options from the sheet's arcaneShots (bursting, banishing, grasping, enfeebling, shadow, beguiling by default; piercing and seeking too, package AU)."],
      changes: {
        "Arcane Shot": ["built", "Every option from the sheet's arcaneShots: Piercing and Seeking Shot (AU) as one arrow's DEX save in place of its attack roll (package AU)."],
        "Ever-Ready Shot": ["built", "AU, from 10: one more use a short rest for each fight between rests on the day (built in the sweep)."],
      },
    },
    "fighter:cavalier": {
      // Unwavering Mark (3): a creature it hits has Disadvantage on attacks against others until its next turn.
      weapon(k, comps) { if (k.n.fighter >= 3) comps.push(zero({ id: "unwaveringMark", name: "Unwavering Mark", turns: 1, effect: { othersDis: true } })); },   // AP3
      // Package AU (AU5): the special attack, a Bonus Action on its next turn when the marked creature damaged someone else: one melee weapon
      // attack with Advantage and + half its Fighter level, STR mod times a Long Rest. Taken as half its turns (MARK_OTHERS: the share of a
      // marked creature's turns that damage another member, Disadvantage and all), its uses paid at the same share.
      step(k, s) {
        const wa = s.weaponAttack, MARK_OTHERS = 0.5;
        if (k.n.fighter < 3 || !wa || k.ranged) return;
        s.resources.unwaveringStrike = { name: "Unwavering Mark (special attack)", max: "{Math.max(1, str)}", refresh: "long" };
        s.addons.push({ name: "Unwavering Mark: special attack", bonusAction: true, cost: { unwaveringStrike: MARK_OTHERS },
          components: [Object.assign({}, wa, { count: MARK_OTHERS, roll: "adv", dmg: `${wa.dmg}+{Math.floor(fighter / 2)}` })] });
      },
      build(k, b, at) {
        // Warding Maneuver (7): reaction, +1d8 AC for it or an ally against a hit, CON mod a day.
        add(b, "rescues", { id: "wardingManeuver", name: "Warding Maneuver", kind: "subtract", amount: 8, on: ["attackOnSelf", "attackOnAlly"], reaction: true, uses: "{Math.max(1, con)}", minLevel: at(7) });
        // Vigilant Defender (18): its special reaction is for opportunity attacks. Only Sentinel sets those off in a fight
        // with no movement, so it's a second Sentinel attack a round, on a sheet with Sentinel (Adam, 30 Oct).
        if (k.feats.some(f => f.id === "sentinel")) add(b, "reactions", { id: "vigilantDefender", name: "Vigilant Defender", kind: "attack", trigger: "allyHitNearby", free: true, minLevel: at(18) });
      },
      notes: ["Unwavering Mark's special attack taken on half its turns (a marked creature damaging someone else). The resistance if Warding Maneuver's hit lands anyway and the mounted features aren't modelled."],
      changes: {
        "Unwavering Mark": ["built", "The mark's Disadvantage (engine piece 3) and the special bonus-action attack (package AU), the latter on half its turns: the share where the marked creature damaged someone else."],
        "Vigilant Defender": ["partial", "A free extra attack a round, only on a sheet with Sentinel: nothing else sets off opportunity attacks in a fight with no movement (Adam, 30 Oct)."],
      },
    },
    "fighter:samurai": {
      state(k) { if (k.n.fighter >= 7) k.extraSaves = (k.extraSaves || []).concat("wis"); },   // Elegant Courtier (7)
      step(k, s) {
        const f = k.n.fighter;
        if (f < 3) return;
        // Fighting Spirit (3): a bonus action, 3 a day: Advantage on its attacks this turn, and 5 temporary HP (10 at 10, 15 at 15).
        // Tireless Spirit (10): one back at Initiative when none are left: one more for each fight past the second
        // (dayFights; three fights gave 4).
        s.resources.fightingSpirit = { name: "Fighting Spirit", max: f >= 10 ? "{3 + Math.max(0, dayFights - 2)}" : 3, refresh: "long" };
        const base = s.options[0], adv = c => (c.type === "attack" && c.tag === "weapon" ? Object.assign({}, c, { roll: "adv" }) : c);
        s.options.push(Object.assign({}, base, { name: `Fighting Spirit + ${base.name}`, bonusAction: true, cost: { fightingSpirit: 1 }, components: base.components.map(adv) }));
        // Rapid Strike (15): gives up Advantage on one attack for one more attack.
        if (f >= 15) s.options.push(Object.assign({}, base, { name: `Fighting Spirit + ${base.name} (Rapid Strike)`, bonusAction: true, cost: { fightingSpirit: 1 },
          components: base.components.map(c => (c === base.components[0] ? Object.assign({}, c, { roll: "adv", count: "{attacks - 1}" }) : c)).concat(Object.assign({}, base.components[0], { count: 2, roll: "normal" })) }));
      },
      build(k, b, at) {
        add(b, "onTurn", { match: "Fighting Spirit", name: "Fighting Spirit", temp: "{fighter >= 15 ? 15 : fighter >= 10 ? 10 : 5}", minLevel: at(3) });
        // Strength before Death (18, package AW): once a day, a whole extra turn as it drops to 0 HP, for its Reaction.
        b.strengthBeforeDeath = at(18);
      },
      notes: ["Strength before Death: the extra turn on dropping, once a day (package AW)."],
      changes: { "Tireless Spirit": ["built", "From 10, one more use a day for each fight past the second: five on the four-fight day (built in the sweep)."] },
    },
    "fighter:echoKnight": {
      step(k, s) {
        // Unleash Incarnation (3): one more attack with the Attack action, CON mod a day.
        if (k.n.fighter >= 3) {
          // Legion of One (18): one back at Initiative when none are left: at least one a fight of the day.
          s.resources.unleash = { name: "Unleash Incarnation", max: k.n.fighter >= 18 ? "{Math.max(dayFights, con)}" : "{Math.max(1, con)}", refresh: "long" };
          s.addons.push({ name: "Unleash Incarnation", cost: { unleash: 1 }, components: [Object.assign({}, s.weaponAttack, { count: 1 })] });
        }
      },
      build(k, b, at) {
        if (at(3) === 99) return;
        // Manifest Echo (3): the echo as a body (AC 14 + PB, 1 HP) enemies can attack.
        b.support.push({ id: "echoOut", name: "Echo manifested at the start of each fight", default: true });
        add(b, "bodies", { id: "echo", name: "Echo", tag: "echo", precast: "echoOut", position: "front", minLevel: at(3), ac: "{14 + pb}", hp: 1,
          saves: { str: "{pb + mod}", dex: 1, con: 2, int: -1, wis: 1, cha: 0 } });
        // Shadow Martyr (10): the echo takes an attack on an ally, once a short rest.
        add(b, "rescues", { id: "shadowMartyr", name: "Shadow Martyr", kind: "subtract", flat: true, amount: 20, on: ["attackOnAlly"], reaction: true, uses: 1, shortRest: 1, minLevel: at(10) });
        // Reclaim Potential (15): 2d6 + CON temporary HP when an echo falls, CON mod a day, over the day's fights.
        b.fightTemp = { amount: "{Math.round((7 + con) * Math.min(1, Math.max(1, con) / dayFights))}", minLevel: at(15) };
      },
      notes: ["Attacking from the echo's space needs positions; a destroyed echo comes back with the next fight. Echo Avatar isn't modelled."],
      changes: {
        "Reclaim Potential": ["built", "Taken as a share of 2d6 + CON temporary HP at each fight's start, not when the echo falls (built in the sweep)."],
        "Legion of One": ["partial", "Unleash Incarnation back at each Initiative; the second echo is positions (Adam, 30 Oct)."],
      },
    },
    "fighter:runeKnight": {
      step(k, s) {
        const f = k.n.fighter;
        if (f < 3) return;
        // Giant's Might (3): a bonus action, a minute, PB a day: +1d6 once a turn (1d8 at 10, 1d10 at 18).
        s.resources.giantsMight = { name: "Giant's Might", max: "{pb}", refresh: "long" };
        s.buffs.push({ id: "giantsMight", name: "Giant's Might", cost: { giantsMight: 1 }, bonusAction: true, riders: [{ on: "firstHit", dmg: f >= 18 ? "1d10" : f >= 10 ? "1d8" : "1d6", tag: "weapon" }] });
        // Rune Carver (3): the sheet's runes, each once a short rest (twice at 15).
        const runes = k.sheet.runes || ["fire", "stone"], uses = f >= 15 ? 2 : 1;
        for (const r of runes) s.resources[`${r}Rune`] = { name: `${r[0].toUpperCase()}${r.slice(1)} Rune`, max: uses, refresh: "short" };
        if (runes.includes("fire")) s.addons.push({ name: "Fire Rune", cost: { fireRune: 1 }, components: [{ type: "rider", on: "firstHit", dmg: "2d6", dmgType: "fire", dot: { gate: { ability: "str", dc: "{8 + pb + con}" } },
          onHit: { id: "fireRune", name: "Fire Rune", save: "str", dc: "{8 + pb + con}", repeatSave: true, effect: { restrained: true } } }] });
        if (runes.includes("hill")) s.buffs.push({ id: "hillRune", name: "Hill Rune", cost: { hillRune: 1 } });
      },
      build(k, b, at) {
        const runes = k.sheet.runes || ["fire", "stone"];
        if (runes.includes("stone")) featureFrom(b, "stoneRune", "stoneRune", at(3));
        if (runes.includes("hill")) b.defence.buffResist = Object.assign({}, b.defence.buffResist, { hillRune: BPS });
        if (runes.includes("cloud")) add(b, "rescues", { id: "cloudRune", name: "Cloud Rune", kind: "subtract", flat: true, amount: 20, on: ["attackOnSelf", "attackOnAlly"], reaction: true, resource: "cloudRune", minLevel: at(3) });
        // Frost Rune (package AU, AU6): a Bonus Action before a fight, + 2 to STR and CON saves for 10 minutes, once a Short Rest (twice from 15):
        // in the share of the day's fights its uses cover (one a stretch between rests: uses ÷ the fights in a stretch), as the saves' average.
        if (runes.includes("frost")) for (const ab of ["str", "con"]) {
          const L = at(3), uses = `(level >= ${at(15)} ? 2 : 1)`;
          b.defence.saves = Object.assign({}, b.defence.saves, { [ab]: `{sv_${ab} + (level >= ${L} ? 2 * Math.min(1, ${uses} / Math.max(1, restFights)) : 0)}` });
        }
        if (runes.includes("storm")) add(b, "rescues", { id: "stormRune", name: "Storm Rune", kind: "advantage", on: ["ownAttack", "ownSave", "attackOnSelf"], reaction: true, resource: "stormRune", minLevel: at(3) });
        // Runic Shield (7): reaction, an attack on an ally rerolled, PB a day.
        add(b, "rescues", { id: "runicShield", name: "Runic Shield", kind: "forceReroll", on: ["attackOnAlly"], reaction: true, uses: "{pb}", minLevel: at(7) });
      },
      notes: ["Runes from the sheet's runes (fire and stone by default; hill, cloud, storm, frost). Giant's Might's size and the runes' passive uses (ability checks) aren't modelled."],
      changes: { "Rune Carver": ["built", "Fire, Stone, Hill, Cloud, Storm and Frost by the sheet (Frost: + 2 to STR and CON saves in the fights its uses cover, package AU); the runes' passive uses are ability checks, with no fight effect."] },
    },
  });
})();
