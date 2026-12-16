import { applyAction, newGame, view, QuizError } from './game.js';
export { QuizError };

// Keep simultaneous taps in arrival order within a warm instance. A transaction
// still protects the game across instances and during a rolling deployment.
let pending = Promise.resolve();
export function quizCommand(db, data, host, now = Date.now()) {
  const result = pending.then(() => commit(db, data, host, now));
  pending = result.catch(() => {});
  return result;
}

// Only the callable writes. Publish two projections atomically with the private record.
async function commit(db, data, host, now) {
  const gameRef = db.doc('xmasQuiz/private');
  const control = db.doc('xmasQuiz/control');
  return db.runTransaction(async tx => {
    let game = (await tx.get(gameRef)).data();
    const previous = game?.room;
    let result = {};
    if (data?.action === 'start' && host) game ??= newGame();
    else {
      if (!game) throw new QuizError('尚未開場');
      const starting = data?.action === 'next' || data?.action === 'reopen';
      result = applyAction(game, data, host, starting ? Date.now() : now);
    }
    if (previous && previous !== game.room) tx.delete(db.doc('xmasScreens/' + previous));
    tx.set(gameRef, game);
    tx.set(control, view(game, true));
    tx.set(db.doc('xmasScreens/' + game.room), {
      ...view(game), expires: new Date(Date.now() + 12 * 3600_000)
    });
    return { ...result, now: Date.now() };
  }, { maxAttempts: 10 });
}
