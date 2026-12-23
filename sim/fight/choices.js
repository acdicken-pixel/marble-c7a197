// The fight engine: the choices a character weighs on its turn: effect turns, up-casting, heals, summons, Help.
// One of the engine's files (sim/engine_files.js lists them in order); they share names through window.SIM._fight.
(function () {
  "use strict";
  const E = window.SIM._fight = window.SIM._fight || { link: [] };
  // From the parts before this one.
  const {
    SIM, advance, alive, endConc, anyCritical, anyHurt, barbsHolders, bodyUp, castable, castsInForm, clone, counterTry, damageTurn, defenceInfo, focusOf, freshHp, giveTemp, missing,
    put, score, spLeft, standingP, takeSlots, transformOn
  } = E;

  // ---------- effect turns (building block 1) ----------
  const isSlot = k => /^(slot|pact|extra)\d$/.test(k);
  // The share of an effect turn's cost this fight still has: slots of its level or higher, and
  // its other resources (e.g. a superiority die); 1 when it costs nothing.
  function effectAvail(S, ci, tv) {
    let a = 1;
    for (const [k, n] of Object.entries(tv.cost || {})) {
      if (isSlot(k)) a = Math.min(a, Object.entries(S.budget[ci]).filter(([L]) => Number(L) >= tv.slotLevel).reduce((s, [, v]) => s + v, 0));
      else a = Math.min(a, (S.res[ci][k] || 0) / n);
    }
    return Math.max(0, Math.min(1, a));
  }
  const focusGroup = (F, S) => (F.cfg.kill === "pooled" ? F.enc.groups[0].key : F.creatures[focusOf(F, S)].gk);
  // Effect turns this character could take now (on-hit effects in its options), with their names.
  function effectOptions(F, S, ci) {
    if (!F.effectChoice) return [];
    const gk = focusGroup(F, S), out = [];
    for (const id of F.party[ci].effectIds) {
      const tv = F.turnValueFor(ci, gk, id, S.r, S.concOwner[ci]);
      if (!tv) continue;
      if (tv.concentration && S.cast[ci].includes(id)) continue;   // a concentration effect once a fight
      if (effectAvail(S, ci, tv) < 0.05) continue;
      out.push({ effect: id, name: (tv.specs.find(s => s.id === id) || {}).name || id, concentration: tv.concentration });
    }
    return out;
  }
  // Take an effect turn: pay for it (as much as this fight's share allows), take up concentration
  // if it needs it, then attack with the effect.
  function effectTurn(F, S, ci, id, opts) {
    const gk = focusGroup(F, S);
    const tv = F.turnValueFor(ci, gk, id, S.r, S.concOwner[ci]);
    let a = effectAvail(S, ci, tv);
    // Creature spellcasting: Counterspell on a spell of 2nd level or higher (Shining Smite): countered,
    // its slot isn't spent and the turn is the usual one.
    if ((tv.slotLevel || 0) >= 2) a *= 1 - counterTry(F, S, ci, a * (S.actorUp === undefined ? 1 : S.actorUp), tv.specs.map(s => s.name || s.id).join(", ") || id, opts, tv.slotLevel || 0);
    // Paid only if the character is still standing (block 7); damageTurn scales the turn itself.
    const spend = a * (S.actorUp === undefined ? 1 : S.actorUp);
    for (const [k, n] of Object.entries(tv.cost || {})) {
      if (isSlot(k)) takeSlots(F, S, ci, tv.slotLevel, spend);
      else S.res[ci][k] = Math.max(0, (S.res[ci][k] || 0) - spend * n);
    }
    if (tv.concentration) {
      endConc(S, ci);   // package AN: in a blend, only this part's share of the earlier concentration
      S.concOwner[ci] = id; S.conc[ci] = 1;
      S.cast[ci].push(id);
    }
    const before = S.creatures.map(e => e.fx.length + e.prone);
    damageTurn(F, S, ci, opts, { tv, a });
    const affected = S.creatures.reduce((s, e, i) => s + (e.fx.length + e.prone !== before[i] ? 1 : 0), 0);
    return { a, affected };
  }

  // Up-cast versions of castable spells (block 5): each higher level whose extra targets exist
  // (creatures left that it can affect, or allies for Bless), while this fight's share of slots at
  // that level or higher allows. Seat casts stay at their own level.
  function upcastOptions(F, S, ci, spells) {
    const upcasts = [];
    for (const o of spells) {
      const sp = SIM.SPELLS[o.spell];
      if (!sp.upcast || o.spell in S.seat[ci]) continue;
      const base = sp.targets === "allies" ? (sp.allies || 3) : sp.targets;
      const most = sp.targets === "allies" ? F.party.length
        : S.creatures.filter((e, i) => alive(F, S, i) && !e.fx.some(x => x.spell === o.spell) && F.spellOdds(F.creatures[i].gk, o.spell, ci).typeFrac > 0).length;
      for (let L = sp.level + 1; L <= 9; L++) {
        const n = base + (L - sp.level) * sp.upcast.targets;
        if (n - sp.upcast.targets >= most) break;   // the previous level already reached them all
        const avail = Object.entries(S.budget[ci]).filter(([l]) => Number(l) >= L).reduce((s, [, v]) => s + v, 0);
        if (avail < 0.05) break;
        upcasts.push(Object.assign({}, o, { level: L, name: `${o.name} (level ${L}, ${Math.min(n, most)} targets)` }));
      }
    }
    return upcasts;
  }

  // A character's choice: play the fight out to the end of the window for each option (spells
  // from sim/spells.js, and turns that use an on-hit effect such as Shining Smite or a Trip).
  // The share of the day's plan turns this round that use Arcane Jolt (import package B2), times the chance the turn hits.
  function joltShare(F, S, ci) {
    const p = F.P(ci, F.enc.groups[0].key), r = Math.min(S.r, F.R) - 1;
    return p.turns.filter(f => (f[r] || "").includes("Arcane Jolt")).length / Math.max(1, p.turns.length) * (1 - (1 - p.hitPct) ** p.attacks);
  }
  // A cast that spends a spell slot (not a cantrip, a feature, a Seat, Arma or Spell Mastery cast): package S's one slot a turn.
  function slotted(F, S, ci, o) {
    const sp = SIM.SPELLS[o.spell], c = F.party[ci];
    return !!sp && sp.level > 0 && !sp.feature && !c.featureCost[o.spell] && !(o.spell in S.seat[ci]) && !((S.arma[ci] || {})[o.spell] >= 0.05) && !(c.atWillSpells.includes(o.spell) && !o.level);
  }
  // A spell that isn't a heal: not a class feature or Dodge, which SIM.SPELLS also holds (package BA, question 3).
  const ownSpell = id => { const sp = SIM.SPELLS[id]; return !!sp && !sp.feature && !sp.heal; };
  // Whether any of these choices was a close-call spell, its gain over the planned turn under the cut-off (package BA).
  const closeCalls = (decisions, cut) => (decisions || []).some(d => d.spell && ownSpell(d.spell) && d.gain < cut);
  function decide(F, S, ci, opts) {
    // Transformed (more likely than not, and not keeping its spellcasting): it just uses the form's attacks.
    if (F.on) { const tr = transformOn(F, S, ci); if (tr.q > 0.5 && !castsInForm(F, tr, ci) && !tr.spec.castList) return null; }   // castsInForm: Beast Spells (package V, D6)
    const all = castable(F, S, ci).map(id => ({ spell: id, name: SIM.SPELLS[id].name, concentration: !!SIM.SPELLS[id].concentration }));
    // after (Beguiling Magic): never a turn of its own, only an add-on to a spell it can follow (below).
    const riders = all.filter(o => SIM.SPELLS[o.spell].after), spells = all.filter(o => !SIM.SPELLS[o.spell].after);
    const upcasts = upcastOptions(F, S, ci, spells);
    // The same spell with a party member's Silvery Barbs on a creature that saves (block 3).
    const barbs = spells.filter(o => SIM.SPELLS[o.spell].save).flatMap(o => barbsHolders(F, S, ci, o.spell)
      .map(b => Object.assign({}, o, { barbs: b.hi, name: `${o.name} + ${b.r.name} (${F.party[b.hi].build.name})` })));   // Silvery Barbs, Chronal Shift
    // Help as a bonus action (block 4, Fey Gift), while uses are left this fight.
    const helpOpts = F.helps[ci].filter(h => (S.helpLeft[ci][h.pool || h.id] || 0) >= 0.05 && F.party.length > 1).map(h => ({ help: h.id, name: h.name }));
    // Heals that aren't spells (block 7: Lay on Hands, Second Wind), while someone is critical (package AJ: down or about to drop).
    // betweenOnly (the Bubbling Cauldron's potions, package 3): healing between fights only, never a turn.
    const healOpts = F.heals[ci].filter(h => !h.betweenOnly && (S.healLeft[ci][h.id] || 0) >= (h.pool ? 0.5 : 0.05)
      && anyCritical(F, S, ci, h.onlyTypes, h.targets === "self")).map(h => ({ heal: h.id, name: h.name }));
    // Reckless Attack (class templates): attacking without it this turn is a choice priced like the
    // others, by what the whole fight scores (damage dealt against Advantage on the attacks it draws).
    const reckOpts = F.on && F.party[ci].recklessChoice ? [{ noReckless: true, name: "Attack without Reckless Attack" }] : [];
    // The Ready action (import package B1): the turn without it, when its reaction (Uncanny Dodge, Shield, Sentinel) is worth more.
    if (F.on && F.party[ci].readyChoice && S.ready[ci] > 0) reckOpts.push({ noReady: true, name: "Attack without the Ready action" });
    // Arcane Jolt's Restorative Energy (import package B2): on a turn the plan jolts, the use heals the one who needs it most instead.
    if (F.on && F.party[ci].joltHeal > 0 && joltShare(F, S, ci) > 0 && anyHurt(F, S)) reckOpts.push({ joltHeal: true, name: "Arcane Jolt: healing instead of force" });
    // Metamagic (class templates) on the spells it can cast now, while Sorcery Points are left beyond
    // the DPR plan's own: Quickened (an action spell as a bonus action, then the turn's attack or
    // cantrip without a slot), Twinned (one more target for a spell that up-casts for targets),
    // Heightened (its first target saves with Disadvantage).
    const mmOpts = [];
    if (F.on && F.party[ci].metamagic.length) {
      const has = x => F.party[ci].metamagic.includes(x), left = spLeft(F, S, ci);
      for (const o of spells) {
        const sp = SIM.SPELLS[o.spell], picks = typeof sp.targets === "number" || sp.targets === "area";
        if (sp.feature) continue;   // a class feature, not a spell
        if (has("quickenedSpell") && left >= 2 && sp.level > 0 && !sp.bonusAction && !sp.feature) mmOpts.push(Object.assign({}, o, { mm: { quickened: true }, name: `Quickened ${o.name}` }));
        if (has("twinnedSpell") && left >= 1 && sp.upcast && sp.upcast.targets && typeof sp.targets === "number") mmOpts.push(Object.assign({}, o, { mm: { twinned: true }, name: `Twinned ${o.name}` }));
        if (has("heightenedSpell") && left >= 2 && sp.save && picks) mmOpts.push(Object.assign({}, o, { mm: { heightened: true }, name: `Heightened ${o.name}` }));
      }
    }
    // A rider's spell: of one of its schools (the library's), and with a slot if it asks for one (not a
    // cantrip, Seat or Arma cast, Spell Mastery or a feature).
    const follows = (o, r) => {
      const sp = SIM.SPELLS[o.spell], c = F.party[ci], after = SIM.SPELLS[r.spell].after;
      if (sp.feature || !after.schools.includes((window.DPR_SPELLS[o.spell] || {}).school)) return false;
      return !after.slot || (sp.level > 0 && !c.featureCost[o.spell] && !(o.spell in S.seat[ci]) && !((S.arma[ci] || {})[o.spell] >= 0.05)
        && !(c.atWillSpells.includes(o.spell) && !o.level));
    };
    const riderOpts = riders.flatMap(r => spells.concat(upcasts, barbs).filter(o => follows(o, r))
      .map(o => Object.assign({}, o, { then: r.spell, name: `${o.name} + ${r.name}` })));
    const usesBonus = o => o.help || (o.heal && F.heals[ci].find(h => h.id === o.heal).bonusAction) || (o.spell && (SIM.SPELLS[o.spell].bonusAction || (o.mm && o.mm.quickened)));
    // Round 1's bonus action is already spent on a buff the plan opens with every fight (Rage).
    const options = spells.concat(mmOpts, upcasts, barbs, riderOpts, effectOptions(F, S, ci), helpOpts, healOpts, F.on && F.cfg.autoSpells ? summonOptions(F, S, ci) : [], reckOpts)
      .filter(o => !(S.r === 1 && F.party[ci].opensBonus && usesBonus(o)))
      // opts.bonusOnly (package S, T1-T2): the turn's second choice: only what uses the bonus action, and no spell slot if the first spent one.
      .filter(o => !opts.bonusOnly || (usesBonus(o) && !(opts.bonusOnly.slotUsed && o.spell && slotted(F, S, ci, o))))
      // opts.actionOnly (package S): an attack variant that keeps the turn (an effect, Reckless or Ready left off), to pair with a bonus-action choice.
      .filter(o => !opts.actionOnly || (!usesBonus(o) && (o.effect || o.noReckless || o.noReady)));
    if (!options.length) return null;
    // The play-out makes no choices of its own, but in the second pass it replays the heals the first pass
    // chose later in the fight (cfg.start.replay; 12 Nov 2026), so protection isn't priced as if nobody will heal.
    const play = action => score(F, advance(F, clone(S), F.R, { decide: false, R: F.R, replay: (F.cfg.start || {}).replay }, { ci, action }));
    const base = play({ spell: null });
    let best = { spell: null }, bestScore = base, bestOpt = null;
    const tried = [], ranked = [];
    const idOf = o => o.spell || o.effect || o.help || o.heal || (o.summon !== undefined ? `summon${o.summon}` : null) || (o.noReckless ? "noReckless" : null) || (o.noReady ? "noReady" : null) || (o.joltHeal ? "joltHeal" : null);
    for (const o of options) {
      const action = o.spell ? { spell: o.spell, barbs: o.barbs, level: o.level, mm: o.mm, then: o.then } : o.help ? { help: o.help } : o.heal ? { heal: o.heal }
        : o.summon !== undefined ? { summon: o.summon } : o.noReckless ? { reckless: false } : o.noReady ? { ready: false } : o.joltHeal ? { joltHeal: true } : { effect: o.effect };
      let s = play(action);
      // Package BA (Adam, 23 Dec 2026: "Build package BA with A for all"): the extra whole-fight try leaves out the close-call spells (cfg.closeCall).
      if (F.cfg.closeCall && ownSpell(o.spell) && s < base + F.cfg.closeCall * (F.weights ? ((F.weights.removed || 1) + (F.weights.taken || 1)) / 2 : 1)) continue;
      // Package AR (Adam: "B and C together"; cfg.dodgeRule containing "B"): Dodge only when it beats the planned turn by more than the near-tie band.
      if (o.spell === "dodge" && /B/.test(F.cfg.dodgeRule || "") && s < base + 0.02 * (F.weights ? ((F.weights.removed || 1) + (F.weights.taken || 1)) / 2 : 1)) s = base;
      tried.push({ spell: idOf(o), name: o.name, gain: s - base });
      ranked.push({ action, s, o });
      if (s > bestScore + 1e-9) { best = action; bestScore = s; bestOpt = o; }
    }
    const logOf = (bestOpt, s, withTried) => ({ round: S.r, ci, caster: F.party[ci].name, spell: idOf(bestOpt),
      kind: bestOpt.spell ? (SIM.SPELLS[bestOpt.spell].heal ? "heal" : "spell") : bestOpt.help ? "help" : bestOpt.heal ? "heal" : bestOpt.summon !== undefined ? "summon" : bestOpt.noReckless || bestOpt.noReady ? "choice" : bestOpt.joltHeal ? "heal" : "effect",
      name: bestOpt.name, concentration: bestOpt.concentration, gain: s - base, tried: withTried ? tried : [] });
    // Package AY: every option weighed, best first, those below the planned turn too, for the look-ahead's shortlist (rounds.js); copied
    // here, before the best option's own action is given its log and ranking below.
    const weighed = opts.noLook || opts.noDeep ? null : ranked.slice().sort((x, y) => y.s - x.s).map(x => Object.assign({}, x.action, { log: Object.assign(logOf(x.o, x.s, true), { act: Object.assign({}, x.action) }) }));
    if (bestOpt) best.log = logOf(bestOpt, bestScore, true);
    // Package S (8 Dec 2026): every option that beat doing nothing, best first, each with its own log, for the turn's pairs (rounds.js).
    if (weighed) best.weighed = weighed;
    best.base = base;
    best.ranked = ranked.filter(x => x.s > base + 1e-9).sort((x, y) => y.s - x.s).map(x => ({ action: Object.assign({}, x.action, { log: Object.assign(logOf(x.o, x.s, false), { act: Object.assign({}, x.action) }) }), s: x.s, o: x.o }));
    // The action itself, as plain data, for the second pass's replay of heals (healsChosen).
    if (bestOpt) best.log.act = (({ log, base, ranked, weighed, ...a }) => a)(best);
    return best;
  }

  // Package AY (Adam, 22 Dec 2026: "shortlist actions which could be game changers"; imports/LOOKAHEAD_RESEARCH.md): could this action change
  // the course of the fight? By rule, not by name: a heal, a summon, a spell that needs concentration, one whose save costs or hampers the
  // creatures' turns, a transformation, attacks on it at Disadvantage (Dodge), an attack effect that costs a creature its turn (Stunning
  // Strike). The small extras of an attack (Trip, Shield Bash, Reckless Attack, Help) don't: the one-step weighing settles those.
  function fightChanging(F, S, ci, a) {
    if (!a) return false;
    if (a.pair) return a.pair.some(x => fightChanging(F, S, ci, x));
    if (a.heal || a.summon !== undefined) return true;
    if (a.effect) { const tv = F.turnValueFor(ci, focusGroup(F, S), a.effect, S.r, S.concOwner[ci]); return !!tv && tv.specs.some(s => s.id === a.effect && s.effect && s.effect.loseTurn === true); }
    const sp = a.spell && SIM.SPELLS[a.spell];
    if (!sp) return false;
    const e = sp.effect || {}, al = sp.allyEffect || {};
    return !!(sp.concentration || sp.heal || (sp.save && (e.loseTurn || e.attackDis || e.restrained)) || al.transform || al.attackedDis);
  }

  // A pair of choices played out (package S): the first as the turn, the second as its bonus-action choice (rounds.js action.pair).
  function playPair(F, S, ci, a, b) {
    return score(F, advance(F, clone(S), F.R, { decide: false, R: F.R, replay: (F.cfg.start || {}).replay }, { ci, action: { pair: [a, b] } }));
  }
  // The first pass's heals, for the second pass's play-outs: [{ round, ci, act }] (healing spells, and
  // heals that aren't spells: Lay on Hands, Second Wind).
  const healsChosen = res => (res.decisions || []).filter(d => d.act && (d.act.heal || (d.act.spell && (SIM.SPELLS[d.act.spell] || {}).heal)))
    .map(d => ({ round: d.round, ci: d.ci, act: d.act }));
  // The heal to replay on this turn, or null: none chosen then, it can't be cast any more (no slot, no uses, no
  // Sorcery Points for Quickened), or nobody is hurt.
  function replayedHeal(F, S, ci, replay) {
    const e = replay.find(x => x.round === S.r && x.ci === ci);
    if (!e) return null;
    const a = e.act;
    if (a.spell) {
      if (!anyCritical(F, S, ci) || !castable(F, S, ci).includes(a.spell)) return null;   // package AJ: only while someone is critical
      if (a.mm && a.mm.quickened && spLeft(F, S, ci) < 2) return null;
      return { spell: a.spell, level: a.level, mm: a.mm };
    }
    const h = F.heals[ci].find(x => x.id === a.heal);
    if (!h || (S.healLeft[ci][h.id] || 0) < (h.pool ? 0.5 : 0.05)) return null;
    return anyCritical(F, S, ci, h.onlyTypes, h.targets === "self") ? { heal: a.heal } : null;
  }

  // Block 8: summoning a pet that isn't out (its tick box off, or destroyed): the owner's action,
  // its free summon first (the drake: once a day), then a slot. It arrives with full HP.
  function summonOptions(F, S, ci) {
    return F.bodyIdx[ci].filter(k => {
      const b = F.bodies[k], sm = b.def.summon;
      if (!sm || b.def.whileBuff || bodyUp(F, S, k) > 0.95) return false;
      const slots = Object.entries(S.budget[ci]).filter(([L]) => Number(L) >= sm.slot).reduce((s, [, v]) => s + v, 0);
      return S.bodyFree[k] + slots >= 0.05;
    }).map(k => ({ summon: k, name: `Summon ${F.bodies[k].name}` }));
  }
  function summonTurn(F, S, ci, k, opts) {
    const b = F.bodies[k], up = S.actorUp === undefined ? 1 : S.actorUp;
    // Replace what's gone: the share not out, or out but destroyed.
    const gone = 1 - bodyUp(F, S, k);
    const free = Math.min(up * gone, S.bodyFree[k]);
    S.bodyFree[k] -= free;
    const a = free + takeSlots(F, S, ci, b.def.summon.slot, up * gone - free);
    // The fresh share joins at full HP (a destroyed share is replaced).
    const keep = bodyUp(F, S, k), now = keep + a;
    const fresh = freshHp(b.hp);
    if (now > 1e-12) {
      const alive = S.bodyHp[k].p.map((x, i) => (i === 0 ? 0 : x * S.bodyIn[k]));
      S.bodyHp[k].p = alive.map((x, i) => (x + a * fresh.p[i]) / now);
    }
    S.bodyIn[k] = Math.min(1, now);
    put(S, opts, S.r, F.party[ci].id, "enemies", "dealt", 0);
    put(S, opts, S.r, F.party[ci].id, "pool", "dealtPriced", 0);
    return { a };
  }

  // Help as a bonus action (Fey Gift): the ally whose next attack gains most from Advantage gets it
  // (with Spite on the creature it hits); with Hospitality (block 7) the one expected to take the
  // most attack damage, and both gain temporary HP. This character attacks without its bonus action.
  function helpTurn(F, S, ci, id, opts) {
    const h = F.helps[ci].find(x => x.id === id), key = h.pool || h.id;
    const a = Math.min(S.actorUp === undefined ? 1 : S.actorUp, S.helpLeft[ci][key] || 0);
    S.helpLeft[ci][key] -= a;
    const gk = focusGroup(F, S);
    const gain = x => { const ai = F.attackInfo(x, gk); return (ai.hasAdv ? 0 : ai.hitAdv - ai.hit) * ai.perHit; };
    const worth = h.tempHp ? x => defenceInfo(F, S, x).atkDmg * standingP(F, S, x) : gain;
    const ally = F.byDamage.filter(x => x !== ci).sort((x, y) => worth(y) - worth(x))[0];
    if (h.tempHp) { giveTemp(S, ci, h.tempHp, a, ci); giveTemp(S, ally, h.tempHp, a, ci); }
    S.helped[ally] = { a, from: ci, name: h.name, spite: !!h.spite };
    if (S.r <= F.R) { const k = `${ci}|${h.name}|${ally}|atk`; S.rescueUsed[k] = (S.rescueUsed[k] || 0) + a; }
    damageTurn(F, S, ci, opts, null, { limited: "bonus" });   // Help takes the bonus action only (package AF)
    return { a, ally };
  }

  // Package AT (AT3, AT14; Adam, 20 Dec 2026): a familiar's own action each round, taken as just before its owner's turn. A familiar can't
  // attack (Find Familiar; its save-based actions skipped too, AT answer 9): it Helps (Assist an Attack Roll: an enemy within 5 ft of it,
  // Advantage on an ally's next attack roll against that enemy) the ally whose next attack gains most, its owner included, unless Dragon's
  // Breath is on it (it breathes instead: that damage is in its owner's plan, tagged "familiar"). Worked out, not a choice the planner weighs.
  function familiarTurn(F, S, ci, opts) {
    for (const k of F.bodyIdx[ci]) {
      const b = F.bodies[k];
      if (!b.def.familiar) continue;
      let up = bodyUp(F, S, k);
      if (!(up > 1e-6)) continue;
      const p = F.P(ci, F.enc.groups[0].key), r = Math.min(S.r, F.R);
      const breath = p.turns.filter(f => f.slice(0, r).some(t => (t || "").includes("Dragon's Breath (familiar)"))).length / Math.max(1, p.turns.length);
      up *= 1 - breath * (S.conc ? S.conc[ci] : 1);
      if (!(up > 1e-6)) continue;
      const gk = focusGroup(F, S);
      const gain = x => (S.helped[x] ? 0 : (ai => (ai.hasAdv ? 0 : ai.hitAdv - ai.hit) * ai.perHit)(F.attackInfo(x, gk)) * standingP(F, S, x));
      const ally = F.byDamage.slice().sort((x, y) => gain(y) - gain(x))[0];
      if (ally === undefined || !(gain(ally) > 1e-9)) continue;
      const name = `Help (${b.name})`;
      S.helped[ally] = { a: up, from: ci, name, spite: false };
      if (S.r <= F.R) { const key = `${ci}|${name}|${ally}|atk`; S.rescueUsed[key] = (S.rescueUsed[key] || 0) + up; }
    }
  }

  // Holy Weapon's burst (package AV, AV8; Adam, 22 Dec 2026: by rule): as its turn starts, with its Bonus Action free, the caster ends the spell
  // when the burst (CON save, half on a success, on the creatures its area catches) does more than the weapon would still add over the rounds
  // left. Those that fail are Blinded, a save each turn. Worked out, not a choice the planner weighs.
  function burstTurn(F, S, ci, opts) {
    if (F.cfg.kill === "pooled") return;
    for (const x of S.allyFx.slice()) {
      const sp = SIM.SPELLS[x.spell], b = sp && sp.burst;
      if (!b || x.ci !== ci || !(E.allyUp(S, x) > 0.05)) continue;
      const free = 1 - ((F.P(ci, focusGroup(F, S)).bonusByRound || [])[Math.min(S.r, F.R) - 1] || 0), live = S.creatures.map((_, i) => i).filter(i => alive(F, S, i));
      if (!live.length || !(free > 1e-9)) continue;
      const gk = focusGroup(F, S), t = x.targets[0], add = E.roundValue(F, S, F.P(t, gk, E.weaponVariant(x.spell, x.level || sp.level)).primary) - E.roundValue(F, S, F.P(t, gk).primary);
      const keep = Math.max(1, F.R - S.r + 1) * Math.max(0, add) * standingP(F, S, t);
      const spec = { id: `${x.spell}Burst`, name: `${sp.name} (burst)`, save: b.save, repeatSave: true, magical: true, conditions: ["blinded"], effect: { advAll: true, attackDis: true } };
      const mean = (m => m.dice + m.flat)(DPR.damageMeans(b.dmg)), n = Math.max(1, Math.min(live.length, b.n - (F.cfg._aoeSpread || 0)));
      const hits = live.map(i => { const g = F.creatures[i].gk, pf = F.effectOdds(g, spec, ci, E.fxOf(F, S, i).saveMod).pf, rows = F.profs[g].rows;
        return { i, pf, v: Math.min(S.creatures[i].hp, mean * (pf + 0.5 * (1 - pf)) * rows.reduce((s, r) => s + DPR.typeMult(b.dmgType, r), 0) / rows.length) * E.reachShare(F, S, i) }; }).sort((p, q) => q.v - p.v).slice(0, n);
      if (!(hits.reduce((s, h) => s + h.v, 0) > keep)) continue;
      const u = E.allyUp(S, x) * free * (S.actorUp === undefined ? 1 : S.actorUp);
      for (const h of hits) {
        E.reactionStrike(F, S, h.i, u * h.v, ci, spec.name, opts, "spell");
        if (alive(F, S, h.i)) E.applyEffect(F, S, h.i, spec, u * h.pf * E.reachShare(F, S, h.i), ci, F.creatures[h.i].gk);
      }
      put(S, opts, S.r, F.party[ci].id, "enemies", `burst:${sp.name}`, u);
      if (S.concOwner[ci] === x.spell) S.conc[ci] *= 1 - free; else x.p *= 1 - free;
    }
  }

  // This part's names, for the others.
  Object.assign(E, {
    burstTurn, familiarTurn, fightChanging, playPair, slotted, closeCalls,
    isSlot, effectAvail, focusGroup, effectOptions, effectTurn, upcastOptions, decide, healsChosen, replayedHeal, summonOptions, summonTurn,
    helpTurn, joltShare
  });
})();
