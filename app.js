'use strict';
{
const { DAYS, NUTS, burn } = Core;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = v => JSON.parse(JSON.stringify(v));
const r0 = n => Math.round(n), r1 = n => (Math.round(n * 10) / 10).toString(), gbp = n => '£' + n.toFixed(2);
const sgn = (n, f = r0) => (n > 0 ? '+' : n < 0 ? '−' : '') + f(Math.abs(n));
const g = n => n >= 1000 ? r1(n / 1000) + 'kg' : (n < 10 ? r1(n) : r0(n)) + 'g';
const http = u => /^https:\/\//.test(u || '') ? u : '';
const LABEL = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Evening meal', snack: 'Snack', sauce: 'Sauce' };
const PLURAL = { breakfast: 'Breakfasts', lunch: 'Lunches', dinner: 'Evening meals', snack: 'Snacks', sauce: 'Sauces' };
const NLAB = { kcal: 'Calories', p: 'Protein', c: 'Carbs', f: 'Fat', fib: 'Fibre' };
const isOff = d => S.off.includes(d), cardio = d => S.cardio.includes(d), dayText = d => (isOff(d) ? 'Day off' : 'Work day') + (cardio(d) ? ', cardio' : '');
const dots = d => `<span class="dots">${isOff(d) ? '<i class="off"></i>' : ''}${cardio(d) ? '<i class="cardio"></i>' : ''}</span>`;
const WHEN = { pm: 'At work, or in the afternoon', home: 'When you get home', eve: 'After dinner' };
const slotTime = (d, slot, e) => slot !== 's' || e.w === 'sauce' ? '' : isOff(d) && e.w !== 'eve' ? 'in the afternoon' : { pm: 'for work', home: 'when you get home' }[e.w] || 'after dinner';
const stlb = n => { const x = Math.round(n * 10) / 10, st = Math.floor(x / 14); return `${st}st ${r1(x - st * 14)}lb`; };
const CATS = ['Fruit and veg', 'Meat and fish', 'Dairy and eggs', 'Bakery', 'Frozen', 'Tins, pasta and rice', 'Sauces, herbs and oils', 'Breakfast and snacks', 'Other'];
const SRC = { off: 'Pack label via Open Food Facts', cofid: 'UK food tables', mixed: 'Pack label, gaps from UK food tables', est: 'Estimate', user: 'Checked by you' };

/* ---------- saved state ---------- */
const KEY = 'weeklymeals.v1', PLAN_OFF = [5, 6]; // starter weeks are written with Saturday and Sunday off
const starter = id => { const p = DATA.plans.find(p => p.id === id) || DATA.plans[0]; return { base: p.id, name: p.name, days: P ? P.arrange(clone(p.days), PLAN_OFF, S.off, S.target.lo, S.target.hi, S.target.p) : clone(p.days) }; };
let DB, P;
const fresh = () => ({ v: 1, plan: starter(DATA.plans[0].id), saved: [], meals: {}, ings: {}, edits: {}, pantry: {}, plenty: {}, ticks: {}, target: { lo: 1400, hi: 1500, p: 90, fib: 25 }, off: [...PLAN_OFF], cardio: [], daysSet: false, log: [] });
let S = fresh(), canSave = true;
const adopt = o => {
  if (!o || o.v !== 1 || !Array.isArray(o.plan?.days) || o.plan.days.length !== 7) throw Error('Not a planner backup');
  S = Object.assign(fresh(), o);
  const num = v => Number(v) || 0, T = S.target;
  S.target = { lo: num(T.lo) || 1400, hi: num(T.hi) || 1500, p: num(T.p), fib: num(T.fib) };
  for (const k of ['off', 'cardio']) S[k] = DAYS.map((_, i) => i).filter(i => Array.isArray(S[k]) && S[k].includes(i));
  S.log = S.log.map(x => ({ date: String(x.date), lb: num(x.lb), kcal: num(x.kcal) }));
};
try { const t = localStorage.getItem(KEY); if (t) adopt(JSON.parse(t)); } catch (e) { console.warn('Saved plan could not be read', e); }
function rebuild() {
  DB = { ings: { ...DATA.ings, ...S.ings }, meals: { ...DATA.meals, ...S.meals } };
  for (const k in S.edits) if (DB.ings[k]) { const o = DB.ings[k], e = S.edits[k]; DB.ings[k] = { ...o, ...e, packs: e.pack === o.pack && e.price === o.price ? o.packs : undefined }; }
  P = Core.make(DB);
}
rebuild();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); canSave = true; } catch { canSave = false; } };

const U = { tab: 'week', day: (new Date().getDay() + 6) % 7, view: matchMedia('(min-width:1000px)').matches ? 'all' : 'day', q: '', type: 'all', tag: '', sort: 'name', lib: 'meals', iq: '' };
let undoState = null, toastT;
/** Change the saved state, redraw, and offer undo */
function change(msg, fn) { const before = clone(S); fn(); undoState = before; rebuild(); save(); render(); toast(canSave ? msg : 'Changed, but this browser is not saving. Export a backup.', true); }
function toast(msg, undo) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-act="undo">Undo</button>' : ''}`; t.hidden = false;
  ($('#sheet').open ? $('#sheet') : document.body).append(t); clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 7000);
}

/* ---------- helpers ---------- */
const DAY3 = DAYS.map(d => d.slice(0, 3));
const ref = (d, s, i) => s === 's' ? S.plan.days[d].s[i] : S.plan.days[d][s];
const typeOf = s => ({ b: 'breakfast', l: 'lunch', d: 'dinner', s: 'snack' }[s]);
const mins = m => m.prep + m.cook;
const unitText = (k, gr) => { const u = P.ing(k).unit; if (!u) return ''; const n = gr / u[0], q = Math.round(n * 2) / 2; if (!q || Math.abs(n - q) > .13) return ''; return `${q === .5 ? '½' : Math.floor(q) + (q % 1 ? '½' : '')} ${q > 1 ? (u[2] || u[1] + 's') : u[1]}`; };
const entries = () => S.plan.days.flatMap((d, di) => [['b', d.b], ['l', d.l], ['d', d.d], ...d.s.map((e, i) => ['s', e, i])].filter(x => x[1] && P.meal(x[1].m)).map(([s, e, i]) => ({ d: di, s, i, e })));
/** Group portions into cooking sessions. Leftovers are used within 2 days unless the meal freezes. */
function batches() {
  const open = {}, map = new Map();
  for (const it of entries()) {
    const m = P.meal(it.e.m); if (m.serves < 2 || m.type === 'sauce') continue;
    let b = open[m.id];
    if (!b || b.n + it.e.x > m.serves * (m.tags.includes('freezer') && m.type === 'dinner' ? 2 : 1) + .01 || (it.d - b.day > 2 && !m.tags.includes('freezer'))) b = open[m.id] = { day: it.d, n: 0, items: [] };
    b.n += it.e.x; b.items.push(it); map.set(it.e, b);
  }
  return map;
}
const badge = (e, B) => { const b = B.get(e); if (!b) return ''; const first = b.items[0].e === e, n = r1(b.n); return first ? (b.n > e.x ? `<span class="tag">Cook ${n} portions</span>` : '<span class="tag g">Cook 1 portion</span>') : `<span class="tag g">Ready from ${DAY3[b.day]}${b.items.find(it => it.e === e).d - b.day > 2 ? ', freezer' : ''}</span>`; };
const stats = (n, m) => `<span class="stats num"><span><strong>${r0(n.kcal)}</strong> kcal</span><span><strong>${r0(n.p)}g</strong> protein</span>${m ? `<span>${mins(m)} min</span>` : ''}<span>${gbp(n.cost)}</span></span>`;
const mealNut = m => P.entry({ m: m.id, x: 1 });
const have = () => { const h = { ...S.pantry }; for (const k in S.plenty) h[k] = 1e9; return h; };

