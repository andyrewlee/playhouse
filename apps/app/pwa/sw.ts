/**
 * The service worker, written by hand and generated at build time with the list of files to keep
 * (the app shell: index.html, the hashed scripts and styles with the course's outline, the manifest
 * and the icons). It keeps the app working offline. It sends nothing anywhere and only ever talks to
 * the app's own origin.
 *
 * Each level's part of the course (`assets/level-<id>-<hash>.js`, course/parts.ts) is not
 * precached: the app loads the levels a family uses, and the worker keeps each one it has served
 * (cache first, like any hashed file). When a new version installs, it fetches the new files of
 * the levels the old version had kept, so those levels stay ready offline after an update.
 *
 * - Hashed files under assets/: cache first (their names change when their content does).
 * - The page itself (navigations, ./ and index.html): network first, so an update shows up as
 *   soon as there is a connection, and the saved copy when there is none.
 * - Other files of the app (manifest, icons): network first, saved copy offline.
 * - Anything else (other origins, non-GET requests, /healthz): left alone.
 *
 * A new version installs in the background and takes over once every tab of the old one is
 * closed, so a lesson in progress never switches files under the child.
 */

export type Strategy = "page" | "asset" | "network" | "none"

/**
 * The level whose part a built file holds (`assets/level-k1-AbC123.js` is k1's), or undefined.
 * Pure and self-contained, like strategyFor: its source is copied into the worker.
 */
export function levelOfFile(path: string): string | undefined {
	const m = /(?:^|\/)assets\/level-([a-z0-9]+)-[^/]+\.js$/.exec(path)
	return m ? m[1] : undefined
}

export interface RouteRequest {
	url: string
	method: string
	/** Request.mode: "navigate" for page loads. */
	mode?: string | undefined
}

/**
 * How the worker answers a request, given the worker's scope URL. Pure and self-contained: its
 * source text is copied into the generated worker, so it must not use anything from outside.
 */
export function strategyFor(req: RouteRequest, scope: string): Strategy {
	if (req.method !== "GET") return "none"
	const url = new URL(req.url)
	const base = new URL(scope)
	if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return "none"
	const rest = url.pathname.slice(base.pathname.length)
	if (rest === "" || rest === "index.html") return "page"
	// The account, sign-in, agents and anything else the worker answers itself: never from a cache.
	if (
		/^(?:healthz|sw\.js|api|mcp|sign-in|connect|authorize|oauth|register|\.well-known)(?:\/|$)/.test(
			rest,
		)
	)
		return "none"
	if (req.mode === "navigate") return rest.startsWith("printables/") ? "network" : "page"
	if (rest.startsWith("assets/")) return "asset"
	return "network"
}

/** Prefix of every cache this app makes; older versions are removed on activate. */
export const CACHE_PREFIX = "playhouse-"

/** The worker's script, with the version and the files to precache (relative to the scope). */
export function serviceWorkerSource(opts: {
	version: string
	precache: string[]
	levels?: Record<string, string>
}): string {
	return `/* Playhouse service worker, generated at build time. Keeps the app working offline; sends nothing anywhere. */
"use strict";
const VERSION = ${JSON.stringify(opts.version)};
const CACHE = ${JSON.stringify(CACHE_PREFIX)} + VERSION;
const PRECACHE = ${JSON.stringify(opts.precache)};
const LEVELS = ${JSON.stringify(opts.levels ?? {})};
const strategyFor = ${strategyFor.toString()};
const levelOfFile = ${levelOfFile.toString()};

const scopeUrl = (path) => new URL(path, self.registration.scope).href;

/** The levels whose parts an older version of this app kept. */
async function keptLevels() {
  const out = new Set();
  for (const key of await caches.keys()) {
    if (!key.startsWith(${JSON.stringify(CACHE_PREFIX)}) || key === CACHE) continue;
    const cache = await caches.open(key);
    for (const request of await cache.keys()) {
      const level = levelOfFile(new URL(request.url).pathname);
      if (level) out.add(level);
    }
  }
  return [...out];
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const kept = (await keptLevels()).flatMap((level) => (LEVELS[level] ? [LEVELS[level]] : []));
      await cache.addAll([...PRECACHE, ...kept].map((path) => new Request(scopeUrl(path), { cache: "reload" })));
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(${JSON.stringify(CACHE_PREFIX)}) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request, key) {
  try {
    const response = await fetch(request);
    if (response.ok && response.type === "basic" && !response.redirected) {
      const cache = await caches.open(CACHE);
      await cache.put(key, response.clone());
    }
    return response;
  } catch (error) {
    const hit = await caches.match(key);
    if (hit) return hit;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const how = strategyFor({ url: request.url, method: request.method, mode: request.mode }, self.registration.scope);
  if (how === "none") return;
  if (how === "asset") event.respondWith(cacheFirst(request));
  else if (how === "page") event.respondWith(networkFirst(request, scopeUrl("./")));
  else event.respondWith(networkFirst(request, request.url));
});
`
}
