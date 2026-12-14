// ASP-2: the Royal Spellbook: every spell the arts can open, what it costs and does, which ones your
// realm can cast now, and the magic at work in the world you know (wards, veils, rain, blessings).
import { SPELLS, SPELL_ORDER, whyNotCast, costText, warded, canAfford, goodOmen, TITHES, TITHE, titheMana } from '../sim/magic.js';
import { TECHS } from '../sim/data.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;

export function spellbookPanel(state) {
  const m = state.civs[state.playerCiv];
  const known = SPELL_ORDER.filter(k => m.known[SPELLS[k].tech]);
  const row = (k) => {
    const S = SPELLS[k], has = !!m.known[S.tech];
    const cd = (m.spellCd || {})[k], resting = cd != null && cd > state.day;
    const short = has && !resting && !canAfford(state, m, k);
    const status = !has ? `Needs ${esc(TECHS[S.tech]?.label || S.tech)}` : resting ? `Casters resting: ${cd - state.day} days` : short ? (S.food && (m.stock.food || 0) < S.food ? 'Not enough food for the sacrifice' : 'Not enough crystals') : 'Ready';
    return `<div class="spell ${has ? '' : 'spell--locked'}">
      <div class="spell__h"><i>${S.icon}</i><b>${esc(S.label)}</b><span class="spell__school">${esc(S.school)}</span><span class="spell__cost">${esc(costText(k))}</span></div>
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
  for (const a of state.armies) if (a.civ === m.id && a.veil > state.day) work.push(`☾ The ${esc(a.name)} is veiled (${a.veil - state.day} days)`);
  for (const a of state.armies) if (a.civ === m.id && a.omen && a.omen.until > state.day) work.push(goodOmen(state, a) ? `☋ The ${esc(a.name)} marches under a good omen (${a.omen.until - state.day} days)` : `☋ An ill omen hangs over the ${esc(a.name)} (${a.omen.until - state.day} days)`);
  for (const x of m.mods || []) if (x.until > state.day && /Verdant|Restoration|blight|Sacrifice/i.test(x.src || '')) work.push(`${x.amt > 0 ? '❦' : '⚘'} ${esc(x.src)} on ${esc(state.provinces[x.prov]?.name || 'the realm')}: ${x.key === 'b_farm' ? `farms ${x.amt > 0 ? '+' : ''}${x.amt}%` : `${x.key} ${x.amt > 0 ? '+' : ''}${x.amt}`} (${x.until - state.day} days)`);
  return `<h2>Spellbook</h2>
    <p class="lore">Each art your scholars master opens a spell: a new thing the realm can do, cast on a place or an army on the map like an order. Spells cost mana crystals (from crystal works, after Crystal lore), some cost soul essence, and the haruspices pay in beasts (food) instead. The casters must rest between castings.</p>
    <div class="spellkv"><span>Mana crystals</span><b>${Math.floor(m.stock.mana)}</b><span>Soul essence</span><b>${Math.floor(m.stock.essence || 0)}</b><span>Spells known</span><b>${known.length} of ${SPELL_ORDER.length}</b></div>
    ${tithePanel(state, m)}
    <h3>Spells</h3>${[...known, ...SPELL_ORDER.filter(k => !known.includes(k))].map(row).join('')}
    <h3>Magic at work</h3>${work.length ? `<ul class="small">${work.map(w => `<li>${w}</li>`).join('')}</ul>` : '<p class="muted small">No spells are at work in the land you know.</p>'}
    <p class="small muted">Counterplay: a Greater Ward turns hostile spells aside, Firestorm and Blight need a war, and Read the Entrails tears a Veil of Shadows. Other courts cast too, and remember who burned their armies.</p>`;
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
    out.push({ key: 'spell:' + k, label: `Cast ${S.label} (${costText(k)})`, icon: S.icon, ok: !why, why, cmds: why ? [] : [{ type: 'cast', spell: k, ...tt }], alt: true });
  }
  return out;
}
