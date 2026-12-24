/**
 * Seeing the players: the device's camera and a tracker that runs in this page. Loaded only when a
 * game is played with the camera, because it is big.
 *
 * Each picture is looked at once, in memory, for where people's joints are, and is gone. Nothing is
 * recorded or sent: the tracker's files come from this site (public/pose, MoveNet MultiPose) and the
 * page's policy lets it talk to nowhere else.
 */
import "@tensorflow/tfjs-backend-webgl"
import { loadGraphModel, type GraphModel } from "@tensorflow/tfjs-converter"
import * as tf from "@tensorflow/tfjs-core"
import type { Joint, Pose } from "./bodies"

/** The longest side of what the tracker looks at. Its sides must be multiples of 32. */
const LOOK = 256
const JOINTS = 17
const SURE_PERSON = 0.2

let loading: Promise<GraphModel> | undefined

function tracker(): Promise<GraphModel> {
	loading ??= (async () => {
		await tf.setBackend("webgl")
		await tf.ready()
		return loadGraphModel(new URL("pose/model.json", document.baseURI).href)
	})()
	loading.catch(() => {
		loading = undefined
	})
	return loading
}

const by32 = (v: number) => Math.max(32, Math.round(v / 32) * 32)

/** The people in one picture. */
export async function look(
	model: GraphModel,
	picture: HTMLVideoElement | HTMLCanvasElement | ImageData,
	width: number,
	height: number,
): Promise<Pose[]> {
	const scale = LOOK / Math.max(width, height)
	const size: [number, number] = [by32(height * scale), by32(width * scale)]
	const found = tf.tidy(() => {
		const pixels = tf.browser.fromPixels(picture)
		const small = tf.image.resizeBilinear(pixels, size)
		return model.execute(tf.cast(tf.expandDims(small), "int32")) as tf.Tensor
	})
	const numbers = await found.data()
	found.dispose()
	const people: Pose[] = []
	for (let at = 0; at + 56 <= numbers.length; at += 56) {
		if (numbers[at + 55]! < SURE_PERSON) continue
		people.push(
			Array.from({ length: JOINTS }, (_, i): Joint => ({
				y: numbers[at + i * 3]!,
				x: numbers[at + i * 3 + 1]!,
				score: numbers[at + i * 3 + 2]!,
			})),
		)
	}
	return people
}

export interface Seeing {
	/** The people in the newest picture, once there is a new one. */
	readonly next: () => Promise<Pose[]>
	readonly stop: () => void
}

export type CameraTrouble = "none" | "no" | "slow"

const PATIENCE_MS = 30_000
/** A device too slow to track people says so, rather than leaving everybody waiting. */
const soon = <A>(work: Promise<A>): Promise<A> =>
	Promise.race([
		work,
		new Promise<never>((_, reject) => setTimeout(() => reject(new Error("slow")), PATIENCE_MS)),
	])

/** Turns the camera on into `video` and gets the tracker ready. Fails with a `CameraTrouble`. */
export async function openCamera(video: HTMLVideoElement): Promise<Seeing> {
	const devices = navigator.mediaDevices as MediaDevices | undefined
	if (devices?.getUserMedia === undefined) throw new Error("none" satisfies CameraTrouble)
	const media = await devices
		.getUserMedia({ audio: false, video: { facingMode: "user", width: 640, height: 480 } })
		.catch((cause: unknown) => {
			const name = cause instanceof DOMException ? cause.name : ""
			throw new Error((name === "NotAllowedError" ? "no" : "none") satisfies CameraTrouble)
		})
	const stop = () => {
		for (const track of media.getTracks()) track.stop()
		video.srcObject = null
	}
	try {
		video.srcObject = media
		await video.play()
		const model = await soon(tracker())
		// the first look is slow (the tracker sets itself up), so it is done before the game starts
		await soon(look(model, video, video.videoWidth, video.videoHeight))
		return {
			next: async () => {
				await new Promise<void>((resolve) => {
					if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(() => resolve())
					else requestAnimationFrame(() => resolve())
				})
				return look(model, video, video.videoWidth, video.videoHeight)
			},
			stop,
		}
	} catch {
		stop()
		throw new Error("slow" satisfies CameraTrouble)
	}
}
