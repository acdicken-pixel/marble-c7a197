// The fight engine: death: death saves, failures at 0 HP, stabilising, and the features about dying (package AW, 22 Dec 2026).
// One of the engine's files (sim/engine_files.js lists them in order); they share names through window.SIM._fight.
// The rulings: imports/AW_DEATH_SAVES_RULINGS.md (Adam: "A for all").
(function () {
  "use strict";
  const E = window.SIM._fight = window.SIM._fight || { link: [] };
  // From the parts before this one.
  const {
    A, HP_STEPS, SIM, allySave, allyUp, applyEffect, auraOn, blessP, damageTurn, giveHeal, healHp, hpLeft, liveDown, put, raiseDown, reactionStrike, rolling,
    standingP, takeDown
  } = E;

  // A member at 0 HP (hp.js): h.ds[3 s + f] is the chance it has s successes and f failures, h.ds[9] Stable, h.dead the chance it is dead;
  // together they are h.p[0]. A death save as its turn starts: 10 or more a success (three: Stable), less a failure (three: dead), a 1 two
  // failures, a 20 back at 1 HP.
  // The chances of one d20 roll's results: { up, good, bad, bad2 }. critOn: rolls that count as a 20 (Survivor: 18); healOn: rolls that
  // bring it back at 1 HP as well (Cling to Life: 16); luck: a 1 is rolled again (Halfling).
  function saveOdds({ adv = 0, dis = 0, bonus = 0, critOn = 20, healOn = 21, luck = false } = {}) {
    const face = new Array(21).fill(0);
    for (let n = 1; n <= 20; n++) face[n] = 1 / 20 + (luck && n > 1 ? 1 / 400 : 0);
    if (luck) face[1] = 1 / 400;
    const below = []; let c = 0;
    for (let n = 1; n <= 20; n++) { below[n] = c; c += face[n]; }
    const a = adv * (1 - dis), d = dis * (1 - adv), out = { up: 0, good: 0, bad: 0, bad2: 0 }, top = Math.min(critOn, healOn);
    for (let n = 1; n <= 20; n++) {
      const upTo = below[n] + face[n], best = upTo * upTo - below[n] * below[n], worst = (1 - below[n]) ** 2 - (1 - upTo) ** 2;
      const p = (1 - a - d) * face[n] + a * best + d * worst;
      // A bonus that isn't whole (Bless's average, an aura in reach part of the time) counts as the chance it lifts the roll to 10.
      const lift = Math.max(0, Math.min(1, n + bonus - 9));
      if (n >= top) out.up += p; else if (n === 1) out.bad2 += p; else { out.good += p * lift; out.bad += p * (1 - lift); }
    }
    return out;
  }
  // One save for the share still rolling. Returns { up, passed, died }.
  function saveStep(h, odds) {
    const ds = h.ds, next = new Array(10).fill(0), out = { up: 0, passed: 0, died: 0 };
    if (!ds) return out;
    next[9] = ds[9];
    for (let s = 0; s < 3; s++) for (let f = 0; f < 3; f++) {
      const x = ds[3 * s + f];
      if (!(x > 0)) continue;
      out.up += x * odds.up;
      next[s === 2 ? 9 : 3 * (s + 1) + f] += x * odds.good; out.passed += x * odds.good;
      if (f === 2) out.died += x * odds.bad; else next[3 * s + f + 1] += x * odds.bad;
      if (f >= 1) out.died += x * odds.bad2; else next[3 * s + 2] += x * odds.bad2;
    }
    h.ds = next; h.dead = (h.dead || 0) + out.died;
    if (out.up > 0) { h.p[0] -= out.up; h.p[1] += out.up; }   // 1 HP: the lowest standing step
    return out;
  }
  // Damage at 0 HP, with chance q: a failure; a Stable member starts again with that failure. Returns the chance it died of it.
  function failStep(h, q) {
    const ds = h.ds; let died = 0;
    if (!ds || !(q > 0)) return 0;
    for (let s = 0; s < 3; s++) {
      died += ds[3 * s + 2] * q; ds[3 * s + 2] *= 1 - q;
      for (let f = 1; f >= 0; f--) { const x = ds[3 * s + f] * q; ds[3 * s + f] -= x; ds[3 * s + f + 1] += x; }
    }
    const st = ds[9] * q; ds[9] -= st; ds[1] += st;
    h.dead = (h.dead || 0) + died;
    return died;
  }
  // The odds of member k's death saves now: its own features and an ally's (build.deathSaves), the spells on it (allyEffect.deathAdv), and
  // what adds to any save: Bless and an ally's Aura of Protection (its own aura is off while it's Unconscious).
  function oddsFor(F, S, k) {
    const c = F.party[k];
    let keep = 1, dis = 0, critOn = 20, healOn = 21;
    F.party.forEach((h, hi) => (h.deathSaves || []).forEach(x => {
      if (hi === k ? x.others : !x.party && !x.others) return;
      const up = (x.whileBuff ? F.baseFirst(hi).buffShare[x.whileBuff] || 0 : 1) * (hi === k ? 1 : standingP(F, S, hi));
      if (x.adv) keep *= 1 - up;
      if (x.dis) dis = 1 - (1 - dis) * (1 - up);
      if (x.critOn && hi === k) critOn = Math.min(critOn, x.critOn);
      if (x.healOn && hi === k) healOn = Math.min(healOn, x.healOn);
    }));
    for (const x of S.allyFx) if (x.targets.includes(k) && ((SIM.SPELLS[x.spell] || {}).allyEffect || {}).deathAdv) keep *= 1 - allyUp(S, x);
    return saveOdds({ adv: 1 - keep, dis, bonus: auraOn(F, c) + 2.5 * blessP(F, S, k) + allySave(S, k) - ((S.selfSave || [])[k] || 0), critOn, healOn, luck: c.halflingLuck });
  }
  // This fight's share of a once-a-day feature (Searing Vengeance, Strength before Death, Defy Death), kept once it's first asked for.
  const dayUse = (F, S, key, ci) => { S.deathUse = S.deathUse || {}; const k = `${key}|${ci}`; if (S.deathUse[k] === undefined) S.deathUse[k] = 1 / Math.max(1, F.fights); return S.deathUse[k]; };
  const spend = (S, key, ci, u) => { S.deathUse[`${key}|${ci}`] = Math.max(0, S.deathUse[`${key}|${ci}`] - u); };
  const healed = (F, S, opts, from, k, name, got) => { S.healed[k] += got; put(S, opts, S.r, F.party[from].id, F.party[k].id, `healed:${name}`, got); };

  // As member k's turn starts, for the share of it at 0 HP. Whatever brings it back lets it take this turn.
  function deathTurn(F, S, k, opts) {
    const h = S.hp[k], c = F.party[k];
    if (!(liveDown(h) > 1e-9) || !h.ds) return;
    // Aura of Life (AW14): 1 HP at the start of its turn in the aura.
    for (const x of S.allyFx) if (x.targets.includes(k) && ((SIM.SPELLS[x.spell] || {}).allyEffect || {}).wakes) healed(F, S, opts, x.ci, k, SIM.SPELLS[x.spell].name, raiseDown(h, liveDown(h) * allyUp(S, x), 1));
    // Searing Vengeance (AW8): once a day, as it (or an ally) is about to roll: half its HP back, and each creature near it (every one that
    // fights in melee) takes 2d8 + CHA radiant and is Blinded until the end of this turn.
    F.party.forEach((w, wi) => {
      if (!w.searingVengeance) return;
      const u = Math.min(rolling(h), dayUse(F, S, "vengeance", wi) * (wi === k ? 1 : 1 - (S.hp[wi].dead || 0)));
      if (!(u > 1e-9)) return;
      spend(S, "vengeance", wi, u);
      healed(F, S, opts, wi, k, "Searing Vengeance", raiseDown(h, u, h.max / 2, true));
      if (F.cfg.kill === "pooled") return;
      S.creatures.forEach((e, i) => {
        if (!e.alive || F.creatures[i].role === "artillery") return;
        const prof = F.profs[F.creatures[i].gk], k2 = prof.rows.reduce((s, row) => s + DPR.typeMult("radiant", row), 0) / prof.rows.length;
        reactionStrike(F, S, i, u * w.searingVengeance * k2, wi, "Searing Vengeance", opts);
        if (e.alive) applyEffect(F, S, i, { id: "searingVengeance", name: "Searing Vengeance", effect: { advAll: true, attackDis: true } }, u, wi, F.creatures[i].gk);
      });
    });
    const res = saveStep(h, oddsFor(F, S, k));
    if (res.died > 0) put(S, opts, S.r, c.id, c.id, "died", res.died);
    if (res.up > 0) { S.healed[k] += res.up * h.max / HP_STEPS; put(S, opts, S.r, c.id, c.id, "deathSaveUp", res.up); }
    // Defy Death (AW11, Undying Warlock 6): once a day, on a success, 1d8 + CON back.
    if (c.defyDeath && res.passed > 1e-9) {
      const u = Math.min(res.passed, liveDown(h), dayUse(F, S, "defy", k));
      if (u > 1e-9) { spend(S, "defy", k, u); healed(F, S, opts, k, k, "Defy Death", raiseDown(h, u, c.defyDeath)); }
    }
  }
  // Searing Vengeance's Blinded ends with the turn it began on.
  const endDeathTurn = S => { for (const e of S.creatures) if (e.fx.some(x => x.spell === "searingVengeance")) e.fx = e.fx.filter(x => x.spell !== "searingVengeance"); };

  // The chance someone else could still heal member k: a healing spell or feature not used up, or an aura that heals.
  function canHeal(F, S, k) {
    let none = 1;
    F.party.forEach((c, j) => {
      if (j === k) return;
      let left = F.heals[j].reduce((s, h) => s + (h.targets === "self" ? 0 : h.pool ? Math.min(1, S.healLeft[j][h.id] || 0) : S.healLeft[j][h.id] || 0), 0);
      for (const id of F.allowed[j]) {
        const sp = SIM.SPELLS[id];
        if (!sp.heal || sp.betweenFights || sp.beforeFight || (S.cast[j].includes(id) && !sp.everyTurn)) continue;
        left += c.featureCost[id] ? E.featureLeft(F, S, j, id) : id in S.seat[j] ? S.seat[j][id]
          : Object.entries(S.budget[j]).filter(([L]) => Number(L) >= sp.level).reduce((s, [, n]) => s + n, 0) + ((S.arma[j] || {})[id] || 0);
      }
      none *= 1 - Math.min(1, left) * standingP(F, S, j);
    });
    for (const x of S.allyFx) { const ae = (SIM.SPELLS[x.spell] || {}).allyEffect || {}; if (ae.healEachTurn || (ae.wakes && x.targets.includes(k))) none *= 1 - allyUp(S, x); }
    return 1 - none;
  }
  const spareOf = c => (c.build.spells || []).some(r => (r.id || r) === "spareTheDying" && ((r.minLevel || 1) <= c.vars.level));
  // Stabilising (question 3): on member ci's turn, for a downed ally with two failures whom nobody can heal: Spare the Dying, or the Help
  // action's DC 10 Medicine check (its sheet's bonus, Tactical Mind: checks.js, package AX; a Healer's kit needs no check). Someone acting before that ally's next turn who knows
  // Spare the Dying is left to do it. It takes the action of that share of the turn (returned: rounds.js plays what's left of it); a Grave Cleric's Spare the Dying the Bonus Action only.
  function stabiliseTurn(F, S, ci, opts) {
    if (!(S.actorUp > 1e-6)) return 0;
    const c = F.party[ci], mine = spareOf(c); let spent = 0;
    F.party.forEach((_, k) => {
      const h = S.hp[k];
      if (k === ci || !h.ds) return;
      const two = h.ds[2] + h.ds[5] + h.ds[8];
      if (!(two > 1e-4)) return;
      let need = two * (1 - canHeal(F, S, k));
      if (!mine) for (let n = 1; n < F.turns.length; n++) {
        const t = F.turns[(S.ti + n) % F.turns.length];
        if (t.kind !== "pc") continue;
        if (t.i === k) break;
        if (spareOf(F.party[t.i])) need *= 1 - standingP(F, S, t.i);
      }
      if (!(need > 1e-4)) return;
      const up = S.actorUp, a = need * up, ok = mine || c.battleMedic > 0 ? 1 : E.tryCheck(F, S, ci, ["medicine"], 10, a), q = a * ok / two;
      for (const i of [2, 5, 8]) { const x = h.ds[i] * q; h.ds[i] -= x; h.ds[9] += x; }
      put(S, opts, S.r, c.id, F.party[k].id, "stabilised", a * ok);
      if (mine && c.defyDeath) { const u = Math.min(a, dayUse(F, S, "defy", ci)); spend(S, "defy", ci, u); healed(F, S, opts, ci, ci, "Defy Death", healHp(S.hp[ci], c.defyDeath, u)); }
      if (mine && c.returnToLife) return;
      S.actorUp = up - a; spent += a;
    });
    return spent;
  }

  // Areas that catch a downed member (question 2: nobody aims at one): what creature prof's turn, taken with chance act, brings on member k,
  // whose share of the creature's aim would be w were it standing. A round of its save damage that is an area is one area action on
  // A.areaAtDowned's two targets: the chance it is caught is that share of its turn, twice its share of the aim.
  const areaCatch = (prof, role, act, w) => { const v = A.areaAtDowned.value; return Math.min(1, act * (1 - prof.attackShareFor(role)) * v.share * Math.min(1, v.targets * w)); };

  // The chance member k's Reaction is still free as someone drops. Its uses this round are spread over the round, so half of them have come
  // by then on average; from there it is kept for this (worth far more than the Reaction's other uses).
  const reactFree = (S, k) => 1 - 0.5 * Math.min(1, S.rd && S.rd.busy ? S.rd.busy[k] : 0);
  // As member ci drops (res: takeDamage's result), before its concentration goes.
  // Revivification (AW12, Zealot 14): in its Rage of the Gods form, a Reaction and a use of Rage: someone about to drop has as many HP as
  // the Zealot's level instead. The form is up in one fight a day, with every Rage use the day has to spare.
  function onDrop(F, S, ci, res, opts) {
    if (!(res.dropped > 1e-9)) return;
    F.party.forEach((z, zi) => {
      if (!z.revivification || !(res.dropped > 1e-9)) return;
      const base = F.baseFirst(zi), form = base.buffShare.rageOfTheGods || 0;
      S.revLeft = S.revLeft || F.party.map(() => null);
      if (S.revLeft[zi] === null) S.revLeft[zi] = form * F.fights * Math.max(0, (F.resPerFight[zi].rage || 0) - ((base.spend || {}).rage || 0));
      const u = Math.min(S.revLeft[zi], res.dropped * form * (zi === ci ? 1 : standingP(F, S, zi)) * reactFree(S, zi));
      if (!(u > 1e-9)) return;
      S.revLeft[zi] -= u; if (S.rd && S.rd.busy) S.rd.busy[zi] = Math.min(1, S.rd.busy[zi] + u);
      takeDown(S.hp[ci], u, res.killed / res.dropped, z.revivification);
      res.lost = Math.max(0, res.lost - u * z.revivification); res.killed *= 1 - u / res.dropped; res.dropped -= u;
      put(S, opts, S.r, z.id, F.party[ci].id, "revivification", u);
    });
  }
  // Strength before Death (AW10, Samurai 18): once a day, dropping but not killed outright: its Reaction for an extra turn at once.
  function lastTurn(F, S, ci, res, opts) {
    const c = F.party[ci], v = res.dropped - res.killed;
    if (!c.strengthBeforeDeath || !(v > 1e-9) || S.skipDamage || hpLeft(F, S) <= 1e-9) return;
    const u = Math.min(v, dayUse(F, S, "samurai", ci)) * reactFree(S, ci);
    if (!(u > 1e-9)) return;
    spend(S, "samurai", ci, u); if (S.rd && S.rd.busy) S.rd.busy[ci] = Math.min(1, S.rd.busy[ci] + u);
    put(S, opts, S.r, c.id, c.id, "extraTurn", u);
    const up = S.actorUp; S.actorUp = u;
    try { damageTurn(F, S, ci, opts); } finally { S.actorUp = up; }
  }

  // The end of a fight. Those at 0 HP are stabilised by whoever is up (AW4: the day model); in the share where nobody else is, the saves go
  // on to their end: Stable, back at 1 HP, or dead (AW5).
  function finishDeaths(F, S) {
    if (!F.on) return;
    const down = S.hp.map(h => h.p[0]);
    S.hp.forEach((h, k) => {
      const alone = down.reduce((s, x, j) => (j === k ? s : s * x), 1);
      if (!h.ds || !(alone > 1e-9) || !(liveDown(h) > 1e-12)) return;
      const odds = oddsFor(F, S, k), side = { max: h.max, p: new Array(HP_STEPS + 1).fill(0), dead: 0, ds: h.ds.map(x => x * alone), pc: true };
      side.p[0] = side.ds.reduce((s, x) => s + x, 0);
      h.ds = h.ds.map(x => x * (1 - alone)); h.p[0] -= side.p[0];
      for (let n = 0; n < 60 && rolling(side) > 1e-12; n++) saveStep(side, odds);
      side.p.forEach((x, i) => { h.p[i] += x; });
      side.ds.forEach((x, i) => { h.ds[i] += x; }); h.dead = (h.dead || 0) + side.dead;
    });
  }

  // What a creature's damage spell really deals on this party, as a share of what it would if everything hit and nobody saved (AW15, in
  // place of package AV's assumed 75%): its spell attacks at its hit chance, its spells' saves with half damage on a success, by whom it aims at.
  function spellLands(F, prof, role, w) {
    const f = prof.attackShareFor(role), sp = prof.spellShare, a = f * sp.a, s = (1 - f) * sp.s, sw = F.party.reduce((t, _, k) => t + (w[k] || 0), 0);
    if (!(a + s > 1e-9) || !(sw > 1e-9)) return 0;
    return F.party.reduce((t, c, k) => {
      if (!(w[k] > 0)) return t;
      const at = DPR.hitChances(prof.attackBonus, c.ac, 20, "normal"), aura = auraOn(F, c), bs = F.baseFirst(k).buffShare;
      const hit = at.p + (c.noCrit ? 0 : at.c * A.critDiceShare.value);
      const sv = Object.entries(prof.saveMix).reduce((q, [ab, share]) => {
        const pf = DPR.saveFail(prof.saveDC, c.saves[ab] + aura, c.advSaves.includes(ab), c.halflingLuck);
        return q + share * (c.evasion && ab === "dex" ? 0.5 * pf : 0.5 + 0.5 * pf);
      }, 0);
      const type = Object.entries(prof.typeMix).reduce((q, [ty, x]) => q + x * E.typeMult(c, ty, bs), 0);
      return t + w[k] / sw * type * (a * hit + s * sv) / (a + s);
    }, 0);
  }

  // This part's names, for the others.
  Object.assign(E, {
    saveOdds, saveStep, failStep, oddsFor, deathTurn, endDeathTurn, canHeal, stabiliseTurn, areaCatch, onDrop, lastTurn, finishDeaths, spellLands
  });
})();