/* ---------- week ---------- */
/** Snacks and sauces in the order they are eaten, each with its position in the day's list */
const snacks = (d, ...when) => when.flatMap(w => d.s.map((e, n) => [e, n]).filter(([e]) => (WHEN[e.w] || e.w === 'sauce' ? e.w : 'eve') === w));
const askDays = () => S.daysSet ? '' : `<section class="panel ask"><div><b>Which days are you off work?</b><p class="small">Days off get a lunch. Work days get something to take with you instead.</p></div><button class="btn main" data-act="mydays">Set my days</button></section>`;
function week() {
  const seg = `<div class="seg" role="group" aria-label="View"><button data-act="view" data-v="day" aria-pressed="${U.view === 'day'}">Day</button><button data-act="view" data-v="all" aria-pressed="${U.view === 'all'}">Week</button></div>`;
  const B = batches();
  if (U.view === 'all') return `<div class="row between"><h1>Your week</h1>${seg}</div><p class="soft mt" style="margin-top:8px">Tap a meal to see the recipe, change it or swap it.</p>${askDays()}<div class="weekgrid" style="margin-top:16px">${S.plan.days.map((d, i) => {
    const t = P.day(d), cell = (s, e, n) => e && P.meal(e.m) ? `<button data-act="entry" data-d="${i}" data-s="${s}" data-i="${n ?? ''}"><small>${s === 's' ? LABEL[P.meal(e.m).type] : typeOf(s) === 'dinner' ? 'Evening' : LABEL[typeOf(s)]}</small>${esc(P.meal(e.m).name)} ${s === 'd' ? badge(e, B) : ''}</button>` : `<button data-act="swap" data-d="${i}" data-s="${s}"><small>${LABEL[typeOf(s)]}</small>+ Choose</button>`;
    return `<section class="wd"><button class="hd" data-act="day" data-d="${i}" data-v="day">${DAY3[i]}<small>${dayText(i)}</small><small class="num"><b>${r0(t.kcal)}</b> kcal, ${r0(t.p)}g protein</small></button>${cell('b', d.b)}${d.l || isOff(i) ? cell('l', d.l) : ''}${snacks(d, 'pm', 'home').map(([e, n]) => cell('s', e, n)).join('')}${cell('d', d.d)}${snacks(d, 'sauce', 'eve').map(([e, n]) => cell('s', e, n)).join('')}</section>`;
  }).join('')}</div>`;
  const i = U.day, d = S.plan.days[i], t = P.day(d), T = S.target, scale = Math.max(T.hi * 1.25, t.kcal), left = T.lo - t.kcal, over = t.kcal - T.hi;
  const nut = (k, goal) => `<div><b class="num">${r0(t[k])}g</b><span>${NLAB[k]}${goal ? ` of ${goal}g` : ''}</span>${goal ? `<em><i style="width:${Math.min(100, t[k] / goal * 100)}%"></i></em>` : ''}</div>`;
  const slot = (s, e, n) => {
    const name = LABEL[s === 's' && e && P.meal(e.m) ? P.meal(e.m).type : typeOf(s)];
    if (s === 'l' && !e && !isOff(i)) return `<div class="slot quiet"><span class="soft small">No lunch planned on work days</span><button class="btn quiet" data-act="swap" data-d="${i}" data-s="l">Add one</button></div>`;
    if (!e || !P.meal(e.m)) return `<div class="slot"><div><span class="soft small">${name}</span><br><b>Nothing planned</b></div><button class="btn" data-act="swap" data-d="${i}" data-s="${s}">Choose</button></div>`;
    return `<div class="slot"><button class="open" data-act="entry" data-d="${i}" data-s="${s}" data-i="${n ?? ''}"><span class="soft small">${name}${slotTime(i, s, e) ? ', ' + slotTime(i, s, e) : ''}</span><b>${esc(P.meal(e.m).name)}${e.x !== 1 ? ` × ${r1(e.x)}` : ''}</b>${badge(e, B)}${stats(P.entry(e), P.meal(e.m))}</button><button class="btn" data-act="swap" data-d="${i}" data-s="${s}" data-i="${n ?? ''}" aria-label="Swap ${esc(P.meal(e.m).name)}">Swap</button></div>`;
  };
  const put = a => a.map(([e, n]) => slot('s', e, n)).join('');
  return `<div class="row between"><h1>${DAYS[i]}</h1>${seg}</div>
  <div class="strip">${S.plan.days.map((x, n) => `<button data-act="day" data-d="${n}" aria-pressed="${n === i}" aria-label="${DAYS[n]}, ${dayText(n)}"><b>${DAY3[n]}</b><small class="num">${r0(P.day(x).kcal)}</small>${dots(n)}</button>`).join('')}</div>
  ${askDays()}<div class="dayview"><section class="dash" aria-label="Nutrition for ${DAYS[i]}"><div class="row between"><span>${dayText(i)}</span><span class="soft small">target ${T.lo}–${T.hi}</span></div>
    <div class="big num" style="margin-top:8px">${r0(t.kcal)} <span style="font-size:18px;letter-spacing:0">kcal</span></div>
    <div class="meter"><i style="width:${t.kcal / scale * 100}%"></i><u style="left:${T.lo / scale * 100}%;width:${(T.hi - T.lo) / scale * 100}%"></u></div>
    <p class="small">${left > 0 ? `${r0(left)} kcal below your range` : over > 0 ? `${r0(over)} kcal above your range` : 'Within your range'}</p>
    <div class="four">${nut('p', T.p)}${nut('fib', T.fib)}${nut('c')}${nut('f')}</div></section>
  <section>${slot('b', d.b)}${slot('l', d.l)}${put(snacks(d, 'pm', 'home'))}${slot('d', d.d)}${put(snacks(d, 'sauce', 'eve'))}
    <div class="row" style="margin-top:14px"><button class="btn" data-act="addsauce" data-d="${i}">Add a sauce</button><button class="btn" data-act="addsnack" data-d="${i}">Still hungry?</button><button class="btn" data-act="copyday" data-d="${i}">Copy this day</button></div></section></div>`;
}

