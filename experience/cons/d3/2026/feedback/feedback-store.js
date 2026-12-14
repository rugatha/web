const collectionName = 'd3StaffFeedback';

export async function submitFeedback(db, { category, rating, body }, { uid, email }, sdk) {
  const feedback = sdk.doc(sdk.collection(db, collectionName));
  const batch = sdk.writeBatch(db);
  batch.set(feedback, { category, rating, body, votes: 1, createdAt: sdk.serverTimestamp() });
  batch.set(sdk.doc(feedback, 'private', 'author'), { email, createdAt: sdk.serverTimestamp() });
  batch.set(sdk.doc(voteCollection(db, uid, sdk), feedback.id), { createdAt: sdk.serverTimestamp() });
  await batch.commit();
  return feedback.id;
}

function voteCollection(db, uid, sdk) {
  return sdk.collection(db, 'd3FeedbackVoters', uid, 'votes');
}

export async function addFeedbackVote(db, feedbackId, uid, sdk) {
  const feedback = sdk.doc(db, collectionName, feedbackId);
  const receipt = sdk.doc(voteCollection(db, uid, sdk), feedbackId);
  const batch = sdk.writeBatch(db);
  batch.set(receipt, { createdAt: sdk.serverTimestamp() });
  batch.update(feedback, { votes: sdk.increment(1) });
  try {
    await batch.commit();
    return true;
  } catch (error) {
    // Another tab or device may already have created the receipt.
    if (error.code !== 'permission-denied' || !(await sdk.getDocFromServer(receipt)).exists()) throw error;
    return false;
  }
}

export function watchFeedbackVotes(db, uid, sdk, onChange, onError) {
  return sdk.onSnapshot(voteCollection(db, uid, sdk), onChange, onError);
}

export function watchFeedback(db, sdk, onChange, onError) {
  const responses = sdk.query(sdk.collection(db, collectionName), sdk.orderBy('createdAt', 'desc'));
  return sdk.onSnapshot(responses, onChange, onError);
}
