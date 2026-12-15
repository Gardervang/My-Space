// Story events: what happened, told as a story, with the choices it calls for.
// The simulation records ids (see sim/events.js); this file turns them into a scene and words.
import { AGES } from '../sim/ages.js';
import { DANGERS } from '../sim/reckoning.js';
import { TECHS, THREATS, ANCESTRIES, TERRAIN } from '../sim/data.js';
import { formatDate } from '../sim/sim.js';
import { VARIANTS } from '../sim/sites.js';
import { PROFESSIONS, TIERS, art } from '../sim/professions.js';
import { treatyDesc, termsLine } from './war_ui.js';
import { armsOf } from './heraldry.js';
import { chapterEvent } from './origin_ui.js';
import { greatWorkEvent } from './legend_ui.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pick = (seed, arr) => arr[Math.abs(seed) % arr.length];
const TINCT_NAME = { or: 'gold', argent: 'silver', sable: 'black', gules: 'red', azure: 'blue', vert: 'green', purpure: 'purple' };
const FIELD_FLAVOUR = {
  society: ['Clerks, magistrates and village elders argued it out over a long winter.', 'It began as a pamphlet. Now every steward in the realm quotes it.'],
  nature: ['Specimens were pressed, dissected and drawn until the pattern showed itself.', 'Herders, midwives and surveyors had half known it; now it is written down.'],
  engineering: ['The workshop smelled of hot iron for weeks; then the first one worked.', 'The masters’ guild tested it twice and declared it sound.'],
  supernatural: ['Your scholars sat up through many nights with candles and old books.', 'What was rumour in the taverns is now written down, argued and understood.'],
};

// What a find is worth, in words a steward would use (no loot-game rarity labels on the events)
export function worthOf(value) {
  return value >= 300 ? 'A king\u2019s ransom' : value >= 150 ? 'A rich prize' : value >= 70 ? 'A fine piece' : value >= 30 ? 'A modest find' : 'A trinket';
}

const DIV_PHRASE = {
  perPale: 'halved with', perFess: 'halved with', perBend: 'cut diagonally with', quarterly: 'quartered with', chevron: 'under a chevron of',
  saltire: 'crossed by a saltire of', cross: 'crossed by a cross of', pale: 'with a pale of', fess: 'with a band of', chief: 'beneath a chief of',
  bordure: 'within a border of', paly: 'striped with', chequy: 'chequered with',
};
const CHARGE_NAME = { fleur: 'fleur-de-lis', swords: 'pair of crossed swords', sun: 'sun', bolt: 'lightning bolt', eye: 'eye', flame: 'flame', bell: 'bell', shell: 'shell' };
function armsLine(civ) {
  const a = armsOf(civ);
  const what = `a ${TINCT_NAME[a.chargeColor]} ${CHARGE_NAME[a.charge] || a.charge}`;
  return a.division === 'plain' ? `${what} on their own colours` : `${what} on their own colours, ${DIV_PHRASE[a.division]} ${TINCT_NAME[a.tincture]}`;
}

