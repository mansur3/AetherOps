import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptPayload,
  encryptPayload,
  isEncryptedEnvelope,
  maskEnvelope,
} from './cryptoVault.ts';

test('encrypts and decrypts payload with AES-256-GCM round-trip', async () => {
  const secret = 'Sensitive employee compensation adjustment note #42';
  const pass = 'AetherVault!2026';
  const envelope = await encryptPayload(secret, pass);

  assert.equal(isEncryptedEnvelope(envelope), true);
  assert.equal(envelope.includes(secret), false);
  assert.ok(maskEnvelope(envelope).startsWith('AES-256-GCM encrypted'));

  const recovered = await decryptPayload(envelope, pass);
  assert.equal(recovered, secret);
});

test('produces unique ciphertexts for identical plaintexts', async () => {
  const env1 = await encryptPayload('same-note', 'StrongPassphrase1');
  const env2 = await encryptPayload('same-note', 'StrongPassphrase1');
  assert.notEqual(env1, env2);
});

test('rejects wrong passphrase and short passphrases', async () => {
  const env = await encryptPayload('confidential', 'CorrectHorse99');
  await assert.rejects(() => decryptPayload(env, 'WrongPass99'));
  await assert.rejects(() => encryptPayload('abc', 'short'));
});

test('rejects malformed envelopes', async () => {
  assert.equal(isEncryptedEnvelope('plaintext'), false);
  assert.equal(isEncryptedEnvelope('enc:v1:onlytwo:parts'), false);
  await assert.rejects(() => decryptPayload('not-an-envelope', 'StrongPassphrase1'));
});
