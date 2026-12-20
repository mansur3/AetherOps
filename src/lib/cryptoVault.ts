/**
 * Client-side AES-256-GCM encryption vault using Web Crypto API (PBKDF2-SHA256).
 * Encrypts sensitive workspace notes, employee PII remarks, and connector metadata
 * before persistence or display. Server API keys (GEMINI_API_KEY, etc.) NEVER live here;
 * they stay strictly in server-side environment variables.
 */

const ENVELOPE_PREFIX = 'enc:v1:';
const PBKDF2_ITERATIONS = 100_000;

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function getSubtle(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle) {
    throw new Error('Web Crypto API (SubtleCrypto) is unavailable in this runtime.');
  }
  return c.subtle;
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const subtle = getSubtle();
  const encoder = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedEnvelope(value?: string | null): boolean {
  if (!value || !value.startsWith(ENVELOPE_PREFIX)) return false;
  const parts = value.slice(ENVELOPE_PREFIX.length).split(':');
  return parts.length === 3 && parts.every((p) => p.length > 0);
}

export async function encryptPayload(plaintext: string, passphrase: string): Promise<string> {
  if (!passphrase || passphrase.length < 8) {
    throw new Error('Encryption passphrase must be at least 8 characters.');
  }
  const subtle = getSubtle();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded
  );
  return `${ENVELOPE_PREFIX}${bytesToBase64(salt)}:${bytesToBase64(iv)}:${bytesToBase64(
    new Uint8Array(cipherBuffer)
  )}`;
}

export async function decryptPayload(envelope: string, passphrase: string): Promise<string> {
  if (!isEncryptedEnvelope(envelope)) {
    throw new Error('Invalid encrypted envelope format.');
  }
  if (!passphrase) {
    throw new Error('Passphrase is required to decrypt.');
  }
  const subtle = getSubtle();
  const [saltB64, ivB64, ctB64] = envelope.slice(ENVELOPE_PREFIX.length).split(':');
  const salt = base64ToBytes(saltB64);
  const iv = base64ToBytes(ivB64);
  const ciphertext = base64ToBytes(ctB64);
  const key = await deriveKey(passphrase, salt);
  const plainBuffer = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );
  return new TextDecoder().decode(plainBuffer);
}

export function maskEnvelope(envelope?: string | null): string {
  if (!envelope) return 'Not encrypted';
  if (!isEncryptedEnvelope(envelope)) return envelope;
  return `AES-256-GCM encrypted (${envelope.slice(0, 18)}…${envelope.slice(-8)})`;
}
