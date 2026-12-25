/**
 * The grown-up's own recordings of the letter sounds. Speech synthesis can't make pure sounds,
 * so a parent can record them once (the Sounds page, islands/sounds) and the lessons play those clips.
 *
 * Clips are kept only in this browser's IndexedDB: never uploaded, never sent anywhere. The store
 * is small (get, put, delete, list) with an in-memory version for tests. A copy of every clip is
 * held in memory once loaded, so a lesson knows straight away which sounds can play.
 */

export interface ClipStore {
	get(id: string): Promise<Blob | undefined>
	put(id: string, clip: Blob): Promise<void>
	delete(id: string): Promise<void>
	/** The ids that have a clip. */
	list(): Promise<string[]>
}

/** A store that lives only in memory: for tests, and for browsers that can't keep data. */
export function memoryClipStore(initial: Record<string, Blob> = {}): ClipStore {
	const clips = new Map(Object.entries(initial))
	return {
		get: async (id) => clips.get(id),
		put: async (id, clip) => void clips.set(id, clip),
		delete: async (id) => void clips.delete(id),
		list: async () => [...clips.keys()],
	}
}

const DB_NAME = "playhouse-sounds"
const DB_STORE = "clips"

function request<T>(r: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		r.onsuccess = () => resolve(r.result)
		r.onerror = () => reject(r.error)
	})
}

/** The store in this browser's IndexedDB, or null when the browser has none. */
export function indexedDbClipStore(
	idb: IDBFactory | undefined = globalThis.indexedDB,
): ClipStore | null {
	if (!idb) return null
	let db: Promise<IDBDatabase> | null = null
	const open = () => {
		db ??= new Promise<IDBDatabase>((resolve, reject) => {
			const r = idb.open(DB_NAME, 1)
			r.onupgradeneeded = () => r.result.createObjectStore(DB_STORE)
			r.onsuccess = () => resolve(r.result)
			r.onerror = () => {
				db = null
				reject(r.error)
			}
		})
		return db
	}
	const tx = async <T>(
		mode: IDBTransactionMode,
		run: (s: IDBObjectStore) => IDBRequest<T>,
	): Promise<T> => {
		const d = await open()
		return request(run(d.transaction(DB_STORE, mode).objectStore(DB_STORE)))
	}
	return {
		get: async (id) => {
			const v = await tx("readonly", (s) => s.get(id))
			return v instanceof Blob ? v : undefined
		},
		put: async (id, clip) => {
			await tx("readwrite", (s) => s.put(clip, id))
		},
		delete: async (id) => {
			await tx("readwrite", (s) => s.delete(id))
		},
		list: async () => (await tx("readonly", (s) => s.getAllKeys())).map(String),
	}
}

// ---------------------------------------------------------------- the clips in memory

let store: ClipStore | null | undefined
let clips = new Map<string, Blob>()
let snapshot: ReadonlySet<string> = new Set()
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function changed() {
	snapshot = new Set(clips.keys())
	for (const l of listeners) l()
}

function currentStore(): ClipStore | null {
	if (store === undefined) store = indexedDbClipStore()
	return store
}

/** Use another store (tests use memoryClipStore). Forgets what was loaded. */
export function setClipStore(next: ClipStore | null): void {
	store = next
	clips = new Map()
	loading = null
	changed()
}

/** Whether this browser can keep recordings at all. */
export function canKeepClips(): boolean {
	return currentStore() !== null
}

/** Reads every saved clip into memory, once. Safe to call often. */
export function loadClips(): Promise<void> {
	loading ??= (async () => {
		const s = currentStore()
		if (!s) return
		try {
			const ids = await s.list()
			const found = await Promise.all(ids.map(async (id) => [id, await s.get(id)] as const))
			clips = new Map(found.filter((e): e is readonly [string, Blob] => e[1] !== undefined))
			changed()
		} catch {
			// A browser that blocks storage (some private windows) simply has no clips.
		}
	})()
	return loading
}

export function hasClip(id: string): boolean {
	return clips.has(id)
}

export function recordedIds(): ReadonlySet<string> {
	return snapshot
}

/** Saves a clip on this device. Throws if the browser won't keep it. */
export async function saveClip(id: string, clip: Blob): Promise<void> {
	const s = currentStore()
	if (!s) throw new Error("This browser can't keep recordings.")
	await s.put(id, clip)
	clips.set(id, clip)
	changed()
}

export async function deleteClip(id: string): Promise<void> {
	await currentStore()?.delete(id)
	clips.delete(id)
	changed()
}

/** Takes every recording off this device: the family's account was deleted. */
export async function clearClips(): Promise<void> {
	const s = currentStore()
	if (!s) return
	try {
		await Promise.all((await s.list()).map((id) => s.delete(id)))
	} catch {
		// A browser that blocks storage has none to take off.
	}
	clips = new Map()
	changed()
}

/** Calls `listener` after every clip saved or deleted (and once the saved ones are loaded). */
export function onClipsChanged(listener: () => void): () => void {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

// ---------------------------------------------------------------- playing a clip

/** Plays a clip and calls `onEnd` when it finishes; returns a function that stops it. */
export type ClipPlayer = (clip: Blob, onEnd: () => void) => () => void

const audioPlayer: ClipPlayer = (clip, onEnd) => {
	if (typeof Audio === "undefined" || typeof URL.createObjectURL !== "function") {
		onEnd()
		return () => {}
	}
	const url = URL.createObjectURL(clip)
	const el = new Audio(url)
	let done = false
	const end = () => {
		if (done) return
		done = true
		URL.revokeObjectURL(url)
		onEnd()
	}
	el.onended = end
	el.onerror = end
	el.play()?.catch(end)
	return () => {
		if (done) return
		done = true
		el.pause()
		URL.revokeObjectURL(url)
	}
}

let player: ClipPlayer = audioPlayer
let stopCurrent: (() => void) | null = null

/** Swap how clips play (tests record what played instead). */
export function setClipPlayer(next: ClipPlayer | null): void {
	player = next ?? audioPlayer
}

/** Plays the recording of a sound. Returns false, and plays nothing, when there is none. */
export function playClip(id: string, onEnd?: () => void): boolean {
	const clip = clips.get(id)
	if (!clip) return false
	stopClip()
	let ended = false
	let stop: (() => void) | null = null
	stop = player(clip, () => {
		ended = true
		if (stop && stopCurrent === stop) stopCurrent = null
		onEnd?.()
	})
	if (!ended) stopCurrent = stop
	return true
}

export function stopClip(): void {
	const stop = stopCurrent
	stopCurrent = null
	stop?.()
}
