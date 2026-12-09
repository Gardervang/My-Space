// ASP-12: the Regions tab (Government window), the province line and the outliner's warnings.
import { REGION, AUTONOMY, INTERESTS, districtsOf, districtOf, provincesOf, remoteness, maxDistricts, layout, candidates,
  districtName, interestMet, whyNotFound, whyNotAppoint, whyNotDismiss, whyNotHonour, whyNotAutonomy, whyNotConcede, whyNotSuppress,
  dismissCost, honourCost, arrestMen, salaryOf, regionTax } from '../sim/regions.js';

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const act = (a, arg = {}) => `data-act="${a}" data-arg='${esc(JSON.stringify(arg))}'`;
const btn = (label, why, arg, title = '') => `<button class="btn" ${why ? `disabled title="${esc(why)}"` : `title="${esc(title)}"`} ${act('region', arg)}>${esc(label)}</button>`;
const pips = (n) => '●'.repeat(n) + '○'.repeat(5 - n);
const meter = (v, cls = '') => `<span class="bar ${cls}" style="display:inline-block;width:70px;vertical-align:middle"><i style="width:${Math.round(v)}%"></i></span> ${Math.round(v)}`;

function districtCard(state, m, d) {
  const ps = provincesOf(state, m, d), towns = ps.filter(p => p.settlement);
  const I = INTERESTS[d.interest], met = interestMet(state, m, d), g = d.gov;
  let h = `<div class="card region${d.rising ? ' alarm' : g?.overmighty ? ' warn' : ''}"><h3>${esc(districtName(state, d))} <span class="muted small">· ${ps.length} provinces, ${towns.length} town${towns.length === 1 ? '' : 's'}, ${towns.reduce((s, p) => s + Math.round(p.pop.civilians), 0).toLocaleString('en')} people</span></h3>`;
  h += `<p class="small">${I ? `It is ${I.label} and wants ${esc(I.want)}: <b class="${met ? 'good' : 'bad'}">${met ? 'satisfied' : 'not satisfied'}</b>.` : ''} Content ${meter(d.content)}</p>`;
  h += `<p class="small">Autonomy: ${AUTONOMY.map((A, i) => i === d.autonomy ? `<b>${esc(A.label)}</b>` : btn(A.label, whyNotAutonomy(state, m, d, i), { action: 'autonomy', district: d.id, level: i }, `${A.tax}% tax, +${A.control} control, +${A.mood} mood${i < d.autonomy ? `; taking rights back costs ${REGION.revoke.authority} Authority and ${REGION.revoke.loyalty} loyalty` : ''}`)).join(' ')}
    <span class="muted">Taxes here ${regionTax(state, m, towns[0]?.id ?? d.seat) >= 0 ? '+' : ''}${regionTax(state, m, towns[0]?.id ?? d.seat)}%.</span></p>`;
  if (g) {
    h += `<p class="small"><b>Governor ${esc(g.name)}</b> · ability ${pips(g.ability)} · ambition ${pips(g.ambition)} · since ${Math.floor((state.day - g.since) / 360)} yrs · pay ${salaryOf(g)} gold/mo</p>`;
    h += `<p class="small">Loyalty ${meter(g.loyalty, g.loyalty < REGION.overmighty.loyalty ? 'bad' : '')} &nbsp; Power ${meter(g.power, g.power >= REGION.overmighty.power ? 'bad' : '')}</p>`;
    if (d.rising) {
      const left = Math.max(0, Math.ceil((REGION.riseDays - (state.day - d.rising.since)) / 30));
      h += `<p class="small bad"><b>In open revolt.</b> The region pays nothing and slips from the crown's hold. In ${left} months ${esc(districtName(state, d))} breaks away as a free city.</p>`;
      h += `<p>${btn(`Concede self-rule (${honourCost(d)} gold, −5 legitimacy)`, whyNotConcede(state, m, d), { action: 'concede', district: d.id })} ${btn(`Arrest the governor (${arrestMen(d).toLocaleString('en')} soldiers at the seat)`, whyNotSuppress(state, m, d), { action: 'suppress', district: d.id })}</p>`;
    } else {
      if (g.overmighty) h += `<p class="small bad"><b>Overmighty.</b> ${esc(g.name)} keeps half the region's taxes and, when the ruler dies, will claim the throne (power ${Math.round(g.power)} against legitimacy ${Math.round(m.legitimacy)}: ${g.power > m.legitimacy ? 'the claim would succeed' : 'the court would hold'}). Under ${REGION.rising.loyalty} loyalty comes open revolt.</p>`;
      h += `<p>${btn(`Honour at court (${honourCost(d)} gold, +${REGION.honour.loyalty} loyalty)`, whyNotHonour(state, m, d), { action: 'honour', district: d.id })} ${btn(`Dismiss (${dismissCost(d)} Authority)`, whyNotDismiss(state, m, d), { action: 'dismiss', district: d.id }, g.overmighty ? 'An overmighty governor will refuse and rise' : '')}</p>`;
    }
  } else {
    h += `<p class="small muted">No governor: the region is run by clerks from the seat. A governor's ability (1–5) raises or lowers control and taxes here; ambition makes the governor's power grow and loyalty thin.</p><div class="opts">`;
    h += candidates(state, m, d).map((c, i) => `<button class="opt" ${whyNotAppoint(state, m, d, i) ? `disabled title="${esc(whyNotAppoint(state, m, d, i))}"` : ''} ${act('region', { action: 'appoint', district: d.id, i })}><b>${esc(c.name)}</b><span>ability ${pips(c.ability)} · ambition ${pips(c.ambition)} · ${REGION.appoint.gold} gold, ${REGION.appoint.authority} Authority</span></button>`).join('') + '</div>';
  }
  h += `<p class="small"><button class="linkbtn" ${act('region', { action: 'abolish', district: d.id })}>Return the region to the crown</button></p></div>`;
  return h;
}