/* ---------- meals ---------- */
const TAGS = { nocook: 'No cooking', quick: '15 min or less', work: 'Take to work', evening: 'After dinner', filling: 'Filling', batch: 'Batch cook', freezer: 'Freezes', veggie: 'Vegetarian', fish: 'Fish', mine: 'My meals' };
const hasTag = (m, t) => t === 'quick' ? mins(m) <= 15 : t === 'mine' ? !!S.meals[m.id] : m.tags.includes(t);
const SORT = { name: ['A to Z'], kcal: ['Fewest calories', (a, b) => a.n.kcal - b.n.kcal], p: ['Most protein', (a, b) => b.n.p - a.n.p], fib: ['Most fibre', (a, b) => b.n.fib - a.n.fib], time: ['Quickest', (a, b) => mins(a.m) - mins(b.m)], cost: ['Cheapest', (a, b) => a.n.cost - b.n.cost] };
const find = (m, q) => !q || (m.name + ' ' + m.cuisine + ' ' + m.ing.map(([k]) => P.ing(k)?.name).join(' ')).toLowerCase().includes(q.toLowerCase());
const options = (o, cur) => Object.entries(o).map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${Array.isArray(v) ? v[0] : v}</option>`).join('');
function meals() {
  return `<div class="row between"><h1>${U.lib === 'meals' ? 'Meals' : 'Ingredients'}</h1><div class="seg" role="group"><button data-act="lib" data-v="meals" aria-pressed="${U.lib === 'meals'}">Meals</button><button data-act="lib" data-v="ings" aria-pressed="${U.lib === 'ings'}">Ingredients</button></div></div>
  ${U.lib === 'meals' ? `<div class="stackv" style="margin-top:16px"><input id="q" type="search" placeholder="Search meals or ingredients" aria-label="Search meals or ingredients" value="${esc(U.q)}">
  <div class="chips">${['all', 'breakfast', 'lunch', 'dinner', 'snack', 'sauce'].map(t => `<button data-act="type" data-v="${t}" aria-pressed="${U.type === t}">${t === 'all' ? 'All' : PLURAL[t]}</button>`).join('')}</div>
  <div class="row" style="flex-wrap:nowrap"><select id="tag" aria-label="Filter"><option value="">Any style</option>${options(TAGS, U.tag)}</select><select id="sort" aria-label="Sort">${options(SORT, U.sort)}</select></div></div>
  <div id="mlist" class="mlist" style="margin-top:8px">${mealList()}</div><div class="row mt"><button class="btn main" data-act="newmeal">Create a meal</button></div>`
  : `<p class="soft" style="margin-top:10px;max-width:65ch">Values are per 100g. The most used ingredients in your week come first, so check those against the pack before the rest. ${DATA.meta.priced ? `Prices were read on ${esc(DATA.meta.priced)}.` : ''}</p><input id="iq" type="search" style="margin-top:14px" placeholder="Search ingredients" aria-label="Search ingredients" value="${esc(U.iq)}"><div id="ilist" class="mlist">${ingList()}</div><div class="row mt"><button class="btn main" data-act="newing">Add an ingredient</button></div>`}`;
}
function mealList() {
  let L = Object.values(DB.meals).filter(m => (U.type === 'all' || m.type === U.type) && (!U.tag || hasTag(m, U.tag)) && find(m, U.q)).map(m => ({ m, n: mealNut(m) }));
  L.sort(SORT[U.sort][1] || ((a, b) => a.m.name.localeCompare(b.m.name)));
  return (U.type === 'sauce' ? '<p class="panel small" style="grid-column:1/-1;margin-block:10px">One tablespoon of ordinary mayonnaise is about 100 kcal. Every sauce here is 50 or less a serving, so measure it into a small dish and enjoy it.</p>' : '') + L.map(({ m, n }) => `<button class="item" data-act="recipe" data-m="${esc(m.id)}"><b>${esc(m.name)}</b><span class="soft small">${LABEL[m.type]}, ${esc(m.cuisine)}${S.meals[m.id] ? ', yours' : ''}</span>${stats(n, m)}</button>`).join('') || '<p class="soft" style="padding-block:20px">No meals match. Try clearing a filter.</p>';
}
function ingList() {
  const use = {}; for (const { e } of entries()) { const gs = P.grams(e); for (const k in gs) use[k] = (use[k] || 0) + P.nutOf(k, gs[k]).kcal; }
  return Object.entries(DB.ings).filter(([, i]) => (i.name + ' ' + i.product).toLowerCase().includes(U.iq.toLowerCase())).sort((a, b) => (use[b[0]] || 0) - (use[a[0]] || 0) || a[1].name.localeCompare(b[1].name))
    .map(([k, i]) => `<div class="ingrow"><button class="item" data-act="ing" data-k="${esc(k)}"><b>${esc(i.name)}</b><span class="small soft">${esc(i.product)}</span><span class="stats num"><span><strong>${r0(i.kcal)}</strong> kcal</span><span>P ${r1(i.p)}</span><span>C ${r1(i.c)}</span><span>F ${r1(i.f)}</span><span>Fibre ${i.miss?.includes('fib') ? '?' : r1(i.fib)}</span></span><span class="small ${i.src === 'est' ? 'warn' : 'soft'}">${SRC[i.src]}</span></button>${view(i)}</div>`).join('') || '<p class="soft">Nothing matches.</p>';
}

/* ---------- shopping ---------- */
const link = x => http(x.url) ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.product)}</a>` : esc(x.product);
// Foods you add without a link fall back to a Morrisons search for their name
const shopUrl = x => http(x.url) || 'https://groceries.morrisons.com/search?q=' + encodeURIComponent(x.product || x.name || '');
const view = (x, label = http(x.url) ? 'View at Morrisons' : 'Search Morrisons') => `<a class="view" href="${esc(shopUrl(x))}" target="_blank" rel="noopener" aria-label="${esc(label)}: ${esc(x.product || x.name)}">${esc(label)}</a>`;
const nameLink = i => `<a href="${esc(shopUrl(i))}" target="_blank" rel="noopener" title="View at Morrisons">${esc(i.name)}</a>`;
const keepTip = i => i.keeps === 'freezer' ? 'freeze' : i.keeps === 'cupboard' ? 'keeps' : 'use soon';
function shop() {
  const R = P.shopping(S.plan.days, have()), full = P.shopping(S.plan.days, S.pantry), buy = R.items.filter(i => i.packs), home = R.items.filter(i => !i.packs);
  const by = {}; for (const i of buy) (by[P.ing(i.k).cat] ||= []).push(i);
  const worth = i => i.left / (i.have + i.bought) * (i.cost || P.costOf(i.k, i.have + i.bought));
  const spare = R.items.filter(i => !P.ing(i.k).staple && i.left < 1e8 && i.left > .1 * (i.have + i.bought) && worth(i) > .2).sort((a, b) => (P.ing(b.k).keeps === 'fresh') - (P.ing(a.k).keeps === 'fresh') || worth(b) - worth(a));
  const freshLost = spare.filter(i => P.ing(i.k).keeps === 'fresh').reduce((t, i) => t + worth(i), 0);
  const planned = new Set(entries().map(x => x.e.m));
  const basics = R.items.filter(i => P.ing(i.k).staple).map(i => i.k), hasAll = basics.length && basics.every(k => S.plenty[k]);
  const row = i => { const n = P.ing(i.k), u = unitText(i.k, i.need); return `<div class="shoprow ${S.ticks[i.k] ? 'done' : ''}"><input type="checkbox" id="t-${esc(i.k)}" data-tick="${esc(i.k)}" ${S.ticks[i.k] ? 'checked' : ''} aria-label="Got ${esc(n.product)}"><div>${i.buy.map(x => `<div class="t">${x.n} × ${link(x)}</div>`).join('')}<div class="small soft num">Need ${g(i.need)}${u ? ` (${u})` : ''}${i.have ? `, ${g(i.have)} at home` : ''}. ${i.left > .04 * (i.have + i.bought) ? `${g(i.left)}${unitText(i.k, i.left) ? ` (${unitText(i.k, i.left)})` : ''} left, ${keepTip(n)}` : '<b>Uses it all</b>'}</div></div><div class="pr num">${gbp(i.cost)}</div><div class="row acts">${i.buy.map(x => view(x, i.buy.length > 1 ? `View ${g(x.g)} at Morrisons` : undefined)).join('')}<button class="btn quiet small" style="padding:0" data-act="stock" data-k="${esc(i.k)}">I have some</button></div></div>`; };
  if (!R.items.length) return `<h1>Shopping</h1><p class="soft mt">Your week is empty, so there is nothing to buy. Choose a plan or add meals first.</p>`;
  return `<h1>Shopping list</h1><section class="total"><div class="big num">${gbp(R.cost)}</div><p style="margin-top:6px">${buy.length} products for this week's plan${hasAll ? ', with oils, spices and sauces already at home' : ''}. You eat about ${gbp(R.used)} of it this week and the rest keeps, apart from about ${gbp(freshLost)} of fresh food to use up${full.cost > R.cost + .01 && hasAll ? `; buying every basic too would make it ${gbp(full.cost)}` : ''}.</p></section>
  <div class="row noprint" style="margin-top:14px"><button class="btn" data-act="basics">${hasAll ? 'Put basics back on the list' : 'I have the basics at home'}</button><button class="btn" data-act="copylist">Copy list</button><button class="btn" data-act="carry">Finish week</button></div>
  <div class="cols">${CATS.filter(c => by[c]).map(c => `<section><h2 class="cat">${c}</h2>${by[c].sort((a, b) => P.ing(a.k).product.localeCompare(P.ing(b.k).product)).map(row).join('')}</section>`).join('')}</div>
  ${spare.length ? `<h2 class="cat">Use up what is left</h2>${spare.slice(0, 12).map(i => { const n = P.ing(i.k), sp = Object.fromEntries(spare.map(x => [x.k, x.left])); const w = Object.values(DB.meals).filter(m => m.ing.some(([k]) => k === i.k)).map(m => ({ m, v: m.ing.reduce((t, [k, gr]) => t + (sp[k] ? P.costOf(k, Math.min(sp[k], gr / m.serves)) : 0), 0) })).sort((a, b) => b.v - a.v).slice(0, 3); return `<div style="padding:12px 0;border-bottom:1px solid var(--line)"><b>${g(i.left)}${unitText(i.k, i.left) ? ` (${unitText(i.k, i.left)})` : ''} ${esc(n.name)}</b> <span class="tag ${n.keeps === 'fresh' ? '' : 'g'}">${{ fresh: 'Use soon', freezer: 'Freeze', cupboard: 'Keeps' }[n.keeps]}</span><div class="row" style="margin-top:4px">${w.map(({ m }) => `<button class="btn quiet" style="padding:0 8px 0 0;text-align:left" data-act="recipe" data-m="${esc(m.id)}">${esc(m.name)}</button>`).join('')}</div></div>`; }).join('')}` : ''}
  ${home.length ? `<h2 class="cat">Already at home</h2>${home.map(i => `<div class="slot"><div><b>${esc(P.ing(i.k).name)}</b><div class="soft small">Need ${g(i.need)}</div>${view(P.ing(i.k))}</div><button class="btn" data-act="stock" data-k="${esc(i.k)}">Change</button></div>`).join('')}` : ''}
  <p class="soft small mt">Prices were read from Morrisons search pages on ${esc(DATA.meta.priced)} and do not include multi-buy or More Card offers. Check the basket total before you pay.</p>`;
}

