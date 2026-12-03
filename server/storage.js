/**
 * server/storage.js — Atomic JSON Storage with Write Queue, Rolling Backups & Pruning
 */
import fs from 'node:fs';
import path from 'node:path';

const writeQueues = new Map();

export function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function atomicWriteSync(filePath, data, { backupDir = null, maxBackups = 5 } = {}) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  if (backupDir && fs.existsSync(filePath)) {
    try {
      if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
      const base = path.basename(filePath, '.json');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(filePath, path.join(backupDir, `${base}.${stamp}.json`));
      const backups = fs
        .readdirSync(backupDir)
        .filter((f) => f.startsWith(`${base}.`) && f.endsWith('.json'))
        .sort();
      while (backups.length > maxBackups) {
        const oldest = backups.shift();
        fs.unlinkSync(path.join(backupDir, oldest));
      }
    } catch {
      // Non-fatal backup error
    }
  }

  const tmp = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

export function enqueueWrite(filePath, data, opts = {}) {
  const prev = writeQueues.get(filePath) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(() => atomicWriteSync(filePath, data, opts));
  writeQueues.set(filePath, next);
  return next;
}

export async function flushAllWrites() {
  await Promise.allSettled(Array.from(writeQueues.values()));
}

export function mergeDefaultSources(existingSources, defaultSources) {
  const byId = new Map();
  for (const s of existingSources || []) {
    if (s?.id) byId.set(s.id, s);
  }
  let changed = false;
  for (const def of defaultSources) {
    if (!byId.has(def.id)) {
      byId.set(def.id, {
        priority: def.region === 'DZ' ? 2 : 1,
        tags: [],
        enabled: true,
        failStreak: 0,
        etag: null,
        lastModified: null,
        ...def,
      });
      changed = true;
    }
  }
  return { sources: Array.from(byId.values()), changed };
}

export function pruneOldArticles(articles, maxDays = 14, bookmarkedIds = new Set()) {
  const cutoff = Date.now() - Math.max(1, maxDays) * 86400_000;
  return articles.filter((a) => bookmarkedIds.has(a.id) || (a.publishedAt || 0) >= cutoff);
}
