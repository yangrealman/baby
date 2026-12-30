'use strict';
/* 저장 모양 (localStorage 'baby_calendar')
   { birth: 'YYYY-MM-DD' | '', items: [{ id, title, start, end, cat, who, docs:[{text,done}], memo, done, rel? }] }
   rel: { from, to } = 출산일에서 며칠 떨어졌는지(전이면 음수). 있으면 출산일을 바꿀 때 start·end 를 다시 계산한다.
   날짜는 전부 'YYYY-MM-DD' 글자로 둔다. 글자 그대로 앞뒤 비교가 되고 시간대 문제도 없다. */
const KEY = 'baby_calendar';
const CATS = { '지원금·혜택': '#2749c9', '서류·신고': '#8a4b08', '병원·검진': '#b02a5b', '출산 준비': '#1d6b4a' };
const MAX_LANES = 4; // 한 칸에 보이는 막대 수. 넘치면 '+n'으로 알린다

const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const add = (k, n) => { const d = new Date(k + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const md = k => `${+k.slice(5, 7)}월 ${+k.slice(8)}일`;
const span = i => i.start === i.end ? md(i.start) : `${md(i.start)} ~ ${md(i.end)}`;
const dday = k => { const n = gap(today(), k); return n > 0 ? `D-${n}` : n ? `${-n}일 지남` : '오늘'; };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

let data = load();
let month = today().slice(0, 7) + '-01';
let sel = null;   // { week, day } 또는 { week, id } : 펼친 자리
let editing = null;

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.items)) return d;
  } catch (e) { /* 못 읽으면 빈 달력으로 시작 */ }
  return { birth: '', items: [] };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch (e) { alert('저장하지 못했어요. 브라우저의 저장 공간이나 비공개 모드를 확인해 주세요.'); }
}
const byDate = (a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : a.end > b.end ? -1 : a.end < b.end ? 1 : 0;

function weekHtml(first) {
  const last = add(first, 6), lanes = [];
  const items = data.items.filter(i => i.start <= last && i.end >= first).sort(byDate);
  let bars = '';
  const hidden = Array(7).fill(0);
  for (const i of items) {
    const a = Math.max(0, gap(first, i.start)), b = Math.min(6, gap(first, i.end));
    let n = lanes.findIndex(end => end < a);
    if (n < 0) n = lanes.length;
    lanes[n] = b;
    if (n >= MAX_LANES) { for (let x = a; x <= b; x++) hidden[x]++; continue; }
    const cls = [i.start < first && 'from', i.end > last && 'to', i.done && 'done', sel && sel.id === i.id && 'sel'].filter(Boolean).join(' ');
    bars += `<button class="bar ${cls}" style="--c:${CATS[i.cat]};grid-row:${n + 2};grid-column:${a + 1}/${b + 2}" data-id="${i.id}" data-week="${first}" data-f="b${i.id}${first}" aria-expanded="${!!(sel && sel.id === i.id && sel.week === first)}" aria-label="${esc(i.title)}, ${span(i)}${i.done ? ', 완료' : ''}">${esc(i.title)}</button>`;
  }
  let days = '';
  for (let x = 0; x < 7; x++) {
    const k = add(first, x), count = items.filter(i => i.start <= k && i.end >= k).length;
    const cls = [count && 'has', k.slice(0, 7) !== month.slice(0, 7) && 'out', k === today() && 'now', k === data.birth && 'due', sel && sel.day === k && 'sel'].filter(Boolean).join(' ');
    days += `<button class="day ${cls}" style="grid-column:${x + 1}" data-day="${k}" data-week="${first}" data-f="d${k}" aria-expanded="${!!(sel && sel.day === k)}" aria-label="${md(k)}${k === data.birth ? ', 출산 예정일' : ''}${count ? `, 일정 ${count}개` : ''}"><span>${+k.slice(8)}</span>${hidden[x] ? `<small>+${hidden[x]}</small>` : ''}</button>`;
  }
  const rows = Math.max(2, Math.min(MAX_LANES, lanes.length));
  return `<div class="week" style="grid-template-rows:32px repeat(${rows},25px) 18px">${days}${bars}</div>${sel && sel.week === first ? panelHtml() : ''}`;
}

function itemHtml(i) {
  const late = !i.done && i.end < today();
  const when = i.done ? '완료' : i.start > today() && i.start !== i.end ? `시작 ${dday(i.start)}` : i.start === i.end ? dday(i.end) : `마감 ${dday(i.end)}`;
  return `<div class="item"><div class="top"><span>${esc(i.title)}</span><span class="dd ${late ? 'late' : ''}">${when}</span></div>
    <div class="meta"><i class="dot" style="--c:${CATS[i.cat]}"></i>${i.cat}, ${span(i)}, 담당 ${esc(i.who)}${i.rel ? ', 출산일에 맞춤' : ''}</div>
    ${i.memo ? `<p class="memo">${esc(i.memo)}</p>` : ''}
    ${i.docs.map((d, n) => `<label class="check"><input type="checkbox" data-doc="${n}" data-of="${i.id}" data-f="c${i.id}${n}" ${d.done ? 'checked' : ''}>${esc(d.text)}</label>`).join('')}
    <div class="foot"><label class="check"><input type="checkbox" data-done="${i.id}" data-f="k${i.id}" ${i.done ? 'checked' : ''}><b>이 일정 끝냄</b></label><button class="link" data-edit="${i.id}">고치기</button></div></div>`;
}
function panelHtml() {
  let body;
  if (sel.id) body = data.items.filter(i => i.id === sel.id).map(itemHtml).join('');
  else {
    const list = data.items.filter(i => i.start <= sel.day && i.end >= sel.day).sort(byDate);
    body = `<div class="head"><b>${md(sel.day)}${sel.day === data.birth ? ', 출산 예정일' : ''}</b><button class="link" data-new="${sel.day}">이날 등록</button></div>${list.map(itemHtml).join('') || '<div class="meta">일정이 없어요.</div>'}`;
  }
  return `<div class="panel"><div><div class="in">${body}</div></div></div>`;
}

function draw(opened) {
  const focus = document.activeElement && document.activeElement.dataset.f;
  $('#birth').textContent = data.birth ? `출산 예정 ${dday(data.birth)}` : '출산 예정일 입력';
  $('#title').textContent = `${month.slice(0, 4)}년 ${+month.slice(5, 7)}월`;
  let html = '', w = add(month, -new Date(month + 'T00:00:00Z').getUTCDay());
  do { html += weekHtml(w); w = add(w, 7); } while (w.slice(0, 7) === month.slice(0, 7));
  $('#cal').innerHTML = html;
  $('#legend').innerHTML = Object.entries(CATS).map(([n, c]) => `<span><i class="dot" style="--c:${c}"></i>${n}</span>`).join('');
  const next = data.items.filter(i => !i.done).sort((a, b) => a.end < b.end ? -1 : a.end > b.end ? 1 : 0).slice(0, 5);
  $('#next').innerHTML = data.items.length
    ? `<h3>다가오는 마감</h3>${next.map(i => `<button class="go" data-go="${i.id}"><span>${esc(i.title)}</span><span class="dd ${i.end < today() ? 'late' : ''}">${dday(i.end)}</span></button>`).join('') || '<p class="meta">남은 일정이 없어요.</p>'}`
    : '<h3>아직 등록한 일정이 없어요</h3><p class="meta">아래 버튼으로 첫 일정을 등록하세요. 먼저 모양을 보고 싶다면 예시를 넣어 볼 수 있어요.</p><button class="link" data-sample>예시 넣어 보기</button>';
  if (data.items.some(i => i.sample)) $('#next').innerHTML += '<button class="link" data-unsample>예시 모두 지우기</button>';
  if (focus) { const el = document.querySelector(`[data-f="${focus}"]`); if (el) el.focus({ preventScroll: true }); }
  const p = $('.panel');
  if (opened && p) { p.classList.add('open'); setTimeout(() => p.scrollIntoView({ block: 'nearest' }), 240); }
}

// 출산일에 맞춘 일정의 실제 날짜를 다시 계산한다
function follow() {
  if (!data.birth) return;
  for (const i of data.items) if (i.rel) { i.start = add(data.birth, i.rel.from); i.end = add(data.birth, i.rel.to); }
}
const readRel = f => ({ from: +f.fromN.value * +f.fromS.value, to: +f.toN.value * +f.toS.value });
function setRel(f, from, to) {
  f.fromN.value = Math.abs(from); f.fromS.value = from < 0 ? -1 : 1;
  f.toN.value = Math.abs(to); f.toS.value = to < 0 ? -1 : 1;
}
// 날짜로 적기와 '며칠 뒤'로 적기 중 하나만 보여 준다
function showRel() {
  const f = $('#form').elements, on = f.rel.checked;
  $('#dates').hidden = $('#dayHint').hidden = on;
  $('#offsets').hidden = !on;
  f.fromN.disabled = f.toN.disabled = !on; f.fromN.required = f.toN.required = on;
  f.rel.disabled = !data.birth;
  $('#relHint').textContent = data.birth ? '' : '달력 위의 출산 예정일을 먼저 입력하면 쓸 수 있어요.';
  if (on) { const r = readRel(f); $('#offHint').textContent = `지금 기준 ${md(add(data.birth, r.from))} ~ ${md(add(data.birth, r.to))}`; }
}

function openEditor(item, day) {
  editing = item;
  const f = $('#form').elements;
  $('#form').reset();
  $('#error').textContent = '';
  $('#editorTitle').textContent = item ? '일정 고치기' : '일정 등록';
  $('#remove').hidden = !item;
  const v = item || { start: day, end: day };
  f.start.value = v.start; f.end.value = v.end;
  if (item) { f.title.value = v.title; f.cat.value = v.cat; f.who.value = v.who; f.memo.value = v.memo; f.docs.value = v.docs.map(d => d.text).join('\n'); }
  f.rel.checked = !!(data.birth && item && item.rel);
  if (f.rel.checked) setRel(f, item.rel.from, item.rel.to);
  showRel();
  $('#editor').showModal();
}
function samples() {
  const t = today(), mk = (title, a, b, cat, who, docs = [], memo = '') => ({ id: newId(), title, start: add(t, a), end: add(t, b), cat, who, docs: docs.map(text => ({ text, done: false })), memo, done: false, sample: true });
  return [
    mk('예시: 지원금 신청 기간', -2, 9, '지원금·혜택', '아빠', ['신분증 사본', '통장 사본'], '온라인으로 신청하기'),
    mk('예시: 정기 검진', 2, 2, '병원·검진', '함께'),
    mk('예시: 휴가 서류 내기', 5, 12, '서류·신고', '엄마', ['신청서', '증빙 서류']),
    mk('예시: 출산 가방 싸기', 10, 20, '출산 준비', '엄마', ['산모 옷', '아기 옷'])
  ];
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const s = b.dataset, find = id => data.items.find(i => i.id === id);
  if (s.move) {
    const d = new Date(month + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + +s.move);
    month = d.toISOString().slice(0, 10); sel = null; draw();
  } else if (s.day) {
    sel = sel && sel.day === s.day ? null : { week: s.week, day: s.day }; draw(true);
  } else if (s.id) {
    sel = sel && sel.id === s.id && sel.week === s.week ? null : { week: s.week, id: s.id }; draw(true);
  } else if (s.go) {
    const i = find(s.go);
    month = i.end.slice(0, 7) + '-01';
    sel = { id: i.id, week: add(i.end, -new Date(i.end + 'T00:00:00Z').getUTCDay()) }; draw(true);
  } else if (s.edit) openEditor(find(s.edit));
  else if (s.new) openEditor(null, s.new);
  else if ('sample' in s) { data.items.push(...samples()); save(); draw(); }
  else if ('unsample' in s) { data.items = data.items.filter(i => !i.sample); sel = null; save(); draw(); }
  else if ('close' in s) b.closest('dialog').close();
  else if (b.id === 'today') { month = today().slice(0, 7) + '-01'; sel = null; draw(); }
  else if (b.id === 'add') openEditor(null, sel && sel.day || today());
  else if (b.id === 'birth') { $('#birthForm').elements.date.value = data.birth; $('#birthBox').showModal(); }
  else if (b.id === 'remove' && confirm(`'${editing.title}' 일정을 지울까요?`)) {
    data.items = data.items.filter(i => i !== editing); sel = null; save(); $('#editor').close(); draw();
  }
});
document.addEventListener('change', e => {
  const s = e.target.dataset, find = id => data.items.find(i => i.id === id);
  if (s.done) find(s.done).done = e.target.checked;
  else if (s.of) find(s.of).docs[s.doc].done = e.target.checked;
  else {
    // 시작을 마감보다 뒤로 옮기면 마감도 따라간다
    const f = $('#form').elements;
    if (e.target === f.rel && f.rel.checked) setRel(f, gap(data.birth, f.start.value), gap(data.birth, f.end.value));
    else if (e.target === f.rel) { const r = readRel(f); f.start.value = add(data.birth, r.from); f.end.value = add(data.birth, r.to); }
    if (e.target === f.rel) showRel();
    if (e.target === f.start && f.end.value < f.start.value) f.end.value = f.start.value;
    return;
  }
  save(); draw();
});
$('#form').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target.elements, title = f.title.value.trim();
  if (!title) { $('#error').textContent = '제목을 적어 주세요.'; return; }
  const rel = f.rel.checked ? readRel(f) : null;
  if (rel) { f.start.value = add(data.birth, rel.from); f.end.value = add(data.birth, rel.to); }
  if (f.end.value < f.start.value) { $('#error').textContent = '마감이 시작보다 빨라요. 날짜를 확인해 주세요.'; return; }
  // 고칠 때 이미 체크한 서류는 체크를 유지한다
  const old = editing ? editing.docs : [];
  const docs = f.docs.value.split('\n').map(x => x.trim()).filter(Boolean).map(text => ({ text, done: old.some(d => d.text === text && d.done) }));
  const v = { title, start: f.start.value, end: f.end.value, cat: f.cat.value, who: f.who.value, memo: f.memo.value.trim(), docs };
  const item = editing || { id: newId(), done: false };
  Object.assign(item, v);
  if (rel) item.rel = rel;
  else if (data.birth) delete item.rel;
  if (!editing) data.items.push(item);
  month = item.start.slice(0, 7) + '-01';
  sel = { id: item.id, week: add(item.start, -new Date(item.start + 'T00:00:00Z').getUTCDay()) };
  save(); $('#editor').close(); draw(true);
});
$('#birthForm').addEventListener('submit', e => {
  e.preventDefault(); data.birth = e.target.elements.date.value; follow(); sel = null; save(); $('#birthBox').close(); draw();
});
$('#form').addEventListener('input', e => { if (/^(from|to)[NS]$/.test(e.target.name)) showRel(); });
// 다른 탭에서 고친 내용과, 자정을 넘긴 날짜를 다시 읽는다
addEventListener('storage', e => { if (e.key === KEY && !document.querySelector('dialog[open]')) { data = load(); sel = null; draw(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });

$('#form').elements.cat.innerHTML = Object.keys(CATS).map(c => `<option>${c}</option>`).join('');
draw();
