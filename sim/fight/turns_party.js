// The fight engine: a character's turn: its damage (casting a spell, spell slots and allies' strikes: casting.js).
// One of the engine's files (sim/engine_files.js lists them in order); they share names through window.SIM._fight.
(function () {
  "use strict";
  const E = window.SIM._fight = window.SIM._fight || { link: [] };
  // From the parts before this one.
  const {
    addProne, A, COND, ROW, SIM, VARIANTS, alive, allyBuff, allyUp, endConc, applyEffect, bestForm, bloodiedP, bodyUp, condP, counterTry, dmg, enemyConcHit, extraFlags, focusOf,
    castsInForm, formRiders, formTemp, fxAvg, fxOf, hpLeft, limitedVariant, put, resave, roundValue, shieldOn, standing, standingP, tier, transformGain, transformOn, wake, aimed
  } = E;
  // From the parts after this one: functions, bound once every part has loaded (the last file runs E.link).
  let anyCritical, anyHurt, attackRescueGain, barbsHolders, defenceInfo, focusGroup, giveHeal, giveTemp, healHp, healMaxExtra, healSpellAmount, healSpellMaxExtra, healTarget, missing,
    reactionAttackValue, regenHp, rescueLeft, rescueSpend, takeDamage, tempAmount, wardRecharge, allyStrikes, reactionStrike;
  E.link.push(() => { ({
    anyCritical, anyHurt, attackRescueGain, barbsHolders, defenceInfo, focusGroup, giveHeal, giveTemp, healHp, healMaxExtra, healSpellAmount, healSpellMaxExtra, healTarget, missing,
    reactionAttackValue, regenHp, rescueLeft, rescueSpend, takeDamage, tempAmount, wardRecharge, allyStrikes, reactionStrike
  } = E); });

  // ---------- turns ----------
  // turn (optional): an effect turn the choice picked, { tv, a }: the DPR engine's priced turn using
  // the effect, taken with chance a (the share of its resources this fight has left); otherwise the
  // plan's turn, whose own effects (from the plan) are applied with the share of fights using them.
  // mods.limited: this turn has no bonus action and no spell slot (they went on a bonus-action
  // spell or Help): the change from the usual turn is priced by the DPR engine for this round.
  // The members who made character ci's turn on creature fi better, and by how much (package X, X2): [{ k, name, gain }].
  function helpersOf(F, S, ci, fi, gk, prim) {
    const e = S.creatures[fi], out = [];
    const ks = new Set(e.fx.map(x => x.ci).concat(Object.keys(e.proneBy || {}).map(Number), S.allyFx.filter(x => x.targets.includes(ci)).map(x => x.ci)));
    for (const k of ks) {
      if (k === ci || k === undefined || k === null || !F.party[k]) continue;
      const names = [...new Set(e.fx.filter(x => x.ci === k).map(x => x.name || (SIM.SPELLS[x.spell] || {}).name || x.spell)
        .concat((e.proneBy || {})[k] ? [`Prone (${e.proneBy[k].name})`] : [], S.allyFx.filter(x => x.ci === k && x.targets.includes(ci)).map(x => (SIM.SPELLS[x.spell] || {}).name || x.spell)))];
      const fx0 = e.fx, prone0 = e.prone, ally0 = S.allyFx, pk = (e.proneBy || {})[k];
      e.fx = fx0.filter(x => x.ci !== k);
      if (pk) e.prone = pk.p >= 1 - 1e-9 ? 0 : Math.max(0, 1 - (1 - prone0) / (1 - pk.p));
      S.allyFx = ally0.filter(x => !(x.ci === k && x.targets.includes(ci)));
      let without;
      try { without = dmg(F, S, ci, gk, "primary", fxOf(F, S, fi, ci), e.prone); } finally { e.fx = fx0; e.prone = prone0; S.allyFx = ally0; }
      if (prim - without > 1e-6) out.push({ k, name: names.join(" + "), gain: prim - without });
    }
    return out;
  }
  // How far a turn's damage spreads around its mean when it hits (package AV, AV3): Claude's assumption, two or three attacks' worth of dice.
  const HIT_SPREAD = 0.4;
  // The chance a creature with hp left is at most `limit` after a turn that does hitDmg when it hits: the logistic curve, within 0.01 of the normal's.
  const leftAtMost = (hp, hitDmg, limit) => 1 / (1 + Math.exp(-1.702 * (limit - (hp - hitDmg)) / Math.max(1, HIT_SPREAD * hitDmg)));
  // Package AV (AV1): what Elemental Bane of type ty adds to member ci's turn in round r against group gk: 2d6 when the turn deals any of that
  // type (its chance to land), and the damage the target's Resistance to it held back.
  const BANE_TYPES = ["acid", "cold", "fire", "lightning", "thunder"], TYPED = { key: "typed", typed: BANE_TYPES };
  function baneWorth(F, ci, gk, ty, r) {
    const p = F.P(ci, gk, TYPED), x = (p.typed[Math.min(r, F.R) - 1] || {})[ty];
    if (!x || !(x.dmg > 1e-9 || x.more > 1e-9)) return 0;
    const land = p.attacks > 0 ? 1 - (1 - p.hitPct) ** p.attacks : 1;
    const take = F.profs[gk].rows.reduce((s, row) => s + (DPR.typeMult(ty, row) === 0 ? 0 : 1), 0) / F.profs[gk].rows.length;   // not on one immune to it
    return 7 * take * land * Math.min(1, x.dmg / 2) + x.more;
  }
  function baneType(F, gk) {
    const key = `baneType|${gk}`;
    if (!F.formCache.has(key)) F.formCache.set(key, BANE_TYPES.map(ty => ({ ty, v: F.party.reduce((s, _, k) => s + Array.from({ length: F.R }, (_, r) => baneWorth(F, k, gk, ty, r + 1)).reduce((a, b) => a + b, 0), 0) })).sort((a, b) => b.v - a.v)[0].ty);
    return F.formCache.get(key);
  }
  function damageTurn(F, S, ci, opts, turn = null, mods = {}) {
    // S.skipDamage (package S): a turn's second, bonus-action choice is carried out without the attack turn, already played.
    if (S.skipDamage) return;
    const c = F.party[ci];
    const before = hpLeft(F, S);
    const pooled = F.cfg.kill === "pooled";
    const fi = pooled ? -1 : focusOf(F, S);
    // No creature left standing (a bonus-action spell took the last one, then the turn's attack came): nothing to hit.
    // Found by the 29 Nov 2026 baseline (the Order Cleric at 17, after its spell list gained Fey Touched's and Magic Initiate's spells).
    if (!pooled && fi < 0) return;
    let prim = 0, oth = 0, boosts = null;
    if (!pooled) {
      const e = S.creatures[fi], gk = F.creatures[fi].gk, fx = fxOf(F, S, fi, ci);
      prim = dmg(F, S, ci, gk, "primary", fx, e.prone);
      oth = dmg(F, S, ci, gk, "other", fx, 0);
      // Who made this turn better (package X, X2; Adam, 9 Dec 2026: "Jarrod deals X more melee damage if Adam has attacked them previous
      // because of topple"): in the fight's recorded play only, the turn worked out again without each other party member's effects on
      // this creature (Prone, Restrained, Faerie Fire, Bane, Slow) and its buffs on this character (Bless, Haste, a weapon buff); the
      // difference is that member's, recorded below once the turn's scaling is known.
      if (opts.rows && F.on && S.r <= F.R) boosts = helpersOf(F, S, ci, fi, gk, prim);
    } else {
      const fx = fxAvg(F, S, ci);
      for (const g of F.enc.groups) {
        const sh = F.groupHpShare[g.key];
        prim += sh * dmg(F, S, ci, g.key, "primary", fx, 0); oth += sh * dmg(F, S, ci, g.key, "other", fx, 0);
      }
    }
    const gkF = pooled ? F.enc.groups[0].key : F.creatures[fi].gk;
    // Package AR (20 Dec 2026; Adam: "will they factor in ongoing effects. For example using spirit guardians as a damage source and dodging
    // afterwards"): mods.lostAction: another choice took this turn's action (Dodge, Command, an action heal). The plan's round with no action
    // of its own (plan/day.js lostActionRound): the spells already up keep dealing their damage (Spirit Guardians, a summon), with the
    // chance its concentration still holds; nothing that needs its own attack happens (the noAtk guards below).
    const noAtk = !!mods.lostAction && F.on;
    if (noAtk) {
      const r = Math.min(S.r, F.R), keepC = S.concOwner[ci] ? 0 : (F.usesConc[ci] > 0 ? S.conc[ci] : 1);
      prim = 0; oth = 0;
      for (const g of pooled ? F.enc.groups.map(x => x.key) : [gkF]) {
        const sh = pooled ? F.groupHpShare[g] : 1, v = (noConc, field) => roundValue(F, S, F.P(ci, g, E.lostActionVariant(r, noConc))[field]);
        prim += sh * (keepC * v(false, "primary") + (1 - keepC) * v(true, "primary"));
        oth += sh * (keepC * v(false, "other") + (1 - keepC) * v(true, "other"));
      }
    }
    // Package AP23 (Q26): actionDamage (Investiture of Wind): while the caster concentrates on it, its turn is the spell's action (a cube,
    // its save, half on a success) on the creature focused and the area's others (the library's count after the spread), not its plan.
    const ad = F.on && !pooled && S.concOwner[ci] ? (SIM.SPELLS[S.concOwner[ci]] || {}).actionDamage : null;
    let iw = ad ? S.conc[ci] : 0;
    if (iw > 1e-9) {
      const sid = S.concOwner[ci], sp0 = SIM.SPELLS[sid], mean = (m => m.dice + m.flat)(DPR.damageMeans(ad.dmg)), pf = F.spellOdds(gkF, sid, ci).pf;
      const per = mean * (pf + (1 - pf) * (ad.half ? 0.5 : 0)), st = standing(F, S);
      const n = Math.min(st, Math.max(1, Math.round((sp0.areaTargets || 1) - (F.cfg._aoeSpread || 0))));
      const othCube = F.cap > 0 && st > 1 ? per * (n - 1) * F.cap / Math.min(F.cap, st - 1) : 0;
      // Package AV (AV7): the action's damage by its type against these creatures, and only in place of a planned turn that does less.
      const ty = ad.dmgType ? F.profs[gkF].rows.reduce((s, row) => s + DPR.typeMult(ad.dmgType, row), 0) / F.profs[gkF].rows.length : 1;
      if (ty * (per + othCube) > prim + oth) { prim = (1 - iw) * prim + iw * ty * per; oth = (1 - iw) * oth + iw * ty * othCube; }
      else iw = 0;
    }
    // Effects this turn puts on creatures: [{ spec, weight, anyHit, selfPriced }].
    let effects = [];
    if (turn) {
      prim = turn.a * turn.tv.primary + (1 - turn.a) * prim;
      oth = turn.a * turn.tv.other + (1 - turn.a) * oth;
      effects = turn.tv.specs.map(spec => ({ spec, weight: turn.a, anyHit: turn.tv.anyHit, selfPriced: false }));
    } else if (F.on && S.r <= F.R && !noAtk) {   // noAtk (package AR): no attack, so no on-hit or on-fail effects of its own
      const p = F.P(ci, gkF), anyHit = 1 - (1 - p.hitPct) ** p.attacks;
      effects = (p.effects[S.r - 1] || []).map(x => ({ spec: x.spec, weight: x.share * (1 - iw), anyHit, selfPriced: !!x.spec.selfPriced }));
    }
    // In a form (package V, D8): with that chance the turn's hits are the form's, so its riders (Prone, Grappled, Restrained ...)
    // land instead of the plan's own on-hit effects.
    if (F.on && !turn && !noAtk) {
      const tr = transformOn(F, S, ci);
      if (tr.q > 1e-9) effects = effects.map(x => Object.assign({}, x, { weight: x.weight * (1 - tr.q) }))
        .concat(formRiders(F, tr.form, gkF, ci).map(r => ({ spec: r.spec, weight: tr.q, anyHit: r.anyHit, selfPriced: false })));
    }
    // Power from Pain (build.bloodiedDamage): once a turn on a hit, while Bloodied.
    if (c.bloodiedDamage && F.on && !noAtk) { const a = F.attackInfo(ci, gkF); prim += bloodiedP(S, ci) * c.bloodiedDamage * (1 - (1 - a.hit) ** a.n); }
    // Rescues on this character's missed attacks this round (Guided Strike, Lucky, Bardic
    // Inspiration, ...): the uses allocated at the start of the round × what one is worth here.
    for (const e of noAtk ? [] : S.rd.resAtk[ci]) {
      const add = e.uses * attackRescueGain(F, ci, gkF, e.r);
      prim += add;
      put(S, opts, S.r, F.party[e.r.from !== undefined ? e.r.from : e.hi].id, c.id, `rescueAtk:${e.r.name}`, add);   // its giver (a Bard's die: the Bard)
      // Mote of Potential (College of Creation): the die's roll as thunder on the target, CON save against the bard's DC.
      if (e.r.mote) {
        const rows = F.profs[gkF].rows;
        // Package AU (AU25): the target and each creature of the bard's choice within 5 ft of it: one more while another stands.
        const near = F.cfg.kill === "pooled" ? 1 : Math.min(2, S.creatures.filter(x => x.alive).length);
        const m = near * e.uses * e.r.mote.dmg * rows.reduce((s, row) => s + DPR.saveFail(e.r.mote.dc, row[ROW.con], row[ROW.mr] === 1) * DPR.typeMult("thunder", row), 0) / rows.length;
        prim += m;
        put(S, opts, S.r, F.party[e.r.from].id, c.id, "rescueAtk:Mote of Potential", m);
      }
    }
    // No bonus action or slot this turn (block 4): the DPR engine's turn for this round without them.
    if (mods.limited) {
      const lv = limitedVariant(Math.min(S.r, F.R), mods.limited === "bonus");
      for (const g of pooled ? F.enc.groups.map(x => x.key) : [gkF]) {
        const sh = pooled ? F.groupHpShare[g] : 1;
        const delta = field => roundValue(F, S, F.P(ci, g, lv)[field]) - roundValue(F, S, F.P(ci, g)[field]);
        prim += sh * delta("primary"); oth += sh * delta("other");
      }
      prim = Math.max(0, prim); oth = Math.max(0, oth);
      effects = [];   // the plan's smite or other bonus-action effect isn't part of this turn
    }
    // Package AP23 (Q1): upkeep "bonus" (Compulsion): a concentration spell kept with the caster's Bonus Action each turn while it holds
    // someone: the turn without its bonus action in that share (the DPR engine's turn for this round without one).
    const ku = F.on && !mods.limited && !noAtk && S.concOwner[ci] && (SIM.SPELLS[S.concOwner[ci]] || {}).upkeep === "bonus"
      ? Math.min(1, S.conc[ci] * Math.max(0, ...S.creatures.map(e => (e.alive ? e.fx.filter(x => x.spell === S.concOwner[ci] && x.ci === ci).reduce((m, x) => Math.max(m, x.p), 0) : 0)))) : 0;
    if (ku > 1e-9) {
      const lv = limitedVariant(Math.min(S.r, F.R), true);
      for (const g of pooled ? F.enc.groups.map(x => x.key) : [gkF]) {
        const sh = pooled ? F.groupHpShare[g] : 1;
        const delta = field => Math.min(0, roundValue(F, S, F.P(ci, g, lv)[field]) - roundValue(F, S, F.P(ci, g)[field]));
        prim += ku * sh * delta("primary"); oth += ku * sh * delta("other");
      }
      prim = Math.max(0, prim); oth = Math.max(0, oth);
    }
    // Package AH (AH11, 14 Dec 2026; Adam: "Also they need to use their turn to reapply it"): a mark that moves (Hex, Hunter's
    // Mark) takes a bonus action to move once its creature drops. On this character's first turn after its focus creature changed,
    // the turn loses whichever costs less: the mark's dice this turn (hit chance x attacks x dice, x the chance it's up) or its
    // bonus action (the DPR engine's turn without one). A turn whose bonus action is idle (Eldritch Blast) loses nothing.
    if (!pooled && !turn && !mods.limited && !noAtk && F.markMoves && F.markMoves[ci].length) {
      const seen = S.markFocus || (S.markFocus = {}), last = seen[ci];
      seen[ci] = fi;
      if (last !== undefined && last !== fi) {
        const base = F.P(ci, gkF), a = F.attackInfo(ci, gkF);
        const markV = F.markMoves[ci].reduce((s, m) => s + Math.min(1, base.buffShare[m.id] || 0) * (m.conc ? S.conc[ci] : 1) * a.hit * a.n * m.mean, 0);
        if (markV > 1e-9) {
          const baV = Math.max(0, roundValue(F, S, base.primary) - roundValue(F, S, F.P(ci, gkF, limitedVariant(Math.min(S.r, F.R), true)).primary));
          const cost = Math.min(markV, baV, prim);
          prim -= cost;
        }
      }
    }
    // Creature spellcasting: Counterspell on the plan's spell this round (a countered turn goes as if
    // it had no slot: the DPR engine's turn without it, as for a limited turn), then Shield on the
    // creature attacked (the share of the turn's damage its attack rolls lose to +5 AC).
    if (F.creatureSpells && !turn && !mods.limited && !noAtk && S.r <= F.R) {
      const q = counterTry(F, S, ci, (F.P(ci, gkF).spellRound[S.r - 1] || 0) * (S.actorUp === undefined ? 1 : S.actorUp), "their spell", opts);
      if (q > 0) {
        const lv = limitedVariant(S.r);
        for (const g of pooled ? F.enc.groups.map(x => x.key) : [gkF]) {
          const sh = pooled ? F.groupHpShare[g] : 1;
          const drop = field => Math.max(0, roundValue(F, S, F.P(ci, g)[field]) - roundValue(F, S, F.P(ci, g, lv)[field]));
          prim -= sh * q * drop("primary"); oth -= sh * q * drop("other");
        }
        prim = Math.max(0, prim); oth = Math.max(0, oth);
        effects = effects.map(x => Object.assign({}, x, { weight: x.weight * (1 - q) }));
      }
    }
    if (F.creatureSpells && !pooled) {
      const u = shieldOn(F, S, ci, fi, opts);
      if (u > 1e-9) {
        const base = roundValue(F, S, F.P(ci, gkF).primary), sh = roundValue(F, S, F.P(ci, gkF, VARIANTS.shielded).primary);
        const lost = base > 1e-9 ? u * Math.max(0, 1 - sh / base) * prim : 0;
        prim -= lost;
        put(S, opts, S.r, F.creatures[fi].id, c.id, "shieldPrevented", lost);
      }
    }
    // nextHit (Path to the Grave, Order's Wrath): an effect on the creature attacked that adds damage to
    // the first hit anyone lands on it, then ends: added with the chance this turn hits at all.
    if (F.on && !pooled && prim > 0 && !noAtk) {
      const cur = S.creatures[fi].fx.filter(x => x.flags.nextHit);
      if (cur.length) {
        const ai = F.attackInfo(ci, gkF), any = 1 - (1 - ai.hit) ** Math.max(1, ai.n);
        for (const x of cur) {
          const used = x.p * any;
          prim += used * x.flags.nextHit;
          put(S, opts, S.r, F.party[x.ci].id, c.id, `nextHit:${x.name || x.spell}`, used * x.flags.nextHit);
          x.p -= used;
        }
        S.creatures[fi].fx = S.creatures[fi].fx.filter(x => !(x.flags.nextHit && x.p < 1e-6));
      }
    }
    // Package AP23 (Q11): nextAtk (Sundering Blow): the next attack roll another party member makes against it gets + that much, then it
    // ends: one attack's hit chance up (5% a point, no more than its misses) times that attack's damage on a hit; used by this turn's first.
    if (F.on && !pooled && prim > 0 && !noAtk) {
      const cur = S.creatures[fi].fx.filter(x => x.flags.nextAtk && x.ci !== ci);
      if (cur.length) {
        const ai = F.attackInfo(ci, gkF);
        for (const x of cur) {
          const add = x.p * Math.min(0.05 * x.flags.nextAtk, Math.max(0, 1 - ai.hit)) * ai.perHit;
          prim += add;
          put(S, opts, S.r, F.party[x.ci].id, c.id, `nextAtk:${x.name || x.spell}`, add);
          x.p = 0;
        }
        S.creatures[fi].fx = S.creatures[fi].fx.filter(x => !(x.flags.nextAtk && x.p < 1e-6));
      }
    }
    // Package AR (AR7): Invisible until it acts (Invisibility, Psychic Veil, Fade Away, Feral Prowl): this turn's first attack has Advantage
    // against a creature that can't see it (the effect then ends: rounds.js).
    if (F.on && !pooled && prim > 0 && !noAtk) {
      let k = 1;
      for (const x of S.allyFx) if (x.targets.includes(ci) && ((SIM.SPELLS[x.spell] || {}).allyEffect || {}).endsOnAct) k *= 1 - allyUp(S, x);
      if (k < 1 - 1e-9) {
        const ai = F.attackInfo(ci, gkF), add = (1 - k) * (1 - F.seeShare(gkF)) * (ai.hasAdv ? 0 : (ai.hitAdv - ai.hit) * ai.perHit);
        prim += add;
        put(S, opts, S.r, c.id, c.id, "invisibleAttack", add);
      }
    }
    // Shadow Blade in Dim Light the party makes itself (Twilight Sanctuary; package AX, question 5): Advantage in that share. With the setting on
    // Dim the plan already has it.
    if (F.on && !pooled && prim > 0 && !noAtk && c.dimBlade && !E.isDim(F.cfg)) {
      const dim = E.dimP(F, S, ci);
      if (dim > 1e-6) {
        const own = roundValue(F, S, F.P(ci, gkF).primary), adv = roundValue(F, S, F.P(ci, gkF, VARIANTS.dim).primary);
        if (own > 1e-9 && adv > own) { const add = prim * dim * (adv / own - 1); prim += add; put(S, opts, S.r, c.id, c.id, "dimBlade", add); }
      }
    }
    // Elemental Bane (package AP23 Q25; package AV, AV1): on any member's turn that damages it with the chosen type: 2d6 more of it (once a turn)
    // with the chance the turn lands, and what its lost Resistance to the type held back. The type is the one worth most to the party (baneType).
    if (F.on && !pooled && prim > 0 && !noAtk) {
      for (const x of S.creatures[fi].fx.filter(y => y.flags.baneOwner)) {
        const ty = baneType(F, gkF), mine = baneWorth(F, ci, gkF, ty, S.r), q = E.liveP(S, x);
        const add = q * mine * Math.min(1, prim / Math.max(1e-9, roundValue(F, S, F.P(ci, gkF).primary)));
        if (!(add > 1e-9)) continue;
        prim += add;
        put(S, opts, S.r, F.party[x.ci].id, c.id, `bane:${x.name || (SIM.SPELLS[x.spell] || {}).name || x.spell} (${ty})`, add);
      }
    }
    // Absorb Elements' rider (block 6): its extra die on this turn's first melee hit.
    if (S.absorbRider[ci] > 0 && F.on && !noAtk) {
      const r = F.rescues[ci].find(x => x.kind === "absorb"), ai = F.attackInfo(ci, gkF);
      const add = S.absorbRider[ci] * (m => m.dice + m.flat)(DPR.damageMeans(r.rider)) * (1 - (1 - ai.hit) ** ai.n);
      prim += add;
      put(S, opts, S.r, c.id, c.id, `rescueAtk:${r.name}`, add);
      S.absorbRider[ci] = 0;
    }
    // Help waiting on this character's next attack (Fey Gift): Advantage on one attack, and Spite
    // on the creature it hits (its next attack roll has Disadvantage).
    const helped = S.helped[ci];
    if (helped && F.on && !noAtk) {
      const ai = F.attackInfo(ci, gkF);
      const add = helped.a * (ai.hasAdv ? 0 : ai.hitAdv - ai.hit) * ai.perHit;
      prim += add;
      put(S, opts, S.r, F.party[helped.from].id, c.id, `rescueAtk:${helped.name}`, add);
      if (helped.spite) {
        const pHit = helped.a * (1 - (1 - ai.hitAdv) * (1 - ai.hit) ** Math.max(0, ai.n - 1));
        if (pooled) S.creatures.forEach(x => { x.spite += pHit / S.creatures.length; });
        else S.creatures[fi].spite += pHit;
      }
      S.helped[ci] = null;
    }
    // Motivational Speech (package 5): Advantage on the first attack from round 2, after the hit in round 1 that took its temporary HP.
    if (F.on && !noAtk && S.r >= 2 && S.speechAdv && S.speechAdv[ci] > 1e-9) {
      const ai = F.attackInfo(ci, gkF);
      const add = S.speechAdv[ci] * (ai.hasAdv ? 0 : ai.hitAdv - ai.hit) * ai.perHit;
      prim += add;
      put(S, opts, S.r, F.party[F.speechBy.ci].id, c.id, "rescueAtk:Motivational Speech", add);
      S.speechAdv[ci] = 0;
    }
    // Ally buffs: Haste's extra action, taken as one more attack (2024: the Attack action, one attack).
    if (F.on) {
      const ph = allyBuff(S, ci, "extraAttack");
      if (ph > 1e-9) {
        const ai = F.attackInfo(ci, gkF), add = ph * ai.hit * ai.perHit;
        prim += add;
        put(S, opts, S.r, c.id, c.id, "hasteAttack", add);
      }
    }
    // Package 10: the caster's undead attack when it commands them with its bonus action (free this round in the plan, and not used by
    // this turn); each one standing (bodyUp) makes its own attacks at its own bonus against the turn's target.
    // One bonus action commands one spell's group (Adam, 23 Nov): the group doing the most damage this round (S.undeadCmd: the others Dodge).
    // Their damage (undeadDmg) goes on the turn's target first and then, once it drops, on to the next creatures (applied below).
    let undeadDmg = 0;
    if (F.on && !mods.limited && !noAtk && (F.undeadOf || [])[ci] && F.undeadOf[ci].length && !(turn && turn.tv && turn.tv.bonusAction)) {
      const r = Math.min(S.r, F.R) - 1, cmd = 1 - ((F.P(ci, gkF).bonusByRound || [])[r] || 0), rows = F.profs[gkF].rows;
      const groups = {};
      if (cmd > 1e-9) for (const k of F.undeadOf[ci]) {
        const up = bodyUp(F, S, k);
        if (!(up > 1e-9)) continue;
        const a = F.bodies[k].def.attack, m = DPR.damageMeans(a.dmg);
        const each = rows.reduce((s, row) => { const h = DPR.hitChances(a.toHit, row[0], 20, "normal"); return s + (h.p * (m.dice + m.flat) + h.c * m.dice) * DPR.typeMult(a.dmgType, row); }, 0) / rows.length;
        const g = (groups[F.bodies[k].def.spell] = groups[F.bodies[k].def.spell] || { total: 0, name: F.bodies[k].def.name });
        g.total += up * cmd * a.count * each;
      }
      const pickG = Object.entries(groups).sort((x, y) => y[1].total - x[1].total)[0];
      S.undeadCmd = S.undeadCmd || F.party.map(() => null);
      S.undeadCmd[ci] = pickG ? pickG[0] : null;
      if (pickG) { undeadDmg = pickG[1].total; put(S, opts, S.r, c.id, c.id, `undead:${pickG[1].name}`, undeadDmg); }
    }
    // healAlly (Wither and Bloom, package 7): when the plan's own turn this round casts the spell (its share of the day's fights), the most
    // hurt ally heals one of its Hit Dice + the caster's spellcasting modifier (its own Hit Dice aren't counted down).
    if (F.on && !turn && !mods.limited && !noAtk && (c.turnHeals || []).length) {
      const p = F.P(ci, gkF), r = Math.min(S.r, F.R) - 1, up0 = S.actorUp === undefined ? 1 : S.actorUp;
      for (const h of c.turnHeals) {
        const share = p.turns.filter(f => (f[r] || "").includes(h.name)).length / Math.max(1, p.turns.length);
        if (!(share > 1e-9)) continue;
        const t = healTarget(F, S, ci, false), hd = (F.party[t].hitDice || [])[0];
        giveHeal(F, S, ci, t, h.hitDice * ((hd ? hd.die : 8) + 1) / 2 + (h.mod ? c.vars.smod : 0), share * up0, h.name, opts);
      }
    }
    // Block 10: slots spent healing between fights are slots its damage plan doesn't have.
    if (F.drainRound[ci] > 0) prim = Math.max(0, prim - F.drainRound[ci]);
    // Block 7: the turn happens only if the character is still standing.
    const up = S.actorUp === undefined ? 1 : S.actorUp;
    prim *= up; oth *= up;
    // mods.scale (Commander's Strike, import package B2): the share of the turn's attacks it keeps.
    if (mods.scale !== undefined) { prim *= mods.scale; oth *= mods.scale; }
    if (boosts) { const k0 = up * (mods.scale !== undefined ? mods.scale : 1) * (turn ? 1 - turn.a : 1); for (const b of boosts) put(S, opts, S.r, F.party[b.k].id, c.id, `boost:${b.name}`, b.gain * k0); }
    undeadDmg *= up;   // a downed caster commands nothing
    if (pooled) prim += undeadDmg;   // the pooled model has no single target to overkill
    // Temporary HP from a plan turn (Hungry Jaws: PB when it hits), in the share of the day's fights
    // whose turn this round uses it. Temporary HP don't add up: the higher amount stays.
    if (F.on && c.tempOnTurn && !turn && !mods.limited && !noAtk) {
      const p = F.P(ci, gkF), r = Math.min(S.r, F.R) - 1;
      const share = p.turns.filter(f => (f[r] || "").includes(c.tempOnTurn.match)).length / Math.max(1, p.turns.length);
      const gain = up * share * p.hitPct * Math.max(0, c.tempOnTurn.amount - S.hp[ci].temp);
      S.hp[ci].temp += gain;
    }
    // Apotheosis (Import P 3f-5): while it's up, its plan's radiant slot spells two slot levels higher: their extra dice twice, on its target
    // (the plan itself isn't re-made, so it doesn't pick differently; an area spell's other creatures not counted).
    if (F.on && !turn && !mods.limited && !noAtk && (c.radiantUp || []).length) {
      const apo = Math.min(1, S.allyFx.filter(x => x.ci === ci && x.spell === "apotheosis").reduce((s, x) => s + allyUp(S, x), 0));
      if (apo > 1e-9) {
        const p = F.P(ci, gkF), r = Math.min(S.r, F.R) - 1, i = focusOf(F, S);
        const extra = p.turns.reduce((s, f) => { const lab = f[r] || "", hit = c.radiantUp.find(x => lab.includes(x.name) && /\(L\d/.test(lab)); return s + (hit ? 2 * hit.up : 0); }, 0) / Math.max(1, p.turns.length);
        if (extra > 1e-9 && i >= 0) reactionStrike(F, S, i, up * apo * extra, ci, "Apotheosis", opts, "feature");
      }
    }
    // Frostbite (Fingers of Frost, Import P 3f-3): on a turn its plan deals cold, PB d4 more on its target in the share it's Restrained.
    if (F.on && c.frostbite > 0 && !turn && !mods.limited && !noAtk && c.coldTurns.length) {
      const p = F.P(ci, gkF), r = Math.min(S.r, F.R) - 1, i = focusOf(F, S);
      const share = p.turns.filter(f => c.coldTurns.some(n => (f[r] || "").includes(n))).length / Math.max(1, p.turns.length);
      const rs = i >= 0 && S.creatures[i] ? fxOf(F, S, i, ci).restrained : 0;
      if (share * rs > 1e-9) reactionStrike(F, S, i, up * share * rs * c.frostbite, ci, "Frostbite", opts, "feature");
    }
    // Atonement (Import P 3f-2 fixes): on a turn its plan casts a slot spell, each creature blessed since its last turn regains the slot level.
    if (F.on && c.atonement && !turn && !mods.limited && !noAtk && S.blessed && S.blessed[ci].length) {
      const p = F.P(ci, gkF), r = Math.min(S.r, F.R) - 1, bl = S.blessed[ci].filter(b => b.r >= S.r - 1);
      const lv = p.turns.reduce((s, f) => s + Number(((f[r] || "").match(/\(L(\d) slot\)/) || [0, 0])[1]), 0) / Math.max(1, p.turns.length);
      if (lv > 0) for (const b of bl) giveHeal(F, S, ci, b.t, lv, up * b.a, "Atonement", opts);
    }
    // selfHeals (Import P 3e fixes): HP back on the turn it triggers, only while hurt; a day's uses over the day's fights.
    if (F.on && (c.selfHeals || []).length && !turn && !mods.limited && !noAtk) {
      const p = F.P(ci, gkF), r = Math.min(S.r, F.R) - 1, anyHit = 1 - (1 - p.hitPct) ** p.attacks, h = S.hp[ci];
      const hurt = (1 - h.p[h.p.length - 1] - h.p[0]) / Math.max(1e-9, 1 - h.p[0]);
      S.selfHealLeft = S.selfHealLeft || F.party.map(x => (x.selfHeals || []).map(sh => (sh.uses === null ? Infinity : sh.uses / Math.max(1, F.fights))));
      c.selfHeals.forEach((sh, hi) => {
        const ms = [].concat(sh.match || []), hits = ms.length ? p.turns.filter(f => ms.some(m => (f[r] || "").includes(m))) : [];
        const share = ms.length ? hits.length / Math.max(1, p.turns.length) : (p.attacks > 0 ? 1 : 0);
        // plusSlot (Life Manipulation): + the slot level of the turn's cast (its label's "(Ln slot)").
        const plus = sh.plusSlot && hits.length ? hits.reduce((s, f) => s + Number(((f[r] || "").match(/\(L(\d) slot\)/) || [0, 0])[1]), 0) / hits.length : 0;
        // plusPer (Vampiric Touch, package AV): that much a slot level above its own, from the turn's label ("(L4 slot)", "again (L4)").
        const per = sh.plusPer && hits.length ? sh.plusPer * hits.reduce((s, f) => s + Math.max(0, Number(((f[r] || "").match(/\(L(\d)( slot)?\)/) || [0, sh.slotBase])[1]) - sh.slotBase), 0) / hits.length : 0;
        // body (Ferocity): only while that body of its is Bloodied (its share), and the body heals the same.
        const bk = sh.body ? F.bodies.findIndex(b => b.owner === ci && b.def.id === sh.body) : -1, bh = bk >= 0 ? S.bodyHp[bk] : null;
        const bodyBl = bh ? (u => (u > 1e-9 ? bh.p.slice(1, Math.floor((bh.p.length - 1) / 2) + 1).reduce((s, x) => s + x, 0) / u : 0))(1 - bh.p[0]) * bodyUp(F, S, bk) : 1;
        if (sh.body && bk < 0) return;
        // bodyOnly (the Voidwalker's Consuming Shadows): the body heals on its hits, not the owner (while it stands).
        if (sh.bodyOnly) {
          const ms2 = [].concat(sh.match || []), sh2 = ms2.length ? p.turns.filter(f => ms2.some(m => (f[r] || "").includes(m))).length / Math.max(1, p.turns.length) : 0;
          const a2 = up * sh2 * anyHit * bodyUp(F, S, bk);
          if (a2 > 1e-9) regenHp(bh, sh.mean, a2, false);
          return;
        }
        // resource (Runic Power: Blood): paid from that pool (its Channel Divinity), while some is left.
        const resLeft = sh.resource ? Math.max(0, (S.res[ci] || {})[sh.resource] || 0) : Infinity;
        // bloodiedOnly (Mechagnome's Emergency Fail-Safe): only while it's Bloodied.
        const a = Math.min(S.selfHealLeft[ci][hi], resLeft, up * share * (sh.hit ? anyHit : 1) * (sh.share === undefined ? 1 : sh.share) * (sh.body ? bodyBl : hurt) * (sh.bloodiedOnly ? bloodiedP(S, ci) : 1));
        if (sh.resource && a > 0) S.res[ci][sh.resource] -= a;
        if (bh && a > 1e-9) regenHp(bh, sh.mean, a, false);
        if (!(a > 1e-9)) return;
        S.selfHealLeft[ci][hi] -= a;
        const got = regenHp(h, sh.mean + plus + per, a, false);
        S.healed[ci] += got;
        put(S, opts, S.r, c.id, c.id, `healed:${sh.name}`, got);
      });
    }
    // build.onTurn [{ match, spell, hit?, targets? }] (Smite of Protection): a plan turn whose label
    // contains match puts that sim/spells.js entry's ally effect on itself and the allies in its band
    // (targets "party": everyone), in the share of the day's fights whose turn this round uses it
    // (hit: times the chance the turn hits at all). untilNextTurn effects end at its next turn.
    if (F.on && c.onTurn.length && !turn && !mods.limited && !noAtk) {
      const p = F.P(ci, gkF), r = Math.min(S.r, F.R) - 1, anyHit = 1 - (1 - p.hitPct) ** p.attacks;
      for (const ot of c.onTurn) {
        const share = p.turns.filter(f => (f[r] || "").includes(ot.match)).length / Math.max(1, p.turns.length);
        // share (Atonement, Import P 3f-2); a template on its vars (Spiritual Manifestation's once a Short Rest, package AU).
        const a = up * share * (ot.hit ? anyHit : 1) * (ot.share === undefined ? 1 : typeof ot.share === "string" ? Number(DPR.fill(ot.share, c.vars)) || 0 : ot.share);
        if (!(a > 1e-9)) continue;
        // Batch 4: allyAttacks n: that many allies use their reaction to attack (engine piece 5: Rallying
        // Surge); heal dice on the most hurt (Land's Aid); temp: temporary HP for itself (Symbiotic Entity).
        if (ot.allyAttacks) allyStrikes(F, S, ci, Number(DPR.fill(ot.allyAttacks, c.vars)), ot.name, a, opts);
        // healBand (Azerite Surge, Import P 3f-4 fixes): each party member on its line (the cone's allies, itself among them).
        if (ot.heal && ot.healBand) for (const t of F.party.map((_, x) => x).filter(x => F.party[x].position === c.position)) giveHeal(F, S, ci, t, (m => m.dice + m.flat)(DPR.damageMeans(String(DPR.fill(ot.heal, c.vars)))), a, ot.name, opts);
        else if (ot.heal) giveHeal(F, S, ci, healTarget(F, S, ci, false), (m => m.dice + m.flat)(DPR.damageMeans(String(DPR.fill(ot.heal, c.vars)))), a, ot.name, opts, healMaxExtra(ot.heal, c.vars));
        if (ot.temp) giveTemp(S, ci, Number(DPR.fill(ot.temp, c.vars)), a, ci);
        // allyTemp (Potent Spellcasting, Cleric 14): temporary HP to the one who gains most (the damage aimed at it × what it adds over its own).
        if (ot.allyTemp) {
          const amt = Number(DPR.fill(ot.allyTemp, c.vars)), gainOf = k => standingP(F, S, k) * defenceInfo(F, S, k).atkDmg * Math.max(0, amt - S.hp[k].temp);
          const t = F.party.map((_, k) => k).sort((x, y) => gainOf(y) - gainOf(x))[0];
          if (gainOf(t) > 0) { giveTemp(S, t, amt, a, ci); put(S, opts, S.r, c.id, F.party[t].id, `onTurn:${ot.name}`, a); }
        }
        if (!SIM.SPELLS[ot.spell]) continue;
        const targets = F.party.map((_, k) => k).filter(k => k === ci || (!ot.self && (ot.targets === "party" || F.party[k].position === c.position)));
        S.allyFx.push({ ci, spell: ot.spell, targets, p: a });
        put(S, opts, S.r, c.id, c.id, `onTurn:${SIM.SPELLS[ot.spell].name}`, a);
      }
    }
    // Bolstering Flames (Spellfire 3, package AU: AU35, question 7 "A"): on a turn that spends Sorcery Points (its plan's Metamagic turns), in
    // place of Radiant Fire, temporary HP (1d4 + CHA, + Sorcerer level from 14) to the member most likely Bloodied, when one is and the HP
    // outweigh Radiant Fire's damage by the choices' weights (that damage then comes off the turn).
    if (F.on && c.bolsteringFlames && !turn && !mods.limited && !noAtk) {
      const bf = c.bolsteringFlames, p = F.P(ci, gkF), r = Math.min(S.r, F.R) - 1;
      const share = p.turns.filter(f => /Quickened|Twinned|Heightened|Empowered|Careful|Distant|Extended|Seeking|Subtle|Transmuted/.test(f[r] || "")).length / Math.max(1, p.turns.length);
      const t = F.party.map((_, k) => k).sort((x, y) => bloodiedP(S, y) * standingP(F, S, y) - bloodiedP(S, x) * standingP(F, S, x))[0];
      const bl = bloodiedP(S, t) * standingP(F, S, t);
      if (share > 1e-9 && bl > 1e-9 && bf.temp * F.wKeep > bf.burst * F.wDeal) {
        const a = up * share * bl;
        giveTemp(S, t, bf.temp, a, ci);
        prim -= a * bf.burst;
        put(S, opts, S.r, c.id, F.party[t].id, "onTurn:Bolstering Flames", a);
      }
    }
    // Blessing of Moonlight (Moon Bard 6, package AU, AU29): while its one modified Moonbeam of the day is up, each creature failing its save
    // heals another creature 2d4: on the Bard's turn, the most hurt ally regains it for each expected failure (moonlight.fails a round), in the
    // share of the day's fights that Moonbeam is (its plan's share, at most one fight's).
    if (F.on && c.moonlight && !turn && !mods.limited) {
      const sh = Math.min(F.baseFirst(ci).buffShare["gen:moonbeam"] || 0, 1 / Math.max(1, F.fights));
      if (sh > 1e-9 && anyHurt(F, S)) giveHeal(F, S, ci, healTarget(F, S, ci, false), 5 * c.moonlight.fails, up * sh, "Blessing of Moonlight", opts);
    }
    // Package AQ (AQ1): an area catches only the creatures there (a banished share isn't), so the count is what's reachable.
    const reachN = pooled || F.cfg.controlAQ === false ? standing(F, S) - 1 : S.creatures.reduce((s, x, i) => s + (x.alive && i !== fi ? E.reachShare(F, S, i) : 0), 0);
    const caught = F.cap > 0 ? Math.min(F.cap, Math.max(0, reachN)) / F.cap : 0;
    const area = oth * caught;

    // Weapon mastery on the creature this character attacks.
    if (F.on && c.mastery && !noAtk) {
      const gk = pooled ? F.enc.groups[0].key : F.creatures[fi].gk;
      // Only on a weapon attack: not on the rounds a caster's main attack is its cantrip.
      const pm = F.P(ci, gk);
      let p = up * pm.weaponShare * (1 - (1 - pm.hitPct) ** pm.attacks);
      if (c.mastery === "topple") p *= DPR.saveFail(8 + (c.vars.mod || 0) + c.vars.pb, F.profs[gk].conSave);
      // Package AP (AP13): Topple doesn't knock down the creatures immune to Prone (9% of the 2024 Monster Manual).
      if (c.mastery === "topple") { const rows = F.profs[gk].rows; p *= rows.filter(r => !E.condImmune(r, ["prone"])).length / Math.max(1, rows.length); }
      const key = c.mastery === "sap" ? "sap" : "prone";
      if (!pooled && key === "prone") addProne(S.creatures[fi], p, ci, "Topple");
      else if (!pooled) S.creatures[fi][key] = 1 - (1 - S.creatures[fi][key]) * (1 - p);
      else for (const e of S.creatures) e[key] = 1 - (1 - e[key]) * (1 - p / S.creatures.length);
    }

    // On-hit effects land on the creature attacked; on-failed-save effects of an area also on the
    // others it catches (its area count, spread over the creatures still standing).
    for (const x of effects) {
      // onlyRound (Ambush Master): only on that round's turn.
      if (x.spec.onlyRound && x.spec.onlyRound !== S.r) continue;
      // A save penalty on the creature attacked (Bane) helps; area effects' other creatures use the same odds.
      const fxF = pooled ? null : fxOf(F, S, fi), odds = E.heldOdds(F, F.effectOdds(gkF, x.spec, ci, pooled ? 0 : fxF.saveMod), x.spec.save, fxF);   // AP16
      // onCrit (Crusher, Slasher): only on a Critical Hit, 1 in 20 an attack (or Advantage's 2 dice); crit ranges aren't read.
      const critAny = () => { const a = F.attackInfo(ci, gkF); return 1 - (a.hasAdv ? 0.9025 : 0.95) ** a.n; };
      // Package AP23 (Q5, Q9): maxHpLeft (Banishing Smite): only when the hit leaves it at that many HP or fewer (its expected HP after this
      // turn's damage); chance (Prismatic Spray's rays): the share of targets that ray strikes.
      // Package AV (AV3): the chance the hit leaves it there, its HP after a turn that hits taken as normal around the expected HP (HIT_SPREAD
      // of the turn's damage), not a yes or no on the expected HP.
      let low = 1;
      if (x.spec.maxHpLeft !== undefined && !pooled) {
        low = leftAtMost(S.creatures[fi].hp, prim / Math.max(0.05, x.anyHit), x.spec.maxHpLeft);
        if (low < 0.005) continue;
      }
      if (x.spec.save && !pooled) E.saveMade(S, fi, up * x.weight * (x.spec.kind === "hit" ? x.anyHit : 1) * low);
      const base = low * up * x.weight * odds.p * (x.spec.kind === "hit" ? (x.spec.onCrit ? critAny() : x.anyHit) : 1) * (x.spec.chance !== undefined ? x.spec.chance : 1);
      if (pooled) { S.creatures.forEach((_, i) => applyEffect(F, S, i, x.spec, base / S.creatures.length, ci, gkF, x.selfPriced)); continue; }
      applyEffect(F, S, fi, x.spec, base * E.reachShare(F, S, fi), ci, gkF, x.selfPriced);   // AQ1: not on its banished share
      if (x.spec.kind === "fail" && x.spec.area) {
        const others = S.creatures.map((_, i) => i).filter(i => S.creatures[i].alive && i !== fi);
        // Package AQ (AQ1): spread over the share of each that's there; a banished share isn't caught.
        const there = others.map(i => E.reachShare(F, S, i)), thereSum = there.reduce((s, v) => s + v, 0);
        const n = Math.min(thereSum, x.spec.area === "all" ? F.cap : Math.min(F.cap, Number(x.spec.area)));
        others.forEach((i, k) => applyEffect(F, S, i, x.spec, thereSum > 1e-9 ? base * n * there[k] / thereSum : 0, ci, F.creatures[i].gk, x.selfPriced));
      }
      if (opts.rows) put(S, opts, S.r, c.id, pooled ? "pool" : F.creatures[fi].id, `effect:${x.spec.name || x.spec.id}`, base);
    }

    // Package AX (question 2, "A"): just Grappled, its attacks on anyone else have Disadvantage, so it fights the grappler instead: that share of
    // the turn's damage on its target goes to the grappler, when Disadvantage would cost it anything (a caster's save spells don't mind).
    if (F.on && !pooled && !noAtk && S.hold && S.hold[ci] && prim > 1e-9) {
      const grips = E.grapplers(S, ci).filter(([i]) => i !== fi), all = grips.reduce((s, [, g]) => s + g, 0), own = roundValue(F, S, F.P(ci, gkF).primary);
      if (all > 1e-6 && own > 1e-9 && roundValue(F, S, F.P(ci, gkF, VARIANTS.dis).primary) < own * 0.995) {
        const k = Math.min(1, all), was = prim;
        prim *= 1 - k;
        for (const [i, g] of grips) E.reactionStrike(F, S, i, was * k * (g / all) * roundValue(F, S, F.P(ci, F.creatures[i].gk).primary) / own, ci, "Fights its grappler", opts, "feature");
      }
    }
    let applied = 0;
    if (pooled) {
      applied = Math.min(S.pool, prim + area);
      S.pool -= applied;
      if (prim + area > 0) S.creatures.forEach((_, i) => wake(S, i));   // spread damage reaches everyone
    } else {
      const e = S.creatures[fi];
      // Package AC: the hit goes to its awake share; what would land on its held share goes to the others while they're awake.
      const aim = aimed(S, fi, prim, F);
      applied += Math.min(e.hp, aim.onI);
      e.hp -= aim.onI;
      for (const [j, amt] of aim.spread) {
        const x = S.creatures[j];
        applied += Math.min(x.hp, amt); x.hp -= amt; resave(x);
        if (x.hp <= 1e-9) { x.alive = false; x.hp = 0; }
        enemyConcHit(F, S, j, amt, opts, ci);
      }
      if (e.hp <= 1e-9) {
        // Dark One's Blessing (build.tempOnKill, engine piece 8): temporary HP when it drops the creature.
        if (e.alive && c.tempOnKill && F.on) giveTemp(S, ci, c.tempOnKill, up, ci);
        const dropped = e.alive;
        e.alive = false; e.hp = 0;
        // build.dropAttack (engine piece C4, Hew): one more attack, on the next creature, when it drops one:
        // a bonus action, so in the share of turns that leave it free (not a limited turn, nor the plan's own).
        if (dropped && c.dropAttack && F.on) {
          const next = S.creatures.findIndex((x, i) => x.alive && i !== fi), a = F.attackInfo(ci, gkF);
          const free = mods.limited ? 0 : 1 - ((F.P(ci, gkF).bonusByRound || [])[Math.min(S.r, F.R) - 1] || 0);
          if (next >= 0 && free > 1e-9) reactionStrike(F, S, next, free * up * (a.hasAdv ? 1 - Math.sqrt(1 - a.hit) : a.hit) * a.perHit, ci, c.dropAttack.name, opts);
        }
        // Killer's Fortune: taken as one attack given Advantage, on the next creature.
        if (dropped && c.dropAdvantage && F.on) {
          const next = S.creatures.findIndex((x, i) => x.alive && i !== fi);
          if (next >= 0) reactionStrike(F, S, next, up * attackRescueGain(F, ci, gkF, { kind: "advantage" }), ci, c.dropAdvantage.name, opts);
        }
        // Siphon Life: HP back, this fight's share of its uses.
        // It takes a reaction: only what's left of the round's.
        if (dropped && c.dropHeal && F.on && S.dropHeal[ci] > 1e-9) {
          const a = up * Math.min(1, S.dropHeal[ci]) * (S.rd && S.rd.busy ? Math.max(0, 1 - S.rd.busy[ci]) : 1);
          if (S.rd && S.rd.busy) S.rd.busy[ci] += a;
          S.dropHeal[ci] -= a;
          giveHeal(F, S, ci, ci, c.dropHeal.amount, a, c.dropHeal.name, opts);
        }
      }
      enemyConcHit(F, S, fi, aim.onI, opts, ci);
      // The undead's damage: on the turn's target while it stands, then on to the most dangerous creatures left (Adam, 23 Nov: no overkill).
      if (undeadDmg > 1e-9) {
        let left = undeadDmg;
        const order = [fi].concat(S.creatures.map((x, i) => i).filter(i => i !== fi && S.creatures[i].alive)
          .sort((x, y) => (F.creatures[y].rp || F.profs[F.creatures[y].gk]).dpr - (F.creatures[x].rp || F.profs[F.creatures[x].gk]).dpr));
        for (const i of order) {
          if (!(left > 1e-9)) break;
          const x = S.creatures[i];
          if (!x.alive || !(x.hp > 1e-9)) continue;
          const d = Math.min(left, x.hp);
          reactionStrike(F, S, i, d, ci, "Undead", opts);
          left -= d;
        }
      }
      // Area damage lands on awake creatures first: the party aims around ones that would wake
      // (Hypnotic Pattern, Sleep), spilling onto them only when too few awake ones are in reach.
      const others = S.creatures.map((x, i) => i).filter(i => S.creatures[i].alive && i !== fi);
      if (others.length && area > 0) {
        // Package AQ (AQ1): only the share of each that's there (not banished) can be caught.
        const there = others.map(i => E.reachShare(F, S, i)), thereSum = there.reduce((s, v) => s + v, 0);
        const awake = others.map((i, k) => (1 - fxOf(F, S, i).loseTurnEOD) * there[k]);
        const reach = Math.min(F.cap, others.length), awakeSum = awake.reduce((s, v) => s + v, 0);
        const spill = reach > 0 ? Math.max(0, 1 - awakeSum / reach) : 0;
        const weight = others.map((_, k) => (1 - spill) * awake[k] / Math.max(awakeSum, 1e-9) + (thereSum > 1e-9 ? spill * there[k] / thereSum : 0));
        others.forEach((i, k) => {
          const x = S.creatures[i], each = area * weight[k];
          applied += Math.min(x.hp, each);
          x.hp -= each;
          // Spilled damage wakes a sleeping or charmed creature with the spill's share.
          if (spill > 0) for (const fxe of x.fx) if (fxe.endsOnDamage) fxe.p *= 1 - spill;
          if (each > 1e-9) resave(x);   // Enemies Abound: a save again when it takes damage
          if (x.hp <= 1e-9) { x.alive = false; x.hp = 0; }
          enemyConcHit(F, S, i, each, opts, ci);
        });
      }
    }
    if (S.clearTime === Infinity && hpLeft(F, S) <= 1e-9) S.clearTime = S.r - 1 + (S.ti + Math.min(1, before / Math.max(prim + area, 1e-9))) / F.turns.length;
    put(S, opts, S.r, c.id, pooled ? "pool" : F.creatures[fi].id, "dealtPriced", prim);
    put(S, opts, S.r, c.id, "others", "dealtPricedOther", area);
    put(S, opts, S.r, c.id, "enemies", "dealt", applied);
  }

  // This part's names, for the others.
  Object.assign(E, {
    damageTurn, leftAtMost
  });
})();