// → { kind, title, eyebrow, html, great, art: {...}, buttons: [{ label, act, arg, primary }] } or null when stale.
export function eventView(state, ev) {
  const m = state.civs[state.playerCiv];
  const P = (id) => state.provinces[id];
  const when = formatDate(ev.day);
  const base = { kind: ev.kind, art: { kind: ev.kind, seed: ev.id * 31 + state.seed, color: m.color, arms: m.arms } };
  const ok = (label = 'Very well') => ({ label, act: 'evAck', arg: { id: ev.id }, primary: true });
  const go = (label, then) => ({ label, act: 'evAck', arg: { id: ev.id, then } });

  switch (ev.kind) {
    case 'contact': {
      const o = state.civs[ev.civ], p = P(ev.prov), cap = P(o.capital);
      const A = ANCESTRIES[o.ancestry];
      return { ...base, art: { ...base.art, otherColor: o.color, otherArms: o.arms },
        eyebrow: `${when} · First contact`, title: `Banners on the horizon: ${o.name}`,
        html: `<p>Riders came back to ${esc(P(m.capital).name)} with news. Beyond ${esc(p.name)} they saw banners they did not know, ${esc(armsLine(o))}${o.arms && o.arms.motto ? `, stitched with the words <i>“${esc(o.arms.motto)}”</i>` : ''}.</p>
          <p>These are the people of <b>${esc(o.name)}</b>: ${A.plural.toLowerCase()}, ruled from ${m.knowledge[cap.id] ? esc(cap.name) : 'a city your scouts have not yet seen'}${o.ruler ? ` by ${esc(o.ruler)}` : ''}. They have surely been watching your riders too.</p>
          <p class="muted">You are no longer alone in the world. Friend, partner or rival: what they become is up to you.</p>`,
        buttons: [go('Send envoys', { screen: 'diplomacy' }), go('Show me their land', { prov: ev.prov }), ok('We will watch them')] };
    }
    case 'ruin': {
      const p = P(ev.prov), e = m.evidence[p.id] || {};
      if (!p.site) return null;
      return { ...base, eyebrow: `${when} · Discovery`, title: `The ruin at ${p.name}`,
        html: `<p>Your surveyors found old stones in ${esc(p.name)}: walls too regular for nature, buried halfway in the ${TERRAIN[p.terrain] ? esc(p.terrain) : 'earth'}. The locals will not go near the place after dark.</p>
          ${e.hint ? `<p><i>${esc(VARIANTS[p.site.variant].hint)}</i></p>` : '<p>Whoever built it lived before the Sundering. Nobody remembers who they were.</p>'}
          <p class="muted">A company of adventurers could go inside. Ruins hold danger, knowledge and sometimes treasure.</p>`,
        buttons: [go('Send a company', { prov: p.id, tab: 'land' }), ok('Not yet')] };
    }
    case 'threat': {
      const p = P(ev.prov);
      if (!p.threat) return null;
      const T = THREATS[p.threat.kind];
      const lines = { bandits: 'Smoke from their camp fires can be seen for miles. Travellers stopped coming this way a season ago.', wolves: 'Shepherds speak of wolves the size of ponies, and of whole flocks gone in a night.', brigands: 'Deserters and outlaws have fortified an old hill. They take what they want from anyone who passes.', haunting: 'Cold lights move between the stones at night. The dead do not rest here.', beasts: 'Something with too many teeth has made its den here. Herds vanish; hunters do not come back.', coven: 'Sorcerers who answer to no academy have gathered here, and the dead birds fall in circles.', wyrm: 'A wyrm older than the kingdoms sleeps on a hoard here, and wakes hungry.' };
      return { ...base, eyebrow: `${when} · Danger`, title: `${T.label} in ${p.name}`,
        html: `<p>${esc(lines[p.threat.kind] || 'Something dangerous has made this land its own.')}</p>
          <p>Your surveyors judge them about <b>${Math.round(p.threat.strength / 50) * 50}</b> strong. Until they are driven out, nobody can lawfully claim ${esc(p.name)}, and the land around it suffers.</p>`,
        buttons: [go('Plan an attack', { prov: p.id, tab: 'land' }), ok('Leave them for now')] };
    }
    case 'chapter': return chapterEvent(state, ev, base, when, ok, go); // ASP-1
    case 'greatwork': return greatWorkEvent(state, ev, base, when, ok, go); // ASP-3
    case 'age': {
      const A = AGES[ev.age];
      const why = ev.why === 'time' ? 'Long years have passed, and the world has drifted on.' : 'Its signs have spread across the realms of the world.';
      const next = AGES[ev.age + 1] ? `The signs of the ${AGES[ev.age + 1].name} are on the Ages screen (G).` : 'It is the last age of this world.';
      const wild = { 2: 'Monsters have made lairs in the wild.', 3: 'Rogue covens of sorcerers hide in the wild.', 4: 'Ancient wyrms have woken and made their roosts.', 5: 'What slept is waking.' }[ev.age] || '';
      return { ...base, eyebrow: `${when} · ${esc(A.genre)}`, title: `The ${A.name}`,
        html: `<p><i>${esc(A.question)}</i></p><p>The chroniclers of ${esc(m.name)} agree: the world has changed. ${esc(A.text[0].toUpperCase() + A.text.slice(1))} ${why}</p>
          <p>New wonders stir in the wild. Surveyors will find things where there was nothing before; land your realm thought fully explored may hide more. ${wild}</p>
          <p class="muted">${next} An age changes the world, not your realm: you choose what your realm becomes.</p>`,
        buttons: [go('The ages of the world', { screen: 'world' }), ok('Let it begin')] };
    }
    case 'reckoning': {
      const D = DANGERS[ev.danger];
      if (!D) return null;
      const how = { breach: 'The seals broke under what the realms laid on them.', ambition: 'A Grand Ambition, set in motion, broke what held it.', accident: 'Nobody meant it. What the realms did for their own ends woke it.', external: 'Whatever the realms had done, it was always coming.' }[ev.how] || '';
      const test = { deathless: 'Armies can clear the hosts and storm the barrows; the priests of a temple can consecrate them.', reclaimed: 'Soldiers can cut the overgrowth back; only the grove rite truly ends a heart-tree.', sundering: 'Swords are useless against it. Only a seal, made with warding circles or ward lore, closes a rift.' }[ev.danger];
      return { ...base, eyebrow: `${when} · The Reckoning`, title: D.label,
        html: `<p>${esc(how)} ${esc(D.foe[0].toUpperCase() + D.foe.slice(1))} rise against every realm alike.</p><p>${esc(test)}</p>
          <p class="muted">In half a year it breaks upon the world. Its sources, and what your realm can do, are on the Ages screen (G).</p>`,
        buttons: [go('The ages of the world', { screen: 'world' }), ok('We will stand')] };
    }
    case 'omen': {
      const D = DANGERS[ev.danger], p = P(ev.prov);
      if (!D) return null;
      const titles = ['', `The ${D.site} of ${p.name}`, `The ${D.site} stirs`, 'The omens multiply', 'The forgotten warning'];
      return { ...base, eyebrow: `${when} · Omen`, title: titles[ev.stage] || 'An omen',
        html: `<p>${esc(D.omens[ev.stage - 1])}</p>${ev.stage >= 2 ? '<p class="muted">Your scholars can now read how restless it is. Its omens are on the Ages screen (G); a realm that understands them can keep watch.</p>' : '<p class="muted">Nobody knows what it means. The chroniclers have written it down.</p>'}`,
        buttons: [go('The ages of the world', { screen: 'world' }), go('Show me', { prov: p.id }), ok('Let it be')] };
    }
    case 'fall': { // LATE-02: a realm of the world is no more
      const o = state.civs[ev.civ];
      if (!o) return null;
      const by = (ev.by || []).map(id => state.civs[id]).filter(Boolean);
      const mine = (ev.by || []).includes(m.id);
      return { ...base, image: 'assets/events/story_tyrant.webp', great: mine,
        eyebrow: `${when} · ${ev.integrated ? 'A crown yielded' : 'A realm falls'}`, title: `The end of ${o.name}`,
        html: `<p>${esc(ev.text)}</p>
          <p>${ev.integrated ? 'Its banners come down without a battle; its people keep their homes under a new crown.' : 'Its statues are pulled down in the squares, and its banners are burned or folded away.'} ${mine ? `${esc(m.name)} takes its share of the land; the new provinces will need time to accept your rule.` : by.length ? `The chroniclers of ${esc(m.name)} note who grew by it: ${by.map(c => esc(c.short)).join(' and ')}.` : ''}</p>
          <p class="muted">A realm can fall. Every town held by its enemies for long enough, and no peace to save it, ends a court for ever.</p>`,
        buttons: [go('Show me the land', { prov: o.capital }), ok('So ends a realm')] };
    }
    case 'lead': {
      const p = P(ev.prov);
      return { ...base, eyebrow: `${when} · Investigation`, title: `A lead in ${p.name}`,
        html: `<p>Your ${esc(ev.field)} scholars have exhausted ordinary study and turned to old records, travellers' tales and half-burned maps. Their trail ends in <b>${esc(p.name)}</b>: something there has not been seen.</p>
          <p class="muted">Send surveyors to learn what it is.</p>`,
        buttons: [go('Show me', { prov: p.id }), ok('Later')] };
    }
    case 'tech': {
      const t = TECHS[ev.tech];
      if (!t) return null;
      return { ...base,
        eyebrow: `${when} · ${t.field[0].toUpperCase() + t.field.slice(1)}`, title: `Mastered: ${t.label}`,
        html: `<p>${esc(pick(ev.id, FIELD_FLAVOUR[t.field] || FIELD_FLAVOUR.society))}</p><p class="effect">${esc(t.effect)}</p>`,
        buttons: [go('Choose the next study', { screen: 'knowledge' }), ok('Excellent')] };
    }
    case 'find': {
      const f = (state.finds || []).find(x => x.id === ev.find);
      if (!f) return null;
      const finder = state.characters.find(c => c.id === f.finder);
      const k = f.company != null ? state.companies.find(x => x.id === f.company) : null;
      return { ...base, great: f.value >= 150,
        eyebrow: `${when} · Treasure · ${worthOf(f.value)}`, title: f.name,
        html: `<p>${finder ? `<b>${esc(finder.name)}</b>${k ? ` of ${esc(k.name)}` : ''}` : 'Your adventurers'} found it ${f.where ? esc(f.where) : `deep in the ruin at ${esc(P(f.origin).name)}`}${f.where ? '' : ', ' + pick(f.id, ['wrapped in rotten silk', 'under a fallen pillar', 'in a niche sealed with wax', 'in the hand of a long-dead guard', 'behind a false stone'])}.</p>
          <p>${esc(f.desc)} Merchants would pay <b>${f.value} gold</b> for it.</p>`,
        buttons: [{ label: `Sell it for ${f.value} gold`, act: 'evAck', arg: { id: ev.id, then: { sell: f.id } } }, ok('Keep it in the treasury')] };
    }
    case 'relic': {
      const i = state.items.find(x => x.id === ev.item);
      if (!i) return null;
      return { ...base, great: true,
        eyebrow: `${when} · Relic of the old world`, title: i.name,
        html: `<p>${esc(i.desc)}</p><p>It came ${i.where ? esc(i.where) : `out of the ruin at ${esc(P(i.origin).name)}`} and now rests in your treasury. Your scholars already argue about what it means, and about what it could teach you.</p>
          ${i.lesson && TECHS[i.lesson] ? `<p>Your scholars believe it can teach <b>${esc(TECHS[i.lesson].label)}</b> (${esc(TECHS[i.lesson].field)}). Another realm might have learned something else from it.</p><p class="muted">The research opportunity stays open only while the relic is yours.</p>` : i.lesson === null ? `<p class="muted">It teaches nothing your scholars do not already know, but their notes were worth some research.</p>` : `<p class="muted">A new research opportunity is open. It stays open only while the relic is yours.</p>`}`,
        buttons: [go('Open Knowledge', { screen: 'knowledge' }), ok('Guard it well')] };
    }
    case 'war': {
      const w = state.wars.find(x => x.id === ev.war);
      if (!w) return null;
      const enemy = state.civs[w.att[0]], obj = P(w.goal.prov);
      const called = !w.def.includes(m.id) || w.def[0] !== m.id;
      return { ...base, art: { ...base.art, otherColor: enemy.color, otherArms: enemy.arms },
        eyebrow: `${when} · War`, title: called ? `Called to war against ${enemy.short}` : `${enemy.name} declares war`,
        html: called ? `<p>Your alliance has been called upon. ${esc(enemy.name)} has attacked ${esc(state.civs[w.def[0]].short)}, and your envoys gave their word. Your banners march with your ally’s.</p>`
          : `<p>A herald in ${esc(enemy.short)}’s colours rode up to the gates of ${esc(P(m.capital).name)} and read the declaration aloud in the square. ${esc(enemy.name)} wants <b>${esc(obj.name)}</b>, and means to take it by force.</p>
          <p>Gather your soldiers and defend your land, or look for a peace you can live with.</p>`,
        buttons: [go('To arms!', { screen: 'war' }), go('Show the objective', { prov: obj.id }), ok('We will see')] };
    }
    case 'offer': {
      const o = state.offers.find(x => x.id === ev.offer);
      if (!o) return null;
      const from = state.civs[o.from];
      // a loan, an accord or a union is answered with its full terms on the Diplomacy screen (QA:
      // the envoy's letter only knows how to word a treaty or a peace)
      if (o.kind !== 'peace' && o.kind !== 'treaty') {
        const what = o.kind === 'loan' ? `asks to borrow ${o.amount} gold` : o.kind === 'union' ? 'proposes a union of your realms' : 'proposes an accord';
        return { ...base, art: { ...base.art, otherColor: from.color, otherArms: from.arms },
          eyebrow: `${when} · Envoy from ${from.short}`, title: `${from.short} ${what}`,
          html: `<p>An envoy of ${esc(from.name)} waits in your hall with a sealed letter. Its terms are set out on the Diplomacy screen.</p>
            <p class="muted">The envoy will wait until ${formatDate(o.expires)}.</p>`,
          buttons: [go('Read the terms', { screen: 'diplomacy' }), ok('Later')] };
      }
      const peace = o.kind === 'peace';
      return { ...base, art: { ...base.art, otherColor: from.color, otherArms: from.arms },
        eyebrow: `${when} · Envoy from ${from.short}`, title: peace ? `${from.short} sues for peace` : `${from.short} proposes an agreement`,
        html: `<p>An envoy of ${esc(from.name)} waits in your hall${peace ? ', looking tired of the war' : ''}. They bring a sealed letter.</p>
          <p class="effect">${esc(peace ? termsLine(state, o.terms) : treatyDesc(state, o))}</p>
          <p class="muted">The envoy will wait until ${formatDate(o.expires)}.</p>`,
        buttons: [{ label: 'Accept', act: 'evAck', arg: { id: ev.id, then: { answer: o.id, accept: true } }, primary: true }, { label: 'Decline', act: 'evAck', arg: { id: ev.id, then: { answer: o.id, accept: false } } }, go('Decide later', { screen: peace ? 'war' : 'diplomacy' })] };
    }
    case 'settled': {
      const p = P(ev.prov);
      return { ...base, eyebrow: `${when} · Expansion`, title: `A new village: ${p.name}`,
        html: `<p>The settlers’ carts arrived in ${esc(p.name)} at last. Within a month there were roofs, a well and a field of turned earth. Children ran along the new fences.</p>
          <p>It is a small place for now, but it is yours. Give it buildings and people and it will grow into a town.</p>`,
        buttons: [go('Visit the village', { prov: p.id, tab: 'settlement' }), ok('Long may it stand')] };
    }
    case 'trained': { // CLS-01: someone completes training into a new profession
      const c = state.characters.find(x => x.id === ev.char);
      const Pr = PROFESSIONS[ev.to];
      if (!c || !Pr) return null;
      const founder = m.founders?.[ev.to]?.id === c.id;
      return { ...base, eyebrow: `${when} · ${TIERS[Pr.tier]} profession`, title: `${c.name} is now ${art(Pr.label)} ${Pr.label}`,
        html: `<p>${esc(c.name)} has finished training. ${esc(Pr.desc)}</p><p><b>Brings:</b> ${Pr.gifts.map(esc).join(' · ')}</p>${founder ? `<p>${esc(c.name)} is the first ${esc(Pr.label.toLowerCase())} trained in ${esc(m.short)}: the Chronicle records the founding of a tradition.</p>` : ''}`,
        buttons: c.company != null ? [go('See the company', { company: c.company }), ok('Good')] : [ok('Good')] };
    }
    case 'passing': { // GEN-01: an adventurer dies of old age
      const c = state.characters.find(x => x.id === ev.char);
      if (!c) return null;
      const k = ev.company != null ? state.companies.find(x => x.id === ev.company) : null;
      return { ...base, eyebrow: `${when} · A passing`, title: `${c.name} has died`,
        html: `<p>${esc(c.name)} died in ${esc(P(m.capital).name)} at the age of ${c.died?.age ?? '?'}, of nothing worse than the years. ${c.deeds.length ? `They are remembered for this: ${esc(c.deeds[c.deeds.length - 1].toLowerCase())}.` : 'They served quietly and well.'}</p>
          <p>${k ? `${esc(k.name)} records the name in its roll${k.fallen ? ', the last of them' : ', and a place stands open'}.` : 'Their name is kept in the hall.'}</p>`,
        buttons: k && !k.fallen ? [go('See the company', { company: k.id }), ok('Remember them')] : [ok('Remember them')] };
    }
    case 'home': {
      const k = state.companies.find(x => x.id === ev.company);
      if (!k) return null;
      return { ...base, eyebrow: `${when} · Homecoming`, title: `${k.name} is home`,
        html: `<p>Dusty and tired, ${esc(k.name)} rode back through the gates of ${esc(P(m.capital).name)}. ${esc(ev.text || '')}</p>
          <p>They will rest, heal and restock for about a month. Then they are ready for the next task.</p>`,
        buttons: [go('See the company', { company: k.id }), ok('Welcome home')] };
    }
  }
  return null;
}
