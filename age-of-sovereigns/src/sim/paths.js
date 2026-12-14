// Development paths (Prototype C): conventional, industrial and magical.
// Magic is dormant until a realm finds actual evidence (ch. 12); the reanimation
// law runs the transformation state machine (ch. 15) for one population state,
// the Reanimated (BIO-01: a split segment, not a rewrite of the community).

import { TECHS, BUILDINGS, ENV_ACTORS, REANIMATION, INFLUENCES } from './data.js';
import { has, log, post, settledProvinces, staffing } from './sim.js';
import { sustainsDead } from './env.js';
import { instBlocks } from './institutions.js';

// ------------------------------------------------------------------ evidence
// Finding a grove, a barrow field or touched land makes the matching discipline
// researchable. Returns the evidence key if it was new.
export function gainEvidence(state, civ, kind, where) {
  civ.magic ||= {};
  if (civ.magic[kind]) return null;
  civ.magic[kind] = state.day || 1;
  const tech = Object.keys(TECHS).find(id => TECHS[id].evidence === kind);
  if (tech) {
    const r = civ.research[TECHS[tech].field];
    if (!civ.known[tech] && !r.offers.includes(tech) && r.active !== tech) r.offers.push(tech);
    log(state, civ.id, `What was seen at ${where} cannot be explained by folklore. A new line of inquiry opens: ${TECHS[tech].label}.`);
  } else log(state, civ.id, `What was seen at ${where} cannot be explained by folklore. If your company finds the lore of such arts, your scholars will recognise it.`); // MSC-01
  return kind;
}

export function evidenceFromSurvey(state, civ, p, found) {
  if (p.envActor) {
    const a = ENV_ACTORS[p.envActor];
    found.push(a.text);
    gainEvidence(state, civ, a.evidence, p.name);
  }
  for (const k of ['verdant', 'deathly']) if (p.env && p.env[k] >= 20) gainEvidence(state, civ, k, p.name);
}

// ------------------------------------------------------------------ reanimation law
export function whyNotLaw(state, civ, value) {
  const cur = civ.laws?.reanimation || 'forbidden';
  if (value === cur) return 'Already the law';
  const blocked = instBlocks(state, civ, { law: value }); if (blocked) return blocked; // INS-01
  if (value === 'permitted') {
    if (!has(civ, 'reanimation')) return 'Requires Reanimation research';
    if (civ.authority < REANIMATION.permitAuthority) return `Needs ${REANIMATION.permitAuthority} Authority`;
  } else if (value === 'forbidden') {
    if (civ.authority < REANIMATION.repealAuthority) return `Needs ${REANIMATION.repealAuthority} Authority`;
  } else return 'Unknown law';
  return null;
}

export function setLaw(state, civ, value) {
  civ.laws ||= {};
  if (value === 'permitted') {
    post(civ, 'authority', -REANIMATION.permitAuthority, 'laws');
    civ.legitimacy = Math.max(0, civ.legitimacy + REANIMATION.permitLegitimacy);
    log(state, civ.id, `${civ.short} permits the raising of the dead. Many of the living are appalled (legitimacy ${REANIMATION.permitLegitimacy}).`, true);
  } else {
    post(civ, 'authority', -REANIMATION.repealAuthority, 'laws');
    log(state, civ.id, `${civ.short} forbids further raising of the dead. Those already raised remain.`, true);
  }
  civ.laws.reanimation = value;
}

export function permits(civ) { return civ.laws?.reanimation === 'permitted'; }

export function whyNotLayToRest(state, civ, p) {
  if (!p || p.owner !== civ.id || !p.pop) return 'Not your settlement';
  if (!p.pop.undead) return 'No reanimated labourers here';
  return null;
}
export function layToRest(state, civ, p) {
  const n = p.pop.undead;
  p.pop.undead = 0; p.pop.ufrac = 0;
  civ.stats.laid = (civ.stats.laid || 0) + n;
  civ.legitimacy = Math.min(100, civ.legitimacy + 2);
  log(state, civ.id, `${n.toLocaleString('en')} reanimated labourers in ${p.name} are laid to rest.`);
}

