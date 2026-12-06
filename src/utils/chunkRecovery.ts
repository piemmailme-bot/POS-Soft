import React, { ComponentType, LazyExoticComponent } from 'react';

const CHUNK_RELOAD_STORAGE_KEY = 'deganga_pos_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(err: unknown): boolean {
  const msg = String(
    (err as { message?: string } | null)?.message ||
      (typeof err === 'string' ? err : '')
  ).toLowerCase();
  const name = String((err as { name?: string } | null)?.name || '').toLowerCase();
  return (
    name.includes('chunkloaderror') ||
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('loading chunk') ||
    msg.includes('loading css chunk') ||
    msg.includes('unable to preload css')
  );
}

/**
 * Triggers a single safe page reload when stale JS chunks are requested after a new deployment.
 * Uses a 15-second sessionStorage cooldown so it can never cause an infinite reload loop.
 */
export function reloadOnceForChunkError(): boolean {
  try {
    const now = Date.now();
    const lastStr = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastTs = lastStr ? Number(lastStr) : 0;
    if (lastTs && Number.isFinite(lastTs) && now - lastTs < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

/**
 * Drop-in replacement for React.lazy that retries once on transient network hiccups
 * and cleanly reloads the page once if a new deployment invalidated old chunk hashes.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      return await importer();
    } catch (firstErr) {
      if (!isChunkLoadError(firstErr)) {
        throw firstErr;
      }
      // Retry once after a short delay for brief network hiccups
      await new Promise((resolve) => setTimeout(resolve, 300));
      try {
        return await importer();
      } catch (secondErr) {
        if (isChunkLoadError(secondErr) && reloadOnceForChunkError()) {
          // Keep Suspense fallback visible while browser reloads to fresh build
          return new Promise<{ default: T }>(() => {});
        }
        throw secondErr;
      }
    }
  });
}
