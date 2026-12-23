// The fight engine: light: the Party page's Light setting (Bright or Dim), Dim Light and sunlight the party makes itself (package AX, 22 Dec 2026).
// One of the engine's files (sim/engine_files.js lists them in order); they share names through window.SIM._fight.
// The rulings: imports/AX_CHECKS_MAX_LIGHT_RULINGS.md (Adam: "A for all"), AX8 to AX12, questions 5 and 6.
(function () {
  "use strict";
  const E = window.SIM._fight = window.SIM._fight || { link: [] };
  // From the parts before this one.
  const { SIM, ROW } = E;

  // cfg.light: "bright" (none given) or "dim": the whole fight is in Dim Light.
  const isDim = cfg => cfg.light === "dim";
  // The chance member ci stands in Dim Light: the setting, or a feature of the party's that sheds it (allyEffect.dimLight: Twilight Sanctuary).
  function dimP(F, S, ci) {
    if (isDim(F.cfg)) return 1;
    let k = 1;
    for (const x of S.allyFx) if (x.targets.includes(ci) && ((SIM.SPELLS[x.spell] || {}).allyEffect || {}).dimLight) k *= 1 - E.allyUp(S, x);
    return 1 - k;
  }

  // Sunlight from the party's own features while they're up in its plan: Daylight Presence, Corona of Light, Holy Nimbus, Dawn.
  const SUN_BUFFS = ["brightSun", "corona", "holyNimbus", "gen:dawn"];
  // The chance the creatures are in it now: each source from its bearer's first turn (a concentration spell only while that holds and no other
  // took its place), Burst of Sunlight (Boon of Blazing Dawn) after a turn that hit, Light Bringer's own Light spell (F.sunLight: one fight a day).
  function sunP(F, S) {
    let k = 1;
    F.party.forEach((c, ci) => {
      const own = F.sunLight ? F.sunLight[ci] || 0 : 0;
      if (own > 0) k *= 1 - own;
      const acted = S.r > 1 || F.turns.findIndex(t => t.kind === "pc" && t.i === ci) < S.ti;
      if (!acted) return;
      const share = F.baseFirst(ci).buffShare, up = E.standingP(F, S, ci);
      for (const id of SUN_BUFFS) if (share[id] > 0) k *= 1 - share[id] * up * (id === "gen:dawn" ? (S.concOwner[ci] ? 0 : S.conc[ci]) : 1);
      if (c.sunBurst) { const a = F.attackInfo(ci, F.enc.groups[0].key); k *= 1 - up * (1 - (1 - a.hit) ** a.n); }
    });
    return 1 - k;
  }
  // The share of a group's stat blocks that attack at Disadvantage in sunlight (Sunlight Sensitivity and the like).
  function sunShare(F, gk) {
    const rows = F.profs[gk].rows;
    return rows.filter(r => r[ROW.sun]).length / Math.max(1, rows.length);
  }

  // Merge with Shadows (Boon of the Night Spirit): in Dim Light, a turn that leaves the Bonus Action free ends Invisible, until its next turn's
  // first action (or a Reaction before that: turns it's already used are taken off as attacks come, state.js).
  function mergeShadows(F, S, ci, action) {
    const c = F.party[ci];
    if (!c.nightSpirit) return;
    const dim = dimP(F, S, ci) * (S.actorUp === undefined ? 1 : S.actorUp);
    if (!(dim > 1e-6)) return;
    const sp = action && action.spell ? SIM.SPELLS[action.spell] : null, heal = action && action.heal ? (F.heals[ci] || []).find(h => h.id === action.heal) : null;
    const used = action && (action.help || (heal && heal.bonusAction) || (sp && (sp.bonusAction || (action.mm && action.mm.quickened))));
    const p = used ? 0 : dim * (1 - ((F.P(ci, F.enc.groups[0].key).bonusByRound || [])[Math.min(S.r, F.R) - 1] || 0));
    if (p > 1e-6) S.allyFx.push({ ci, spell: "mergeWithShadows", targets: [ci], p, stamp: S.r * 1000 + S.ti });
  }

  Object.assign(E, { isDim, dimP, sunP, sunShare, mergeShadows });
})();
