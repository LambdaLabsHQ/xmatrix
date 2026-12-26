// Serializes CREATE DATABASE ... TEMPLATE per template name across concurrent
// callers so PostgreSQL never rejects overlapping clones with SQLSTATE 55006
// while distinct per-lane templates clone in parallel.
export function templateCloneLockKey(templateName) {
  let hash = 0x786d6174;
  for (let index = 0; index < templateName.length; index += 1) {
    hash = ((hash * 31) ^ templateName.charCodeAt(index)) | 0;
  }
  return hash;
}
