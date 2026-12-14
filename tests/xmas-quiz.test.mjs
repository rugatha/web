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
    room, action, token: String(i).repeat(32), number: game.number, ...data
  }, false, time);
  const { id } = player(1, 'join', { name: 'A', team: 0 });
  player(2, 'join', { name: 'B', team: 0 });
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
  assert.equal(view(game, true).solution, questions[0].solution);
  host('close');
  assert.throws(() => player(2, 'submit', { value: questions[0].options[1] }), QuizError);
  host('responses');
  assert.equal(view(game).answers.length, 1);
  assert.equal(view(game).solution, undefined);
  host('solution');
  assert.equal(view(game).solution, questions[0].solution);
  assert.equal(view(game).answers, undefined);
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

test('20 questions and server-ranked buzzes, even when commits arrive out of order', () => {
  assert.equal(questions.length, 20);
  const { game, host, player, id, advance, room } = session();
  advance(17);
  player(2, 'submit', { ms: 1 }, 1600);
  player(1, 'submit', { ms: 0 }, 1350);
  assert.deepEqual(view(game, true).answers[0], { id, ms: 350, value: '' });
  assert.throws(() => player(1, 'submit'), QuizError);
  host('reset');
  assert.notEqual(game.room, room);
  assert.deepEqual(game.players, []);
  assert.throws(() => player(1, 'join', { team: 1, name: 'A' }), QuizError);
});
