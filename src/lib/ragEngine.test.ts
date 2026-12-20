import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkDocument, computeContentHash, hybridRetrieve } from './ragEngine';

test('produces deterministic content hashes independent of casing/whitespace', () => {
  const h1 = computeContentHash('AetherOps   Security Policy');
  const h2 = computeContentHash('aetherops security policy');
  assert.equal(h1, h2);
});

test('chunks documents with section metadata and overlap', () => {
  const text = '# Execution Gateway\n' + 'Sandboxed execution enforces CPU and memory limits. '.repeat(25);
  const chunks = chunkDocument(text, {
    documentId: 'doc-1',
    knowledgeBaseId: 'kb-1',
    documentTitle: 'Security Architecture',
    chunkSize: 300,
    chunkOverlap: 60,
    classification: 'internal',
    allowedRoles: ['Developer', 'Super Administrator'],
  });
  assert.ok(chunks.length >= 2);
  assert.equal(chunks[0].sectionTitle, 'Execution Gateway');
});

test('enforces document-level RBAC filtering during retrieval', () => {
  const chunks = chunkDocument(
    '# Payroll Controls\nConfidential salary band tables and executive bonus formulas.',
    {
      documentId: 'doc-secret',
      knowledgeBaseId: 'kb-sec',
      documentTitle: 'Executive Compensation',
      chunkSize: 400,
      chunkOverlap: 40,
      classification: 'restricted',
      allowedRoles: ['Super Administrator'],
    }
  );

  const denied = hybridRetrieve('salary bonus formulas', chunks, { userRole: 'Read-only User' });
  assert.equal(denied.results.length, 0);
  assert.equal(denied.filteredByRoleCount, 1);

  const allowed = hybridRetrieve('salary bonus formulas', chunks, { userRole: 'Super Administrator' });
  assert.equal(allowed.results.length, 1);
  assert.equal(allowed.results[0].documentTitle, 'Executive Compensation');
});