/* ---------- progress ---------- */
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const nice = s => new Date(s + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
function progress() {
  const W = P.week(S.plan.days), T = S.target, ks = S.plan.days.map(d => P.day(d)), max = Math.max(T.hi * 1.15, ...ks.map(k => k.kcal)) * 1.08;
  const tile = (k, s) => `<div><b class="num">${r0(W.avg[k])}${k === 'kcal' ? '' : 'g'}</b><span>${NLAB[k]}, ${s}</span></div>`;
  const B = burn(S.log), L = [...S.log].sort((a, b) => b.date.localeCompare(a.date));
  return `<h1>Progress</h1><section class="mt"><h2>Average day this week</h2><div class="tiles">${tile('kcal', `range ${T.lo}–${T.hi}`)}${tile('p', `goal ${T.p}g`)}${tile('c', 'for energy')}${tile('f', `${r0(W.avg.kcal ? W.avg.f * 900 / W.avg.kcal : 0)}% of calories`)}${tile('fib', `goal ${T.fib}g`)}</div>
  <div class="bars" role="img" aria-label="Planned calories by day: ${ks.map((k, i) => DAY3[i] + ' ' + r0(k.kcal)).join(', ')}"><div class="band" style="bottom:calc(24px + (100% - 24px) * ${T.lo / max});height:calc((100% - 24px) * ${(T.hi - T.lo) / max})"></div>${ks.map((k, i) => `<div class="c" title="${DAYS[i]}: ${r0(k.kcal)} kcal, ${r0(k.p)}g protein, ${r0(k.c)}g carbs, ${r0(k.f)}g fat, ${r0(k.fib)}g fibre"><span style="height:${k.kcal / max * 100}%"><b class="num">${k.kcal ? r0(k.kcal) : ''}</b></span><small>${DAY3[i]}</small></div>`).join('')}</div><p class="small soft" style="margin-top:8px">Planned calories. The yellow band is your target range.</p>
  <table style="margin-top:14px"><thead><tr><th>Day</th><th>kcal</th><th>Protein</th><th>Carbs</th><th>Fat</th><th>Fibre</th></tr></thead><tbody>${ks.map((k, i) => `<tr><td>${DAY3[i]}</td>${NUTS.map(n => `<td>${r0(k[n])}</td>`).join('')}</tr>`).join('')}</tbody></table></section>
  <div class="two"><section class="mt"><h2>Weight log</h2><p class="soft small" style="margin:6px 0 12px">Two or three mornings a week is plenty. Weight goes up and down day to day, so look at the trend over a few weeks. About 1lb a week is a good, steady pace.</p>
  <form id="logform" class="stackv"><label class="f">Date<input id="ld" type="date" value="${today()}" max="${today()}" required></label><div class="row" style="flex-wrap:nowrap"><label class="f" style="flex:1">Stone<input id="lst" inputmode="numeric" type="number" step="1" min="5" max="40"></label><label class="f" style="flex:1">Pounds<input id="lw" inputmode="decimal" type="number" step="0.1" min="0" max="13.9"></label></div><label class="f">Calories eaten that day<input id="lk" inputmode="numeric" type="number" min="0" max="9000" placeholder="Leave blank if you are not sure"></label><button type="button" class="btn" data-act="planned">I ate what was planned</button><button class="btn main">Save entry</button></form>
  <div id="wchart" style="margin-top:16px"></div>
  <div class="panel" style="margin-top:14px"><h3>What you burn</h3>${B.ready ? `<p style="margin-top:6px">About <b>${r0(B.burn / 10) * 10} kcal a day</b>, from ${B.weighs} weigh-ins over ${B.span} days. You averaged ${r0(B.intake)} kcal and your weight moved ${sgn(B.perWeek, r1)}lb a week.</p>${B.perWeek < -2 ? '<p class="warn small" style="margin-top:6px">That is faster than 2lb a week. Raise your calorie range by 100 to 200.</p>' : ''}<p class="small soft" style="margin-top:6px">${B.span < 28 ? 'This is an early estimate. Water weight can shift it by several hundred kcal; four weeks is much steadier.' : 'It is only as accurate as the calories you log.'}</p>` : `<p style="margin-top:6px">Not enough data yet. It needs 6 weigh-ins across at least 14 days, and 10 days of calories.</p><p class="small soft num" style="margin-top:6px">So far: ${B.weighs} weigh-ins, ${B.span} days, ${B.eaten} days of calories.</p>`}</div>
  ${L.length ? `<table style="margin-top:12px"><thead><tr><th>Date</th><th>Weight</th><th>kcal eaten</th><th></th></tr></thead><tbody>${L.slice(0, 14).map(x => `<tr><td>${nice(x.date)}</td><td>${x.lb ? stlb(x.lb) : ''}</td><td>${x.kcal || ''}</td><td><button class="btn quiet" data-act="dellog" data-v="${esc(x.date)}">Delete</button></td></tr>`).join('')}</tbody></table>` : ''}</section>
  <section class="mt"><h2>Targets</h2><form id="target" class="stackv" style="margin-top:12px"><div class="row" style="flex-wrap:nowrap"><label class="f">Calories from<input id="tlo" type="number" min="1200" max="6000" value="${T.lo}" required></label><label class="f">to<input id="thi" type="number" min="1200" max="6000" value="${T.hi}" required></label></div><div class="row" style="flex-wrap:nowrap"><label class="f">Protein, g<input id="tp" type="number" min="0" max="400" value="${T.p}" required></label><label class="f">Fibre, g<input id="tf" type="number" min="0" max="100" value="${T.fib}" required></label></div><button class="btn">Save targets</button></form>
  <h2 class="mt">Your days</h2><p style="margin:6px 0 12px">Off work: <b>${S.off.map(i => DAYS[i]).join(', ') || 'none'}</b>. Cardio: <b>${S.cardio.map(i => DAYS[i]).join(', ') || 'none set'}</b>.</p><button class="btn" data-act="mydays">Change my days</button>
  <h2 class="mt">Backup</h2><p class="soft small" style="margin:6px 0 12px">Everything is stored only in this browser, on this device. Export a file now and then, or to move to another device.</p><div class="row"><button class="btn" data-act="export">Export</button><button class="btn" data-act="import">Import</button><input id="file" type="file" accept="application/json,.json" hidden></div></section></div>`;
}
function weightChart() {
  const el = $('#wchart'); if (!el) return;
  const R = S.log.filter(x => x.lb).sort((a, b) => a.date.localeCompare(b.date)); if (R.length < 2) return;
  const w = el.clientWidth, h = 180, t = R.map(x => Date.parse(x.date) / 864e5), ax = 78, lo = Math.floor(Math.min(...R.map(x => x.lb)) - 1), hi = Math.ceil(Math.max(...R.map(x => x.lb)) + 1);
  const X = i => ax + (t[i] - t[0]) / (t.at(-1) - t[0] || 1) * (w - ax - 16), Y = v => 14 + (hi - v) / (hi - lo) * (h - 44);
  el.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="Weight from ${stlb(R[0].lb)} to ${stlb(R.at(-1).lb)}">${[lo, (lo + hi) / 2, hi].map(v => `<line x1="${ax}" x2="${w - 10}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="0" y="${Y(v) + 4}">${stlb(v)}</text>`).join('')}<path d="M${R.map((x, i) => X(i) + ' ' + Y(x.lb)).join('L')}" fill="none" stroke="var(--bar)" stroke-width="2"/>${R.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x.lb)}" r="4" fill="var(--bar)" stroke="var(--bg)" stroke-width="2"/><circle cx="${X(i)}" cy="${Y(x.lb)}" r="14" fill="transparent"><title>${nice(x.date)}: ${stlb(x.lb)}</title></circle>`).join('')}<text x="${ax}" y="${h - 4}">${nice(R[0].date)}</text><text x="${w - 10}" y="${h - 4}" text-anchor="end">${nice(R.at(-1).date)}</text></svg>`;
}

/* ---------- sheets ---------- */
let sheetFn = null;
function sheet(title, fn, sub = '') {
  sheetFn = () => { $('#sheetBody').innerHTML = `<div class="shead"><div><h2 id="sheetTitle">${esc(title)}</h2>${sub ? `<p class="soft small">${esc(sub)}</p>` : ''}</div><button class="btn" data-act="close">Close</button></div>${fn()}`; };
  sheetFn(); const d = $('#sheet'); if (!d.open) d.showModal(); d.scrollTop = 0;
}
const close = () => { $('#sheet').close(); };
$('#sheet').addEventListener('close', () => { document.body.append($('#toast')); X = null; });
$('#sheet').addEventListener('click', e => { if (e.target === $('#sheet')) close(); });
let X = null; // what the open sheet is working on