// Monthly: ossuaries raise labourers from the remains of the realm's own dead;
// the raised crumble where nothing sustains them. Living population is untouched.
export function monthlyReanimation(state, civ) {
  const provs = settledProvinces(state, civ);
  // Remains of the realm's own dead (ordinary mortality) are carried to its ossuaries.
  const living = provs.reduce((s, p) => s + p.pop.civilians, 0);
  const ossuaries = permits(civ) ? provs.filter(p => p.settlement.buildings.some(b => b.type === 'ossuary')) : [];
  const share = ossuaries.length ? living * REANIMATION.remainsRate * REANIMATION.raiseShare / ossuaries.length * (has(civ, 'soul_binding') ? 2 : 1) : 0;
  for (const p of provs) {
    const pop = p.pop;
    pop.undead ||= 0; pop.ufrac ||= 0;
    if (ossuaries.includes(p)) {
      const oss = p.settlement.buildings.find(b => b.type === 'ossuary');
      {
        const st = Math.min(1, staffing(p).get(oss.id) ?? 0);
        const remains = share + (pop.rfrac || 0);
        let raise = Math.min(Math.floor(remains), Math.floor(REANIMATION.ossuaryCap * st * (has(civ, 'soul_binding') ? 2 : 1)));
        pop.rfrac = Math.min(5, Math.round((remains - Math.floor(remains)) * 100) / 100);
        const affordable = Math.floor(civ.stock.gold / REANIMATION.raiseCost.gold) * REANIMATION.perRaised;
        raise = Math.min(raise, affordable);
        if (raise > 0) {
          post(civ, 'gold', -Math.ceil(raise / REANIMATION.perRaised) * REANIMATION.raiseCost.gold, 'reanimation');
          pop.undead += raise;
          civ.stats.raised = (civ.stats.raised || 0) + raise;
        }
      }
    }
    if (pop.undead > 0) {
      const rate = sustainsDead(p) ? REANIMATION.crumbleSustained : REANIMATION.crumbleUnsustained;
      const exact = Math.max(0, pop.undead - (pop.bound || 0)) * rate + pop.ufrac; // bound souls (the Long Night) do not fade
      const n = Math.min(pop.undead, Math.floor(exact));
      pop.ufrac = Math.round((exact - n) * 100) / 100;
      if (n > 0) { pop.undead -= n; civ.stats.crumbled = (civ.stats.crumbled || 0) + n; }
    }
  }
}

export function reanimationHappiness(civ, p) {
  if (!permits(civ) && !(p.pop?.undead)) return 0;
  let h = permits(civ) ? REANIMATION.happinessAll : 0;
  if (p.pop && p.pop.undead > p.pop.civilians * REANIMATION.hostShare) h += REANIMATION.happinessHost;
  return h;
}

export function totalUndead(state, civ) {
  return settledProvinces(state, civ).reduce((s, p) => s + (p.pop.undead || 0), 0);
}

// Transformation state machine (ch. 15): each stage has visible prerequisites.
export const TRANSFORM_STAGES = [
  { id: 'unknown', label: 'Unknown', need: 'Find evidence of necromancy (a barrow field or deathly land).' },
  { id: 'discovered', label: 'Discovered', need: 'Research Death lore.' },
  { id: 'capability', label: 'Capability', need: 'Research Reanimation.' },
  { id: 'adopted', label: 'Adopted by law', need: `Permit reanimation (${REANIMATION.permitAuthority} Authority, legitimacy ${REANIMATION.permitLegitimacy}).` },
  { id: 'institutional', label: 'Institutionalised', need: 'Build and staff an Ossuary.' },
  { id: 'transforming', label: 'Transforming', need: 'Reanimated labourers are being raised.' },
  { id: 'consolidated', label: 'Consolidated', need: 'Reanimated labourers are at least a tenth of the workforce.' },
];
export function transformStage(state, civ) {
  const undead = totalUndead(state, civ);
  const provs = settledProvinces(state, civ);
  const workforce = provs.reduce((s, p) => s + Math.floor(p.pop.civilians * 0.4), 0) + undead;
  if (undead > 0 && undead >= workforce * 0.1) return 6;
  if (undead > 0 && permits(civ)) return 5;
  const oss = provs.some(p => p.settlement.buildings.some(b => b.type === 'ossuary'));
  if (permits(civ) && oss) return 4;
  if (permits(civ)) return 3;
  if (has(civ, 'reanimation')) return 2;
  if (has(civ, 'death_lore') || civ.magic?.deathly) return 1;
  return 0;
}

// ------------------------------------------------------------------ path identity
// A realm's identity emerges from what it actually runs; it is never a menu choice.
export function pathProfile(state, civ) {
  const counts = { conventional: 0, industrial: 0, magical: 0 };
  for (const p of settledProvinces(state, civ)) {
    for (const b of p.settlement.buildings) {
      const def = BUILDINGS[b.type];
      const m = def.methods[b.method] || def.methods.traditional;
      if (def.path) counts[def.path]++;
      else if (m.env?.industrial) counts.industrial++;
      else if (m.envNeeds) counts.magical++;
      else counts.conventional++;
    }
  }
  const techs = { industrial: 0, magical: 0 };
  for (const id in civ.known) if (TECHS[id]?.path) techs[TECHS[id].path]++;
  let identity = 'Conventional realm';
  if (counts.industrial >= 2 && counts.industrial >= counts.magical) identity = 'Industrial realm';
  else if (counts.magical >= 2 || transformStage(state, civ) >= 5) {
    const dead = settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === 'ossuary'));
    const grove = settledProvinces(state, civ).some(p => p.settlement.buildings.some(b => b.type === 'grove'));
    identity = dead && grove ? 'Mystic realm' : dead ? 'Deathbound realm' : 'Verdant realm';
  }
  return { counts, techs, identity };
}

