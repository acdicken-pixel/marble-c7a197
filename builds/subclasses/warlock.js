// Subclass templates: Warlock (batch 3) (builds/subclasses.js has the shared helpers and the header's field list).
// Split from builds/subclasses.js on 20 Dec 2026 (housekeeping H7); the entries are unchanged.
(function () {
  "use strict";
  const { BPS, ALL_TYPES, BEASTS, rageBuff, zero, weaponAttack, add, cdFeature, maDie, ELEMENTS, knownManeuvers, wildShapePool, noBeasts, beastsFromUses, LANDS, featureFrom, GENIE, bardicPool, bardicFeature } = window.DPR_SUB_KIT;
  Object.assign(window.DPR_SUBCLASS_FEATURES, {
    // ---------------- Warlock (batch 3) ----------------
    "warlock:archfey": {
      step(k, s) {
        // Steps of the Fey (3): a free Misty Step CHA mod a day (shared by its options and Misty Escape).
        if (k.n.warlock >= 3) s.resources.steps = { name: "Steps of the Fey", max: "{Math.max(1, cha)}", refresh: "long" };
      },
      build(k, b, at) {
        featureFrom(b, "refreshingStep", "steps", at(3));
        featureFrom(b, "tauntingStep", "steps", at(3));
        // Misty Escape (6): Misty Step as a reaction when damaged: taken as Disadvantage on one attack
        // against it (its uses of Steps of the Fey).
        add(b, "rescues", { id: "mistyEscape", name: "Misty Escape", kind: "advantage", on: ["attackOnSelf"], reaction: true, resource: "steps", minLevel: at(6) });
        // Beguiling Defenses (10): immune to Charmed.
        if (at(10) < 99) b.defence.lateConditions = (b.defence.lateConditions || []).concat({ conditions: ["charmed"], minLevel: at(10) });
      },
      notes: ["Misty Step's teleport, Misty Escape's Disappearing and Dreadful Step, Beguiling Defenses' reflected charm and Bewitching Magic aren't modelled."],
      changes: { "Misty Escape": ["partial", "Taken as Disadvantage on one attack against it after it's damaged, from its Steps of the Fey uses."] },
    },
    "warlock:fiend": {
      step(k, s) {
        if (k.n.warlock < 14) return;
        // Hurl Through Hell (14): once a day on an attack hit: CHA save or 8d10 psychic and Incapacitated
        // until the end of its next turn (taken as losing that turn), with Eldritch Blast.
        s.resources.hurl = { name: "Hurl Through Hell", max: 1, refresh: "long", slotRestore: 1, slotKinds: ["pact", "extra"] };   // restored with a Pact Magic slot (package AV, AV16)
        s.afterSpell = [{ spell: "eldritchBlast", name: "Hurl Through Hell", cost: { hurl: 1 }, components: [
          { type: "rider", on: "firstHit", dmg: "8d10", dmgType: "psychic", notTypes: ["fiend"], save: { ability: "cha" } },   // Fiends take none (package AV)
          zero({ id: "hurlThroughHell", name: "Hurl Through Hell", save: "cha", turns: 1, effect: { loseTurn: true, banished: true } })] }];   // package AQ (AQ4): out of reach until it returns   // package AP (AP3): "until the end of your next turn" is one of its turns
      },
      build(k, b, at) {
        // Dark One's Blessing (3): CHA mod + Warlock level temporary HP when it drops a creature.
        b.tempOnKill = { amount: "{Math.max(1, cha + warlock)}", minLevel: at(3) };
        // Dark One's Own Luck (6): + 1d10 to a failed save, CHA mod a day.
        add(b, "rescues", { id: "darkOnesOwnLuck", name: "Dark One's Own Luck", kind: "die", amount: 10, on: ["ownSave"], uses: "{Math.max(1, cha)}", minLevel: at(6) });
        // Fiendish Resilience (10): resistance to a type it picks each rest (not force): the one the creatures deal most of.
        if (at(10) < 99) b.defence.auraResist = { name: "Fiendish Resilience", choose: ALL_TYPES.filter(t => t !== "force"), self: true, selfOnly: true, minLevel: at(10) };
      },
      notes: ["Dark One's Blessing when someone else drops a creature near it, isn't modelled."],
      changes: { "Hurl Through Hell": ["built", "Once a day with an Eldritch Blast hit (again for a Pact Magic slot when worth it; no damage to Fiends: package AV); its Incapacitated turn taken as one lost turn."] },
    },
    "warlock:celestial": {
      step(k, s) {
        // Radiant Soul (6): + CHA on one damage roll of its radiant and fire spells (engine piece 10).
        if (k.n.warlock >= 6) s.spellDamage = [{ types: ["radiant", "fire"], flat: "{Math.max(1, cha)}" }];
      },
      build(k, b, at) {
        // Healing Light (3): a pool of 1 + Warlock level d6s, bonus-action heals (taken as its average in HP, spent as needed).
        add(b, "heals", { id: "healingLight", name: "Healing Light", pool: "{Math.floor(3.5 * (1 + warlock))}", bonusAction: true, targets: "ally", minLevel: at(3) });
        add(b.defence, "resist", { type: "radiant", minLevel: at(6) });
        // Searing Vengeance (14, package AW): once a day, as it or an ally is about to make a death save.
        b.searingVengeance = { dmg: "2d8+{cha}", minLevel: at(14) };
        // Celestial Resilience (10): after each rest, Warlock level + CHA temporary HP for it, half that for five allies (taken as half for all).
        if (at(10) < 99) {
          // Package AU (AU38): its own amount is the full Warlock level + CHA; once more the day it uses Magical Cunning (extraPerDay).
          const cr = { name: "Celestial Resilience", amount: "{warlock >= 10 ? Math.floor((warlock + cha) / 2) : 0}", selfAmount: "{warlock >= 10 ? warlock + cha : 0}", extraPerDay: 1, targets: 6 };
          // With Inspiring Leader too, the larger at each level (temporary HP doesn't stack).
          b.tempHpRest = b.tempHpRest && window.DPR_MERGE_TEMP_HP_REST ? window.DPR_MERGE_TEMP_HP_REST(b.tempHpRest, cr) : cr;
        }
      },
      notes: ["Searing Vengeance: once a day, half its HP back to a member about to make a death save, 2d8 + CHA radiant and Blinded to the creatures in melee (package AW)."],
      changes: { "Celestial Resilience": ["built", "Warlock level + CHA temporary HP for itself, half for the party, after each rest and once more with Magical Cunning (package AU)."] },
    },
    "warlock:greatOldOne": {
      step(k, s) {
        const w = k.n.warlock;
        // Psychic Spells (3): its Warlock spells' damage may be psychic (the better type against each target).
        if (w >= 3) s.spellDamage = [{ altTypes: ["psychic"] }];
        if (w >= 6) s.resources.clairvoyant = { name: "Clairvoyant Combatant", max: 1, refresh: "short" };
        // Eldritch Hex (10): Hex's target saves at Disadvantage (on the ability it picks: taken as its spells' saves).
        if (w >= 10) s.buffMods = { "gen:hex": { saveDis: true } };
        // Create Thrall (14; package AU, AU39): the Aberration's first hit each turn on its Hex's target adds Hex's die as psychic (taken as on
        // the creature it fights, while Hex is up).
        if (w >= 14) s.tagRiders = (s.tagRiders || []).concat({ tag: "summon:summonAberration", rider: { type: "rider", on: "firstHit", dmg: "1d6", dmgType: "psychic", needsBuff: "gen:hex" } });
      },
      build(k, b, at) {
        featureFrom(b, "clairvoyantCombatant", "clairvoyant", at(6));
        // Thought Shield (10): psychic resistance, and psychic damage it takes dealt back to the creature.
        add(b.defence, "resist", { type: "psychic", minLevel: at(10) });
        add(b.defence, "retaliate", { name: "Thought Shield", taken: ["psychic"], dmg: "0", minLevel: at(10) });
        // Create Thrall (14): Summon Aberration (prepared from 7) without concentration.
        const sa = b.spells.find(r => r.id === "summonAberration");
        if (sa && at(14) < 99) sa.noConcFrom = at(14);
        // Package AU (AU39): the Aberration's temporary HP, Warlock level + CHA (as more HP on its body).
        if (at(14) < 99) b.summonHp = { flat: "{warlock + cha}", spells: ["summonAberration"], minLevel: at(14) };
      },
      notes: ["Psychic Spells applies to every spell on its list (the template's are Warlock spells). Create Thrall's temporary HP are taken as HP on the Aberration's body."],
      changes: {
        "Eldritch Hex": ["built", "Hex's target saves at Disadvantage against its spells (the chosen ability taken as theirs)."],
        "Create Thrall": ["built", "Summon Aberration without concentration from 14, its temporary HP (Warlock level + CHA) and Hex's die on its first hit a turn (package AU)."],
      },
    },
    "warlock:hexblade": {
      state(k) {
        if (k.n.warlock < 3) return;
        // Hex Warrior (3): medium armour, shields, martial weapons, and CHA for its weapon.
        k.extraTraining = { weapons: "martial", armor: ["medium"], shield: true };
        if (k.w.cat !== "unarmed" && k.m.cha > k.m[k.ability]) { k.ability = "cha"; k.mod = k.m.cha; }
      },
      step(k, s) {
        const w = k.n.warlock;
        if (w < 3) return;
        // Hexblade's Curse (3): a bonus action, once a short rest: + PB damage on its hits against the target,
        // crits on 19–20 (the heal when it dies isn't counted).
        s.resources.hexbladesCurse = { name: "Hexblade's Curse", max: 1, refresh: "short" };
        s.buffs.push({ id: "hexbladesCurse", name: "Hexblade's Curse", start: "cast", critOn: 19, riders: [{ on: "everyHit", dmg: "{pb}" }] });
        s.openers.push({ name: "Hexblade's Curse", buff: "hexbladesCurse", cost: { hexbladesCurse: 1 }, turns: "any" });
        // Accursed Specter (6): a specter from a humanoid it kills, once a day, until its next long rest
        // (taken as there from the first fight): Life Drain +4 + CHA, 3d6 necrotic, on its own turn.
        if (w >= 6) {
          s.resources.specter = { name: "Accursed Specter", max: 1, refresh: "long" };
          s.buffs.push({ id: "specter", name: "Accursed Specter", cost: { specter: 1 }, lasts: "day",
            components: [{ type: "attack", count: 1, toHit: "{4 + cha}", dmg: "3d6", dmgType: "necrotic", tag: "specter" }] });
        }
      },
      build(k, b, at) {
        if (at(6) < 99) {
          b.support.push({ id: "specterOut", name: "Accursed Specter out (made once a day)", default: true });
          add(b, "bodies", { id: "specter", name: "Specter", tag: "specter", precast: "specterOut", position: "front", minLevel: at(6),
            ac: 12, hp: "{22 + Math.floor(warlock / 2)}", saves: { str: -5, dex: 2, con: 0, int: 0, wis: 0, cha: 0 },
            resist: ["acid", "cold", "fire", "lightning", "thunder", "bludgeoning", "piercing", "slashing"], immune: ["necrotic", "poison"] });
        }
        // Armor of Hexes (10): reaction, a hit from the cursed creature misses on a d6 roll of 4+ (taken as half a hit), while the curse is up.
        add(b, "reactions", { id: "armorOfHexes", name: "Armor of Hexes", kind: "halveHit", whileBuff: "hexbladesCurse", minLevel: at(10) });
      },
      notes: ["Hexblade's Curse's heal when the target dies and Master of Hexes aren't modelled; the specter's temporary HP is counted in its HP."],
      changes: { "Accursed Specter": ["partial", "The specter as a body with its Life Drain, taken as there from the day's first fight (once a day, until a long rest)."] },
    },
    "warlock:fathomless": {
      step(k, s) {
        const w = k.n.warlock;
        if (w < 3) return;
        // Tentacle of the Deeps (3): a bonus action, a minute, PB a day: its 1d8 cold spell attack (2d8 at 10)
        // when it appears, and with the bonus action on later turns.
        s.resources.tentacle = { name: "Tentacle of the Deeps", max: "{pb}", refresh: "long" };
        s.buffs.push({ id: "tentacle", name: "Tentacle of the Deeps", start: "cast",
          components: [{ type: "attack", count: 1, toHit: "{dc - 8}", dmg: w >= 10 ? "2d8" : "1d8", dmgType: "cold", bonusAction: true }] });
        s.openers.push({ name: "Tentacle of the Deeps", buff: "tentacle", cost: { tentacle: 1 }, turns: "any",
          components: [{ type: "attack", count: 1, toHit: "{dc - 8}", dmg: w >= 10 ? "2d8" : "1d8", dmgType: "cold" }] });
      },
      build(k, b, at) {
        // Guardian Coil (6): reaction, 1d8 (2d8 at 10) off a hit on it or an ally near the tentacle, while it's out.
        add(b, "reactions", { id: "guardianCoil", name: "Guardian Coil", kind: "interception", range: "party", self: true, dice: "{warlock >= 10 ? 2 : 1}d8", whileBuff: "tentacle", minLevel: at(6) });
        // Grasping Tentacles (10): Evard's Black Tentacles always prepared, free once a day; Warlock level temporary HP on casting it.
        const eb = b.spells.find(r => r.id === "evardsBlackTentacles");
        if (eb && at(10) < 99) eb.armaFrom = at(10);
        if (at(10) < 99) b.tempOnTurn = { match: "Black Tentacles", amount: "{warlock}" };
      },
      notes: ["The tentacle's speed penalty, Grasping Tentacles' unbreakable concentration, Gift of the Sea and Fathomless Plunge aren't modelled."],
    },
    "warlock:genie": {
      step(k, s) {
        // Genie's Wrath (3): once a turn, + PB damage of its kind's type on an attack hit (the sheet's genieKind).
        if (k.n.warlock >= 3) s.buffs.push({ id: "geniesWrath", name: "Genie's Wrath", riders: [{ on: "firstHit", dmg: "{pb}", dmgType: GENIE[k.sheet.genieKind || "efreeti"] }] });
      },
      build(k, b, at) {
        add(b.defence, "resist", { type: GENIE[k.sheet.genieKind || "efreeti"], minLevel: at(6) });   // Elemental Gift (6)
      },
      notes: ["Genie's Vessel, Bottled Respite, Elemental Gift's flight, Sanctuary Vessel and Limited Wish aren't modelled."],
    },
    "warlock:undying": {
      build(k, b, at) {
        // Among the Dead (3): undead must pass a WIS save to attack it (taken as Disadvantage on their attacks).
        b.defence.attackedDis = { name: "Among the Dead", vsTypes: ["undead"], minLevel: at(3) };
        // Indestructible Life (14): a bonus action, 1d8 + Warlock level HP back, once a short rest.
        add(b, "heals", { id: "indestructibleLife", name: "Indestructible Life", uses: 1, shortRest: 1, dice: "1d8+{warlock}", bonusAction: true, targets: "self", minLevel: at(14) });
        // Defy Death (6, package AW).
        b.defyDeath = { heal: "1d8+{Math.max(0, con)}", minLevel: at(6) };
      },
      notes: ["Defy Death: once a day, 1d8 + CON HP back on a death save's success (package AW). Undying Nature (ageing) isn't modelled."],
    },
  });
})();
