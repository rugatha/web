import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAction, newGame, view, QuizError } from '../functions/quiz/game.js';
import { questions } from '../functions/quiz/questions.js';

function session() {
  const game = newGame();
  const { room } = game;
  const host = (action, data = {}, time = 1000) =>
    applyAction(game, { room, action, revision: game.revision, ...data }, true, time);
  const player = (i, action, data = {}, time = 1100) => applyAction(game, {
    room, action, token: String(i).repeat(32), number: game.number, revision: game.revision, ...data
  }, false, time);
  const { id } = player(1, 'join', { name: 'A', team: 0 });
  player(2, 'join', { name: 'B', team: 1 });
  function advance(n) {
    while (game.number < n) {
      if (game.phase === 'open') {
        host('close');
        host('score', { scores: [0, 0, 0, 0] });
      }
      host('next');
    }
  }
  return { game, room, host, player, id, advance };
}

test('only the host can advance or publish, guests have no hidden answers or credentials', () => {
  const { game, host, player } = session();
  assert.throws(() => player(1, 'next'), QuizError);
  assert.throws(() => player(3, 'join', { team: 2, name: 'a' }), QuizError);
  host('next');
  assert.throws(() => player(1, 'join', { team: 2, name: 'B' }), QuizError);
  assert.throws(() => player(1, 'submit', { value: 'incorrect option' }), QuizError);
  player(1, 'submit', { value: questions[0].options[0] });
  assert.throws(() => player(1, 'submit', { value: questions[0].options[1] }), QuizError);
  assert.throws(() => player(2, 'submit', { value: questions[0].options[0], number: 2 }), QuizError);
  assert.throws(() => host('solution'), QuizError);
  assert.throws(() => host('close', { revision: 0 }), QuizError);
  assert.doesNotMatch(JSON.stringify(view(game)), /answers|token|solution/);
  assert.equal(view(game, true).solution, undefined);
  assert.equal(view(game, true).answers, undefined);
  host('close');
  for (const isHost of [false, true]) {
    const shown = view(game, isHost);
    assert.equal(shown.solution, questions[0].solution);
    assert.deepEqual(shown.answers.map(a => a.value), [questions[0].options[0]]);
    assert.equal(shown.question.answerKey, undefined);
  }
  assert.throws(() => player(2, 'submit', { value: questions[0].options[1] }), QuizError);
  host('responses');
  assert.equal(view(game).answers.length, 1);
  assert.equal(view(game).solution, undefined);
  host('solution');
  assert.equal(view(game).solution, questions[0].solution);
  assert.equal(view(game).answers.length, 1);
  host('score', { scores: view(game).scores });
  assert.equal(view(game).answers, undefined);
  assert.equal(view(game).solution, undefined);
});

test('server rejects late submissions, invalid bonus points and repeated scoring', () => {
  const { game, host, player, advance } = session();
  advance(12);
  player(1, 'submit', { value: 'NPC' }, 300999);
  assert.throws(() => player(2, 'submit', { value: 'NPC' }, 301000), QuizError);
  advance(14);
  assert.throws(() => player(1, 'submit', { value: ['假'] }), QuizError);
  player(1, 'submit', { value: ['範例', '', '', '', ''] });
  host('close');
  for (const score of [1, -2, 12, '2']) assert.throws(() => host('score', { scores: [score, 0, 0, 0] }), QuizError);
  for (const points of [6, 6, 8]) host('score', { scores: [points, 0, 2, 4] });
  assert.deepEqual(view(game).totals, [8, 0, 2, 4]);
  host('next');
  host('close');
  host('score', { scores: [0, 12, 0, 0] });
  host('review', { number: 14 });
  host('score', { scores: [0, 0, 0, 0] });
  assert.deepEqual(view(game).totals, [0, 12, 0, 0]);
});

test('only the first tap wins, and only the host can start another race on the same question', () => {
  assert.equal(questions.length, 20);
  const { game, host, player, id, advance, room } = session();
  advance(17);
  const revision = game.revision;
  assert.throws(() => host('reopen'), QuizError);
  player(2, 'submit', { ms: 1 }, 1300);
  assert.throws(() => player(1, 'submit', { ms: 0 }, 1350), /已有隊伍/);
  assert.throws(() => player(1, 'reopen'), /主持人/);
  host('reopen', {}, 1500);
  assert.equal(view(game).buzzer, null);
  assert.equal(view(game).buzzRound, 2);
  assert.equal(view(game).phase, 'open');
  assert.equal(view(game).number, 17);
  assert.equal(view(game, true).solution, undefined);
  assert.throws(() => player(1, 'submit', { revision }, 1600), /重新開放/);
  player(2, 'submit', {}, 1700);
  host('reopen', {}, 1900);
  player(1, 'submit', {}, 2150);
  assert.equal(view(game).buzzer, id);
  assert.deepEqual(view(game, true).answers.map(a => a.ms), [300, 200, 250]);
  assert.deepEqual(view(game).totals, [0, 0, 0, 0]);
  host('close', { scores: [3, 0, 0, 0] });
  assert.equal(view(game).solution, questions[16].solution);
  assert.equal(view(game).answers.length, 3);
  assert.deepEqual(view(game).totals, [3, 0, 0, 0]);
  assert.throws(() => host('reopen'), QuizError);
  host('reset');
  assert.notEqual(game.room, room);
  assert.deepEqual(game.players, []);
  assert.throws(() => player(1, 'join', { team: 1, name: 'A' }), QuizError);
});

