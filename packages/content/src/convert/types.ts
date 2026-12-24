/** What a one-time level converter produces: files to write and files to remove, as repo paths. */
export interface Conversion {
	write: Map<string, string>
	remove: string[]
}
