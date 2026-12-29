import "server-only";

import { unstable_cache, updateTag } from "next/cache";

/**
 * Cache for the public site's database reads.
 *
 * Every public page is rendered per request, so without this each visit (and
 * each crawler fetch of a page or its preview image) reloaded every published
 * project, research piece and article, full text included, from Neon. That
 * used up the free plan's 5 GB monthly network transfer in December 2026 and
 * took the site down until the allowance reset.
 *
 * Reads wrapped here are kept in Next's data cache (shared across requests and
 * instances on Vercel). Publishing in the admin clears them at once (see
 * revalidatePublicContent); otherwise they refresh in the background at most
 * once an hour. If that refresh fails, for example during a database outage,
 * the last good copy keeps being served, so visitors and crawlers still see
 * real content instead of the fallback page.
 */

export const PUBLIC_CONTENT_TAG = "public-content";

/** Backstop for changes made outside the admin (scripts, the SQL console). */
export const PUBLIC_CONTENT_REVALIDATE_SECONDS = 60 * 60;

const DATE_KEY = "__publicReadDate";

/** The data cache stores JSON; keep Date values as Dates across the trip. */
export function encodeForCache(value: unknown): unknown {
  if (value instanceof Date) {
    return { [DATE_KEY]: isNaN(value.getTime()) ? null : value.toISOString() };
  }
  if (Array.isArray(value)) return value.map(encodeForCache);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value)) out[key] = encodeForCache(inner);
    return out;
  }
  return value;
}

export function decodeFromCache(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decodeFromCache);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 1 && keys[0] === DATE_KEY) {
      const iso = record[DATE_KEY];
      return new Date(typeof iso === "string" ? iso : NaN);
    }
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(record)) out[key] = decodeFromCache(inner);
    return out;
  }
  return value;
}

/** Marks an error thrown by the read itself, as opposed to by the cache. */
class PublicReadFailure extends Error {
  constructor(readonly original: unknown) {
    super("public read failed");
  }
}

/**
 * Wraps a public read in the shared data cache. `key` must be unique per
 * read; arguments become part of the cache key, so keep them small
 * (a slug, an id, a number).
 *
 * The read must throw when the database fails, never return a fallback,
 * or the fallback would be cached for an hour. Callers keep their own
 * try/catch around the wrapped read.
 *
 * Outside a Next request (tests, scripts) there is no data cache, and the
 * read runs directly.
 */
export function publicRead<Args extends unknown[], Result>(
  key: string,
  read: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  const cached = unstable_cache(
    async (...args: Args) => {
      try {
        return encodeForCache(await read(...args));
      } catch (err) {
        throw new PublicReadFailure(err);
      }
    },
    ["public-read", key],
    { tags: [PUBLIC_CONTENT_TAG], revalidate: PUBLIC_CONTENT_REVALIDATE_SECONDS },
  );

  return async (...args: Args) => {
    try {
      return decodeFromCache(await cached(...args)) as Result;
    } catch (err) {
      if (err instanceof PublicReadFailure) throw err.original;
      // The cache itself is unavailable: read straight from the database.
      if (!(err instanceof Error && err.message.includes("incrementalCache missing"))) {
        console.warn(`publicRead(${key}): cache unavailable, reading directly:`, err);
      }
      return read(...args);
    }
  };
}

/**
 * Clears every cached public read, so a change made in the admin shows on
 * the next visit. Server Actions only.
 */
export function revalidatePublicContent() {
  updateTag(PUBLIC_CONTENT_TAG);
}
