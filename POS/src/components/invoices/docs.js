/** Shared helpers of the invoice screens: status colours, print rule and the full-page layer. */
import { nextTick, onBeforeUnmount, watch } from "vue"
import { getInvoiceStatusTheme } from "@/utils/invoice"

const TONES = {
	red: "badge--dg",
	orange: "badge--wn",
	yellow: "badge--wn",
	blue: "badge--nf",
	green: "badge--ok",
	gray: "sbg--gray",
}

/** Badge class of an invoice status (same colour rules as utils/invoice.js) */
export function statusTone(invoice) {
	if (invoice?.docstatus === 2) return TONES.red
	const theme = getInvoiceStatusTheme(invoice?.status)
	if (theme === "gray" && invoice?.docstatus === 1) return TONES.green
	return TONES[theme]
}

/** Icon of a payment method, guessed from its name */
export function methodIcon(name = "") {
	if (/cash|نقد|كاش/i.test(name)) return "cash"
	if (/card|visa|mada|master|بطاق|شبك|مدى/i.test(name)) return "card"
	return "wallet"
}

/** Reprinting is allowed for every invoice, or only for the last one (POS Settings) */
export function canPrintInvoice(name, settingsStore, uiStore) {
	return Boolean(
		settingsStore.allowPrintPreviousInvoices ||
			(settingsStore.allowPrintLastInvoice && name && name === uiStore.lastInvoiceName),
	)
}

/**
 * Full-page layer (.pagex): keyboard while it is the top layer, focus in and back out.
 * @param {() => boolean} isOpen
 * @param {import("vue").Ref<HTMLElement>} page
 * @param {(event: KeyboardEvent) => void} onKey
 */
export function usePageLayer(isOpen, page, onKey) {
	let opener = null

	function handle(event) {
		if (event.defaultPrevented || !page.value) return
		const layers = [...document.querySelectorAll('[role="dialog"]')].filter((el) => el.getClientRects().length)
		if (layers[layers.length - 1] !== page.value) return
		onKey(event)
	}

	function release() {
		window.removeEventListener("keydown", handle)
		if (opener?.isConnected) opener.focus({ preventScroll: true })
		opener = null
	}

	watch(
		isOpen,
		async (open, wasOpen) => {
			if (!open) return wasOpen && release()
			opener = document.activeElement
			window.addEventListener("keydown", handle)
			await nextTick()
			page.value?.focus({ preventScroll: true })
		},
		{ immediate: true },
	)
	onBeforeUnmount(release)
}
