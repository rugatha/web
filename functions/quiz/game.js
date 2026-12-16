import { createHash, randomBytes } from 'node:crypto';
import { questions } from './questions.js';

export class QuizError extends Error {}
function check(condition, message) {
  if (!condition) throw new QuizError(message);
}

export function newGame() {
  return {
    room: randomBytes(12).toString('hex'), players: [], rounds: {},
    number: 0, phase: 'lobby', revision: 0
  };
}

function readAnswer(q, value) {
  if (q.type === 'buzz') return '';
  if (q.type === 'choice') {
    check(q.options.includes(value), '請選一個答案');
    return value;
  }
  if (q.type === 'order') {
    check(Array.isArray(value) && value.length === q.options.length &&
      q.options.every(option => value.includes(option)), '請排完所有團務');
    return value.join(' → ');
  }
  if (q.fields) {
    check(Array.isArray(value) && value.length === q.fields.length &&
      value.every(v => typeof v === 'string' && v.length <= 40 && !/[\r\n]/.test(v)) && value.some(v => v.trim()), '請至少填一項');
    return q.fields.map((label, i) => label + ' · ' + (value[i].trim() || '—')).join('\n');
  }
  check(typeof value === 'string' && value.trim() && value.length <= (q.long ? 800 : 80), '請確認答案長度');
  return value.trim();
}

function normalize(value) {
  return value.normalize('NFKC').toLowerCase().replace(/[\s「」『』《》]/g, '').replace(/[。.!！]+$/, '');
}

// Count a correct item only once, even when submitted with multiple aliases.
// Use the stored answer format so the host can regrade earlier rounds, too.
function suggestScores(q, players, answers) {
  const hits = [new Set(), new Set(), new Set(), new Set()];
  const keys = q.answerKey.map(aliases => new Set(aliases.map(normalize)));
  // Keep multi-word names intact while also accepting space-separated lists.
  const split = value => value.split(/[、,，;；/／\r\n]+/).flatMap(entry =>
    [normalize(entry), ...entry.split(/\s+/).map(normalize)]);
  for (const { id, value } of answers) {
    const { team } = players.find(p => p.id === id);
    if (q.fields) {
      const lines = value.split('\n');
      q.fields.forEach((field, i) => {
        const entry = (lines[i] || '').slice((field + ' · ').length);
        if (keys[i].has(normalize(entry)) || split(entry).some(v => keys[i].has(v))) hits[team].add(i);
      });
    } else {
      const entries = q.units ? split(value) : [normalize(value)];
      keys.forEach((key, i) => {
        if (entries.some(v => key.has(v))) hits[team].add(i);
      });
    }
  }
  return hits.map(items => items.size * q.points);
}

// Older rooms may have had multiple players on a team. Retain their history
// but only the first registered device for each glove can still participate.
function activePlayers(game) {
  return game.players.filter((p, i, all) => all.findIndex(other => other.team === p.team) === i);
}

function playerAction(game, data, now) {
  check(typeof data.token === 'string' && /^[a-f0-9]{32}$/.test(data.token), '請重新加入');
  const id = createHash('sha256').update(data.token).digest('hex').slice(0, 24);
  const player = activePlayers(game).find(p => p.id === id);
  if (data.action === 'join') {
    check(!player || game.phase === 'lobby', '開始後不能換隊');
    check(game.phase !== 'final', '本場已結束');
    check([0, 1, 2, 3].includes(data.team), '請選擇手套隊伍');
    check(!game.players.some(p => p.id !== id && p.team === data.team), '這隻手套已有人使用，請選其他顏色');
    const name = typeof data.name === 'string' && data.name.trim();
    check(name && name.length <= 16 && !/[\p{C}]/u.test(name), '請輸入 1 到 16 字的暱稱');
    check(!game.players.some(p => p.id !== id && p.name.toLowerCase() === name.toLowerCase()), '暱稱已有人使用');
    const registered = game.players.find(p => p.id === id);
    if (registered) Object.assign(registered, { name, team: data.team });
    else game.players.push({ id, name, team: data.team });
  } else {
    check(player, '請先加入隊伍');
    const round = game.rounds[game.number];
    check(game.phase === 'open' && data.number === game.number && now >= round.start &&
      (!round.end || now < round.end), '這題已截止');
    const q = questions[game.number - 1];
    if (q.type === 'buzz') {
      // A late tap from the previous race must never win the new one.
      check(data.revision === game.revision, '搶答已重新開放，請再按一次');
      check(!round.answers.length, '已有隊伍搶到，請等待主持人判定');
    } else {
      check(!round.answers.some(a => a.id === id), '你已經送出過了');
    }
    const value = readAnswer(q, data.value);
    round.answers.push({ id, value, ms: now - round.start });
    // Backend arrival time, with commit order as a stable tie breaker.
    round.answers.sort((a, b) => a.ms - b.ms);
  }
  return { id };
}

