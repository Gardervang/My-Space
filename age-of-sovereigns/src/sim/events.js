// Story events for the player's realm: first contacts, discoveries, finished research, wars,
// offers, new settlements, companies coming home. The simulation only records what happened
// (ids, never prose); the interface tells it as a story and asks for the player's attention.
//
// Events are queued on the player's civ (`civ.inbox`) and acknowledged with the `ackEvent`
// command. Rival realms keep no inbox. A "seen" snapshot makes each thing fire once, and is
// taken silently the first time so a new game or an old save does not open with a flood.

const MAX_INBOX = 12;

export function notify(state, civId, ev) {
  if (civId !== state.playerCiv) return;
  const civ = state.civs[civId];
  civ.inbox ||= [];
  civ.eventSeq = (civ.eventSeq || 0) + 1;
  civ.inbox.push({ id: civ.eventSeq, day: state.day, ...ev });
  if (civ.inbox.length > MAX_INBOX) civ.inbox.splice(0, civ.inbox.length - MAX_INBOX);
}

function snapshot(state, civ) {
  const seen = { civs: {}, wars: {}, offers: {}, techs: {}, finds: {}, relics: {}, settled: {}, ruins: {}, threats: {} };
  scan(state, civ, seen, false);
  civ.seen = seen;
}

export function scanEvents(state) {
  const civ = state.civs[state.playerCiv];
  if (!civ) return;
  if (!civ.seen) { snapshot(state, civ); return; }
  scan(state, civ, civ.seen, true);
}

function scan(state, civ, seen, emit) {
  const fire = (ev) => { if (emit) notify(state, civ.id, ev); };
  // first contact: any land of theirs your realm knows of
  for (const p of state.provinces) {
    if (p.owner == null || p.owner === civ.id || civ.knowledge[p.id] === 0) continue;
    if (!seen.civs[p.owner]) { seen.civs[p.owner] = state.day; fire({ kind: 'contact', civ: p.owner, prov: p.id }); }
  }
  // what surveys found: ruins and lairs
  for (const p of state.provinces) {
    if (civ.knowledge[p.id] < 2) continue;
    if (p.ruin && !seen.ruins[p.id]) { seen.ruins[p.id] = 1; fire({ kind: 'ruin', prov: p.id }); }
    if (p.threat && !seen.threats[p.id] && p.owner !== civ.id) { seen.threats[p.id] = 1; fire({ kind: 'threat', prov: p.id, threat: p.threat.kind }); }
  }
  // research mastered
  for (const t of Object.keys(civ.known)) if (!seen.techs[t]) { seen.techs[t] = 1; fire({ kind: 'tech', tech: t }); }
  // relics and treasure
  for (const i of state.items) if (i.holder === civ.id && !seen.relics[i.id]) { seen.relics[i.id] = 1; fire({ kind: 'relic', item: i.id }); }
  for (const f of state.finds || []) if (f.holder === civ.id && !seen.finds[f.id]) { seen.finds[f.id] = 1; fire({ kind: 'find', find: f.id }); }
  // wars against you, or that you are called into
  for (const w of state.wars) {
    if (w.ended != null || seen.wars[w.id]) continue;
    if (!w.att.includes(civ.id) && !w.def.includes(civ.id)) continue;
    seen.wars[w.id] = 1;
    if (w.att[0] !== civ.id) fire({ kind: 'war', war: w.id });
  }
  // envoys with offers
  for (const o of state.offers) if (o.to === civ.id && !seen.offers[o.id]) { seen.offers[o.id] = 1; fire({ kind: 'offer', offer: o.id }); }
  // new settlements
  for (const p of state.provinces) {
    if (p.owner !== civ.id || !p.settlement || seen.settled[p.id]) continue;
    seen.settled[p.id] = 1;
    if (p.id !== civ.capital) fire({ kind: 'settled', prov: p.id });
  }
}

export function ackEvent(civ, id) {
  if (!civ.inbox) return 'No such event';
  const i = civ.inbox.findIndex(e => e.id === id);
  if (i < 0) return 'No such event';
  civ.inbox.splice(i, 1);
  return null;
}