test('closing a round reveals the solution and awards points in one step', () => {
  for (const [i, q] of questions.entries()) {
    const { game, host, player, advance } = session();
    advance(i + 1);
    assert.equal(view(game).question.answerKey, undefined);
    if (!q.answerKey) {
      host('close');
      assert.equal(view(game, true).suggestedScores, undefined);
      continue;
    }
    assert.equal(q.answerKey.length, q.units ?? 1);
    const answers = q.answerKey.map(row => row[0]);
    const value = q.type === 'order' ? answers[0].split(' → ') : q.fields ? answers : answers.join('、');
    for (const id of [1, 2]) player(id, 'submit', { value });
    host('close');
    const max = q.points * (q.units ?? 1);
    assert.deepEqual(view(game, true).suggestedScores, [max, max, 0, 0], 'Question ' + (i + 1));
    assert.equal(view(game).suggestedScores, undefined);
    assert.equal(view(game).phase, 'solution');
    assert.equal(view(game).solution, q.solution);
    assert.deepEqual(view(game).totals, [max, max, 0, 0]);
    assert.throws(() => host('close'), QuizError);
    host('responses');
    host('solution');
    assert.deepEqual(view(game).totals, [max, max, 0, 0]);
    host('score', { scores: [max, 0, 0, 0] });
    assert.deepEqual(view(game).totals, [max, 0, 0, 0]);
    assert.equal(view(game, true).scored, true);
  }
});

test('wrong choices earn no points and aliases never double-count', () => {
  const { game, host, player, advance } = session();
  const q = questions[0];
  advance(1);
  player(1, 'submit', { value: q.options.find(v => !q.answerKey[0].includes(v)) });
  host('close');
  assert.deepEqual(view(game, true).suggestedScores, [0, 0, 0, 0]);
  host('score', { scores: [0, 0, 0, 0] });
  advance(16);
  assert.throws(() => host('reopen'), QuizError);
  const [a, b, c] = questions[15].answerKey;
  player(1, 'submit', { value: [a[0], a[1].toUpperCase(), b[0]].join('，') });
  player(2, 'submit', { value: [a[1].toUpperCase(), c[0]].join('\n') });
  host('close');
  const lines = view(game).solution.split('\n');
  assert.equal(lines.length, 28);
  assert.deepEqual(lines.map(line => line.split('／')), questions[15].answerKey);
  assert.deepEqual(view(game, true).suggestedScores, [2, 2, 0, 0]);
});

test('question 19 retains buzz order and scores 0–10 locations at two points each', () => {
  const { game, host, player, advance } = session();
  advance(19);
  player(2, 'submit');
  host('reopen', { scores: [0, 6, 0, 0] }, 1200);
  assert.deepEqual(view(game, true).pendingScores, [0, 6, 0, 0]);
  assert.equal(view(game).pendingScores, undefined);
  assert.deepEqual(view(game).totals, [0, 0, 0, 0]);
  player(1, 'submit', {}, 1400);
  assert.throws(() => host('close', { scores: [0, 5, 0, 0] }), QuizError);
  assert.equal(view(game).phase, 'open');
  host('close');
  assert.deepEqual(view(game).totals, [0, 6, 0, 0]);
  assert.equal(view(game).phase, 'solution');
  host('responses');
  const { question, answers } = view(game, true);
  assert.equal(question.type, 'buzz');
  assert.equal(answers.length, 2);
  assert.deepEqual([question.points, question.units], [2, 10]);
  for (const value of [1, 5, 21, 22, -2]) {
    assert.throws(() => host('score', { scores: [0, value, 0, 0] }), QuizError);
  }
  host('score', { scores: [6, 20, 0, 2] });
  assert.deepEqual(view(game).totals, [6, 20, 0, 2]);
  host('score', { scores: [4, 20, 0, 2] });
  assert.deepEqual(view(game).totals, [4, 20, 0, 2]);
});

test('one device owns a glove until it switches in the lobby or the room resets', () => {
  const { game, player, host, id } = session();
  assert.throws(() => player(3, 'join', { name: 'C', team: 0 }), /手套已有人/);
  assert.throws(() => player(1, 'join', { name: 'A', team: 1 }), /手套已有人/);
  assert.equal(player(1, 'join', { name: 'A', team: 0 }).id, id);
  assert.equal(game.players.length, 2);
  player(1, 'join', { name: 'A', team: 2 });
  player(3, 'join', { name: 'C', team: 0 });
  host('next');
  assert.throws(() => player(4, 'join', { name: 'D', team: 0 }), /手套已有人/);
  assert.throws(() => player(4, 'submit', { value: questions[0].options[0] }), /請先加入/);
  player(4, 'join', { name: 'D', team: 3 });
  assert.equal(new Set(view(game).players.map(p => p.team)).size, 4);
});

test('manual rounds distinguish pending judgment from a confirmed zero', () => {
  const { game, player, host, advance } = session();
  advance(12);
  player(1, 'submit', { value: 'NPC' });
  assert.equal(view(game, true).answers, undefined);
  host('close');
  assert.equal(view(game).solution, questions[11].solution);
  assert.equal(view(game).answers[0].value, 'NPC');
  assert.equal(view(game).scored, false);
  host('score', { scores: [0, 0, 0, 0] });
  assert.equal(view(game).scored, true);
});
