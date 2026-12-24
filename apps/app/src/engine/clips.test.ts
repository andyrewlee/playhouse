import { describe, expect, test } from "bun:test"
import { indexedDbClipStore, memoryClipStore, type ClipStore } from "./clips"
import { encodeWav, problemOf, RecordError, trimBounds } from "./recorder"

/** Just enough of IndexedDB for the clip store: one database, one object store, async callbacks. */
function fakeIndexedDb(): IDBFactory {
	const data = new Map<string, unknown>()
	const req = <T>(run: () => T) => {
		const r = {
			result: undefined as T | undefined,
			error: null,
			onsuccess: null as null | (() => void),
			onerror: null,
		} as unknown as IDBRequest<T> & { result: T }
		setTimeout(() => {
			;(r as { result: T }).result = run()
			r.onsuccess?.(new Event("success"))
		}, 0)
		return r
	}
	const objectStore = {
		get: (k: string) => req(() => data.get(k)),
		put: (v: unknown, k: string) => req(() => void data.set(k, v)),
		delete: (k: string) => req(() => void data.delete(k)),
		getAllKeys: () => req(() => [...data.keys()]),
	}
	let created = false
	const db = {
		transaction: () => ({ objectStore: () => objectStore }),
		createObjectStore: () => {
			created = true
			return objectStore
		},
	}
	return {
		open: () => {
			const r = {
				result: db,
				onupgradeneeded: null as null | (() => void),
				onsuccess: null as null | (() => void),
				onerror: null,
			} as unknown as IDBOpenDBRequest
			setTimeout(() => {
				if (!created) r.onupgradeneeded?.(new Event("upgradeneeded") as IDBVersionChangeEvent)
				r.onsuccess?.(new Event("success"))
			}, 0)
			return r
		},
	} as unknown as IDBFactory
}

async function roundTrip(store: ClipStore) {
	expect(await store.list()).toEqual([])
	expect(await store.get("m")).toBeUndefined()
	await store.put("m", new Blob(["mmm"]))
	await store.put("s", new Blob(["sss"]))
	expect((await store.list()).sort()).toEqual(["m", "s"])
	expect(await (await store.get("m"))!.text()).toBe("mmm")
	await store.put("m", new Blob(["again"]))
	expect(await (await store.get("m"))!.text()).toBe("again")
	await store.delete("m")
	expect(await store.list()).toEqual(["s"])
}

describe("clip stores", () => {
	test("in memory", async () => {
		await roundTrip(memoryClipStore())
	})

	test("in IndexedDB", async () => {
		await roundTrip(indexedDbClipStore(fakeIndexedDb())!)
	})

	test("no IndexedDB, no store", () => {
		expect(indexedDbClipStore(undefined)).toBeNull()
	})
})

describe("recording helpers", () => {
	test("the browser's errors become calm, plain problems", () => {
		expect(problemOf({ name: "NotAllowedError" })).toBe("denied")
		expect(problemOf({ name: "SecurityError" })).toBe("denied")
		expect(problemOf({ name: "NotFoundError" })).toBe("no-mic")
		expect(problemOf({ name: "NotReadableError" })).toBe("no-mic")
		expect(problemOf(new RecordError("unsupported"))).toBe("unsupported")
		expect(problemOf(new Error("odd"))).toBe("failed")
	})

	test("the quiet at both ends is cut, with a little padding", () => {
		const rate = 1000
		const s = new Float32Array(1000)
		for (let i = 400; i < 600; i++) s[i] = 0.5
		s[10] = 0.005 // a tiny hiss stays below the threshold
		expect(trimBounds(s, rate)).toEqual({ start: 360, end: 640 })
		expect(trimBounds(new Float32Array(100), rate)).toBeNull()
	})

	test("a WAV clip has the right header and length", async () => {
		const wav = encodeWav(new Float32Array([0, 0.5, -0.5, 1]), 8000)
		expect(wav.type).toBe("audio/wav")
		const bytes = new DataView(await wav.arrayBuffer())
		expect(bytes.byteLength).toBe(44 + 8)
		expect(String.fromCharCode(...new Uint8Array(await wav.slice(0, 4).arrayBuffer()))).toBe("RIFF")
		expect(bytes.getUint32(24, true)).toBe(8000)
		expect(bytes.getInt16(44 + 6, true)).toBe(0x7fff)
	})
})
