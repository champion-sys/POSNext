/**
 * Display preferences of this device: touch mode, spacing and the item/cart views.
 * Kept in localStorage and mirrored on <html> as data-density / data-spacing,
 * which the tokens in styles/pos-base.css read.
 */
import { computed, ref, watch } from "vue"

const KEYS = { touch: "pos.touch", spacing: "pos.spacing", itemView: "pos.itemView", cartView: "pos.cartView" }
export const ITEM_VIEWS = ["list", "small", "medium"]
export const CART_VIEWS = ["table", "cards"]

function read(key, allowed, fallback) {
	try {
		const value = localStorage.getItem(key)
		return allowed.includes(value) ? value : fallback
	} catch {
		return fallback
	}
}

const mobileQuery = window.matchMedia("(max-width: 600px)")

const isMobile = ref(mobileQuery.matches)
const touch = ref(read(KEYS.touch, ["1", "0"], "0"))
const spacing = ref(read(KEYS.spacing, ["dense", "cozy"], "dense"))
const itemView = ref(read(KEYS.itemView, ITEM_VIEWS, "medium"))
const cartView = ref(read(KEYS.cartView, CART_VIEWS, "table"))

mobileQuery.addEventListener("change", (event) => {
	isMobile.value = event.matches
})

const isTouch = computed({
	get: () => touch.value === "1",
	set: (on) => {
		touch.value = on ? "1" : "0"
	},
})
// A phone is always used by finger
const density = computed(() => (isMobile.value || isTouch.value ? "comfortable" : "compact"))

function save(key, value) {
	try {
		localStorage.setItem(key, value)
	} catch {
		// Private mode: the choice lasts until the page closes
	}
}

watch(density, (value) => (document.documentElement.dataset.density = value), { immediate: true, flush: "sync" })
watch(spacing, (value) => (document.documentElement.dataset.spacing = value), { immediate: true, flush: "sync" })
watch(touch, (value) => save(KEYS.touch, value))
watch(spacing, (value) => save(KEYS.spacing, value))
watch(itemView, (value) => save(KEYS.itemView, value))
watch(cartView, (value) => save(KEYS.cartView, value))

export function useDisplay() {
	return { isMobile, isTouch, density, spacing, itemView, cartView }
}
