/**
 * A minimal PNG encoder (8-bit RGBA, no filtering), so the app icons can be drawn at build time
 * from @playhouse/art without an image library. Build-time only: uses node:zlib.
 */
import { deflateSync } from "node:zlib"

const CRC_TABLE = (() => {
	const t = new Uint32Array(256)
	for (let n = 0; n < 256; n++) {
		let c = n
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
		t[n] = c >>> 0
	}
	return t
})()

export function crc32(bytes: Uint8Array): number {
	let c = 0xffffffff
	for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8)
	return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Uint8Array {
	const out = new Uint8Array(12 + data.length)
	const view = new DataView(out.buffer)
	view.setUint32(0, data.length)
	for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
	out.set(data, 8)
	view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
	return out
}

export const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

/** Encode `rgba` (width x height x 4 bytes, row by row) as a PNG file. */
export function encodePng(width: number, height: number, rgba: Uint8Array): Uint8Array {
	if (rgba.length !== width * height * 4)
		throw new Error(`expected ${width * height * 4} bytes, got ${rgba.length}`)
	const ihdr = new Uint8Array(13)
	const v = new DataView(ihdr.buffer)
	v.setUint32(0, width)
	v.setUint32(4, height)
	ihdr[8] = 8 // bit depth
	ihdr[9] = 6 // RGBA
	// compression, filter and interlace methods stay 0
	const raw = new Uint8Array((width * 4 + 1) * height)
	for (let y = 0; y < height; y++) {
		raw[y * (width * 4 + 1)] = 0 // filter: none
		raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1)
	}
	const parts = [
		PNG_SIGNATURE,
		chunk("IHDR", ihdr),
		chunk("IDAT", new Uint8Array(deflateSync(raw, { level: 9 }))),
		chunk("IEND", new Uint8Array()),
	]
	const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
	let at = 0
	for (const p of parts) {
		out.set(p, at)
		at += p.length
	}
	return out
}