function validateScores(question, scores) {
  const { points, units = 1 } = question;
  check(Array.isArray(scores) && scores.length === 4 &&
    scores.every(v => Number.isInteger(v) && v >= 0 && v <= points * units && v % points === 0),
  '請確認各隊得分');
}

function recordScores(round, question, scores) {
  validateScores(question, scores);
  // Corrections replace this round rather than adding it again.
  round.scores = scores;
  round.scored = true;
}

export function applyAction(game, data, host, now = Date.now()) {
  check(data?.room === game.room, '場次已更換，請重新掃碼');
  if (data.action === 'join' || data.action === 'submit') return playerAction(game, data, now);
  check(host, '僅限主持人');
  check(data.revision === game.revision, '主持台已更新，請再試一次');
  const { phase, number } = game;
  const round = game.rounds[number];
  switch (data.action) {
    case 'reset':
      Object.assign(game, newGame());
      return {};
    case 'next': {
      check(phase === 'lobby' || phase === 'board', '請先結算本題');
      if (number === questions.length) {
        game.phase = 'final';
        break;
      }
      game.number++;
      const seconds = questions[number].seconds;
      if (game.rounds[game.number]) game.phase = 'board';
      else {
        game.rounds[game.number] = { start: now, end: seconds ? now + seconds * 1000 : 0,
          answers: [], scores: [0, 0, 0, 0] };
        game.phase = 'open';
      }
      break;
    }
    case 'review':
      check(['board', 'final'].includes(phase) && Number.isInteger(data.number) &&
        game.rounds[data.number], '只能回顧已結算的題目');
      game.number = data.number;
      game.phase = 'board';
      break;
    case 'reopen': {
      const q = questions[number - 1];
      check(phase === 'open' && q.type === 'buzz' && round.answers.length, '目前沒有可重新開放的搶答');
      // Multi-item oral questions may already have earned credit in earlier races.
      if (q.units && data.scores !== undefined) {
        validateScores(q, data.scores);
        if (data.scores.some(Boolean)) round.pendingScores = data.scores;
        else delete round.pendingScores;
      }
      round.buzzHistory ??= [];
      round.buzzHistory.push(round.answers[0]);
      round.answers = [];
      round.start = now;
      break;
    }
    case 'close': {
      check(phase === 'open', '本題已截止');
      const q = questions[number - 1];
      if (q.answerKey) {
        recordScores(round, q, suggestScores(q, game.players, round.answers));
      } else if (data.scores !== undefined || round.pendingScores || !round.answers.length) {
        recordScores(round, q, data.scores ?? round.pendingScores ?? round.scores);
      }
      delete round.pendingScores;
      game.phase = 'solution';
      break;
    }
    case 'responses':
    case 'solution':
      check(round && phase !== 'final' && phase !== 'open', '請先截止作答');
      game.phase = data.action;
      break;
    case 'score': {
      check(round && phase !== 'open' && phase !== 'final', '請先截止作答');
      recordScores(round, questions[number - 1], data.scores);
      game.phase = 'board';
      break;
    }
    default: throw new QuizError('無效操作');
  }
  game.revision++;
  return {};
}

export function view(game, host = false) {
  const { room, phase, number, rounds, revision } = game;
  const players = activePlayers(game);
  const current = rounds[number];
  const state = { room, players, phase, number, count: questions.length, revision,
    totals: [0, 1, 2, 3].map(i => Object.values(rounds).reduce((sum, r) => sum + r.scores[i], 0)) };
  if (!current) return state;
  const { solution, answerKey, ...question } = questions[number - 1];
  const { start, end, scores, answers, buzzHistory = [] } = current;
  const attempts = [...buzzHistory, ...answers];
  const submitted = [...new Set(attempts.map(a => a.id))].sort();
  Object.assign(state, { question, start, end, scores, submitted });
  if (question.type === 'buzz' && phase === 'open') {
    state.buzzRound = buzzHistory.length + 1;
    state.buzzer = answers[0]?.id ?? null;
    if (host && current.pendingScores) state.pendingScores = current.pendingScores;
  }
  if (phase === 'solution') state.solution = solution;
  if (phase === 'solution' || phase === 'responses' || (host && question.type === 'buzz' && phase === 'open')) {
    state.answers = attempts.filter(a => players.some(p => p.id === a.id));
  }
  state.scored = !!current.scored || phase === 'board' || phase === 'final' ||
    number < Object.keys(rounds).length || scores.some(score => score > 0);
  if (host) {
    state.played = Object.keys(rounds).length;
    state.manual = !answerKey;
    if (answerKey && phase !== 'open') {
      state.suggestedScores = suggestScores(questions[number - 1], game.players, answers);
    }
  }
  return state;
}
