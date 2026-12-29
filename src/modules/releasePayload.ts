// Shared by the portal, registry and SDK. Keep copies in sync via docs/check-contracts.cjs.
// Sort keys recursively so MySQL JSON property ordering cannot change the signed bytes.
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    const fields = value as Record<string, unknown>;
    return '{' + Object.keys(fields).sort().map(key =>
      JSON.stringify(key) + ':' + canonicalJson(fields[key])
    ).join(',') + '}';
  }
  if (value === null || typeof value === 'boolean' || typeof value === 'string' ||
      (typeof value === 'number' && Number.isFinite(value))) {
    return JSON.stringify(value);
  }
  throw new Error('Expected a JSON value in the release');
}

export function releasePayload(manifest: object): string {
  const fields: Record<string, unknown> = { ...manifest };
  // Only registry transport metadata is outside the developer signature.
  for (const key of ['signature', 'signedAt', 'signingPublicKey', 'signingCertFingerprint', 'certStatus']) {
    delete fields[key];
  }
  const ids = fields.screens;
  const hashes = fields.screenHashes as Record<string, unknown>;
  if (fields.signatureVersion !== 2 || !Array.isArray(ids) || !ids.length ||
      !ids.includes(fields.entryScreen) || new Set(ids).size !== ids.length ||
      !hashes || typeof hashes !== 'object' || Array.isArray(hashes) ||
      Object.keys(hashes).length !== ids.length ||
      ids.some(id => typeof id !== 'string' || !id || !Object.prototype.hasOwnProperty.call(hashes, id) ||
        typeof hashes[id] !== 'string' || !/^[0-9a-f]{64}$/.test(hashes[id] as string))) {
    throw new Error('Invalid version 2 release or screen hashes');
  }
  return canonicalJson({ format: 'miniapps.release.v2', manifest: fields });
}
