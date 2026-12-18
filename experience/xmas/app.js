import QRCode from './qrcode.js';
import { connect } from './connection.js';

const params = new URLSearchParams(location.search);
const host = params.has('host');
const screen = !host && params.has('screen');
const playing = !host && !screen;
const room = params.get('room');
const teamNames = ['綠襪', '黃襪', '紅襪', '白襪'];
const typeNames = { choice: '選擇題', text: '詳答題', order: '排序題', buzz: '搶答題' };
const phaseNames = { open: '作答中', closed: '已截止', solution: '解答', responses: '作答狀況', board: '排行榜', final: '頒獎' };
const main = document.querySelector('main');
const nav = document.querySelector('nav');
const notice = document.querySelector('#notice');
const dialog = document.querySelector('dialog');
dialog.querySelector('button').onclick = () => dialog.close();
document.body.classList.add(host ? 'host' : screen ? 'screen' : 'player');

let state, me, post, clockOffset = 0, lastKey, editing = false, busy = false;
let order = [], draft = [], joinUrl, qr, loginAction, autoClosing = false;
const key = 'rugatha-quiz-' + room;
const identity = playing && room ? JSON.parse(localStorage.getItem(key) || 'null') || {
  token: Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
} : {};
const esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const button = (action, label, cls = '', disabled = false) =>
  `<button type="button" class="${cls}" data-action="${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;
const title = subtitle => `<div class="heading"><div class="kicker">✦　CHRISTMAS QUIZ　✦</div><h1>Rugatha 小學堂</h1><div class="ribbon">${subtitle}</div></div>`;
const members = i => state.players.filter(p => p.team === i);
const timeLeft = () => Math.max(0, Math.ceil((state.end - Date.now() - clockOffset) / 1000));
const visibleName = p => `<span class="name"><i class="dot t${p.team}"></i>${esc(p.name)}</span>`;

function stocking(i) {
  return `<svg class="stocking t${i}" aria-hidden="true" viewBox="0 0 100 112" fill="currentColor">
    <path stroke="#402009" stroke-opacity=".24" stroke-width="2" d="M46 22h39v42c0 12-5 21-17 28l-33 15c-12 5-25-1-28-13-3-10 2-19 12-24l24-12c2-1 3-3 3-6Z"/>
    <path fill="var(--thread)" opacity=".32" d="M85 62c-13 0-24 9-24 22l1 11 6-3c12-7 17-16 17-28ZM16 72c11 2 18 12 15 23l-3 13c-9 1-18-5-21-14-3-9 1-17 9-22Z"/>
    <path fill="none" stroke="var(--thread)" stroke-width="2.8" stroke-linecap="round" d="M65 35v22M55 40l20 12m0-12L55 52m10-14-4-3m4 3 4-3m-4 19-4 3m4-3 4 3"/>
    <rect x="40" y="7" width="51" height="19" rx="5" fill="var(--thread)" stroke="#402009" stroke-opacity=".2" stroke-width="2"/>
    <path d="M48 11v11m7-11v11m7-11v11m7-11v11m7-11v11m7-11v11" fill="none" stroke="currentColor" stroke-width="2" opacity=".42"/>
  </svg>`;
}

function makeQR(url) {
  const code = new QRCode(0, 0);
  code.addData(url);
  code.make();
  const n = code.getModuleCount() + 8;
  let path = '';
  code.modules.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) path += `M${x + 4} ${y + 4}h1v1h-1z`;
  }));
  return `<svg class="qr" role="img" aria-label="掃碼加入" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path d="${path}"/></svg>`;
}

function invite() {
  return `<section class="invite"><h2>掃碼加入</h2>${qr}<a target="_blank" rel="noopener" href="${esc(joinUrl)}">開啟玩家頁 ↗</a>
    ${document.body.dataset.lan ? '<small>手機與主持台請連同一個 Wi-Fi</small>' : ''}</section>`;
}

function enter() {
  return `<section class="paper enter">${title('分組問答賽')}
    <form id="join"><label>你的暱稱<input name="name" value="${esc(me?.name || '')}" placeholder="輸入大家認得的名字" required maxlength="16" autocomplete="off"></label>
      <fieldset><legend>每隊限一支手機，請選擇聖誕襪</legend><div class="teams">
      ${teamNames.map((name, i) => `<label class="team"><input type="radio" name="team" value="${i}" required ${me?.team === i ? 'checked' : ''}>
        ${stocking(i)}<b>${name}</b><small data-size="${i}"></small></label>`).join('')}
      </div></fieldset>
      <small id="availability" role="status"></small>
      <button class="primary wide">${me ? '確認更改' : '加入遊戲'}　→</button>
    </form></section>`;
}

function updateStockings() {
  const form = document.querySelector('#join');
  if (!form) return;
  let taken = false;
  for (const input of form.querySelectorAll('[name=team]')) {
    const occupied = members(+input.value).some(p => p.id !== me?.id);
    if (occupied && input.checked) {
      input.checked = false;
      taken = true;
    }
    input.disabled = occupied;
    form.querySelector(`[data-size="${input.value}"]`).textContent =
      occupied ? '已有人' : +input.value === me?.team ? '你的隊伍' : '可加入';
  }
  const full = !form.querySelector('[name=team]:enabled');
  form.querySelector('button').disabled = full;
  form.querySelector('#availability').textContent = full ? '四隻聖誕襪都已有人使用。' :
    taken ? '這隻聖誕襪剛被選走了，請改選其他顏色。' : '';
}

function roster() {
  return `<div class="roster">${teamNames.map((name, i) =>
    `<div>${stocking(i)}<div><strong>${name}</strong><p>${members(i).map(p => esc(p.name)).join('、') || '等待隊員加入'}</p></div><b>${members(i).length} 人</b></div>`).join('')}</div>`;
}

function lobby() {
  return `<section class="paper lobby">${title('分組問答賽')}
    <div class="split">${playing ? '' : invite()}
    <section><div class="between"><h2>${playing ? '等待主持人出題' : '隊伍名單'}</h2><b>${state.players.length} 隊已加入</b></div>
    ${roster()}
    ${host ? button('next', '開始第 1 題　→', 'primary wide') : playing ? button('edit', '更改暱稱或隊伍', 'wide') : ''}
    </section></div>
    <footer>每隊限一支手機　·　共 20 題　·　作答時請勿查閱官網或社群頁面</footer></section>`;
}

function questionHeader() {
  const q = state.question;
  return `<div class="between meta"><span>第 ${state.number} / ${state.count} 題　·　${typeNames[q.type]}</span>
    <span>${q.units ? '每' + (q.fields ? '小題' : q.type === 'buzz' ? '個地點' : '個答案') : ''}${q.points} 分</span></div>
    <div class="track"><div style="width:${100 * state.number / state.count}%"></div></div>
    <h2 class="prompt">${esc(q.prompt)}</h2>
    <div class="between status"><b>${phaseNames[state.phase]} <span data-clock></span></b><span data-count></span></div>`;
}

function options(q, active) {
  return `<div class="options">${q.options.map((v, i) => {
    const label = `<b>${'ABCDEFG'[i]}</b> ${esc(v)}`;
    return active ? `<label><input type="radio" name="answer" value="${esc(v)}" required>${label}</label>` : `<div>${label}</div>`;
  }).join('')}</div>`;
}

function answerForm(q) {
  let fields;
  if (q.type === 'choice') fields = options(q, true);
  else if (q.type === 'order') fields = '<p>依序點選，點已選項目可取消。</p><div id="order"></div>';
  else if (q.fields) fields = q.fields.map(f => `<label>${f}<input name="answer" maxlength="40"></label>`).join('');
  else fields = q.long ? '<textarea name="answer" rows="7" maxlength="800" placeholder="輸入答案，可分行填寫" required></textarea>' :
    `<input aria-label="答案" name="answer" maxlength="80" placeholder="你的答案" ${q.numeric ? 'inputmode="numeric"' : ''} required>`;
  return `<form id="answer">${fields}<button class="primary wide">送出答案</button><small>每隊限送出一次，截止後全場都會看到各隊答案。</small></form>`;
}

function drawOrder() {
  const el = document.querySelector('#order');
  if (!el) return;
  el.innerHTML = state.question.options.map((v, i) => {
    const n = order.indexOf(v) + 1;
    return button('order-' + i, `<b>${n || '＋'}</b>${esc(v)}`, n ? 'selected' : '');
  }).join('');
  document.querySelector('#answer .primary').disabled = order.length !== state.question.options.length;
}

function buzzPanel() {
  const winner = state.players.find(p => p.id === state.buzzer);
  if (winner) {
    const mine = winner.id === me?.id;
    const title = mine ? '你搶到了！' : teamNames[winner.team] + ' · ' + esc(winner.name) + ' 搶到了！';
    return `<div class="buzz-status" role="status"><h3>${title}</h3>
      <p>${mine ? '請說出你的答案。' : '等待主持人判定，重新開放後可再搶答。'}</p></div>`;
  }
  const label = state.buzzRound > 1 ? '已重新開放搶答' : '開放搶答';
  return `<h3 role="status">${label}</h3>${playing ? button('buzz', '搶答！', 'buzz') : '<p>請在手機上搶答。</p>'}`;
}

function responses() {
  const { answers, players, question: q } = state;
  const buzz = q.type === 'buzz';
  const bars = q.type === 'choice' && state.phase === 'responses' ? q.options.map((v, i) => {
    const n = answers.filter(a => a.value === v).length;
    return `<div class="bar"><span style="width:${100 * n / (answers.length || 1)}%"></span>${'ABCD'[i]} · ${esc(v)}<b>${n} 隊</b></div>`;
  }).join('') : '';
  const rows = buzz
    ? answers.map((a, i) => ({ player: players.find(p => p.id === a.id), round: i + 1, value: (a.ms / 1000).toFixed(3) + ' 秒' })).reverse()
    : [...players].sort((a, b) => a.team - b.team).map(player => ({
      player, value: answers.find(a => a.id === player.id)?.value
    }));
  const list = rows.map(({ player, round, value }) => {
    return `<div class="response">${buzz ? '<b>第 ' + round + ' 輪</b>' : ''}
      <div>${visibleName(player)} <small>${teamNames[player.team]}</small></div>
      <span class="lines">${value == null ? '<small>未作答</small>' : esc(value)}</span></div>`;
  });
  return `<section class="responses"><h3>${buzz ? '各輪搶答紀錄' : '各隊答案'}</h3>${bars}${list.join('') || '<p>尚無人作答</p>'}</section>`;
}

function personalResult() {
  if (!playing || !me) return '';
  const { scores, submitted, scored, question: q, totals } = state;
  const points = scores[me.team];
  const answered = submitted.includes(me.id);
  const count = points / q.points;
  let label, style = '';
  if (!answered && !points) label = q.type === 'buzz' ? '未搶答' : '未作答';
  else if (!scored) label = '等待主持人評分';
  else if (!points) {
    label = q.type === 'text' && q.long && !q.units ? '本題未獲選' : '答錯了';
    style = 'miss';
  } else {
    label = q.type === 'text' && q.long && !q.units ? '本題獲選！' : '答對了！';
    if (q.units && Number.isInteger(count)) {
      label = (count === q.units ? '全部答對' : '部分答對') + ' · ' + count + ' / ' + q.units + (q.type === 'buzz' ? ' 處' : ' 項');
    }
    style = 'hit';
  }
  return `<div class="result ${style}" role="status"><strong>${label}</strong>
    <span>${scored ? '+' + points + ' 分　' : ''}累計 ${totals[me.team]} 分</span></div>`;
}

function question() {
  const { question: q, phase, submitted, solution } = state;
  const done = submitted.includes(me?.id);
  let content = '';
  if (phase === 'responses') content = responses();
  else if (phase === 'solution') content = `${personalResult()}
    <div class="reveal${q.long && q.units ? ' long-list' : ''}">
      <div class="solution"><b>公布解答</b><p class="lines">${esc(solution)}</p></div>
      ${state.answers ? responses() : ''}
    </div>`;
  else if (phase === 'open' && q.type === 'buzz') {
    content = buzzPanel();
    if (host && state.answers?.length) content += responses();
  }
  else if (playing && phase === 'open' && !done) content = answerForm(q);
  else if (playing && done) content = `<div class="solution">✓ 已送出答案
    <p class="lines">${identity.number === state.number ? esc(identity.value || '') : ''}</p></div>`;
  else if (playing) content = '<p>作答已截止，請等候主持人。</p>';
  else if (q.options) content = options(q, false);
  else if (q.fields) content = '<h3>' + q.fields.join('　·　') + '</h3>';
  return `<section class="paper question">${questionHeader()}${content}</section>`;
}

function board() {
  const { phase, totals, scores, number } = state;
  const final = phase === 'final';
  const sorted = [0, 1, 2, 3].sort((a, b) => totals[b] - totals[a]);
  const winners = sorted.filter(i => totals[i] === totals[sorted[0]]);
  return `<section class="paper board">${title(final ? '小學堂頒獎' : '第 ' + number + ' 題 · 排行榜')}
    ${final ? '' : personalResult()}
    ${final ? `<h2>恭喜${winners.map(i => teamNames[i]).join('、')}${winners.length > 1 ? '並列' : '奪得'}冠軍！</h2>` : ''}
    ${sorted.map(i => `<div class="rank ${winners.includes(i) ? 'first' : ''}">
      <em>${sorted.findIndex(n => totals[n] === totals[i]) + 1}</em>${stocking(i)}<b>${teamNames[i]}</b>
      <span>${!final ? '+' + scores[i] : ''}</span><strong>${totals[i]} 分</strong></div>`).join('')}
    ${playing ? '<footer>' + (final ? '聖誕快樂！' : '等待主持人繼續') + '</footer>' : ''}</section>`;
}

function scoring() {
  const { question: q, phase, number, count, played, suggestedScores, scored, manual } = state;
  const canReview = phase === 'board' || phase === 'final';
  const review = canReview ? `<label>回顧與改分 <select id="review">
    ${Array.from({ length: played }, (_, i) => `<option value="${i + 1}" ${i + 1 === number && phase !== 'final' ? 'selected' : ''}>第 ${i + 1} 題</option>`).join('')}
    ${phase === 'final' ? '<option selected disabled>頒獎</option>' : ''}</select></label>` : '';
  if (phase === 'final') return `<aside class="paper">${review}${button('reset', '另開新場', 'wide')}</aside>`;
  const open = phase === 'open';
  if (open && !manual) {
    return `<aside class="paper"><h2>作答進度</h2>
      ${teamNames.map((name, i) => {
        const player = members(i)[0];
        const done = player && state.submitted.includes(player.id);
        return `<div class="award">${stocking(i)}<b>${name}</b><span class="${done ? 'ready' : ''}">${!player ? '未加入' : done ? '✓ 已送出' : '作答中'}</span></div>`;
      }).join('')}
      ${button('close', '截止作答', 'primary wide')}
      <small>截止時會公布解答與各隊答案，並自動計分。</small></aside>`;
  }
  const locations = q.type === 'buzz' && q.units;
  const buzzing = open && q.type === 'buzz';
  const hint = locations ? '依口答選擇各隊答對的地點數，每個 2 分。'
    : q.units ? '依各隊答對的項目數計分，同一項只算一次。'
    : '點「給分」選取隊伍，再點一次取消。每隊只計一次。';
  const changed = draft.some((v, i) => v !== state.scores[i]);
  const legacyScore = v => v % q.points !== 0;
  const needsReview = draft.some(legacyScore);
  return `<aside class="paper">
    <div class="between"><h2>主持控制</h2>${review}</div>
    ${buzzing ? button('reopen', '重新開放搶答', 'wide reopen', !state.buzzer) : ''}
    ${open ? '' :
    `<div class="controls">${button('responses', '只看作答', phase === 'responses' ? 'selected' : '')}
      ${button('solution', '解答與作答', phase === 'solution' ? 'selected' : '')}</div>`}
    <h3>${open ? '先選得分隊伍' : scored ? '本題得分' : '本題給分'}</h3>
    ${open ? `<p class="score-hint">${buzzing ? (locations ? '重開會保留已選地點數。' : '答錯就重開，答對請選隊後再截止。') : ''}${hint}截止時會公布解答並計分。</p>` : `<p class="score-hint">${hint}</p>
    ${suggestedScores ? button('suggest', '套用建議分數', 'plain', draft.every((v, i) => v === suggestedScores[i])) : ''}`}
    ${teamNames.map((name, i) => `<div class="award">${stocking(i)}<b>${name}</b>
      ${q.units ? `<select aria-label="${name}答對數" data-team="${i}">
      ${legacyScore(draft[i]) ? `<option selected disabled>原得 ${draft[i]} 分</option>` : ''}
      ${Array.from({ length: q.units + 1 }, (_, n) => `<option value="${n * q.points}" ${draft[i] === n * q.points ? 'selected' : ''}>${n} ${locations ? '處' : '項'}　+${n * q.points} 分</option>`).join('')}</select>` :
      button('award-' + i, draft[i] ? '✓ +' + q.points + ' 分' : '給分 +' + q.points, draft[i] ? 'selected' : '')}</div>`).join('')}
    ${open ? button('close', '截止作答', 'primary wide') : `<small aria-live="polite">${needsReview ? '舊分數無法換算，請重新選擇答對數。' :
      scored && !changed ? '本題已計入總分' : '待確認 · ' + draft.filter(Boolean).length + ' 隊得分'}</small>
      ${canReview && !changed ? '' : button('score', scored && !changed ? '顯示排行榜' : '確認給分並公布排行榜', 'wide primary', needsReview)}`}
    ${canReview ? button('next', number === count ? '公布冠軍　✦' : (number < played ? '回到第 ' : '開始第 ') + (number + 1) + ' 題　→', 'primary wide') : ''}
  </aside>`;
}

function showError(message) {
  notice.textContent = String(message).replaceAll('手套', '聖誕襪');
  notice.hidden = !message;
}
notice.onclick = () => showError('');
function render(force = false) {
  if (!state) return;
  me = state.players.find(p => p.id === identity.id);
  const joining = playing && (!me || (editing && state.phase === 'lobby'));
  const key = [state.room, state.number, state.phase, joining, state.submitted?.includes(identity.id),
    state.phase === 'board' ? state.revision : '', state.buzzRound, state.buzzer].join('/');
  nav.innerHTML = host ? button('invite', '加入碼', 'ghost') +
    `<a class="ghost" href="${esc(joinUrl)}&screen" target="_blank" rel="noopener">投影畫面 ↗</a>` + button('reset', '新場次', 'ghost') :
    screen ? button('invite', '加入碼', 'ghost') : me ? visibleName(me) + ' · ' + teamNames[me.team] : '';
  // Other submissions must never replace a focused text field, IME session or score draft.
  if (force || key !== lastKey || (!joining && (state.phase === 'lobby' || host))) {
    if (key !== lastKey) {
      order = [];
      window.scrollTo(0, 0);
    }
    lastKey = key;
    const ranking = ['board', 'final'].includes(state.phase);
    if (joining) main.innerHTML = enter();
    else if (state.phase === 'lobby') main.innerHTML = lobby();
    else if (host) main.innerHTML = `<div class="console">${ranking ? board() : question()}${scoring()}</div>`;
    else main.innerHTML = ranking ? board() : question();
    drawOrder();
  }
  updateStockings();
  const count = document.querySelector('[data-count]');
  if (count) count.textContent = state.buzzRound ? '第 ' + state.buzzRound + ' 輪搶答' :
    (state.submitted?.length || 0) + ' / ' + state.players.length + ' 隊已' + (state.question.type === 'buzz' ? '搶答' : '作答');
  tick();
}

function receive(next, now) {
  showError('');
  if (!next) {
    state = null;
    dialog.close();
    main.innerHTML = '<p class="paper">此場次已結束，請掃描新的加入碼。</p>';
    return;
  }
  clockOffset = now - Date.now();
  if (next.room !== state?.room && !playing) {
    dialog.close();
    const url = new URL(document.body.dataset.lan || './', location.href);
    url.searchParams.set('room', next.room);
    joinUrl = url.href;
    qr = makeQR(joinUrl);
  }
  if (host && (next.room !== state?.room || next.number !== state.number || next.buzzRound !== state.buzzRound ||
    (state.phase === 'open' && next.phase !== 'open') ||
    (next.phase === 'board' && next.revision !== state.revision))) {
    const initial = !next.scored && next.suggestedScores ? next.suggestedScores : next.scores;
    draft = (next.pendingScores ?? initial)?.slice() || [];
  }
  state = next;
  render();
}

function tick() {
  if (!state?.end || state.phase !== 'open') return;
  const left = timeLeft();
  const label = document.querySelector('[data-clock]');
  if (label) label.textContent = left ? ' · ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : ' · 時間到';
  if (!left) {
    const form = document.querySelector('#answer');
    if (form) form.innerHTML = '<p>時間到，等待主持人公布結果。</p>';
    if (host && !busy && !autoClosing) {
      autoClosing = true;
      command('close').finally(() => { setTimeout(() => { autoClosing = false; }, 2000); });
    }
  }
}
setInterval(tick, 250);

async function command(action, extra = {}) {
  if (busy || !post || !state) return;
  busy = true;
  showError('');
  main.inert = true;
  try {
    const { number, room, revision } = state;
    if (action === 'close' && state.manual && (draft.some(Boolean) || state.pendingScores)) extra.scores = draft;
    if (action === 'reopen' && state.question.units) extra.scores = draft;
    const result = await post({ action, room, revision, number, ...extra, ...(playing ? { token: identity.token } : {}) });
    if (playing) {
      identity.id = result.id;
      editing = false;
      if (action === 'submit') {
        identity.number = number;
        identity.value = Array.isArray(extra.value) ? extra.value.join(' · ') : extra.value;
      }
      localStorage.setItem(key, JSON.stringify(identity));
      render(true);
    }
  } catch (error) {
    showError(error.message);
  } finally {
    busy = false;
    main.inert = false;
  }
}

main.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.target);
  if (event.target.id === 'join') {
    if (!data.has('team')) return showError('請選擇可加入的聖誕襪');
    return command('join', { name: data.get('name'), team: +data.get('team') });
  }
  const q = state.question;
  const value = q.type === 'order' ? order : q.fields ? data.getAll('answer') : data.get('answer');
  command('submit', { value });
});

main.addEventListener('change', event => {
  const el = event.target;
  if (el.dataset.team != null) {
    draft[+el.dataset.team] = +el.value;
    render(true);
    document.querySelector(`[data-team="${el.dataset.team}"]`)?.focus({ preventScroll: true });
  }
  if (el.id === 'review') command('review', { number: +el.value });
});

document.addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action || busy) return;
  const [kind, index] = action.split('-');
  switch (kind) {
    case 'login': return loginAction().catch(() => showError('登入未完成，請再試一次。'));
    case 'invite':
      dialog.querySelector('div').innerHTML = invite();
      return dialog.showModal();
    case 'edit': editing = true; return render(true);
    case 'buzz': return command('submit');
    case 'order': {
      const v = state.question.options[index];
      order = order.includes(v) ? order.filter(item => item !== v) : [...order, v];
      return drawOrder();
    }
    case 'award':
      draft[index] = draft[index] ? 0 : state.question.points;
      return render(true);
    case 'suggest':
      draft = state.suggestedScores.slice();
      return render(true);
    case 'score': return command('score', { scores: draft });
    case 'reset':
      if (!confirm('另開新場會清除全部作答與分數，所有人需重新掃碼。確定繼續？')) return;
      break;
    case 'next':
      if (state.phase === 'board' && draft.some((v, i) => v !== state.scores[i])) {
        return showError('有尚未確認的分數，請先確認給分。');
      }
  }
  command(action);
});

function login(callback, denied) {
  loginAction = callback;
  main.innerHTML = `<section class="paper enter">${title('主持台')}<p>${denied ? '請切換到網站管理員帳號。' : '請使用網站管理員帳號登入。'}</p>
    ${button('login', '使用 Google 登入', 'primary wide')}</section>`;
}

if (!host && !/^[a-f0-9]{24}$/.test(room)) {
  main.innerHTML = `<section class="paper enter">${title('分組問答賽')}<p>請掃描主持人畫面上的 QR Code 加入本場。</p>
    <a href="?host">主持台 ↗</a></section>`;
} else {
  try { post = await connect({ host, room, receive, error: showError, login }); }
  catch (error) { main.textContent = ''; showError(error.message); }
}
