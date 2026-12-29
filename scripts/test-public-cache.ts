import assert from "node:assert";
import { AsyncLocalStorage } from "node:async_hooks";
import { afterEach, before, describe, it } from "node:test";

type Global = typeof globalThis & {
  __incrementalCache?: unknown;
  AsyncLocalStorage?: unknown;
};
type PublicCache = typeof import("../src/server/services/public-cache");

// Next's server runtime provides this global; plain Node does not.
(globalThis as Global).AsyncLocalStorage = AsyncLocalStorage;

let decodeFromCache: PublicCache["decodeFromCache"];
let encodeForCache: PublicCache["encodeForCache"];
let publicRead: PublicCache["publicRead"];

before(async () => {
  ({ decodeFromCache, encodeForCache, publicRead } =
    await import("../src/server/services/public-cache"));
});

/** A minimal stand-in for Next's data cache, keyed like the real one. */
function installFakeCache() {
  const store = new Map<string, unknown>();
  (globalThis as Global).__incrementalCache = {
    isOnDemandRevalidate: false,
    generateSimpleCacheKey: async (key: string) => key,
    get: async (key: string) =>
      store.has(key) ? { value: store.get(key), isStale: false } : null,
    set: async (key: string, value: unknown) => {
      store.set(key, value);
    },
  };
  return store;
}

afterEach(() => {
  delete (globalThis as Global).__incrementalCache;
});

describe("public read cache", () => {
  it("keeps dates, nesting and nulls through the JSON round trip", () => {
    const value = {
      article: { slug: "a", createdAt: new Date("2026-12-01T10:00:00.000Z") },
      published: { publishedAt: null, tags: [{ at: new Date(0) }] },
      count: 3,
    };
    const back = decodeFromCache(JSON.parse(JSON.stringify(encodeForCache(value))));
    assert.deepStrictEqual(back, value);
    assert.ok((back as typeof value).article.createdAt instanceof Date);
  });

  it("reads straight from the database outside a Next request", async () => {
    let calls = 0;
    const read = publicRead("test-direct", async (slug: string) => {
      calls++;
      return { slug };
    });
    assert.deepStrictEqual(await read("x"), { slug: "x" });
    assert.deepStrictEqual(await read("x"), { slug: "x" });
    assert.strictEqual(calls, 2);
  });

  it("serves later reads from the cache, per argument", async () => {
    installFakeCache();
    let calls = 0;
    const read = publicRead("test-cached", async (slug: string) => {
      calls++;
      return { slug, at: new Date("2026-12-24T12:00:00.000Z") };
    });
    const first = await read("a");
    const second = await read("a");
    await read("b");
    assert.strictEqual(calls, 2);
    assert.deepStrictEqual(second, first);
    assert.ok(second.at instanceof Date);
  });

  it("passes the database error through and caches nothing", async () => {
    const store = installFakeCache();
    const quota = new Error("Your account or project has exceeded the quota.");
    const read = publicRead("test-failing", async () => {
      throw quota;
    });
    await assert.rejects(read(), (err) => err === quota);
    assert.strictEqual(store.size, 0);
  });
});
