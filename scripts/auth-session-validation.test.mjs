
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionValidator } from '../src/auth/sessionValidation.ts';

const session = { access_token: 'test-token', user: { id: 'user-a' } };
const identity = { id: 'user-a' };
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

test('initial validation runs identity and profile in parallel and coalesces duplicates', async () => {
  const user = deferred(), profile = deferred();
  let userCalls = 0, profileCalls = 0;
  const validate = createSessionValidator(
    token => { assert.equal(token, session.access_token); userCalls++; return user.promise; },
    id => { assert.equal(id, session.user.id); profileCalls++; return profile.promise; },
  );
  const first = validate(session);
  const duplicate = validate(session);
  assert.equal(userCalls, 1);
  assert.equal(profileCalls, 1);
  let finished = false;
  void first.then(() => { finished = true; });
  profile.resolve(identity);
  await Promise.resolve();
  assert.equal(finished, false);
  user.resolve(identity);
  assert.deepEqual(await first, {authUser: identity, currentUser: identity});
  assert.deepEqual(await duplicate, {authUser: identity, currentUser: identity});
  await validate(session);
  assert.equal(userCalls, 2); // no persistent authorization cache
  assert.equal(profileCalls, 2);
});

test('invalid server identity and invalid profile identity are rejected', async () => {
  const wrongUser = createSessionValidator(async () => ({id:'user-b'}), async () => identity);
  const wrongProfile = createSessionValidator(async () => identity, async () => ({id:'user-b'}));
  await assert.rejects(wrongUser(session), /identity mismatch/);
  await assert.rejects(wrongProfile(session), /identity mismatch/);
});

test('profile/permission failure fails closed and retry makes fresh requests', async () => {
  let calls = 0;
  const validate = createSessionValidator(async () => identity, async () => {
    if(++calls === 1) throw new Error('permission failure');
    return identity;
  });
  await assert.rejects(validate(session), /permission failure/);
  assert.deepEqual(await validate(session), {authUser:identity,currentUser:identity});
  assert.equal(calls,2);
});

test('different tokens are not coalesced and a mismatched duplicate is rejected', async () => {
  const user = deferred();
  const tokens = [];
  const validate = createSessionValidator(token => { tokens.push(token); return user.promise; }, async () => identity);
  const first = validate(session);
  const duplicate = validate({...session, user:{id:'user-b'}});
  const next = validate({...session, access_token:'another-token'});
  assert.deepEqual(tokens,['test-token','another-token']);
  user.resolve(identity);
  await first;
  await next;
  await assert.rejects(duplicate,/identity mismatch/);
});
