// The fight engine: ability checks: escapes on both sides, creatures' grapples on members, and the check stabilising takes (package AX, 22 Dec 2026).
// One of the engine's files (sim/engine_files.js lists them in order); they share names through window.SIM._fight.
// The rulings: imports/AX_CHECKS_MAX_LIGHT_RULINGS.md (Adam: "A for all"), AX1 to AX4.
(function () {
  "use strict";
  const E = window.SIM._fight = window.SIM._fight || { link: [] };
  // From the parts before this one.
  const { ROW } = E;

  // The chance to reach dc on a d20 with bonus b: no automatic success or failure on a check. adv, dis: chances of each (both: a plain roll).
  // reliable: a roll under 10 counts as 10 (Reliable Talent); least: the total is never lower (Indomitable Might). die: that many sides added.
  function checkChance(b, dc, { adv = 0, dis = 0, reliable = false, least = -Infinity, die = 0 } = {}) {
    if (die > 0) { let s = 0; for (let k = 1; k <= die; k++) s += checkChance(b + k, dc, { adv, dis, reliable, least }); return s / die; }
    if (least >= dc || (reliable && 10 + b >= dc)) return 1;
    const p = Math.max(0, Math.min(1, (21 - (dc - b)) / 20)), a = adv * (1 - dis), d = dis * (1 - adv);
    return (1 - a - d) * p + a * (1 - (1 - p) ** 2) + d * p * p;
  }

  // ---------- creatures (AX1) ----------
  // The chance a creature (its row) fails a check to escape: kind "ath" STR (Athletics), "grapple" the better of that and DEX (Acrobatics).
  // A row with no check numbers (made by hand) uses the STR and DEX saves. cut: a die taken off the roll (Cutting Words).
  const checkOf = (row, k) => (row[ROW[k]] !== undefined ? row[ROW[k]] : row[k === "ath" ? ROW.str : ROW.dex]);
  function escapeFail(row, kind, dc, dis = 0, cut = 0) {
    const one = k => {
      if (!cut) return 1 - checkChance(checkOf(row, k), dc, { dis });
      let s = 0; for (let n = 1; n <= cut; n++) s += 1 - checkChance(checkOf(row, k) - n, dc, { dis });
      return s / cut;
    };
    return kind === "grapple" ? Math.min(one("ath"), one("acr")) : one("ath");
  }
  // The chance creature i is under another member's Hex (on STR, as it's held), which gives its STR checks Disadvantage: on the party's focus only.
  function hexedP(F, S, i, ci) {
    if (F.cfg.kill === "pooled" || E.focusOf(F, S) !== i) return 0;
    return F.party.reduce((m, c, k) => {
      const sh = k === ci ? 0 : F.baseFirst(k).buffShare["gen:hex"] || 0;
      return sh > 0 && !S.concOwner[k] ? Math.max(m, sh * S.conc[k] * E.standingP(F, S, k)) : m;
    }, 0);
  }
  // An effect creature i ends with its action and a check, on a share (rate) of its turns: { repeat: the chance it's still held after one,
  // esc: { p: the chance the check gets it out, cut: how much of that the Bard's die undoes } }.
  function escapeOdds(F, S, i, ci, kind, dc, rate, adv = 0) {
    const rows = F.profs[F.creatures[i].gk].rows, dis = hexedP(F, S, i, ci), n = Math.max(1, rows.length);
    const pf = cut => rows.reduce((s, r) => s + escapeFail(r, kind, dc, dis, cut), 0) / n, base = pf(0);
    const kept = adv ? base * base : base;
    const b = F.party.findIndex(c => c.cuttingDie > 0), cut = b >= 0 ? rate * Math.max(0, pf(F.party[b].cuttingDie) - base) : 0;
    return { repeat: 1 - rate * (1 - kept), esc: { p: rate * (1 - kept), cut } };
  }
  // Cutting Words on a creature's escape from the party's hold (question 3, "A"): the Reaction and a Bardic die, once the check has succeeded,
  // while the Bard has dice to spare (one kept back for its other uses this fight). Returns the chance it keeps x on creature i.
  function cutEscape(F, S, i, x, opts) {
    const b = F.party.findIndex(c => c.cuttingDie > 0);
    if (b < 0 || !x.esc || !(x.esc.cut > 1e-9)) return 0;
    const want = E.liveP(S, x) * x.esc.p, spare = Math.max(0, ((S.res[b] || {}).bardic || 0) - 1);
    const u = Math.min(want, spare, E.standingP(F, S, b) * Math.max(0, 1 - ((S.rd && S.rd.busy) ? S.rd.busy[b] : 0)));
    if (!(u > 1e-9)) return 0;
    S.res[b].bardic -= u; if (S.rd && S.rd.busy) S.rd.busy[b] += u;
    const kept = x.esc.cut * u / want;
    E.put(S, opts, S.r, F.party[b].id, F.creatures[i].id, "cutEscape", kept * E.liveP(S, x));
    return kept;
  }

  // ---------- members (AX2, AX3) ----------
  // A member's checks from its sheet (builds/skills.js: proficiency, Expertise, Jack of All Trades, Reliable Talent, Remarkable Athlete, feats);
  // a build with no sheet: the bare modifiers. might: Indomitable Might (Barbarian 18), its STR score the least a STR check totals.
  function memberChecks(build, level, vars) {
    const plain = k => ({ bonus: vars[k] || 0, adv: false, reliable: false });
    const out = { athletics: plain("str"), acrobatics: plain("dex"), medicine: plain("wis"), might: 0 };
    if (!build.sheet || !window.DPR_SKILL_SCORE) return out;
    const sh = window.DPR_SKILL_SCORE.character(build.sheet, level);
    for (const k of ["athletics", "acrobatics", "medicine"]) out[k] = { bonus: sh.skills[k].bonus, adv: !!sh.skills[k].adv, reliable: !!sh.skills[k].reliable };
    if (sh.k.n.barbarian >= 18) out.might = sh.k.sc.str;
    return out;
  }
  // The chance member ci passes a check on `skill`: Rage's Advantage on STR checks (its share of fights), Poisoned's and Frightened's Disadvantage.
  function memberCheck(F, S, ci, skill, dc, die = 0) {
    const c = F.party[ci], k = c.checks[skill], str = skill === "athletics";
    const rage = str ? F.baseFirst(ci).buffShare.rage || 0 : 0;
    return checkChance(k.bonus, dc, { adv: k.adv ? 1 : rage, dis: E.condP(S, ci, ["poisoned", "frightened"]), reliable: k.reliable, least: str && c.checks.might ? c.checks.might : -Infinity, die });
  }
  // The same with Tactical Mind (Fighter 2; question 3, "A"): a failed check gets 1d10 more for a use of Second Wind, kept when it still fails;
  // only from uses to spare (one kept back for its healing). a: the chance the check is made at all. skills: the better one is used.
  function tryCheck(F, S, ci, skills, dc, a) {
    const best = skills.map(k => [k, memberCheck(F, S, ci, k, dc)]).sort((x, y) => y[1] - x[1])[0], p = best[1];
    if (!F.party[ci].tacticalMind || !(a > 1e-9)) return p;
    const left = S.healLeft[ci], spare = Math.max(0, ((left || {}).secondWind || 0) - 1), more = memberCheck(F, S, ci, best[0], dc, 10) - p;
    const u = Math.min(spare, a * more);
    if (!(u > 1e-9)) return p;
    left.secondWind -= u;
    return p + u / a;
  }

  // Creatures' grapples: S.hold[ci] = { creature: { g, r, dc, inc } }: the chance creature i has member ci Grappled (g), and Restrained with it (r);
  // away: set while the member plays the turn of the share that wasn't Restrained (escapeTurn).
  // Grappled: Disadvantage on attacks against anyone else, so it fights its grappler (turns_party.js). Restrained: as the condition.
  const each = (S, ci, f) => { const h = S.hold && S.hold[ci]; if (h) for (const i of Object.keys(h)) if (S.creatures[i].alive) f(h[i], Number(i)); };
  const partOf = h => (h.away ? { r: 0, g: Math.max(0, h.g - h.r) / Math.max(1e-9, 1 - h.r) } : h);
  function heldP(S, ci, key) { let k = 1; each(S, ci, h => { k *= 1 - partOf(h)[key]; }); return 1 - k; }
  // The creatures holding ci with only a Grapple: [[creature, chance]].
  function grapplers(S, ci) { const out = []; each(S, ci, (h, i) => { const x = partOf(h), g = x.g - x.r; if (g > 1e-6) out.push([i, g]); }); return out; }
  // Creature i grapples ci with chance p (its hit and any save already in), Restrained with it in the share cd.restrained. One member at a time.
  function grab(F, S, i, ci, p, cd, opts) {
    const others = S.hold.reduce((s, h, k) => s + (k !== ci && h && h[i] ? h[i].g : 0), 0), q = p * Math.max(0, 1 - others);
    if (!(q > 1e-9)) return;
    const all = S.hold[ci] || (S.hold[ci] = {}), h = all[i] || (all[i] = { g: 0, r: 0, dc: cd.escape || 10, inc: 0 });
    // Restrained too, unless the member can't be (its own immunity, an ally's spell).
    const rs = (cd.restrained || 0) * E.condLand(F, S, ci, F.party[ci], "restrained", { hit: 0, save: 0, saves: {}, repeat: 0, magic: 0 }, F.profs[F.creatures[i].gk], 1).p;
    const add = (1 - h.g) * q;
    h.g += add; h.r += add * rs;
    E.put(S, opts, S.r, F.creatures[i].id, F.party[ci].id, "cond:grappled", add);
    if (rs > 0) E.put(S, opts, S.r, F.creatures[i].id, F.party[ci].id, "cond:restrained", add * rs);
  }
  // A grapple ends when its grappler is Incapacitated (or gone: a dead one's no longer counts).
  function looseGrip(S, i, incap) {
    for (const h of S.hold || []) if (h && h[i] && incap > h[i].inc + 1e-9) {
      const k = (1 - incap) / Math.max(1e-9, 1 - h[i].inc); h[i].inc = incap; h[i].g *= k; h[i].r *= k;
    }
  }
  // Question 2 ("A"): Restrained by a creature's grapple, a member spends its action on the check when getting out is worth more than the turn:
  // the attacks on it lose their Advantage and its own their Disadvantage, for the rounds the grapple would still last. The share of the turn
  // it takes comes back (rounds.js plays what works without an action); the rest of the turn is that of a member who isn't Restrained.
  function escapeTurn(F, S, ci, opts) {
    if (!(S.actorUp > 1e-6) || F.cfg.kill === "pooled") return 0;
    let i = -1, h = null;
    each(S, ci, (x, k) => { if (x.r > 1e-3 && (!h || x.r > h.r)) { h = x; i = k; } });
    if (!h) return 0;
    const c = F.party[ci], gk = F.creatures[i].gk, info = E.defenceInfo(F, S, ci), r = Math.min(S.r, F.R);
    const dc = h.dc, ok = Math.max(...["athletics", "acrobatics"].map(k => memberCheck(F, S, ci, k, dc)));
    const val = v => E.roundValue(F, S, F.P(ci, gk, v).primary), own = val(E.VARIANTS.base), bad = val(E.VARIANTS.dis);
    // Rounds it would last: to the end of the fight's window, the grappler as likely to drop in one round as another.
    const left = Math.max(1, F.R - r + 1), lasts = (left + 1) / 2;
    const gain = ok * (Math.max(0, info.atkDmgAdv - info.atkDmg) * F.wKeep * lasts + Math.max(0, own - bad) * F.wDeal * (lasts - 1));
    const cost = Math.max(0, bad - val(E.lostActionVariant(r, false))) * F.wDeal;
    if (!(gain > cost)) return 0;
    const up = S.actorUp, a = up * h.r, got = tryCheck(F, S, ci, ["athletics", "acrobatics"], dc, a) * a;
    E.put(S, opts, S.r, c.id, F.creatures[i].id, "escapeTry", a);
    E.put(S, opts, S.r, c.id, F.creatures[i].id, "escaped", got);
    h.after = { r: Math.max(0, h.r - got), g: Math.max(0, h.g - got) };
    h.away = true;
    S.actorUp = up - a;
    return a;
  }
  // The turn is over: the holds as the escapes left them.
  const endEscape = (S, ci) => { const h = S.hold && S.hold[ci]; if (h) for (const x of Object.values(h)) if (x.away) { x.r = x.after.r; x.g = x.after.g; delete x.away; delete x.after; } };

  Object.assign(E, { checkChance, escapeFail, escapeOdds, cutEscape, memberChecks, memberCheck, tryCheck, heldP, grapplers, grab, looseGrip, escapeTurn, endEscape });
})();
