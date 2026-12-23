// The builder's ability scores (Adam, 23 Dec 2026): point costs, array swaps and the background's increase.
// python tools/probe.py tools/builder_scores_test.js --page=builder.html ; every line should say true. It leaves the draft as it found it.
const draft = localStorage.getItem(DRAFT), out = {}, by = id => document.getElementById(id);
const put = (id, v) => { const e = by(id); e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); };
const vals = () => ABILS.map(a => by(`ab-${a}`).value).join(), left = () => document.querySelector(".abs .left").textContent;
const ok = (name, pass) => { out[name] = pass === true ? true : `FAILED: ${vals()} | ${(document.querySelector(".abs .left") || {}).textContent}`; };
try {
  by("new").click();
  ok("a new character has spent all 27", left() === "0 of 27 points left" && ABILS.every(a => by(`abUp-${a}`).disabled));
  by("abDown-str").click();
  ok("15 to 14 gives back 2", vals() === "14,14,13,12,10,8" && left() === "2 of 27 points left");
  ok("the buttons say the cost of the next step", /cost 2/.test(by("abUp-con").textContent) && /cost 1/.test(by("abUp-int").textContent) && /back 1/.test(by("abDown-con").textContent) && by("abDown-cha").disabled);
  by("abUp-dex").click();
  ok("14 to 15 costs 2, and 15 is the highest", vals() === "14,15,13,12,10,8" && left() === "0 of 27 points left" && /highest/.test(by("abUp-dex").textContent));
  put("ab-cha", 15); ok("typing past the budget says by how much", /^9 over/.test(left()));
  put("ab-cha", 17); ok("a score point buy can't give is named", /CHA 17/.test(left()));
  put("abilityMethod", "standardArray"); ok("the array shows what's free", /Not used yet: 8/.test(left()) && document.querySelector(".pool .free").textContent === "8 free" && vals() === "14,15,13,12,10,17");
  by("abSort").click(); ok("fitting to the array keeps the order", vals() === "13,14,12,10,8,15" && !by("abSort"));
  put("ab-str", 10); ok("choosing a used number swaps", vals() === "10,14,12,13,8,15");
  put("background", Object.keys(BGS).find(k => BGS[k].name === "Soldier")); put("bgPattern", "111"); put("ab-str", 15);
  ok("a swap leaves the background's increases in place", vals() === "15,14,12,13,8,10" && ABILS.map(a => S.abilities[a]).join() === "16,15,13,13,8,10");
} finally { if (draft === null) localStorage.removeItem(DRAFT); else localStorage.setItem(DRAFT, draft); }
return out;
