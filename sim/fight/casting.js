// The fight engine: casting a spell (its slot, its targets, its effects), the features paid like one, and allies' strikes.
// Split from turns_party.js on 20 Dec 2026 (housekeeping H7); the code is unchanged.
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
    reactionAttackValue, regenHp, rescueLeft, rescueSpend, takeDamage, tempAmount, wardRecharge;
  E.link.push(() => { ({
    anyCritical, anyHurt, attackRescueGain, barbsHolders, defenceInfo, focusGroup, giveHeal, giveTemp, healHp, healMaxExtra, healSpellAmount, healSpellMaxExtra, healTarget, missing,
    reactionAttackValue, regenHp, rescueLeft, rescueSpend, takeDamage, tempAmount, wardRecharge
  } = E); });

  // ---------- casting ----------
  // A feature paid from a build resource (Channel Divinity): uses left of this fight's share, in casts.
  // Each use is charged at what it's worth to the character's own damage plan (resourceValue), like a
  // spell slot, so the choice only wins when it does more for the party.
  function featureLeft(F, S, ci, id) {
    const fc = F.party[ci].featureCost[id];
    // healPool (Restoring Touch, package AS): paid from a heal's pool (Lay on Hands), in its points.
    if (fc.healPool) return Math.max(0, (S.healLeft[ci] || {})[fc.healPool] || 0) / (fc.amount || 1);
    return Math.max(0, S.res[ci][fc.resource] || 0) / (fc.amount || 1);
  }
  // Spike Growth's terrain (package 4a): [creature, share caught] for each standing creature of its roles. The area catches the
  // 2024 DMG table's count (less the "spread out" share, A.aoeSpread) of the creatures standing, spread evenly over them.
  function terrainCaught(F, S, sp) {
    const t = sp.terrain, live = S.creatures.map((_, i) => i).filter(i => alive(F, S, i));
    if (!live.length) return [];
    const share = Math.min(1, Math.max(1, t.areaTargets - (F.cfg._aoeSpread || 0)) / live.length);
    return live.filter(i => t.roles.includes(F.creatures[i].role)).map(i => [i, share * E.reachShare(F, S, i)]);   // AQ1: not its banished share
  }
  // Enemies Abound (package 4a, ruling 6): the share of creature i's attacks that go on its own side, its allies' share of the
  // creatures around it (those standing, against the party standing and its bodies there), lower once it's engaged in melee
  // with the party (any role but artillery: A.enemiesAbound.meleeFactor).
  function aboundShare(F, S, i) {
    const allies = S.creatures.reduce((s, _, k) => s + (k !== i && alive(F, S, k) ? E.reachShare(F, S, k) : 0), 0);   // AV22: not one sent away
    const foes = F.party.reduce((s, _, k) => s + standingP(F, S, k), 0) + F.bodies.reduce((s, _, k) => s + bodyUp(F, S, k), 0);
    const share = allies + foes > 1e-9 ? allies / (allies + foes) : 0;
    return F.creatures[i].role === "artillery" ? share : share * A.enemiesAbound.value.meleeFactor;
  }
  // How much of character k's conditions came from creatures' spells (the src parts, Dispel Magic's reach): their sum.
  const spellCondP = (S, k) => Object.values(S.cond[k] || {}).reduce((s, cd) => s + Object.values(cd.src || {}).reduce((t, v) => t + Math.max(0, v), 0), 0);
  // Spells this character could cast right now, with the share of a slot available.
  function dodgeRisk(F, S, ci) {
    if (bloodiedP(S, ci) >= 0.5) return true;
    const aim = k => defenceInfo(F, S, k).atkDmg * standingP(F, S, k), mine = aim(ci);
    return mine > 1e-9 && F.party.every((_, k) => k === ci || aim(k) <= mine + 1e-12);
  }
  function castable(F, S, ci) {
    const out = [];   // reaction spells never reach here (character() leaves them out of spells)
    // Transformed (more likely than not) into a form that can't cast spells: none.
    const tr = F.on ? transformOn(F, S, ci) : { q: 0 };
    // castList (Moon Druid, import package B2): in form, only those spells (its circle spells).
    if (tr.q > 0.5 && !castsInForm(F, tr, ci) && !tr.spec.castList) return out;
    for (const id of F.allowed[ci]) {
      const sp = SIM.SPELLS[id];
      if (S.cast[ci].includes(id) && !sp.everyTurn) continue;
      // Package AR (Adam: "B and C together"; cfg.dodgeRule containing "C"): Dodge only for a member at real risk: the one the creatures' attacks aim at most,
      // or one more likely than not Bloodied.
      if (id === "dodge" && /C/.test(F.cfg.dodgeRule || "") && !dodgeRisk(F, S, ci)) continue;   // once a fight each (everyTurn: the Dodge action, package AR)
      if (tr.q > 0.5 && !castsInForm(F, tr, ci) && !tr.spec.castList.includes(id)) continue;
      if (S.r > 1 && F.party[ci].round1Spells.includes(id)) continue;   // before Rage only
      if (sp.beforeFight) continue;   // Death Armor (package 7): cast before the fight, never a turn
      if (sp.outOfFight) continue;   // Words of Terror (package AP, AP22): needs a minute's conversation
      if (sp.darkAlly && darkAllyOf(F, ci) < 0) continue;   // Darkness (package 9): only with someone who sees in magical darkness
      // followOf (package 6): only while the caster concentrates on that spell; no slot.
      if (sp.followOf && !(S.concOwner[ci] === sp.followOf && S.conc[ci] > 0.05)) continue;
      const avail = sp.noSlot ? 1 : F.party[ci].featureCost[id] ? featureLeft(F, S, ci, id)
        : sp.level === 0 || F.party[ci].atWillSpells.includes(id) ? 1
        : id in S.seat[ci] ? S.seat[ci][id] + (F.party[ci].wildResurgence && ((sp.allyEffect || {}).transform || {}).wildShape ? Object.values(S.budget[ci]).reduce((s, n) => s + n, 0) : 0)
        : Object.entries(S.budget[ci]).filter(([L]) => Number(L) >= sp.level).reduce((s, [, n]) => s + n, 0) + ((S.arma[ci] || {})[id] || 0);
      if (avail < 0.05) continue;
      if (sp.heal && !anyCritical(F, S, ci)) continue;   // nobody to heal (block 7); package AJ: nobody critical
      if (sp.betweenFights) continue;            // a 10-minute cast (Prayer of Healing): between fights only
      if (sp.cure && !F.party.some((_, k) => condP(S, k, sp.cure) > 0.05)) continue;   // nothing to cure (block 9)
      if (sp.vsCasters && !F.enemyCasters) continue;   // Silence: only against creatures that cast spells
      if (sp.cureSpells && !F.party.some((_, k) => spellCondP(S, k) > 0.05)) continue;   // Dispel Magic: nothing a creature's spell did (package 4a)
      if (sp.firstRound && S.r > 1) continue;          // Spike Growth: before the creatures close (package 4a)
      if (sp.terrain && !terrainCaught(F, S, sp).length) continue;
      if (sp.targets === "party") { out.push(id); continue; }
      if (sp.targets === "allies" || sp.targets === "ally") { if (F.party.length > 1 || sp.targets === "ally") out.push(id); continue; }
      if (sp.targets === "self") { out.push(id); continue; }
      const any = S.creatures.some((e, i) => alive(F, S, i) && F.spellOdds(F.creatures[i].gk, id, ci).typeFrac > 0);
      if (any) out.push(id);
    }
    return out;
  }

  // Take spell slots of level minLevel or higher, lowest first, up to `amount` (this fight's share
  // may hold less than one). Each slot taken is charged at what it's worth to the character's own
  // damage plan (block 5), counted against the choice in score().
  function takeSlots(F, S, ci, minLevel, amount) {
    let need = amount, got = 0;
    for (const L of Object.keys(S.budget[ci]).map(Number).sort((a, b) => a - b)) {
      if (L < minLevel || need <= 1e-12) continue;
      const take = Math.min(need, S.budget[ci][L]);
      if (take <= 0) continue;
      const cost = slotCharge(F, S, ci, L, take);
      S.budget[ci][L] -= take; need -= take; got += take;
      S.slotCost += cost;
      S.slotCostBy[ci] += cost;
    }
    return got;
  }

  // What taking `amount` of a level-L slot costs the party (Adam, 27 Oct 2026: value what support does
  // for the party, not the individual): its worth to the caster's damage plan, plus, for the part that
  // eats into the slots the caster's own support choices used after this round in the first pass
  // (F.slotParty: { perSlot, after[r] }), what those were worth to the party per slot above that.
  function slotCharge(F, S, ci, L, amount) {
    const plan = F.slotValue(ci, L), sp = F.slotParty && F.slotParty[ci];
    if (!sp || !(sp.perSlot > plan)) return amount * plan;
    const later = sp.after[Math.min(S.r, sp.after.length - 1)] || 0;
    const left = Object.values(S.budget[ci]).reduce((s, v) => s + v, 0);
    const short = Math.max(0, later - (left - amount)) - Math.max(0, later - left);
    return amount * plan + short * (sp.perSlot - plan);
  }

  // barbs: index of the party member whose Silvery Barbs makes one creature that saved reroll.
  // level: the slot level asked for (up-casting, block 5); default the spell's own.
  // mm: Metamagic on this cast (class templates): { quickened, twinned, heightened }, paid in Sorcery
  // Points (2, 1, 2) as the caster is standing to cast it.
  const MM_COST = { quickened: 2, twinned: 1, heightened: 2 };
  const mmCost = mm => Object.entries(mm || {}).reduce((s, [k, v]) => s + (v ? MM_COST[k] || 0 : 0), 0);
  // Sorcery Points left for the simulator's Metamagic: this fight's share, less what the DPR plan spends.
  const spLeft = (F, S, ci) => Math.max(0, (S.res[ci].sp || 0) - ((F.baseFirst(ci).spend || {}).sp || 0));
  function castSpell(F, S, ci, id, opts, barbs, level, mm) {
    const sp = SIM.SPELLS[id], c = F.party[ci];
    if (mmCost(mm)) S.res[ci].sp = Math.max(0, (S.res[ci].sp || 0) - mmCost(mm) * (S.actorUp === undefined ? 1 : S.actorUp));
    const castLevel = Math.max(sp.level, level || sp.level), cost0 = S.slotCostBy[ci];
    // Take the slot: the lowest level that fits, as much of one as this fight's share allows.
    // A Seat spell uses its own once-a-day cast instead, at its own level.
    // Block 7: only as likely as the caster is still standing; an Arma spell's free cast first, then slots.
    let up = S.actorUp === undefined ? 1 : S.actorUp;
    // Creature spellcasting: Counterspell on a spell of 2nd level or higher. Countered, it has no
    // effect and its slot (or free cast) isn't spent, so the cast goes ahead with the chance it isn't.
    if (sp.level >= 2 && !sp.followOf) up *= 1 - counterTry(F, S, ci, up, sp.name, opts, castLevel);   // a follow-up is no new spell
    let got = 0;
    const fc = c.featureCost[id];
    if (fc) {   // a feature paid from a build resource (Channel Divinity)
      got = Math.min(up, featureLeft(F, S, ci, id));
      if (fc.healPool) S.healLeft[ci][fc.healPool] = Math.max(0, (S.healLeft[ci][fc.healPool] || 0) - got * (fc.amount || 1));   // its points leave the heal pool
      else {
        S.res[ci][fc.resource] = Math.max(0, (S.res[ci][fc.resource] || 0) - got * (fc.amount || 1));
        const charge = got * (fc.amount || 1) * F.resourceValue(ci, fc.resource);
        S.slotCost += charge; S.slotCostBy[ci] += charge;
      }
    } else if (sp.level === 0 || sp.noSlot || (c.atWillSpells.includes(id) && castLevel === sp.level)) got = up;   // a cantrip (Blade Ward), Spell Mastery, or a follow-up with no slot
    else if (id in S.seat[ci]) {
      got = Math.min(up, S.seat[ci][id]); S.seat[ci][id] -= got;
      // Wild Resurgence: the rest from its lowest slot, charged at its worth (so the choice only takes it when the form is worth more).
      if (got < up && c.wildResurgence && ((sp.allyEffect || {}).transform || {}).wildShape) got += takeSlots(F, S, ci, 1, up - got);
    }
    else {
      if (S.arma[ci] && id in S.arma[ci]) { got = Math.min(up, S.arma[ci][id]); S.arma[ci][id] -= got; }
      if (got < up) { const slotted = takeSlots(F, S, ci, castLevel, up - got); got += slotted; wardRecharge(F, S, ci, id, castLevel, slotted); }
    }
    const a = Math.min(1, got);
    // Up-casting: extra targets for each level above the spell's own (Bless, Bane, Command, Hold Person).
    // Twinned Spell: the spell's level counts one higher for its targets.
    const extra = (sp.upcast && !(id in S.seat[ci]) ? (castLevel - sp.level) * (sp.upcast.targets || 0) : 0)
      + (mm && mm.twinned && sp.upcast ? sp.upcast.targets || 0 : 0);
    S.cast[ci].push(id);
    if (sp.concentration) {
      // A new concentration spell ends this caster's earlier one (and its own plan's Hex / CME); in a blend, its share (state.js endConc).
      endConc(S, ci);
      S.concOwner[ci] = id;
      S.conc[ci] = 1;
    }
    let affected = 0, nTargets = 0;
    if (sp.targets === "allies") {
      // The biggest damage dealers other than the caster; the caster too once an up-cast reaches past them.
      // A transformation on several (Animal Shapes): every ally, not the caster, who gains from it.
      const trs = (sp.allyEffect || {}).transform, gk0 = focusGroup(F, S);
      // band (Globe of Invulnerability, package 9): the caster and the allies on its line (front or back).
      // meleeAllies (Battle Shout, Import P 3f-3): the allies on the front line (its melee hits).
      const targets = sp.meleeAllies ? F.party.map((_, x) => x).filter(x => x !== ci && F.party[x].position === "front")
        : sp.band ? F.party.map((_, x) => x).filter(x => F.party[x].position === c.position)
        : trs ? F.party.map((_, x) => x).filter(x => x !== ci && transformGain(F, S, x, trs, gk0) > 0)
        : F.byDamage.filter(x => x !== ci).concat(ci).slice(0, (sp.allies || 3) + extra).concat(sp.alsoSelf && F.party.length > (sp.allies || 3) ? [ci] : []);   // alsoSelf: the caster too (Eventide's Splendor)
      const entry = { ci, spell: id, targets, p: a, level: castLevel, stamp: S.r * 1000 + (S.ti || 0) };   // stamp: the turn it began (package AR, AR7); level: a weapon buff's tier (Crusader's Mantle)
      if (trs) {
        entry.form = bestForm(F, trs, gk0);
        if (entry.form) { entry.tempGiven = entry.form.hp; for (const t of targets) giveTemp(S, t, entry.form.hp, a, ci); }
      }
      S.allyFx.push(entry);
      // Temporary HP for each target when cast (Power Word Fortify).
      if ((sp.allyEffect || {}).tempOnCast) for (const t of targets) giveTemp(S, t, tempAmount(sp.allyEffect.tempOnCast, c.vars), a, ci);
      // healOnCast: HP back for each target when cast (Group Recovery).
      if ((sp.allyEffect || {}).healOnCast) for (const t of targets) giveHeal(F, S, ci, t, tempAmount(sp.allyEffect.healOnCast, c.vars), a, sp.name, opts);
      affected = a * targets.length; nTargets = targets.length;
    } else if (sp.heal) {
      // A healing spell (block 7): Cure Wounds / Healing Word on whoever needs it most, Mass Cure
      // Wounds on everyone. The spell's dice + the caster's spellcasting modifier.
      // Up-cast: heal.upDice per slot level above its own. A party heal goes to the most hurt first.
      // Apotheosis (Import P 3f-5): while it's up, its slot heals as if two slot levels higher (the simulator's choices aren't re-planned).
      const apo = sp.level > 0 ? Math.min(1, S.allyFx.filter(x => x.ci === ci && x.spell === "apotheosis").reduce((s, x) => s + allyUp(S, x), 0)) : 0;
      const amount = (1 - apo) * healSpellAmount(F, ci, sp, castLevel) + apo * healSpellAmount(F, ci, sp, Math.min(9, castLevel + 2)), maxExtra = healSpellMaxExtra(F, ci, sp, castLevel);
      const need = k => E.healNeed(S.hp[k]);
      // Words of Creation (Bard 20, package AS): Power Word Heal on a second ally too (the next most hurt).
      const two = c.wordsOfCreation && id === "powerWordHeal";
      const targets = sp.targets === "party" || two ? F.party.map((_, k) => k).sort((x, y) => need(y) - need(x)).slice(0, two ? 2 : sp.maxTargets || 6) : [healTarget(F, S, ci, false)];
      // healExtra (Chalice, Unicorn, Enhanced Bond): on a slotted heal, more for the first target, in the share its buff is up.
      // bloodied (Lightbringer's Aura, Import P 3f-2 fixes): only on a Bloodied target.
      const hx = c.healExtra && !sp.feature && sp.level > 0 ? c.healExtra.mean * (c.healExtra.whileBuff ? F.baseFirst(ci).buffShare[c.healExtra.whileBuff] || 0 : 1) * (c.healExtra.bloodied ? bloodiedP(S, targets[0]) : 1) : 0;
      if (hx > 0) giveHeal(F, S, ci, targets[0], hx, a, sp.name, opts);
      // Lunar Vitality (Moon Bard 3, package AU: AU28, question 5 "A"): once a turn, a Bardic die added to the healing of its first target, when
      // the Bard has dice to spare (one kept back for its other uses this fight).
      if (c.lunarVitality && S.res[ci] && (S.res[ci].bardic || 0) > 1) {
        const spend = Math.min(a, S.res[ci].bardic - 1);
        S.res[ci].bardic -= spend;
        giveHeal(F, S, ci, targets[0], c.lunarVitality.mean, spend, "Lunar Vitality", opts);
      }
      // Tree of Life's Source of Life (Import P 3f-5 fixes): + 1d8 on each creature its slot heals reach, while it's in the form.
      const tol = sp.level > 0 ? Math.min(1, S.allyFx.filter(x => x.ci === ci && x.spell === "treeOfLife").reduce((s, x) => s + allyUp(S, x), 0)) : 0;
      for (const t of targets) {
        if (tol > 1e-9) giveHeal(F, S, ci, t, 4.5, a * tol, "Tree of Life (Source of Life)", opts);
        affected += giveHeal(F, S, ci, t, amount, a, sp.name, opts, maxExtra, (m => (m ? (Number(m[1]) + 1) / 2 : 0))(/d(\d+)/.exec(String((sp.heal || {}).dice || ""))));
        // Atonement (Discipline, Import P 3f-2 fixes): a level 1+ spell's heal blesses its target until the end of the Cleric's next turn.
        if (c.atonement && sp.level > 0) { S.blessed = S.blessed || F.party.map(() => []); S.blessed[ci] = S.blessed[ci].filter(b => b.r >= S.r && b.t !== t).concat({ t, r: S.r, a }); }
        // Life Bond (Find Steed, block 8): the steed regains the same when its owner is healed by a spell.
        for (const k of F.bodyIdx[t]) if (F.bodies[k].def.lifeBond) healHp(S.bodyHp[k], amount, a);
        // Heal and Power Word Heal also end conditions (block 9).
        for (const k of sp.cure || []) if (S.cond[t][k]) S.cond[t][k].p *= 1 - a;
      }
      // heal.selfCost (Life Transference, package Q-2): the caster takes these dice (+ selfCostUp a slot level above), which can't be reduced.
      if (sp.heal.selfCost) {
        const mean = d => (m => m.dice + m.flat)(DPR.damageMeans(String(d)));
        const cost = mean(sp.heal.selfCost) + (sp.heal.selfCostUp ? Math.max(0, castLevel - sp.level) * mean(sp.heal.selfCostUp) : 0);
        const res = takeDamage(S.hp[ci], cost * a, 0, null);
        if (S.lost) S.lost[ci] += res.lost;
      }
      // Blessed Healer (Life Domain): a slotted heal on someone else heals the caster 2 + the slot level.
      if (c.healBonus.self && !sp.feature && sp.level > 0 && targets.some(t => t !== ci)) giveHeal(F, S, ci, ci, 2 + castLevel, a, "Blessed Healer", opts);
      nTargets = targets.length;
    } else if (sp.cureSpells) {
      // Dispel Magic (package 4a, rulings 4-5): on the ally worst affected, every condition part a creature's spell put there ends, always.
      const t = F.party.map((_, k) => k).sort((x, y) => spellCondP(S, y) - spellCondP(S, x))[0];
      for (const cd of Object.values(S.cond[t])) for (const s of Object.keys(cd.src || {})) {
        const x = Math.min(cd.p, cd.src[s] * a);
        cd.p -= x; cd.src[s] -= x; affected += x;
      }
      nTargets = 1;
      put(S, opts, S.r, c.id, F.party[t].id, `cast:${sp.name}`, a);
    } else if (sp.cure) {
      // Ends those conditions (block 9) on the ally most affected by them, with chance a.
      const t = F.party.map((_, k) => k).sort((x, y) => condP(S, y, sp.cure) - condP(S, x, sp.cure))[0];
      for (const k of sp.cure) if (S.cond[t][k]) { S.cond[t][k].p *= 1 - a; affected += a; }
      nTargets = 1;
      put(S, opts, S.r, c.id, F.party[t].id, `cast:${sp.name}`, a);
    } else if (sp.tempHp) {
      // Temporary HP on the caster (Armor of Agathys: 5 a slot level, and 5 cold a slot level on each
      // creature that hits it in melee while they last).
      const amount = sp.tempHp * castLevel;
      giveTemp(S, ci, amount, a, ci);
      if (sp.tempDmg) S.agathys[ci] = { temp: amount, dmg: a * sp.tempDmg * castLevel };
      affected = a * amount; nTargets = 1;
    } else if (sp.allyAttack) {
      // Commander's Strike (import package B2): the ally's reaction attack, + the die on a hit; the turn loses one attack (rounds.js).
      allyStrikes(F, S, ci, 1, sp.name, a, opts, Number(DPR.fill(sp.allyAttack.die, c.vars)));
      affected = a; nTargets = 1;
    } else if (sp.targets === "self" || sp.targets === "ally") {
      // A protection (block 4): on the caster, or on the ally expected to take the most attack
      // damage this round (for a type-limited one, from creatures of those types).
      let t = ci;
      if (sp.targets === "ally") {
        const gk = focusGroup(F, S), ae = sp.allyEffect || {};
        // An ally already under this spell (from anyone) gains only what isn't up yet.
        const has = x => 1 - S.allyFx.filter(y => y.spell === id && y.targets.includes(x)).reduce((k, y) => k * (1 - allyUp(S, y)), 1);
        // Ally buffs: a boost (Greater Invisibility's Advantage, Haste's extra attack) is also worth the
        // damage it adds to that ally's attacks; a protection, the attack damage it faces.
        // A weapon enchantment: its to-hit bonus (5% a point of the damage per hit) and dice on each hit.
        const wb = ae.weaponBuff, wbHit = wb ? tier(wb.toHit, castLevel) || 0 : 0;
        const wbDice = wb ? (m => m.dice + m.flat)(DPR.damageMeans([tier(wb.dice, castLevel), tier(wb.flat, castLevel)].filter(Boolean).join("+") || "0")) : 0;
        const boost = x => {
          if (!ae.advantage && !ae.extraAttack && !wb) return 0;
          const ai = F.attackInfo(x, gk);
          return (ae.advantage ? (ai.hasAdv ? 0 : ai.hitAdv - ai.hit) * ai.perHit * ai.n : 0) + (ae.extraAttack ? ai.hit * ai.perHit : 0)
            + (wb ? ai.n * (0.05 * wbHit * ai.perHit + ai.hit * wbDice) : 0);
        };
        const worth = x => (defenceInfo(F, S, x).atkDmg * (ae.vsTypes ? F.typeShare(gk, ae.vsTypes) : 1) + boost(x)) * (1 - has(x));
        // rangedOnly (Flame Arrows): only an ally who fights from range.
        const pool = F.party.map((_, x) => x).filter(x => (!ae.rangedOnly || !F.party[x].melee) && (!wb || F.party[x].weaponUser) && (!(ae.notSelf || (ae.transform || {}).notSelf) || x !== ci));
        // A transformation (Polymorph): on whoever gains most, three rounds of the form's damage over
        // its own, plus half the form's HP (its temporary HP).
        const value = ae.transform ? x => transformGain(F, S, x, ae.transform, gk) * (1 - has(x)) : worth;
        t = (pool.length ? pool : [ci]).sort((x, y) => value(y) - value(x))[0];
      }
      if ((sp.allyEffect || {}).duplicates) {
        // Mirror Image: a share a of the casts has all its duplicates; the rest keep what they had.
        const n = sp.allyEffect.duplicates, old = S.mirror[t] || [1].concat(new Array(n).fill(0));
        S.mirror[t] = old.map((p, k) => (1 - a) * p + (k === n ? a : 0));
      } else {
        // Fire Shield (block 7): resistance to whichever of fire / cold the creatures deal more of,
        // and damage of the other type back at melee attackers.
        const choice = (sp.allyEffect || {}).resistChoice;
        let resistType, dealType;
        if (choice) {
          const mix = F.profs[focusGroup(F, S)].typeMix;
          resistType = choice.slice().sort((x, y) => (mix[y] || 0) - (mix[x] || 0))[0];
          dealType = choice.find(x => x !== resistType);
        }
        const entry = { ci, spell: id, targets: [t], p: a, resistType, dealType, level: castLevel, stamp: S.r * 1000 + (S.ti || 0) };   // stamp: package AR (AR7)
        // A transformation: the form, and its HP as temporary HP.
        const trs = (sp.allyEffect || {}).transform;
        if (trs) {
          entry.form = bestForm(F, trs, focusGroup(F, S), t);
          if (entry.form) { entry.tempGiven = formTemp(F, trs, entry.form, t); giveTemp(S, t, entry.tempGiven, a, ci); }
          put(S, opts, S.r, c.id, F.party[t].id, "transform", a);
        }
        S.allyFx.push(entry);
        // Temporary HP when it's cast (Tenser's Transformation: 50).
        if ((sp.allyEffect || {}).tempOnCast) giveTemp(S, t, tempAmount(sp.allyEffect.tempOnCast, c.vars), a, ci);
      }
      affected = a; nTargets = 1;
      put(S, opts, S.r, c.id, F.party[t].id, `cast:${sp.name}`, a);
    } else if (sp.terrain) {
      // Spike Growth (package 4a): the terrain's damage, no save, once, on each creature of its roles the area catches.
      const each = (m => m.dice + m.flat)(DPR.damageMeans(sp.terrain.dmg));
      for (const [i, w] of terrainCaught(F, S, sp)) { reactionStrike(F, S, i, a * w * each, ci, sp.name, opts, "spell"); affected += a * w; nTargets++; }
    } else if (sp.kill && sp.kill.save) {
      // Wail of the Banshee (package 7): up to sp.targets creatures, the most dangerous first. One with kill.maxHp HP or fewer dies; the
      // others take kill.dmg, a kill.save save for half (Legendary Resistance turns failures into successes while it lasts).
      const mean = (m => m.dice + m.flat)(DPR.damageMeans(sp.kill.dmg));
      const pick = S.creatures.map((e, k) => k).filter(k => alive(F, S, k)).sort((x, y) => (F.creatures[y].rp || F.profs[F.creatures[y].gk]).dpr - (F.creatures[x].rp || F.profs[F.creatures[x].gk]).dpr)
        .slice(0, sp.targets === "all" ? 999 : sp.targets);
      for (const i of pick) {
        const e = S.creatures[i], odds = F.spellOdds(F.creatures[i].gk, id, ci, fxOf(F, S, i).saveMod);
        let pf = odds.pf;
        if (e.hp > sp.kill.maxHp && e.lr > 0) { const used = Math.min(e.lr, a * pf); e.lr -= used; pf = Math.max(0, pf - used / Math.max(a, 1e-9)); }
        const dealt = e.hp <= sp.kill.maxHp ? e.hp : mean * (pf + (1 - pf) * (sp.kill.half ? 0.5 : 0));
        reactionStrike(F, S, i, a * odds.typeFrac * dealt * E.reachShare(F, S, i), ci, sp.name, opts);   // AQ1: not its banished share
        affected += a * odds.typeFrac; nTargets++;
      }
    } else if (sp.hpBands) {
      // Divine Word (package 7): every creature in range saves; on a failure, by its HP left, the first band it's at or under: dies, or
      // that band's effect for the fight. A failed creature of banishTypes is banished (out of the fight) whatever its HP.
      for (const i of S.creatures.map((e, k) => k).filter(k => alive(F, S, k))) {
        const e = S.creatures[i], gk = F.creatures[i].gk, odds = F.spellOdds(gk, id, ci, fxOf(F, S, i).saveMod);
        let pf = odds.pf;
        if (e.lr > 0) { const used = Math.min(e.lr, a * pf); e.lr -= used; pf = Math.max(0, pf - used / Math.max(a, 1e-9)); }
        const p = a * odds.typeFrac * pf * E.reachShare(F, S, i), ban = sp.banishTypes ? F.typeShare(gk, sp.banishTypes) : 0;   // AQ1: not its banished share
        const band = sp.hpBands.find(b => e.hp <= b.maxHp);
        const fx = (q, flags, what) => {
          if (!(q > 1e-9)) return;
          e.fx.push({ spell: id, ci, p: q, conc: false, flags, repeat: null, endsOnDamage: false, damageSave: null, turns: null, sleep: false, stage: 1, pfSleep: 0 });
          put(S, opts, S.r, c.id, F.creatures[i].id, `cast:${sp.name}${what ? ` (${what})` : ""}`, q);
        };
        // Package AQ (AQ2): its banished creatures are sent home: out of the fight for good.
        if (F.cfg.controlAQ !== false) E.sendHome(F, S, i, p * ban, ci, sp.name, opts); else fx(p * ban, { loseTurn: true }, "banished");
        const rest = p * (1 - ban);
        if (band && band.kill) reactionStrike(F, S, i, rest * e.hp, ci, sp.name, opts);
        else if (band && band.effect) fx(rest, Object.assign({}, band.effect), band.name);
        affected += p; nTargets++;
      }
    } else if (sp.kill) {
      // Power Word Kill: the most dangerous creature dies if it has kill.maxHp HP or fewer, otherwise
      // it takes kill.otherwise damage (no save).
      const i = S.creatures.map((e, k) => k).filter(k => alive(F, S, k)).sort((x, y) => (F.creatures[y].rp || F.profs[F.creatures[y].gk]).dpr * E.reachShare(F, S, y) - (F.creatures[x].rp || F.profs[F.creatures[x].gk]).dpr * E.reachShare(F, S, x))[0];
      // Words of Creation (Bard 20, package AS): a second creature within 10 feet of the first, the next most dangerous.
      const order = S.creatures.map((e, k) => k).filter(k => alive(F, S, k)).sort((x, y) => (F.creatures[y].rp || F.profs[F.creatures[y].gk]).dpr * E.reachShare(F, S, y) - (F.creatures[x].rp || F.profs[F.creatures[x].gk]).dpr * E.reachShare(F, S, x));
      for (const k of (c.wordsOfCreation ? order.slice(0, 2) : [i]).filter(k => k !== undefined)) {
        const e = S.creatures[k], mean = (m => m.dice + m.flat)(DPR.damageMeans(sp.kill.otherwise));
        reactionStrike(F, S, k, a * (e.hp <= sp.kill.maxHp ? e.hp : mean) * E.reachShare(F, S, k), ci, sp.name, opts);   // AQ1: not its banished share
        affected += a; nTargets++;
      }
    } else {
      // maxHp (Power Word Stun): only creatures with that many HP or fewer.
      const live = S.creatures.map((e, i) => i).filter(i => alive(F, S, i) && (!sp.maxHp || S.creatures[i].hp <= sp.maxHp));
      // Package AO (AO2, 19 Dec 2026): an area catches the 2024 DMG's count for its shape (less the spread, A.aoeSpread, as damage areas),
      // never more than 1 + the template's cap; an area with no size given (a class feature) keeps the cap.
      const shaped = sp.areaTargets ? Math.max(1, Math.round(sp.areaTargets - (F.cfg._aoeSpread || 0))) : 99;
      const n = sp.targets === "area" ? Math.min(live.length, 1 + F.cap, sp.maxTargets || 99, shaped)
        : sp.targets === "small" ? Math.min(live.length, F.cfg.template === "horde" ? 2 : 1)
        : Math.min(live.length, (sp.targetsFrom ? Math.max(1, Number(DPR.fill(sp.targetsFrom, c.vars)) || 1) : sp.targets) + extra);
      // The most dangerous creatures not already under this spell.
      // notFocus (Compelled Duel, package 9): not the creature the party is focusing, while there's another.
      // notRoles (Reverse Gravity): creatures of these roles aren't affected (artillery shoots from where it hovers).
      const foc = sp.notFocus && F.cfg.kill !== "pooled" && live.length > 1 ? focusOf(F, S) : -1;
      // focusFirst (Draconic Cry, package Q): an effect that helps the party's attacks goes on the creature it's focusing first.
      const ff = sp.focusFirst ? focusOf(F, S) : -1;
      const pick = live.filter(i => !S.creatures[i].fx.some(x => x.spell === id) && i !== foc && !(sp.notRoles || []).includes(F.creatures[i].role))
        .sort((x, y) => (y === ff) - (x === ff) || (F.creatures[y].rp || F.profs[F.creatures[y].gk]).dpr * (1 - fxOf(F, S, y).loseTurn) - (F.creatures[x].rp || F.profs[F.creatures[x].gk]).dpr * (1 - fxOf(F, S, x).loseTurn))
        .slice(0, n);
      // Silvery Barbs goes on the most dangerous one without Legendary Resistance (it would just
      // spend one), using what's left of the holder's uses and reaction this round.
      let sb = null;
      if (barbs !== undefined && barbs !== null) {
        const i = pick.find(x => !(S.creatures[x].lr > 0));
        const b = barbsHolders(F, S, ci, id).find(x => x.hi === barbs);
        if (i !== undefined && b) {
          const fail = b.r.kind === "forceFail";   // Portent (import package B1): it fails, no reroll, no reaction
          const share = Math.min(1, rescueLeft(F, S, barbs, b.r), fail ? 1 : 1 - S.rd.busy[barbs]);
          rescueSpend(F, S, barbs, b.r, share);
          if (!fail) S.rd.busy[barbs] += share;
          if (S.r <= F.R) { const k = `${barbs}|${b.r.name}|enemy|enemySave`; S.rescueUsed[k] = (S.rescueUsed[k] || 0) + share; }
          sb = { i, share, name: b.r.name, fail };
        }
      }
      for (const i of pick) {
        // Heightened Spell: the first (most dangerous) target saves with Disadvantage.
        const innate = c.innateDc ? F.baseFirst(ci).buffShare.innate || 0 : 0;
        const fxi = fxOf(F, S, i), e = S.creatures[i], odds = E.heldOdds(F, F.spellOdds(F.creatures[i].gk, id, ci, fxi.saveMod + innate, !!(mm && mm.heightened && i === pick[0])), sp.save, fxi);   // AP16
        // noInitialSave (Power Word Stun): it lands with no save; its save is only the repeat one.
        // saveEachTurn (Stinking Cloud, Bestow Curse's Dodge curse; Adam, 26 Nov 2026): a fresh save on each of its turns for the
        // spell's duration, the effect only on the turns it fails: it lands on every creature it can affect, and each flag below
        // counts for the share of turns it fails.
        // firstSave (Bestow Curse, package AP): a save to be cursed, then saveEachTurn's per-turn one.
        // waves (Waves of Exhaustion, package AP23 Q2): it lands on every creature caught; its Exhaustion levels (x.waves) come from the saves.
        const waves = !!sp.waves;
        // Package AQ (AQ1): a spell reaches only the share of it that's there (a banished share isn't).
        let p = a * odds.typeFrac * (sp.noInitialSave || (sp.saveEachTurn && !sp.firstSave) || waves ? 1 : odds.pf) * E.reachShare(F, S, i);
        if (sp.save && !sp.noInitialSave) E.saveMade(S, i, a * odds.typeFrac * E.reachShare(F, S, i));
        // A creature that saved rerolls and keeps the lower: fails the second time with pf.
        if (sb && sb.i === i) {
          const extra = sb.share * a * odds.typeFrac * (1 - odds.pf) * (sb.fail ? 1 : odds.pf);
          p += extra;
          put(S, opts, S.r, F.party[barbs].id, F.creatures[i].id, `rescueSave:${sb.name}`, extra);
        }
        // Legendary Resistance turns a failed save into a success while uses remain (not spent on a per-turn save: its uses go
        // on what matters more).
        if (e.lr > 0 && sp.save && (!sp.saveEachTurn || sp.firstSave) && !waves) { const used = Math.min(e.lr, p); e.lr -= used; p -= used; }   // waves: a level at a time isn't worth a use
        if (sp.prone) addProne(e, sp.saveEachTurn ? p * odds.pf : p, ci, sp.name);   // generated spells: knocked Prone on a failed save (one save's worth on a save-each-turn area, AP22)
        const flags = Object.assign({}, sp.effect, extraFlags(sp.effect || {}, c.vars));
        if (sp.saveEachTurn) for (const k of Object.keys(flags)) if (flags[k] === true || typeof flags[k] === "number") flags[k] = (flags[k] === true ? 1 : flags[k]) * odds.pf;
        // darkAlly (Darkness, package 9): the ally who sees in magical darkness attacks these creatures with Advantage (advFor) and
        // their attacks on it have Disadvantage (disVs).
        if (sp.darkAlly) { flags.advFor = darkAllyOf(F, ci); flags.disVs = flags.advFor; }
        // fallDmg (Reverse Gravity): its fall when the spell ends, counted once, at the cast.
        if (sp.fallDmg && p > 1e-9) reactionStrike(F, S, i, p * (m => m.dice + m.flat)(DPR.damageMeans(sp.fallDmg)), ci, sp.name, opts);
        // failDmg (Sear Undead, package AS): damage on a failed save, on the caster's vars, before its effect lands (so it doesn't end it).
        if (sp.failDmg && p > 1e-9) reactionStrike(F, S, i, p * (m => m.dice + m.flat)(DPR.damageMeans(String(DPR.fill(sp.failDmg, c.vars)))), ci, sp.name, opts);
        // abound (Enemies Abound): a share of its turn goes on its own side (renewed at the start of each of its turns).
        if (flags.abound) flags.loseTurn = flags.turncoat = aboundShare(F, S, i);
        // Package AO (F4, 19 Dec 2026): under a party member's Aura of Conquest (its auraTurn names the spell) a Frightened creature's speed
        // is 0: it has nowhere to run, so it stays and fights at Disadvantage (its psychic damage comes from the aura itself).
        if (flags.fled && F.party.some(m => (m.auraTurn || []).some(at => (at.effects || []).includes(id)))) { flags.loseTurn = false; flags.fled = false; }
        // repeatRate (Fear, F6): the repeat save on only that share of its turns (out of the caster's sight).
        // catchEachTurn (Web, AO10): a creature not caught saves again at the start of each of its turns while the webs last.
        // escapeCheck (Web, Entangle; AP15, package AX AX1): the repeat is its check to escape against the DC (checks.js), not the spell's save.
        const esc = sp.escapeCheck ? E.escapeOdds(F, S, i, ci, sp.escapeCheck, c.spellDc[id] !== undefined ? c.spellDc[id] : c.dc, sp.repeatRate === undefined ? 1 : sp.repeatRate) : null;
        // repeatAdv (Fast Friends, package AP23 Q17): the repeat save at Advantage (it fails only if both rolls fail).
        const pfR = sp.repeatAdv ? odds.pf * odds.pf : odds.pf;
        const keepOn = esc ? esc.repeat : sp.repeatSave ? 1 - (sp.repeatRate === undefined ? 1 : sp.repeatRate) * (1 - pfR) : null;
        // repeatOnDamage (Enemies Abound): a save again each time it takes damage, keeping the effect with the chance it fails.
        e.fx.push({ spell: id, ci, p, conc: !!(sp.concentration || sp.holdsConc), flags, conds: E.conditionsOf(sp) || [], repeat: keepOn, ...(esc ? { esc: esc.esc } : {}), catchPf: sp.catchEachTurn ? a * odds.typeFrac * odds.pf : 0, delay: sp.repeatAfter || 0,
          // damageSaveAdv (Hideous Laughter, AP9): the save on damage with Advantage (it fails only if both rolls fail).
          // threeOfAKind (Flesh to Stone, AP9): its saves are tallied (tally: successes,failures → chance), base its first fail.
          tally: sp.threeOfAKind ? { "0,0": 1 } : null, base: p, tallyPf: odds.pf,
          endsOnDamage: sp.endsOnDamage || false, damageSave: sp.repeatOnDamage ? (sp.damageSaveAdv ? odds.pf * odds.pf : odds.pf) : null, turns: sp.untilCasterTurn ? null : sp.turns || null, sleep: !!sp.sleep, stage: 1, pfSleep: odds.pf,
          untilCaster: sp.untilCasterTurn ? ci : null, untilEnd: sp.untilCasterTurn === "end", fromRound: S.r });   // untilCasterTurn (Color Spray, AO13): to the caster's next turn
        // Package AQ (AQ2): banishHome (Banishment): the share of those types (an Aberration, Celestial, Elemental, Fey or Fiend) doesn't come
        // back if the spell lasts the minute: banished like the rest while the caster concentrates (a broken concentration brings it back), sent
        // home once only banished creatures stand and the caster can hold it out (rounds.js).
        if (sp.banishHome && F.cfg.controlAQ !== false) e.fx[e.fx.length - 1].homeShare = F.typeShare(F.creatures[i].gk, sp.banishHome);
        // Waves of Exhaustion: one level on a failed save, at most sp.waves.max; −2 a level on its attack rolls and saves (2024 Exhaustion).
        if (waves) { const x = e.fx[e.fx.length - 1], lv = [1 - odds.pf, odds.pf].concat(new Array(Math.max(0, (sp.waves.max || 4) - 1)).fill(0)); x.waves = { lv, pf: odds.pf, per: sp.waves.per || 2 }; x.flags.attackMod = x.flags.saveMod = x.waves.per * odds.pf; }
        affected += p; nTargets++;
        put(S, opts, S.r, c.id, F.creatures[i].id, `cast:${sp.name}`, p);
      }
    }
    // Voice of Authority (build.voiceOfAuthority): a slotted spell on an ally lets that ally make a reaction attack.
    if (c.voiceOfAuthority && sp.level > 0 && !sp.feature && ["ally", "allies", "party"].includes(sp.targets) && F.party.length > 1) allyStrikes(F, S, ci, 1, "Voice of Authority", a, opts);
    put(S, opts, S.r, c.id, "enemies", "dealt", 0);
    put(S, opts, S.r, c.id, "pool", "dealtPriced", 0);
    return { affected, nTargets, slot: a, level: castLevel, slotCost: S.slotCostBy[ci] - cost0 };
  }

  // Damage from a reaction (Hellish Rebuke, Sentinel, Retaliation, Riposte) on creature i.
  // Engine piece 5: up to n allies of ci (the biggest damage dealers with a reaction free) make one
  // attack each with their reaction, with chance a (Rallying Surge, Voice of Authority).
  // plus: damage added on the ally's hit (Commander's Strike's die).
  function allyStrikes(F, S, ci, n, name, a, opts, plus = 0) {
    if (!S.rd || !S.rd.busy || hpLeft(F, S) <= 1e-9) return;
    const pooled = F.cfg.kill === "pooled", i = pooled ? 0 : focusOf(F, S), gk = F.creatures[i].gk;
    for (const k of F.byDamage.filter(x => x !== ci).slice(0, n)) {
      const u = a * standingP(F, S, k) * (1 - condP(S, k, COND.lose)) * Math.max(0, 1 - S.rd.busy[k]);
      if (!(u > 1e-9)) continue;
      S.rd.busy[k] += u;
      reactionStrike(F, S, i, u * (reactionAttackValue(F, k, gk, {}) + (plus ? plus * F.attackInfo(k, gk).hit : 0)), k, name, opts);
    }
  }
  // label: the row's kind ("reaction", or "spell" for a spell's own damage with no roll: Spike Growth).
  function reactionStrike(F, S, i, amount, hi, name, opts, label = "reaction") {
    if (!(amount > 1e-12)) return;
    let applied;
    if (F.cfg.kill === "pooled") { applied = Math.min(Math.max(0, S.pool), amount); S.pool -= amount; }
    else {
      const e = S.creatures[i];
      if (!e.alive) return;
      // Package AC (AC4): a reaction strike aims at the awake share too.
      const aim = aimed(S, i, amount, F);
      applied = Math.min(e.hp, aim.onI); e.hp -= aim.onI;
      if (e.hp <= 1e-9) { e.alive = false; e.hp = 0; }
      enemyConcHit(F, S, i, aim.onI, opts, hi);
      for (const [j, amt] of aim.spread) {
        const x = S.creatures[j];
        applied += Math.min(x.hp, amt); x.hp -= amt; resave(x);
        if (x.hp <= 1e-9) { x.alive = false; x.hp = 0; }
        enemyConcHit(F, S, j, amt, opts, hi);
      }
    }
    if (S.clearTime === Infinity && hpLeft(F, S) <= 1e-9) S.clearTime = S.r - 1 + (S.ti + 1) / F.turns.length;
    const c = F.party[hi];
    put(S, opts, S.r, c.id, F.cfg.kill === "pooled" ? "pool" : F.creatures[i].id, "dealtPriced", amount);
    put(S, opts, S.r, c.id, F.cfg.kill === "pooled" ? "pool" : F.creatures[i].id, `${label}:${name}`, amount);
    put(S, opts, S.r, c.id, "enemies", "dealt", applied);
  }

  // Darkness (package 9): the party member it's cast around, one who sees in magical darkness (Devil's Sight, blindsight,
  // truesight: c.seesDark), the front line first, then the most damage; -1 if nobody does.
  function darkAllyOf(F, ci) {
    const k = F.byDamage.filter(x => F.party[x].seesDark).sort((x, y) => (F.party[x].position === "back") - (F.party[y].position === "back"))[0];
    return k === undefined ? -1 : k;
  }

  // This part's names, for the others.
  Object.assign(E, {
    featureLeft, terrainCaught, aboundShare, spellCondP, castable, takeSlots, slotCharge, MM_COST, mmCost, spLeft, castSpell, allyStrikes, reactionStrike
  });
})();