const totalsRow = (n, label = 'Total') => `<tfoot><tr><td>${label}</td>${NUTS.map(k => `<td>${r0(n[k])}</td>`).join('')}</tr></tfoot>`;
const NH = '<th>kcal</th><th>P</th><th>C</th><th>F</th><th>Fibre</th>';
const stateOf = k => { const s = P.ing(k).state; return s ? `, ${s}` : ''; };
function breakdown(gs, edit) {
  const t = Core.zero();
  return `<table><thead><tr><th>Ingredient</th>${NH}</tr></thead><tbody>${Object.entries(gs).map(([k, v]) => { const n = P.nutOf(k, v), i = P.ing(k); Core.add(t, n); return `<tr><td><b>${nameLink(i)}</b><span class="soft">${stateOf(k)}</span><br>${edit ? `<input class="gin" type="number" inputmode="decimal" min="0" max="5000" step="any" id="g-${esc(k)}" data-gram="${esc(k)}" value="${r1(v)}" aria-label="Grams of ${esc(i.name)}"> g` : `<span class="num">${g(v)}</span>`} <span class="soft">${unitText(k, v)}</span></td>${NUTS.map(x => `<td>${x === 'fib' && i.miss?.includes('fib') ? '?' : x === 'kcal' ? r0(n[x]) : r1(n[x])}</td>`).join('')}</tr>`; }).join('')}</tbody>${totalsRow(t)}</table>`;
}
const method = m => `<div><h3>Method</h3><p class="soft small" style="margin-bottom:8px">${m.prep} min preparation, ${m.cook} min cooking. Makes ${m.serves}.</p><ol>${m.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>${m.store ? `<div><h3>Storing</h3><p>${esc(m.store)}</p></div>` : ''}`;

function openRecipe(id) {
  const m = P.meal(id); X = { kind: 'recipe', id, all: false };
  sheet(m.name, () => {
    const gs = P.grams({ m: id, x: X.all ? m.serves : 1 }), n = mealNut(m);
    return `${stats(n, m)}${m.serves > 1 ? `<div class="seg" style="justify-self:start"><button data-act="amt" data-v="" aria-pressed="${!X.all}">One serving</button><button data-act="amt" data-v="1" aria-pressed="${X.all}">Whole recipe, ${m.serves}</button></div>` : ''}${breakdown(gs)}${method(m)}<div class="actions"><button class="btn main" data-act="addplan">Add to week</button><button class="btn" data-act="editmeal" data-m="${esc(id)}">${S.meals[id] ? 'Edit' : 'Make my own version'}</button>${S.meals[id] ? `<button class="btn" data-act="delmeal" data-m="${esc(id)}">Delete</button>` : ''}</div>`;
  }, `${LABEL[m.type]}, ${m.cuisine}`);
}
function openEntry(d, s, i) {
  const e = ref(d, s, i), m = P.meal(e.m); X = { kind: 'entry', d, s, i, e: clone(e), all: false };
  X.e.o ||= {};
  sheet(m.name, () => {
    const b = batches().get(ref(d, s, i)), gs = P.grams(X.e), n = P.entry(X.e), day = clone(S.plan.days[d]); if (s === 's') day.s[i] = X.e; else day[s] = X.e;
    let whole = {}; if (b) for (const it of b.items) { const q = P.grams(it.e === ref(d, s, i) ? X.e : it.e); for (const k in q) whole[k] = (whole[k] || 0) + q[k]; }
    const total = P.day(day), dirty = JSON.stringify(norm(X.e)) !== JSON.stringify(norm(ref(d, s, i)));
    return `<div class="row between"><div>${stats(n, m)}</div><div class="stepper"><button class="btn" data-act="step" data-v="-0.5" aria-label="Less" ${X.e.x <= .5 ? 'disabled' : ''}>−</button><b class="num">${r1(X.e.x)} serving${X.e.x === 1 ? '' : 's'}</b><button class="btn" data-act="step" data-v="0.5" aria-label="More" ${X.e.x >= 6 ? 'disabled' : ''}>+</button></div></div>
    <p class="small">With this, ${DAYS[d]} comes to <b class="num">${r0(total.kcal)} kcal</b> and <b class="num">${r0(total.p)}g protein</b>.</p>
    ${b && b.items.length > 1 ? `<div class="seg" style="justify-self:start"><button data-act="amt" data-v="" aria-pressed="${!X.all}">This portion</button><button data-act="amt" data-v="1" aria-pressed="${X.all}">Cooking amounts, ${r1(b.items.reduce((a, it) => a + (it.e === ref(d, s, i) ? X.e.x : it.e.x), 0))} portions</button></div>` : ''}
    ${X.all ? breakdown(whole) : breakdown(gs, true) + `<button class="btn" data-act="pick" style="justify-self:start">Add an ingredient</button>`}
    ${s === 's' && m.type !== 'sauce' ? `<label class="f">When<select id="when">${options(WHEN, X.e.w || 'eve')}</select></label>` : ''}
    ${method(m)}<div class="actions">${dirty ? '<button class="btn main" data-act="saveentry">Save changes</button>' : `<button class="btn main" data-act="swap" data-d="${d}" data-s="${s}" data-i="${i ?? ''}">Swap</button>`}<button class="btn" data-act="copymeal">Copy</button><button class="btn" data-act="remove">Remove</button></div>`;
  }, `${DAYS[d]}, ${LABEL[m.type].toLowerCase()}`);
}
const norm = e => ({ m: e.m, x: e.x, o: Object.keys(e.o || {}).length ? e.o : undefined, w: e.w });
const setEntry = (d, s, i, e) => { const D = S.plan.days[d]; if (s === 's') { if (i === '' || i == null || i >= D.s.length) D.s.push(e); else D.s[i] = e; } else D[s] = e; };

/* swap: list, then compare */
const FIT = { fit: ['Best fit for the day'], shop: ['Cheapest for this shop', (a, b) => a.sh - b.sh], kcal: SORT.kcal, p: SORT.p, time: SORT.time, cost: SORT.cost, name: SORT.name };
function openSwap(d, s, i, w, sort = 'fit') {
  const cur = i === '' || i == null ? (s === 's' ? null : ref(d, s)) : ref(d, s, i);
  X = { kind: 'swap', d, s, i, cur: cur && P.meal(cur.m) ? cur : null, w: w || cur?.w || 'eve', type: cur && P.meal(cur.m) ? P.meal(cur.m).type : w === 'sauce' ? 'sauce' : typeOf(s), sort, q: '', pick: null, also: true };
  const day = clone(S.plan.days[d]); if (X.cur) { if (s === 's') day.s.splice(i, 1); else day[s] = null; }
  X.rest = P.day(day); X.base = P.shopping(S.plan.days, have()); swapList();
}
const shopAfter = id => { const days = clone(S.plan.days), put = (o, w) => { const e = { m: id, x: 1, w }; if (o.s === 's') { if (o.i == null) days[o.d].s.push(e); else days[o.d].s[o.i] = e; } else days[o.d][o.s] = e; }; put(X, X.w); if (X.also) for (const o of others()) put(o, o.e.w); return P.shopping(days, have()); };
const shopText = v => Math.abs(v) < .005 ? 'no change to shop' : `${v > 0 ? '+' : '−'}${gbp(Math.abs(v))} shop`;
const score = t => { const T = S.target; return Math.max(0, T.lo - t.kcal, t.kcal - T.hi) / 25 + Math.max(0, T.p - t.p) / 4 + Math.max(0, T.fib - t.fib) / 3; };
const withRest = n => { const t = {}; for (const k of NUTS) t[k] = X.rest[k] + n[k]; return t; };
function swapRows() {
  const c = X.cur && P.entry(X.cur);
  let L = Object.values(DB.meals).filter(m => m.type === X.type && m.id !== X.cur?.m && find(m, X.q)).map(m => { const n = mealNut(m); return { m, n, sc: score(withRest(n)), sh: shopAfter(m.id).cost - X.base.cost }; });
  L.sort(X.sort === 'fit' ? (a, b) => a.sc - b.sc : FIT[X.sort][1] || ((a, b) => a.m.name.localeCompare(b.m.name)));
  return L.map(({ m, n, sh }) => `<button class="item" data-act="pickswap" data-m="${esc(m.id)}"><b>${esc(m.name)}</b><span class="stats num"><span><strong>${r0(n.kcal)}</strong> kcal${c ? ` (${sgn(n.kcal - c.kcal)})` : ''}</span><span><strong>${r0(n.p)}g</strong> protein${c ? ` (${sgn(n.p - c.p)})` : ''}</span><span>${mins(m)} min</span><span><strong>${shopText(sh)}</strong></span></span></button>`).join('') || '<p class="soft">No meals match.</p>';
}
function swapList() {
  const T = S.target, left = Math.max(0, T.hi - X.rest.kcal), pr = Math.max(0, T.p - X.rest.p), fi = Math.max(0, T.fib - X.rest.fib);
  sheet(X.cur ? `Swap ${P.meal(X.cur.m).name}` : `Choose ${X.type === 'dinner' ? 'an evening meal' : 'a ' + X.type}`, () => `<div class="panel">The rest of ${DAYS[X.d]} leaves room for up to <b class="num">${r0(left)} kcal</b>, and needs <b class="num">${r0(pr)}g protein</b> and <b class="num">${r0(fi)}g fibre</b>.</div><div class="row" style="flex-wrap:nowrap"><input id="sq" type="search" placeholder="Search" aria-label="Search" value="${esc(X.q)}"><select id="ssort" aria-label="Sort">${options(FIT, X.sort)}</select></div><div id="srows">${swapRows()}</div>`, DAYS[X.d]);
}
const others = () => X.cur ? entries().filter(x => x.e.m === X.cur.m && x.d !== X.d && x.s === X.s) : [];
function swapCompare() {
  const m = P.meal(X.pick), n = mealNut(m), c = X.cur && P.entry(X.cur), cm = X.cur && P.meal(X.cur.m), t = withRest(n), ds = others();
  const R = (l, a, b, f, u = '') => `<tr><td>${l}</td>${c ? `<td>${f(a)}${u}</td>` : ''}<td><b>${f(b)}${u}</b></td>${c ? `<td>${Math.abs(b - a) < .005 ? 'same' : (b > a ? '+' : '−') + f(Math.abs(b - a)) + u}</td>` : ''}</tr>`;
  const was = c && withRest(c), D = (l, k, u) => `<tr><td>${l}</td>${c ? `<td>${r0(was[k])}${u}</td>` : ''}<td><b>${r0(t[k])}${u}</b></td>${c ? `<td>${sgn(t[k] - was[k])}${u}</td>` : ''}</tr>`;
  sheet(c ? 'Compare before you swap' : m.name, () => `<table><thead><tr><th>Meal</th>${c ? `<th>${esc(cm.name)}</th>` : ''}<th>${esc(m.name)}</th>${c ? '<th>Change</th>' : ''}</tr></thead><tbody>${R('Calories', c?.kcal, n.kcal, r0)}${R('Protein', c?.p, n.p, r0, 'g')}${R('Carbs', c?.c, n.c, r0, 'g')}${R('Fat', c?.f, n.f, r0, 'g')}${R('Fibre', c?.fib, n.fib, r0, 'g')}${R('Time', cm && mins(cm), mins(m), r0, ' min')}${R('Cost', c?.cost, n.cost, gbp)}</tbody></table>
  <table><thead><tr><th>${DAYS[X.d]} total</th>${c ? '<th>Now</th>' : ''}<th>After</th>${c ? '<th>Change</th>' : ''}</tr></thead><tbody>${D('Calories', 'kcal', '')}${D('Protein', 'p', 'g')}${D('Carbs', 'c', 'g')}${D('Fat', 'f', 'g')}${D('Fibre', 'fib', 'g')}</tbody></table>
  <p class="panel num">This week's shop goes from ${gbp(X.base.cost)} to <b>${gbp(shopAfter(X.pick).cost)}</b>.</p>
  ${ds.length ? `<label class="row"><input type="checkbox" id="also" ${X.also ? 'checked' : ''}> <span>Also swap it on ${ds.map(x => DAYS[x.d]).join(', ')}</span></label>` : ''}
  <div class="actions"><button class="btn main" data-act="confirmswap">${c ? 'Swap meal' : 'Add meal'}</button><button class="btn" data-act="backswap">Back</button></div>`, DAYS[X.d]);
}

