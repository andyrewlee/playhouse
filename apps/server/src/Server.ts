import * as Cloudflare from "@alchemy.run/cloudflare"

/**
 * The server as the other Workers know it. Its making, which hosts the families' objects, is in
 * PlayhouseServer.ts, so a Worker that imports this hosts none of them.
 */
export class PlayhouseServer extends Cloudflare.Worker<PlayhouseServer, {}>()("PlayhouseServer") {}
