import "@playhouse/ui/tokens"
import "./styles.css"
import "./parent/parent.css"
import { keepUp, openAccount } from "./account/Account"
import { registerServiceWorker } from "./pwa/register"

const root = document.getElementById("root")
if (root) {
	// The course is laid out once, from the kid's version of it, so the account comes first.
	await openAccount()
	const { start } = await import("./start")
	start(root)
	keepUp()
}
registerServiceWorker()
