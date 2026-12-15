// ASP-2: the Royal Spellbook: every spell the arts can open, what it costs and does, which ones your
// realm can cast now, and the magic at work in the world you know (wards, veils, rain, blessings).
import { SPELLS, SPELL_ORDER, whyNotCast, costText, warded, canAfford, goodOmen, TITHES, TITHE, titheMana } from '../sim/magic.js';
import { TECHS, PATRONS, PATRON_ORDER, RULER_CLASS } from '../sim/data.js';
import { formatDate } from '../sim/sim.js';
import { schoolBar, schoolsView, MSC, LEVEL_NAMES, SCHOOLS, MPA, pathCut } from '../sim/schools.js'; // MSC-01
import { realmPath, pathView, PATH_ARTS, corruptOf, ARCANA, hungerOf, hungerStage } from '../sim/arcana.js'; // MPA-01
import { fortune, FORTUNE, d20Luck, shelter, woundShare } from '../sim/fortune.js';
import { INFERNAL, whyNotPact, taintOf } from '../sim/infernal.js';
import { burning, firewalled, scorched } from '../sim/pyro.js';
import { deepWinter, frozen, iceRoad, isWinter } from '../sim/frost.js';
import { scholarship, unwoven } from '../sim/arcane.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;

export function spellbookPanel(state) {
  const m = state.civs[state.playerCiv];
  const known = SPELL_ORDER.filter(k => m.known[SPELLS[k].tech] && !schoolBar(m, SPELLS[k]));
  const row = (k) => {
    const S = SPELLS[k], bar = schoolBar(m, S), has = !!m.known[S.tech] && !bar; // MSC-01: a founded school casts
    const cd = (m.spellCd || {})[k], resting = cd != null && cd > state.day;
    const short = has && !resting && !canAfford(state, m, k);
    const status = !m.known[S.tech] ? `Needs ${esc(TECHS[S.tech]?.label || S.tech)}` : bar ? esc(bar) : resting ? `Casters resting: ${cd - state.day} days` : short ? (S.food && (m.stock.food || 0) < S.food ? 'Not enough food for the sacrifice' : 'Not enough crystals') : 'Ready';
    return `<div class="spell ${has ? '' : 'spell--locked'}">
      <div class="spell__h"><i>${S.icon}</i><b>${esc(S.label)}</b><span class="spell__school">${esc(S.school)}</span><span class="spell__cost">${esc(costText(k, state, m))}</span></div>
      <p>${esc(S.text)}</p>
      <div class="spell__f"><span class="small ${has && !resting && !short ? 'up' : 'muted'}">${status}</span>${has ? `<button class="btn ${!resting && !short ? 'solid' : ''}" ${act('castSpell', { spell: k })} ${resting || short ? 'disabled' : ''}>Cast…</button>` : ''}</div></div>`;
  };
  // magic at work that the realm can see
  const work = [];
  for (const p of state.provinces) {
    if (!(m.knowledge[p.id] > 0)) continue;
    if (warded(state, p.id)) work.push(`⛨ ${esc(p.name)} is warded${p.ward.by === m.id ? '' : ` by ${esc(state.civs[p.ward.by]?.short || 'another court')}`} (${p.ward.until - state.day} days)`);
    if (p.rain2 && p.rain2.until > state.day) work.push(`☂ Rain called over ${esc(p.name)} (${p.rain2.until - state.day} days)`);
  }
  for (const p of state.provinces) if ((m.knowledge[p.id] || 0) > 0 && p.threat?.kind === 'demons') work.push(`🜍 A demon rift burns at ${esc(p.name)} (${p.threat.strength} strong)`);
  for (const p of state.provinces) if ((m.knowledge[p.id] || 0) > 0 && taintOf(p) >= INFERNAL.minTaint) work.push(`🜍 ${esc(p.name)} lies ashen (${Math.round(taintOf(p))})`);
  for (const p of state.provinces) if ((m.knowledge[p.id] || 0) > 0 && corruptOf(p) >= ARCANA.corrupt.min) work.push(`☣ ${esc(p.name)} is corrupted by ${esc(PATH_ARTS[p.corruptArt]?.rot || 'magic')} (${Math.round(corruptOf(p))})`); // MPA-01
  for (const a of state.armies) if (a.civ === m.id && a.mix?.possessed > 0) work.push(`♆ ${a.mix.possessed.toLocaleString('en')} Possessed march with the ${esc(a.name)}`);
  for (const p of state.provinces) {
    if (!((m.knowledge[p.id] || 0) > 0)) continue;
    if (deepWinter(state, p)) work.push(`☃ Deep winter on ${esc(p.name)} (${p.deepWinter.until - state.day} days)`);
    if (burning(state, p)) work.push(`☲ Wildfire at ${esc(p.name)} (${p.wildfire.until - state.day} days)`);
    if (firewalled(state, p)) work.push(`♜ A wall of fire${p.firewall.by === m.id ? '' : ` of ${esc(state.civs[p.firewall.by]?.short || 'another court')}`} around ${esc(p.name)} (${p.firewall.until - state.day} days)`);
    if (scorched(state, p) && p.owner === m.id) work.push(`⛬ ${esc(p.name)}: scorched earth (${p.scorched.until - state.day} days)`);
  }
  for (const a of state.armies) if ((m.knowledge[a.prov] || 0) > 0 && frozen(state, a)) work.push(`❄ The ${esc(a.name)}${a.civ === m.id ? '' : ` of ${esc(state.civs[a.civ]?.short || '')}`} is locked in ice (${a.frozen - state.day} days)`);
  for (const a of state.armies) if (a.civ === m.id && iceRoad(state, a)) work.push(`⛸ The ${esc(a.name)} marches on ice (${a.iceRoad - state.day} days)`);
  if (unwoven(state, m)) work.push(`※ Your court's spellcraft is unwoven: no spell can be cast for ${m.unwoven - state.day} days`);
  for (const c of state.civs) if (c.id !== m.id && unwoven(state, c) && (m.contacts?.[c.id] ?? true)) work.push(`※ The spellcraft of ${esc(c.short || c.name)} lies unwoven (${c.unwoven - state.day} days)`);
  if (m.winterStores > state.day) work.push(`❅ The granaries are frosted: food keeps (${m.winterStores - state.day} days)`);
  if (m.known.cryomancy && isWinter(state)) work.push('❄ It is winter: frost spells cost nothing');
  for (const a of state.armies) if (a.civ === m.id && a.veil > state.day) work.push(`☾ The ${esc(a.name)} is veiled (${a.veil - state.day} days)`);
  for (const a of state.armies) if (a.civ === m.id && a.omen && a.omen.until > state.day) work.push(goodOmen(state, a) ? `☋ The ${esc(a.name)} marches under a good omen (${a.omen.until - state.day} days)` : `☋ An ill omen hangs over the ${esc(a.name)} (${a.omen.until - state.day} days)`);
  for (const x of m.mods || []) if (x.until > state.day && /Verdant|Restoration|blight|Sacrifice|Whispers|Killing frost/i.test(x.src || '')) work.push(`${x.amt > 0 ? '❦' : '⚘'} ${esc(x.src)} on ${esc(state.provinces[x.prov]?.name || 'the realm')}: ${x.key === 'b_farm' ? `farms ${x.amt > 0 ? '+' : ''}${x.amt}%` : `${x.key} ${x.amt > 0 ? '+' : ''}${x.amt}`} (${x.until - state.day} days)`);
  return `<h2>Spellbook</h2>
    <p class="lore">Each art your scholars master opens a spell: a new thing the realm can do, cast on a place or an army on the map like an order. Spells cost mana crystals (from crystal works, after Crystal lore), some cost soul essence, and the haruspices pay in beasts (food) instead. The casters must rest between castings.</p>
    <div class="spellkv"><span>Mana crystals</span><b>${Math.floor(m.stock.mana)}</b><span>Soul essence</span><b>${Math.floor(m.stock.essence || 0)}</b><span>Spells known</span><b>${known.length} of ${SPELL_ORDER.length}</b>${m.known.arcane_theory ? `<span>Trained mages</span><b>${Math.round(m.mageBase ?? 100)} (Arcane spells −${Math.round(scholarship(m) * 100)}%)</b>` : ''}</div>
    ${pathsPanel(state, m)}
    ${schoolsPanel(state, m)}
    ${tithePanel(state, m)}
    ${pactPanel(state, m)}
    ${fortunePanel(m)}
    <h3>Spells</h3>${[...known, ...SPELL_ORDER.filter(k => !known.includes(k))].map(row).join('')}
    ${m.scry && state.day - m.scry.day < 365 ? `<h3>☲ What the flames showed</h3><p class="small"><b>${esc(state.civs[m.scry.civ]?.name || '')}</b>, ${Math.floor((state.day - m.scry.day) / 30)} months ago:</p><ul class="small">${m.scry.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
    <h3>Magic at work</h3>${work.length ? `<ul class="small">${work.map(w => `<li>${w}</li>`).join('')}</ul>` : '<p class="muted small">No spells are at work in the land you know.</p>'}
    <p class="small muted">Counterplay: a Greater Ward turns hostile spells aside, Firestorm and Blight need a war, and Read the Entrails tears a Veil of Shadows. Other courts cast too, and remember who burned their armies.</p>`;
}

// MSC-01: the schools of magic: unknown, found (lore), ready to found, founded and their rank
function schoolsPanel(state, m) {
  const v = schoolsView(state, m);
  const stage = (x) => x.stage === 'founded' ? `<b class="up">${esc(x.levelName)}</b> (rank ${x.level} of 4) at ${esc(x.seat || '')}${x.next ? `. Next: ${esc(TECHS[x.next].label)}, by research` : ''}`
    : x.stage === 'ready' ? `Ready to found${x.why ? `: <span class="why">${esc(x.why)}</span>` : ''}`
    : x.stage === 'path' ? `Lore found (${esc(x.lore?.how || '')}). Research ${esc(TECHS[x.root].label)}`
    : `Unknown${x.sign ? `: signs in your land (${esc(x.sign)}) make its lore easier to recognise` : ''}`;
  const rows = v.filter(x => x.stage !== 'unknown' || x.sign).map(x => `<div class="spell ${x.stage === 'unknown' ? 'spell--locked' : ''}"><div class="spell__h"><b>${x.stage === 'unknown' ? '?' : esc(x.label)}</b><span class="spell__school">${x.stage === 'unknown' ? 'An art not yet found' : 'School of magic'}</span></div>
    ${pathRow(state, m, x.k)}<div class="spell__f"><span class="small">${stage(x)}</span>${x.stage === 'ready' ? `<button class="btn solid" ${x.why ? 'disabled' : act('foundSchool', { school: x.k })}>Found (${MSC.found.gold} gold, ${MSC.found.authority} Authority)</button>` : ''}</div></div>`).join('');
  const n = v.filter(x => x.stage !== 'unknown').length;
  return `<h3>Schools of magic</h3><p class="small">Magic is found before it is learned. Your companies bring the lore of an art home from ruins, far isles and rare treasures; it opens the art's founding technique to research. When that is known, found the school at a ${esc('library, academy or temple')} (each art names its seat): only then can its spells be cast. Deeper study raises it to ${LEVEL_NAMES.slice(2).join(', ')}: adepts cast its advanced spells, masters and grandmasters cast for less and rest less.</p>
    <p class="small muted">${n} of ${v.length} arts found.</p>${rows}${v.length - n - v.filter(x => x.stage === 'unknown' && x.sign).length > 0 ? `<p class="small muted">${v.length - n - v.filter(x => x.stage === 'unknown' && x.sign).length} more arts are not yet found. Send your company into ruins and across the sea.</p>` : ''}`;
}

// MPA-01: what the realm's magic has made of it: devotion, breadth, the Binding and its fate
function pathsPanel(state, m) {
  const P = realmPath(state, m);
  if (!Object.keys(m.arcana || {}).length) return '';
  const r = P.reflection, art = P.devotion?.art;
  const head = P.bound ? (P.bound.fate === 'control'
    ? `<p class="small"><b class="up">${esc(r.title)}</b>: the Binding held. ${esc(SCHOOLS[art].label)} is mastered completely. Its spells cost far less, your land cannot be corrupted, and corruption and demon-ash are cleansed from it and from the land beside it.</p>`
    : `<p class="small"><b class="down">${esc(r.title)}</b>: the Binding failed, and ${esc(SCHOOLS[art].label)} has mastered your realm. Its power is greater than ever, but your other arts wither, the courts fear you, and ${esc(PATH_ARTS[art].rot)} spreads through your land and everything you conquer. ${P.corrupted} of your provinces are corrupted.</p>${hungerBar(m)}`)
    : r ? `<p class="small">Devoted to <b>${esc(SCHOOLS[art].label)}</b> (${r.depth} of 3): your realm is known as <b>${esc(r.title)}</b>. Its spells cost ${Math.round(pathCut(m, art) * 100)}% less, your other arts are weaker.${r.depth >= 3 ? ` The Binding waits at the end of its path: ${Math.round(P.odds * 100)}% to hold by will alone (better with preparations).` : ''}</p>`
    : '<p class="small muted">Your realm is devoted to no art.</p>';
  return `<h3>Paths of magic</h3><p class="small">Each art your companies find opens a path. At the end of each chapter the court decides: <b>embrace</b> the art (only one art can be embraced; its spells grow stronger, your other arts weaker, and your realm changes to reflect it), embrace it <b>with safeguards</b> (dearer, but the final Binding is likelier to hold), or keep it <b>one art among many</b> (every art a little cheaper). A realm that walks all three steps with one art to grandmasters must make a last attempt to master it completely: it is mastered, or it masters the realm, and the land corrupts. It is the work of a long reign, but devotion shortens it (each step makes the art's ranks 15% cheaper to study), and the art sometimes reveals itself to the devoted.</p>
    ${head}${P.bonus ? `<p class="small">What it has made of the realm: ${esc(P.bonus)}.</p>` : ''}${P.breadth ? `<p class="small">Breadth ${P.breadth}: every art costs ${Math.round(Math.min(MPA.broadMax, MPA.broad * P.breadth) * 100)}% less.</p>` : ''}`;
}
function hungerBar(m) {
  const h = hungerOf(m), st = hungerStage(h), H = ARCANA.hunger;
  const say = { sated: 'Sated: the art is stronger still (its spells 10% cheaper).', fed: 'Fed, for now.', restless: 'Restless: it makes demands of your people.', starving: 'Starving: it feeds on your own people every month. At 100 it devours an army and the heart of the realm.' }[st];
  return `<div class="pactdebt"><div class="pactdebt__bar" style="width:${h}%"></div><span>The art's hunger ${h} of 100</span></div>
    <p class="small ${st === 'restless' || st === 'starving' ? 'down' : 'muted'}">${say} It grows by about ${H.grow} a month (more for a larger realm) and is fed only by war and destruction: the dead of your wars (${H.perDead} enemy dead for each point, your own count half) and the land you conquer (${H.perConquest} for each province, twice that for a town).${m.bound.fedLast ? ` Last month it was fed ${m.bound.fedLast}.` : ''}</p>`;
}
function pathRow(state, m, k) {
  const v = pathView(state, m, k);
  if (!v) return '';
  if (v.over) return `<p class="small muted">Path: complete${m.devotion?.art === k ? '' : ' (one art among many)'}.</p>`;
  if (v.wait) return `<p class="small">Path, chapter ${v.ch} of ${v.chapters}: <b>a decision awaits</b> in your events.</p>`;
  if (v.ripening) return `<p class="small">Path complete but for the Binding: the grandmasters wait for the ${esc(v.ripening.age)}. The waiting has made the Binding ${Math.round(v.ripening.ripe * 100)}% likelier to hold (at most ${Math.round(ARCANA.ripen.max * 100)}%); once fully ripened it may be dared in the ${esc(v.ripening.early)}.</p>`; // LATE-01
  if (v.hour) return `<p class="small">Path complete but for the Binding: the grandmasters will choose their hour, by ${esc(formatDate(v.hour))}.</p>`; // LATE-02
  return `<p class="small">Path, chapter ${v.ch + 1} of ${v.chapters}: <b>${esc(v.title)}</b>. ${v.steps.map(s => `<span class="${s.ok ? 'up' : 'muted'}">${s.ok ? '✓' : '○'} ${esc(s.text)}${s.n > 1 ? ` (${s.have}/${s.n})` : ''}</span>`).join(' ')}</p>`;
}

// Demonology: the pact, its debt, and the ways to pay it down
function pactPanel(state, m) {
  if (!m.known.rift_lore && !m.pact) return '';
  if (!m.pact) {
    const rows = PATRON_ORDER.map(k => { const P = PATRONS[k], why = whyNotPact(state, m, k);
      return `<div class="spell"><div class="spell__h"><i>${P.icon}</i><b>${esc(P.label)}</b><span class="spell__school">Demon lord</span></div><p>${esc(P.text)} <b>Gift:</b> ${esc(P.gift)}.</p>
        <div class="spell__f"><span class="small muted">${why ? esc(why) : 'Every brimfire spell, and every Possessed soldier, deepens the debt'}</span><button class="btn btn--retreat" ${act('swearPact', { patron: k })} ${why ? 'disabled' : ''}>Swear the pact</button></div></div>`; }).join('');
    return `<h3>A pact beyond the Veil</h3><p class="small">Rift lore lets your court bargain with a demon lord. Its brimfire costs no crystals, but the patron keeps count, and collects: soldiers vanish, towns are possessed, fields turn to ash. At ${INFERNAL.tearAt} debt the Veil tears and demons pour into your land. Every other court will think less of you while the pact holds.</p>${rows}`;
  }
  const P = PATRONS[m.pact.patron], d = m.pact.debt, pc = Math.min(100, Math.round(d / INFERNAL.tearAt * 100));
  const ess = Math.min(Math.floor(m.stock.essence || 0), Math.ceil(d * INFERNAL.essencePerDebt)), gold = Math.min(Math.floor(m.stock.gold), Math.ceil(d * INFERNAL.goldPerDebt));
  const ashen = state.provinces.filter(p => p.owner === m.id && taintOf(p) >= INFERNAL.minTaint).length;
  return `<h3>${P.icon} The pact with ${esc(P.label)}</h3>
    <p class="small">Gift: ${esc(P.gift)}. Sworn ${Math.floor((state.day - m.pact.since) / 365)} years ago; the patron has collected ${m.pact.collected || 0} times.${ashen ? ` ${ashen} of your provinces lie ashen.` : ''}</p>
    <div class="pactdebt"><div class="pactdebt__bar" style="width:${pc}%"></div><span>Debt ${Math.round(d)} of ${INFERNAL.tearAt}</span></div>
    <p class="small ${d >= INFERNAL.collectAt ? 'down' : 'muted'}">${d >= INFERNAL.collectAt ? `The patron is collecting: about a ${Math.round(Math.min(1, d / INFERNAL.collectPer) * 100)}% chance each month.` : `Below ${INFERNAL.collectAt} the patron waits.`}</p>
    <div class="tithe"><button class="btn" ${act('feedPatron', { what: 'essence', amount: ess })} ${ess > 0 && d > 0 ? '' : 'disabled'}>Feed ${ess} essence (−${Math.floor(ess / INFERNAL.essencePerDebt)} debt)</button>
    <button class="btn" ${act('feedPatron', { what: 'gold', amount: gold })} ${gold > 0 && d > 0 ? '' : 'disabled'}>Pay ${gold} gold (−${Math.floor(gold / INFERNAL.goldPerDebt)} debt)</button>
    <button class="btn btn--retreat" ${act('renouncePact')} title="${d > INFERNAL.renounceFree ? `The patron is owed ${Math.round(d)}: it will take it in a rift` : 'Owing little, the realm walks away'} (−${INFERNAL.renounceLegit} legitimacy, no pact for ten years)">Renounce</button></div>`;
}

// Haruspicy: the altar tithe, a share of every harvest turned into mana
function tithePanel(state, m) {
  if (!m.known.haruspicy) return '';
  const grown = Math.max(0, m.lastLedger?.flows?.food?.production || 0), cur = m.tithe || 0;
  const opt = (sh) => {
    const food = Math.round(grown * sh), mana = Math.round(titheMana(m, food));
    return `<button class="btn ${cur === sh ? 'solid' : ''}" ${act('setTithe', { share: sh })} title="${sh ? `About ${food.toLocaleString('en')} food a month for ${mana} mana` : 'The herds stay in the fields'}">${sh ? `${Math.round(sh * 100)}%` : 'None'}</button>`;
  };
  const last = m.titheLast;
  return `<h3>The altar tithe</h3>
    <p class="small">The haruspices fuel the realm's magic from its fields: a share of every harvest goes to the altars, and the slaughtered herds become mana crystals (${TITHE.foodPerMana} food for each${m.known.blood_augury ? `, a quarter more with Blood augury` : ''}). The granaries pay for it.</p>
    <div class="tithe">${TITHES.map(opt).join('')}</div>
    <p class="small ${last ? '' : 'muted'}">${last ? `Last month the altars took ${Math.round(last.food).toLocaleString('en')} food and gave ${Math.round(last.mana)} mana.` : cur ? 'The first tithe is taken at the next harvest.' : 'The altars take nothing.'}</p>`;
}

// spells in the right-click menu: what can be cast on this target
export function spellActs(state, civ, t) {
  const out = [];
  for (const k of SPELL_ORDER) {
    const S = SPELLS[k];
    if (!civ.known[S.tech]) continue;
    let tt = null;
    if (t.kind === 'army') {
      const a = state.armies.find(x => x.id === t.id); if (!a) continue;
      if (S.target === 'own_army' && a.civ === civ.id) tt = { army: a.id };
      if (S.target === 'enemy_army' && a.civ !== civ.id) tt = { army: a.id };
    } else if (t.prov != null) {
      const p = state.provinces[t.prov];
      if (S.target === 'own_town' && p.owner === civ.id && p.settlement) tt = { prov: p.id };
      if ((S.target === 'land' || S.target === 'any') && (S.target === 'any' || civ.knowledge[p.id] > 0)) tt = { prov: p.id };
      if (S.target === 'enemy_town' && p.owner != null && p.owner !== civ.id && p.settlement) tt = { prov: p.id };
    }
    if (!tt) continue;
    if (S.second) { out.push({ key: 'spell:' + k, label: `${S.label}: open a gate…`, icon: S.icon, ok: !whyNotCast(state, civ, k, tt) || /another town/.test(whyNotCast(state, civ, k, tt)), why: (w => w && !/another town/.test(w) ? w : null)(whyNotCast(state, civ, k, tt)), open: { spell: { id: k, army: tt.army } }, alt: true }); continue; }
    const why = whyNotCast(state, civ, k, tt);
    out.push({ key: 'spell:' + k, label: `Cast ${S.label} (${costText(k, state, civ)})`, icon: S.icon, ok: !why, why, cmds: why ? [] : [{ type: 'cast', spell: k, ...tt }], alt: true });
  }
  return out;
}

// Fortune: what the gods and the green world grant, and where it shows
export function fortuneSources(m) {
  const src = Object.keys(m.known).filter(k => TECHS[k]?.bonus?.luck).map(k => [TECHS[k].label, TECHS[k].bonus.luck]);
  const rc = RULER_CLASS[m.rulerClass || 'warrior'];
  if (rc?.bonus?.luck) src.push([`${rc.label} ruler`, rc.bonus.luck]);
  return src;
}
function fortunePanel(m) {
  const f = fortune(m), src = fortuneSources(m);
  if (!f && !src.length) return '';
  const pc = (x) => Math.round(x * 100);
  return `<h3>✧ Fortune ${f}</h3>
    <p class="small">The favour of the gods and of the green world. It decides nothing by itself; it leans the dice the realm already throws, always your way.${f >= FORTUNE.cap ? ` <span class="muted">(Fortune cannot rise above ${FORTUNE.cap}.)</span>` : ''}</p>
    <ul class="small">
      <li>Battles: the day's chance leans your way (+${(f * FORTUNE.battle * 2 * 10).toFixed(1)}% strength on an average day)</li>
      <li>Beaten commanders fall wounded ${pc(1 - woundShare(m))}% less often</li>
      <li>Risky choices in events come good ${pc(f * FORTUNE.gamble)} points more often</li>
      <li>Expeditions: +${d20Luck(m)} to every check${d20Luck(m) ? '' : ` (+1 at ${FORTUNE.d20Per} Fortune)`}, and finds along the way ${pc(f * FORTUNE.treasure)} points likelier</li>
      <li>Omens of battle speak kindly ${pc(f * FORTUNE.omen)} points more often</li>
      <li>Wildfire and killing frost reach your land ${pc(1 - shelter(m))}% less often</li>
    </ul>
    <p class="small muted">From ${src.map(([l, v]) => `${esc(l)} +${v}`).join(', ')}.</p>`;
}
