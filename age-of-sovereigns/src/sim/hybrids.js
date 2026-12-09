// ASP-11: hybrid techniques. Where two fields meet (engineering and evocation, medicine and divine
// magic, agriculture and druidism...) a realm that knows both parents sees the connection: the hybrid
// appears among its discoveries and is studied like one. The first court in the world to master a
// hybrid is remembered for it, and a realm of three or more is called a realm of many arts (+1 Unity
// a month for each hybrid past the second, kept in civ.rb-like form on civ.hb and read by bonus.js).
// Hybrid techniques are never offered in the ordinary way, so they reward the unusual realm: the
// forge-lords who also bind the elements, the druid-kings who rotate their crops.
import { TECHS } from './data.js';
import { log } from './sim.js';
import { chronicle } from './legacy.js';
import { hiddenTech } from './catalogue.js';

export const HYBRID = { manyArts: 3, unityPer: 0.5 };
export const hybridIds = () => Object.keys(TECHS).filter(id => TECHS[id].hybrid);
export const hybridsKnown = (civ) => hybridIds().filter(id => civ.known[id]);

export function monthlyHybrids(state) {
  state.hybridFirst ||= {};
  for (const civ of state.civs) {
    if (civ.fallen) continue;
    for (const id of hybridIds()) {
      const H = TECHS[id];
      if (civ.known[id]) {
        if (state.hybridFirst[id] == null) {
          state.hybridFirst[id] = civ.id;
          chronicle(state, civ, 'invention', `First in the world: ${H.label}`, `${civ.short} is the first realm in the world to master ${H.label.toLowerCase()}, where ${TECHS[H.hybrid[0]].label.toLowerCase()} meets ${TECHS[H.hybrid[1]].label.toLowerCase()}.`, {});
          for (const o of state.civs) if (o.id !== civ.id && !o.fallen) log(state, o.id, `Word comes from ${civ.short}: its masters have made ${H.label.toLowerCase()}.`);
        }
        continue;
      }
      if (!H.hybrid.every(r => civ.known[r])) continue;
      civ.discoveries ||= [];
      if (civ.discoveries.some(d => d.tech === id)) continue;
      civ.discoveries.push({ tech: id, evidence: `hybrid:${id}`, costMult: 1, day: state.day, route: 'hybrid' });
      log(state, civ.id, `Your scholars see where ${TECHS[H.hybrid[0]].label.toLowerCase()} meets ${TECHS[H.hybrid[1]].label.toLowerCase()}: ${H.label} can be studied (${H.field}).`, true);
    }
    const n = hybridsKnown(civ).length;
    civ.hb = n >= HYBRID.manyArts ? { unity: Math.round((n - HYBRID.manyArts + 1) * HYBRID.unityPer * 100) / 100 } : null;
    if (n >= HYBRID.manyArts && civ.manyArts == null) {
      civ.manyArts = state.day;
      chronicle(state, civ, 'invention', 'A Realm of Many Arts', `With ${hybridsKnown(civ).map(id => TECHS[id].label.toLowerCase()).join(', ')}, ${civ.short} is a realm where the arts meet: its people take pride in it (+Unity).`, {});
    }
  }
}

// the knowledge screen: the meetings of arts that the realm can glimpse. A hybrid is named once both
// parents are known; with one parent known and the other visible, it shows as a question.
export function hybridHints(civ) {
  const out = [];
  for (const id of hybridIds()) {
    const H = TECHS[id], [a, b] = H.hybrid;
    const ka = !!civ.known[a], kb = !!civ.known[b];
    if (civ.known[id]) { out.push({ id, state: 'known', a, b }); continue; }
    if (ka && kb) { out.push({ id, state: 'open', a, b }); continue; }
    if ((ka && !hiddenTech(civ, b)) || (kb && !hiddenTech(civ, a))) out.push({ id, state: 'glimpsed', a, b, need: ka ? b : a });
  }
  return out;
}
