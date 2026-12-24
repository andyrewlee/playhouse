import { describe, expect, test } from "bun:test"
import { isObj, list, obj, objs } from "../src/lib/read"

describe("shared source readers", () => {
	test("isObj and obj accept plain objects only", () => {
		expect([{}, { a: 1 }].every(isObj)).toBe(true)
		expect([null, undefined, [], "x", 3].some(isObj)).toBe(false)
		expect(obj({ a: 1 })).toEqual({ a: 1 })
		expect(obj([1])).toEqual({})
		expect(obj(null)).toEqual({})
	})

	test("list and objs never throw on bad input", () => {
		expect(list([1, "a"])).toEqual([1, "a"])
		expect(list("a")).toEqual([])
		expect(objs([{ a: 1 }, null, [2], "x", { b: 2 }])).toEqual([{ a: 1 }, { b: 2 }])
		expect(objs(undefined)).toEqual([])
	})
})
