import { questions } from '../functions/quiz/questions.js';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, collection, getDocs, setDoc } from 'firebase/firestore';
import { quizCommand } from '../functions/quiz/store.js';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const projectId = 'demo-rugatha-quiz';

test('only admins read control, players get a limited room view and cannot change scores', async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST?.startsWith('127.0.0.1:'));
  const env = await initializeTestEnvironment({ projectId });
  const app = initializeApp({ projectId }, 'quiz-tests');
  try {
    await env.clearFirestore();
    const db = getFirestore(app);
    const guest = env.unauthenticatedContext().firestore();
    const host = env.authenticatedContext('host', { admin: true }).firestore();
    const control = doc(host, 'xmasQuiz/control');
    await quizCommand(db, { action: 'start' }, true);
    const { room } = (await getDoc(control)).data();
    const screen = doc(guest, 'xmasScreens', room);
    await assertFails(getDoc(doc(guest, 'xmasQuiz/control')));
    await assertFails(getDoc(doc(guest, 'xmasQuiz/private')));
    await assertFails(getDocs(collection(guest, 'xmasScreens')));
    await assertFails(setDoc(screen, { phase: 'final' }));
    const candidates = Array.from({ length: 12 }, (_, i) => ({
      room, team: i % 4, name: 'player' + i, token: i.toString(16).repeat(32)
    }));
    const attempts = await Promise.allSettled(candidates.map(p => quizCommand(db, { ...p, action: 'join' }, false)));
    const players = candidates.filter((_, i) => attempts[i].status === 'fulfilled');
    assert.equal(players.length, 4);
    assert.equal(new Set(players.map(p => p.team)).size, 4);
    for (const failure of attempts.filter(r => r.status === 'rejected')) {
      assert.match(failure.reason.message, /手套已有人/);
    }
    await quizCommand(db, { room, action: 'next', revision: 0 }, true);
    const correct = questions[0].answerKey[0][0];
    const wrong = questions[0].options.find(v => v !== correct);
    await Promise.all(players.map(p => quizCommand(db, { ...p, action: 'submit', number: 1,
      value: p.team % 2 === 0 ? correct : wrong }, false)));
    const audience = (await getDoc(screen)).data();
    assert.equal(audience.submitted.length, 4);
    assert.equal(audience.answers, undefined);
    assert.equal(audience.solution, undefined);
    assert.equal(audience.question.answerKey, undefined);
    const live = (await getDoc(control)).data();
    assert.equal(live.answers, undefined);
    assert.equal(live.solution, undefined);
    await quizCommand(db, { room, action: 'close', revision: 1 }, true);
    const { suggestedScores } = (await getDoc(control)).data();
    assert.deepEqual(suggestedScores, [1, 0, 1, 0]);
    assert.equal((await getDoc(screen)).data().suggestedScores, undefined);
    assert.deepEqual((await getDoc(screen)).data().totals, [1, 0, 1, 0]);
    for (const ref of [control, screen]) {
      const revealed = (await getDoc(ref)).data();
      assert.equal(revealed.solution, questions[0].solution);
      assert.equal(revealed.answers.length, 4);
      for (const { id, team } of revealed.players) {
        assert.equal(revealed.answers.find(a => a.id === id).value, team % 2 === 0 ? correct : wrong);
      }
    }
    await quizCommand(db, { room, action: 'score', revision: 2, scores: suggestedScores }, true);
    assert.equal((await getDoc(screen)).data().answers, undefined);
    assert.deepEqual((await getDoc(screen)).data().totals, [1, 0, 1, 0]);
    let revision = 3;
    const command = action => quizCommand(db, { room, action, revision: revision++ }, true);
    for (let n = 2; n <= 16; n++) {
      await command('next');
      await command('close');
      if (n === 16) assert.equal((await getDoc(screen)).data().solution.split('\n').length, 28);
      await quizCommand(db, { room, action: 'score', revision: revision++, scores: [0, 0, 0, 0] }, true);
    }
    await command('next');
    const race = async () => {
      const taps = await Promise.allSettled(players.map(p =>
        quizCommand(db, { ...p, action: 'submit', revision, number: 17 }, false)));
      assert.equal(taps.filter(t => t.status === 'fulfilled').length, 1);
      const state = (await getDoc(screen)).data();
      assert.equal(state.buzzer, taps.find(t => t.status === 'fulfilled').value.id);
      assert.equal(state.solution, undefined);
    };
    await race();
    await command('reopen');
    assert.equal((await getDoc(screen)).data().buzzer, null);
    await race();
    assert.equal((await getDoc(control)).data().answers.length, 2);
    await command('reset');
    assert.equal((await db.doc('xmasScreens/' + room).get()).exists, false);
  } finally {
    await env.cleanup();
    await deleteApp(app);
  }
});