/* choose days */
function dayPicker(title, verb, act, off = -1) {
  X.days = new Set();
  sheet(title, () => `<p>${verb}</p><div class="stackv">${DAYS.map((d, i) => `<label class="row" style="min-height:44px"><input type="checkbox" data-dayp="${i}" ${X.days.has(i) ? 'checked' : ''} ${i === off ? 'disabled' : ''}> <span>${d}${i === off ? ' (this day)' : ''} <span class="soft small num">${r0(P.day(S.plan.days[i]).kcal)} kcal now</span></span></label>`).join('')}</div>${X.asSnack ? `<label class="f">When<select id="pwhen">${options(WHEN, 'eve')}</select></label>` : ''}<div class="actions"><button class="btn main" data-act="${act}">Confirm</button></div>`);
}
function plansSheet() {
  X = { kind: 'plans' };
  const line = (p, id, own) => { if (!own) p = { ...starter(p.id), blurb: p.blurb }; const w = P.week(p.days), s = P.shopping(p.days, have()); return `<div class="slot"><div><b>${esc(p.name)}</b>${p.blurb ? `<p class="small">${esc(p.blurb)}</p>` : ''}<span class="stats num"><span><strong>${r0(w.avg.kcal)}</strong> kcal</span><span><strong>${r0(w.avg.p)}g</strong> protein</span><span>${r0(w.avg.fib)}g fibre</span><span>${gbp(s.cost)} shop</span></span></div><div><button class="btn" data-act="${own ? 'loadsaved' : 'loadplan'}" data-v="${id}">Use</button>${own ? `<br><button class="btn quiet" data-act="delsaved" data-v="${id}">Delete</button>` : ''}</div></div>`; };
  sheet('Choose a week', () => `<form id="saveas" class="panel stackv"><label class="f">Save the current week as<input id="pname" maxlength="40" value="${esc(S.plan.name)}" required></label><button class="btn main">Save a copy</button></form>${S.saved.length ? `<h3>Your saved weeks</h3>${S.saved.map((p, i) => line(p, i, true)).join('')}` : ''}<h3>Starter weeks</h3>${DATA.plans.map(p => line(p, p.id)).join('')}<div class="slot"><div><b>Blank week</b><p class="small soft">Build your own from nothing.</p></div><button class="btn" data-act="blank">Use</button></div>`);
}

/* ingredient picker, ingredient editor, meal builder */
function picker(done) {
  const back = X; X = { ...back, picking: done, back, pq: '' };
  sheet('Add an ingredient', () => `<input id="pq" type="search" placeholder="Search ingredients" aria-label="Search ingredients"><div id="prows">${pickRows()}</div>`);
}
const pickRows = () => Object.entries(DB.ings).filter(([, i]) => (i.name + ' ' + i.product).toLowerCase().includes(X.pq.toLowerCase())).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([k, i]) => `<button class="item" data-act="picked" data-k="${esc(k)}"><b>${esc(i.name)}</b><span class="stats num"><span>${r0(i.kcal)} kcal</span><span>${r1(i.p)}g protein per 100g</span></span></button>`).join('') || '<p class="soft">Nothing matches. Add it from Meals, Ingredients first.</p>';
function openIng(k) {
  const i = k ? P.ing(k) : { name: '', product: '', url: '', pack: '', price: '', kcal: '', p: '', c: '', f: '', fib: '', cat: 'Other', src: 'user' }; X = { kind: 'ing', k };
  const n = (id, l, v, max) => `<label class="f">${l}<input id="${id}" type="number" step="any" min="0" max="${max}" inputmode="decimal" value="${v === '' ? '' : +(+v).toFixed(2)}" required></label>`;
  sheet(k ? i.name : 'New ingredient', () => `<div>${k ? (i.packs?.length ? i.packs : [{ ...i, g: i.pack }]).map(x => `<div class="slot"><div><b>${esc(x.product || i.name)}</b><div class="soft small num">${g(x.g)} usable, ${gbp(x.price)}</div></div>${view({ ...x, name: i.name })}</div>`).join('') : ''}<p class="small ${i.src === 'est' ? 'warn' : 'soft'}">${SRC[i.src]}${i.note ? `: ${esc(i.note)}` : ''}</p>${i.miss?.length ? '<p class="small warn">Fibre was not listed, so it counts as 0.</p>' : ''}</div>
  <form id="ingform" class="stackv">${!k || S.ings[k] ? `<label class="f">Name<input id="iname" maxlength="60" value="${esc(i.name)}" required></label><label class="f">Morrisons product name<input id="iprod" maxlength="120" value="${esc(i.product)}"></label><label class="f">Product link<input id="iurl" type="url" value="${esc(i.url)}" placeholder="https://"></label><label class="f">Aisle<select id="icat">${CATS.map(c => `<option ${c === i.cat ? 'selected' : ''}>${c}</option>`).join('')}</select></label>` : ''}<h3>Per 100g${i.state ? ', ' + esc(i.state) : ''}</h3><div class="row" style="flex-wrap:nowrap">${n('ikcal', 'Calories', i.kcal, 900)}${n('ip', 'Protein', i.p, 100)}${n('ic', 'Carbs', i.c, 100)}</div><div class="row" style="flex-wrap:nowrap">${n('if', 'Fat', i.f, 100)}${n('ifib', 'Fibre', i.fib, 100)}</div><div class="row" style="flex-wrap:nowrap">${n('ipack', 'Usable pack, g', i.pack, 20000)}${n('iprice', 'Pack price, £', i.price, 500)}</div><button class="btn main">${k ? 'Save as checked' : 'Add ingredient'}</button></form>${k && S.edits[k] ? `<button class="btn" data-act="reseting" data-k="${esc(k)}">Restore original values</button>` : ''}`);
}
function openBuilder(from) {
  const m = from ? P.meal(from) : null, own = from && S.meals[from];
  X = { kind: 'build', id: own ? from : null, m: m ? { ...clone(m), name: own ? m.name : `My ${m.name}` } : { name: '', type: 'dinner', cuisine: 'My recipe', prep: 10, cook: 20, serves: 2, tags: [], ing: [], steps: [], store: '' } };
  builder();
}
function builder() {
  sheet(X.id ? 'Edit meal' : 'Create a meal', () => { const m = X.m, gs = {}; for (const [k, v] of m.ing) gs[k] = v; const t = Core.zero(); let cost = 0; for (const k in gs) { Core.add(t, P.nutOf(k, gs[k])); cost += P.costOf(k, gs[k]); }
    return `<div class="stackv"><label class="f">Name<input id="mname" maxlength="70" value="${esc(m.name)}"></label><div class="row" style="flex-wrap:nowrap"><label class="f">Type<select id="mtype">${options(LABEL, m.type)}</select></label><label class="f">Servings<input id="mserves" type="number" min="1" max="12" value="${m.serves}"></label></div><div class="row" style="flex-wrap:nowrap"><label class="f">Prep, min<input id="mprep" type="number" min="0" max="300" value="${m.prep}"></label><label class="f">Cook, min<input id="mcook" type="number" min="0" max="600" value="${m.cook}"></label></div></div>
    <div class="panel num" id="bt">${perServing(t, cost, m.serves)}</div><div><h3>Ingredients for the whole recipe</h3>${m.ing.length ? breakdown(gs, true) : '<p class="soft">None yet.</p>'}<button class="btn" data-act="pick">Add an ingredient</button></div><label class="f">Method, one step per line<textarea id="msteps" rows="5">${esc(m.steps.join('\n'))}</textarea></label><div class="actions"><button class="btn main" data-act="savemeal">Save meal</button></div>`; });
}
const perServing = (t, cost, s) => `Per serving: <b>${r0(t.kcal / s)} kcal</b>, ${r0(t.p / s)}g protein, ${r0(t.c / s)}g carbs, ${r0(t.f / s)}g fat, ${r0(t.fib / s)}g fibre, ${gbp(cost / s)}`;
function readBuilder() { const v = id => $('#' + id)?.value ?? ''; const num = (id, d, lo) => { const n = parseFloat(v(id)); return n >= lo ? n : d; }; Object.assign(X.m, { name: v('mname').trim(), type: v('mtype'), serves: Math.round(num('mserves', 1, 1)), prep: num('mprep', 0, 0), cook: num('mcook', 0, 0), steps: v('msteps').split('\n').map(s => s.trim()).filter(Boolean) }); }