export function regionsPanel(state) {
  const m = state.civs[state.playerCiv], L = layout(state, m), ds = districtsOf(m);
  const remote = state.provinces.filter(p => p.owner === m.id && remoteness(state, m, p.id) > 0);
  let h = `<h2>Regions and governors</h2><p class="small muted">Land more than ${REGION.reach} steps from the seat that rules it holds less firmly (−${REGION.remoteControl} control a step, up to −${REGION.remoteControlMax}) and its towns grumble (−${REGION.remoteMood} mood a step). A realm of ${REGION.minProvs}+ provinces may raise one regional capital per ${REGION.perDistrict} provinces: a town at least ${REGION.seatDist} steps from every other seat.</p>`;
  h += `<p class="small">${L.provs} provinces · ${ds.length} of ${maxDistricts(state, m)} regional capitals · ${remote.length ? `<b>${remote.length} far from any seat</b>: ${remote.slice(0, 8).map(p => esc(p.name)).join(', ')}${remote.length > 8 ? '…' : ''}` : 'no province lies far from a seat'}</p>`;
  const seats = state.provinces.filter(p => p.owner === m.id && p.settlement && p.id !== m.capital && !ds.some(d => d.seat === p.id))
    .map(p => ({ p, why: whyNotFound(state, m, p.id), far: remoteness(state, m, p.id) })).filter(x => !/needs \d+ provinces|Too near/.test(x.why || '') || x.far > 0).sort((a, b) => b.far - a.far).slice(0, 6);
  if (L.provs >= REGION.minProvs && seats.length) h += `<h3>Raise a regional capital <span class="muted small">(${REGION.found.gold} gold, ${REGION.found.authority} Authority)</span></h3><p>${seats.map(x => btn(x.p.name, x.why, { action: 'found', prov: x.p.id }, `${x.far ? `${x.far} steps beyond reach` : ''}`)).join(' ')}</p>`;
  h += ds.map(d => districtCard(state, m, d)).join('') || `<p class="small muted">${L.provs < REGION.minProvs ? `When the realm holds ${REGION.minProvs} provinces it may be ruled by regions.` : 'No regional capitals yet: the capital rules every province.'}</p>`;
  if (m.usurper) h += `<p class="small muted">The throne was seized by ${esc(m.usurper.name)}, once governor of ${esc(m.usurper.from)}.</p>`;
  return h;
}

export function regionLine(state, p) {
  if (p.owner == null) return '';
  const civ = state.civs[p.owner], d = districtOf(state, civ, p.id), far = remoteness(state, civ, p.id);
  if (!d && !far && layout(state, civ).provs < REGION.minProvs) return '';
  const g = d?.gov;
  return `<p class="small">${d ? `Region of <b>${esc(districtName(state, d))}</b> (${AUTONOMY[d.autonomy].label.toLowerCase()}${g ? `, governor ${esc(g.name)}` : ''}${d.rising ? ', <b class="bad">in revolt</b>' : ''})` : 'Ruled from the capital'}${far ? ` · <span class="bad">${far} step${far === 1 ? '' : 's'} beyond reach</span>` : ''}${p.owner === state.playerCiv ? ` <button class="linkbtn" ${act('screen', { id: 'regions' })}>Regions →</button>` : ''}</p>`;
}

export function regionAlerts(state) {
  const m = state.civs[state.playerCiv], out = [];
  for (const d of districtsOf(m)) {
    if (d.rising) out.push({ i: '⚔', t: `${d.gov.name} of ${districtName(state, d)} is in revolt`, d: 'Concede self-rule or arrest the governor', a: 'screen', arg: { id: 'regions' }, tone: 'bad' });
    else if (d.gov?.overmighty) out.push({ i: '♜', t: `${d.gov.name} of ${districtName(state, d)} is overmighty`, d: `Loyalty ${Math.round(d.gov.loyalty)}, power ${Math.round(d.gov.power)}`, a: 'screen', arg: { id: 'regions' }, tone: 'bad' });
    else if (!d.gov) out.push({ i: '♜', t: `${districtName(state, d)} has no governor`, d: 'Appoint one of three candidates', a: 'screen', arg: { id: 'regions' } });
  }
  const L = layout(state, m);
  if (L.provs >= REGION.minProvs && districtsOf(m).length < maxDistricts(state, m) && state.provinces.some(p => p.owner === m.id && remoteness(state, m, p.id) > 1)) out.push({ i: '♜', t: 'Provinces lie far from any seat', d: 'Raise a regional capital', a: 'screen', arg: { id: 'regions' } });
  return out;
}