/* ---------- actions ---------- */
const go = tab => { U.tab = tab; render(); scrollTo(0, 0); };
const A = {
  plans: plansSheet, close,
  undo() { if (!undoState) return; S = undoState; undoState = null; rebuild(); save(); $('#toast').hidden = true; if ($('#sheet').open) close(); render(); },
  view: b => { U.view = b.v; render(); }, day: b => { U.day = +b.d; if (b.v) U.view = b.v; render(); },
  lib: b => { U.lib = b.v; render(); }, type: b => { U.type = b.v; render(); },
  recipe: b => openRecipe(b.m), entry: b => openEntry(+b.d, b.s, b.i === '' ? null : +b.i), swap: b => openSwap(+b.d, b.s, b.i === '' || b.i == null ? null : +b.i), addsnack: b => openSwap(+b.d, 's', null, 'eve', 'kcal'), addsauce: b => openSwap(+b.d, 's', null, 'sauce', 'kcal'),
  mydays() { X = { kind: 'days' }; sheet('Your days', () => `<p>Tick your days off, and any days you do cardio. Changing your days off moves lunches and snacks to suit; dinners stay where they are.</p><form id="daysform" class="stackv"><table class="days"><thead><tr><th>Day</th><th>Off work</th><th>Cardio</th></tr></thead><tbody>${DAYS.map((d, i) => `<tr><td>${d}</td><td><input type="checkbox" id="doff${i}" aria-label="${d} off work" ${isOff(i) ? 'checked' : ''}></td><td><input type="checkbox" id="dcar${i}" aria-label="${d} cardio" ${cardio(i) ? 'checked' : ''}></td></tr>`).join('')}</tbody></table><button class="btn main">Save my days</button></form>`); },
  planned() { const d = $('#ld').value; if (d) $('#lk').value = r0(P.day(S.plan.days[(new Date(d + 'T12:00:00').getDay() + 6) % 7]).kcal); },
  amt: b => { X.all = !!b.v; sheetFn(); },
  step: b => { X.e.x = Math.max(.5, Math.min(6, X.e.x + +b.v)); sheetFn(); },
  saveentry() { const e = norm(X.e), { d, s, i } = X; close(); change('Portion updated', () => setEntry(d, s, i, e)); },
  remove() { const { d, s, i } = X; close(); change('Meal removed', () => { if (s === 's') S.plan.days[d].s.splice(i, 1); else S.plan.days[d][s] = null; }); },
  pickswap: b => { X.pick = b.m; swapCompare(); }, backswap: () => swapList(),
  confirmswap() {
    const { d, s, i, pick, w, also, cur } = X, ds = also ? others() : []; close();
    change(cur ? 'Meal swapped' : 'Meal added', () => { const mk = x => s === 's' ? { m: pick, x: 1, w: x } : { m: pick, x: 1 }; for (const o of ds) setEntry(o.d, o.s, o.i, mk(o.e.w)); setEntry(d, s, i, mk(w)); });
  },
  copymeal() { const { d, s, i } = X, e = norm(X.e); X = { kind: 'copy', e, s, d }; dayPicker('Copy meal', s === 's' ? 'Add this snack to:' : `Replace ${typeOf(s) === 'dinner' ? 'the evening meal' : typeOf(s)} on:`, 'docopy', d); },
  docopy() { const { e, s, days } = X; if (!days.size) return toast('Choose at least one day'); close(); change(`Copied to ${days.size} day${days.size > 1 ? 's' : ''}`, () => { for (const d of days) setEntry(d, s, null, clone(e)); }); },
  copyday: b => { X = { kind: 'copyday', d: +b.d }; dayPicker(`Copy ${DAYS[+b.d]}`, 'Replace every meal and snack on:', 'docopyday', +b.d); },
  docopyday() { const { d, days } = X; if (!days.size) return toast('Choose at least one day'); close(); change('Day copied', () => { for (const x of days) S.plan.days[x] = clone(S.plan.days[d]); }); },
  addplan() { const m = P.meal(X.id), s = { breakfast: 'b', lunch: 'l', dinner: 'd' }[m.type] || 's'; X = { kind: 'copy', e: m.type === 'sauce' ? { m: m.id, x: 1, w: 'sauce' } : { m: m.id, x: 1 }, s, asSnack: m.type === 'snack' }; dayPicker(`Add ${m.name}`, s === 's' ? `Add this ${m.type} to:` : `Set as ${m.type === 'dinner' ? 'the evening meal' : m.type} on:`, 'doadd'); },
  doadd() { if (X.asSnack) X.e.w = $('#pwhen').value; A.docopy(); },
  loadplan: b => { close(); change('Plan loaded', () => { S.plan = starter(b.v); S.ticks = {}; }); go('week'); },
  loadsaved: b => { const p = S.saved[+b.v]; close(); change('Plan loaded', () => { S.plan = clone(p); S.plan.days = P.arrange(S.plan.days, p.off || S.off, S.off, S.target.lo, S.target.hi, S.target.p); delete S.plan.off; S.ticks = {}; }); go('week'); },
  delsaved: b => { close(); change('Saved week deleted', () => S.saved.splice(+b.v, 1)); },
  blank() { close(); change('Blank week ready', () => { S.plan = { base: null, name: 'My week', days: DAYS.map(() => ({ b: null, l: null, d: null, s: [] })) }; S.ticks = {}; }); go('week'); },
  pick() { if (X.kind === 'build') readBuilder(); picker(X.kind); },
  picked: b => { const x = X.back; X = x; if (x.kind === 'build') { if (!x.m.ing.some(([k]) => k === b.k)) x.m.ing.push([b.k, P.ing(b.k).unit?.[0] || 100]); builder(); } else { const e = x.e; openEntry(x.d, x.s, x.i); X.e = e; if (!P.grams(e)[b.k]) e.o[b.k] = P.ing(b.k).unit?.[0] || 50; sheetFn(); } },
  newmeal: () => openBuilder(), editmeal: b => openBuilder(b.m),
  savemeal() { readBuilder(); const m = X.m; if (!m.name) return toast('Give the meal a name'); if (!m.ing.length) return toast('Add at least one ingredient'); m.id = X.id || 'u-' + Date.now().toString(36); close(); change('Meal saved', () => S.meals[m.id] = m); },
  delmeal: b => { const used = [S.plan, ...S.saved].some(p => p.days.some(d => [d.b, d.l, d.d, ...d.s].some(e => e?.m === b.m))); if (used) return toast('This meal is in one of your weeks. Swap it out first.'); close(); change('Meal deleted', () => delete S.meals[b.m]); },
  ing: b => openIng(b.k), newing: () => openIng(),
  reseting: b => { close(); change('Original values restored', () => delete S.edits[b.k]); },
  stock: b => { const i = P.ing(b.k); X = { kind: 'stock', k: b.k }; sheet(i.name, () => `<form id="stockform" class="stackv"><label class="f">Grams at home now<input id="sg" type="number" min="0" max="50000" step="any" inputmode="decimal" value="${r0(S.pantry[b.k] || 0)}"></label><label class="row" style="min-height:44px"><input id="sp" type="checkbox" ${S.plenty[b.k] ? 'checked' : ''}> I have plenty, leave it off the list</label><button class="btn main">Save</button></form>`); },
  basics() { const ks = P.shopping(S.plan.days).items.map(i => i.k).filter(k => P.ing(k).staple), all = ks.every(k => S.plenty[k]); change(all ? 'Basics are back on the list' : 'Basics taken off the list', () => { for (const k of ks) if (all) delete S.plenty[k]; else S.plenty[k] = true; }); },
  carry() { sheet('Finish this week', () => '<p>This saves your cupboard and freezer leftovers as stock for the next shop and clears the ticks. Fresh leftovers are not carried over.</p><p>Do it once you have eaten this week\'s food, just before planning the next week.</p><div class="actions"><button class="btn main" data-act="docarry">Finish week</button><button class="btn" data-act="close">Cancel</button></div>'); },
  docarry() { close(); change('Leftovers saved for next week', () => { const R = P.shopping(S.plan.days, have()); for (const i of R.items) { if (S.plenty[i.k]) continue; if (P.ing(i.k).keeps !== 'fresh' && i.left > 1) S.pantry[i.k] = r0(i.left); else delete S.pantry[i.k]; } for (const k in S.pantry) if (P.ing(k)?.keeps === 'fresh') delete S.pantry[k]; S.ticks = {}; }); },
  async copylist() { const R = P.shopping(S.plan.days, have()), by = {}; for (const i of R.items) if (i.packs) (by[P.ing(i.k).cat] ||= []).push(i); const t = CATS.filter(c => by[c]).map(c => c + '\n' + by[c].flatMap(i => i.buy.map(x => `${x.n} x ${x.product}  ${x.url || ''}`)).join('\n')).join('\n\n') + `\n\nEstimated total ${gbp(R.cost)}`; try { await navigator.clipboard.writeText(t); toast('Shopping list copied'); } catch { sheet('Copy the list', () => `<textarea rows="16" readonly>${esc(t)}</textarea>`); } },
  dellog: b => change('Entry deleted', () => S.log = S.log.filter(x => x.date !== b.v)),
  export() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = `mums-meals-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Backup saved to your downloads'); },
  import: () => $('#file').click(),
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act],[data-tab]'); if (!b) return;
  if (b.dataset.tab) return go(b.dataset.tab);
  A[b.dataset.act]?.(b.dataset);
});
document.addEventListener('input', e => {
  const t = e.target, v = t.value;
  if (t.id === 'q') { U.q = v; $('#mlist').innerHTML = mealList(); } else if (t.id === 'iq') { U.iq = v; $('#ilist').innerHTML = ingList(); }
  else if (t.id === 'sq') { X.q = v; $('#srows').innerHTML = swapRows(); } else if (t.id === 'pq') { X.pq = v; $('#prows').innerHTML = pickRows(); }
});
document.addEventListener('change', e => {
  const t = e.target, v = t.value;
  if (t.id === 'tag') { U.tag = v; $('#mlist').innerHTML = mealList(); } else if (t.id === 'sort') { U.sort = v; $('#mlist').innerHTML = mealList(); }
  else if (t.id === 'ssort') { X.sort = v; $('#srows').innerHTML = swapRows(); } else if (t.id === 'also') { X.also = t.checked; sheetFn(); }
  else if (t.id === 'when') { X.e.w = v; sheetFn(); } else if (t.dataset.dayp) { const n = +t.dataset.dayp; t.checked ? X.days.add(n) : X.days.delete(n); }
  else if (t.dataset.tick) { if (t.checked) S.ticks[t.dataset.tick] = 1; else delete S.ticks[t.dataset.tick]; save(); t.closest('.shoprow').classList.toggle('done', t.checked); }
  else if (t.dataset.gram) { const k = t.dataset.gram, n = Math.max(0, parseFloat(v) || 0); if (X.kind === 'build') { readBuilder(); X.m.ing = n ? X.m.ing.map(a => a[0] === k ? [k, n] : a) : X.m.ing.filter(a => a[0] !== k); builder(); } else { X.e.o[k] = n / X.e.x; sheetFn(); } }
  else if (t.id === 'mserves') { readBuilder(); builder(); }
  else if (t.id === 'file' && t.files[0]) t.files[0].text().then(x => { const o = JSON.parse(x); change('Backup imported', () => adopt(o)); }).catch(() => { toast('That file is not a planner backup'); }).finally(() => { t.value = ''; });
});
document.addEventListener('submit', e => {
  e.preventDefault(); const v = id => $('#' + id)?.value ?? '', n = id => parseFloat(v(id)) || 0;
  switch (e.target.id) {
    case 'logform': { const lb = n('lst') ? n('lst') * 14 + n('lw') : 0, kcal = n('lk'), date = v('ld'); if (!lb && !kcal) return toast('Enter a weight, calories, or both'); change('Entry saved', () => { const old = S.log.find(x => x.date === date) || {}; S.log = S.log.filter(x => x.date !== date); S.log.push({ date, lb: lb || old.lb || 0, kcal: kcal || old.kcal || 0 }); }); break; }
    case 'target': { const lo = n('tlo'), hi = n('thi'); if (hi < lo) return toast('The top of the range must be above the bottom'); change('Targets saved', () => S.target = { lo, hi, p: n('tp'), fib: n('tf') }); break; }
    case 'daysform': { const pick = p => DAYS.map((_, i) => i).filter(i => $('#' + p + i).checked), off = pick('doff'), car = pick('dcar'); close(); change('Your days are saved', () => { S.plan.days = P.arrange(S.plan.days, S.off, off, S.target.lo, S.target.hi, S.target.p); S.off = off; S.cardio = car; S.daysSet = true; }); break; }
    case 'saveas': { const name = v('pname').trim(); if (!name) return; close(); change(`Saved as ${name}`, () => { S.plan.name = name; S.plan.base = null; const p = { ...clone(S.plan), off: [...S.off] }, i = S.saved.findIndex(x => x.name === name); if (i < 0) S.saved.push(p); else S.saved[i] = p; }); break; }
    case 'stockform': { const k = X.k, gr = n('sg'), pl = $('#sp').checked; close(); change('Stock updated', () => { if (gr) S.pantry[k] = gr; else delete S.pantry[k]; if (pl) S.plenty[k] = true; else delete S.plenty[k]; }); break; }
    case 'ingform': {
      const k = X.k, val = { kcal: n('ikcal'), p: n('ip'), c: n('ic'), f: n('if'), fib: n('ifib'), pack: n('ipack'), price: n('iprice'), src: 'user', miss: [], note: `saved ${nice(today())}` };
      if (!(val.pack > 0)) return toast('Pack size must be more than 0');
      const own = !k || S.ings[k]; if (own) Object.assign(val, { name: v('iname').trim(), product: v('iprod').trim() || v('iname').trim(), url: http(v('iurl')), cat: v('icat'), keeps: ['Fruit and veg', 'Meat and fish', 'Dairy and eggs', 'Bakery'].includes(v('icat')) ? 'fresh' : 'cupboard' });
      close(); change(k ? 'Ingredient updated everywhere' : 'Ingredient added', () => { if (own) { const id = k || 'i-' + Date.now().toString(36); S.ings[id] = { ...(S.ings[id] || {}), ...val }; } else S.edits[k] = val; }); break;
    }
  }
});

/* ---------- draw ---------- */
function render() {
  $('#planName').textContent = S.plan.name;
  document.querySelectorAll('nav button').forEach(b => b.dataset.tab === U.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#main').innerHTML = { week, meals, shop, progress }[U.tab]();
  if (U.tab === 'progress') weightChart();
}
addEventListener('resize', () => { if (U.tab === 'progress') weightChart(); });
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
