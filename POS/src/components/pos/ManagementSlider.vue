<template>
	<Teleport to="body">
		<div
			v-if="modelValue"
			ref="box"
			class="mn"
			:class="{ 'is-open': shown }"
			role="dialog"
			aria-modal="true"
			:aria-label="__('Main menu')"
		>
			<div class="mn__scrim" @click="close()"></div>
			<aside class="mn__panel">
				<header class="mn__head">
					<span class="top__mark"><WaIcon name="store" size="md" /></span>
					<div class="mn__who">
						<b>{{ profileName }}</b><small>{{ userName }}</small>
					</div>
					<button
						type="button"
						class="btn btn--ghost btn--icon"
						:aria-label="__('Close')"
						:title="`${__('Close')} (Esc)`"
						@click="close()"
					>
						<WaIcon name="x" />
					</button>
				</header>

				<nav class="mn__list">
					<template v-for="group in groups" :key="group.title">
						<h3 class="mn__g">{{ group.title }}</h3>
						<button
							v-for="item in group.items"
							:key="item.key"
							type="button"
							class="mn__i"
							:class="{ 'is-on': item.key === screen }"
							:data-key="item.key"
							@click="run(item.key)"
						>
							<span class="mn__ic"><WaIcon :name="item.icon" /></span>
							<span class="mn__t">
								<b>{{ item.title }}</b><small>{{ item.sub }}</small>
							</span>
							<span class="mn__bc">
								<span v-if="item.badge" class="mn__badge num" :class="item.tone">{{ item.badge }}</span>
							</span>
							<span class="mn__k num">{{ item.hot }}</span>
							<span class="mn__n"><kbd v-if="numberOf(item.key) <= 9" class="kbd">{{ numberOf(item.key) }}</kbd></span>
						</button>
					</template>

					<!-- On a phone the top bar has no room for these -->
					<template v-if="isMobile">
						<h3 class="mn__g">{{ __("Display") }}</h3>
						<div class="mn__opt">
							<span>{{ __("Language") }}</span>
							<div class="st-seg" role="radiogroup" :aria-label="__('Language')">
								<button
									v-for="(config, code) in supportedLocales"
									:key="code"
									type="button"
									role="radio"
									:aria-checked="locale === code"
									@click="selectLanguage(code)"
								>
									{{ config.nativeName }}
								</button>
							</div>
						</div>
						<div class="mn__opt">
							<span>{{ __("Spacing") }}</span>
							<div class="st-seg" role="radiogroup" :aria-label="__('Spacing')">
								<button type="button" role="radio" :aria-checked="spacing === 'dense'" @click="spacing = 'dense'">{{ __("Compact") }}</button>
								<button type="button" role="radio" :aria-checked="spacing === 'cozy'" @click="spacing = 'cozy'">{{ __("Comfortable") }}</button>
							</div>
						</div>
					</template>
				</nav>

				<footer class="mn__foot">
					<button type="button" class="btn btn--ghost" @click="run('lock')">
						<WaIcon name="lock" /><span>{{ __("Lock Screen") }}</span><kbd class="kbd">Ctrl+L</kbd>
					</button>
					<button type="button" class="btn btn--ghost" @click="run('logout')">
						<WaIcon name="logout" /><span>{{ __("Sign Out") }}</span>
					</button>
				</footer>
			</aside>
		</div>
	</Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { useDisplay } from "@/composables/useDisplay"
import { useLocale } from "@/composables/useLocale"

const props = defineProps({
	modelValue: { type: Boolean, default: false },
	/** Key of the screen in view */
	screen: { type: String, default: "sale" },
	userName: { type: String, required: true },
	profileName: { type: String, default: null },
	draftsCount: { type: Number, default: 0 },
	pendingInvoicesCount: { type: Number, default: 0 },
	allowReturn: { type: Boolean, default: false },
	canCloseShift: { type: Boolean, default: false },
	canSwitchToDesk: { type: Boolean, default: false },
	showSettings: { type: Boolean, default: false },
	isOffline: { type: Boolean, default: false },
})

const emit = defineEmits(["update:modelValue", "menu-clicked"])

const { isMobile, spacing } = useDisplay()
const { locale, supportedLocales, changeLocale } = useLocale()

const box = ref(null)
const shown = ref(false)
let opener = null

const groups = computed(() => {
	const drafts = props.draftsCount
	const pending = props.pendingInvoicesCount
	const phone = isMobile.value // Sale, drafts, invoices and shift are in the bottom bar there
	const list = [
		{
			title: __("Selling"),
			items: [
				!phone && { key: "sale", icon: "cart", title: __("Sales screen"), sub: __("Scan items and take payment"), hot: "F1" },
				!phone && {
					key: "drafts",
					icon: "pause",
					title: __("Drafts"),
					sub: drafts ? __("{0} saved drafts", [drafts]) : __("No saved drafts"),
					badge: drafts,
					hot: "F10",
				},
				!phone && { key: "invoices", icon: "receipt", title: __("Invoices"), sub: __("Paid, unpaid and drafts"), hot: "F3" },
				{ key: "history", icon: "clock", title: __("Invoice History"), sub: __("Find an old invoice and print it") },
				props.allowReturn && { key: "return", icon: "back", title: __("Return Invoice"), sub: __("Take items back from a customer") },
				pending > 0 && {
					key: "offline",
					icon: "sync",
					title: __("Offline Invoices"),
					sub: __("Saved on this device, not sent yet"),
					badge: pending,
					tone: "is-wn",
				},
			],
		},
		{
			title: __("Items"),
			items: [
				{ key: "products", icon: "search", title: __("Stock Lookup"), sub: __("How many are left in each warehouse") },
				{ key: "promotions", icon: "gift", title: __("Promotions"), sub: __("Offers and coupons") },
			],
		},
		{
			title: __("Shift"),
			items: [
				!phone && { key: "shift", icon: "cash", title: __("View Shift"), sub: __("Details of the open shift"), hot: "F7" },
				props.canCloseShift && { key: "close-shift", icon: "wallet", title: __("Close Shift"), sub: __("Count the cash and finish") },
			],
		},
		{
			title: __("System"),
			items: [
				phone && { key: "refresh", icon: "sync", title: __("Refresh"), sub: __("Refresh items and customers") },
				phone && !props.isOffline && { key: "clear-cache", icon: "trash", title: __("Clear Cache"), sub: __("Clear all cached data") },
				props.showSettings && { key: "settings", icon: "gear", title: __("Settings"), sub: __("Point of sale settings") },
				{ key: "password", icon: "shield", title: __("Change Password"), sub: __("Your sign-in password") },
				props.canSwitchToDesk && { key: "desk", icon: "monitor", title: __("Switch To Desk"), sub: __("Open the full system") },
			],
		},
	]
	return list
		.map((group) => ({ ...group, items: group.items.filter(Boolean) }))
		.filter((group) => group.items.length)
})

const keys = computed(() => groups.value.flatMap((group) => group.items.map((item) => item.key)))
const numberOf = (key) => keys.value.indexOf(key) + 1

function close(refocus = true) {
	if (refocus && opener?.isConnected) opener.focus({ preventScroll: true })
	opener = null
	emit("update:modelValue", false)
}

function run(key) {
	close(false)
	emit("menu-clicked", key)
}

async function selectLanguage(code) {
	if (code === locale.value) return
	close(false)
	await changeLocale(code)
}

const rowOf = (key) => box.value?.querySelector(`.mn__i[data-key="${key}"]`)

// Captured before the sale panels, which must not react while the menu is open
function onKeydown(event) {
	if (event.ctrlKey || event.metaKey || event.altKey) return // Ctrl+M / Ctrl+L belong to the shell
	if (event.key === "Tab") return trapTab(event)
	const inList = document.activeElement?.closest(".mn__i")
	const list = keys.value
	if (event.key === "Escape") {
		close()
	} else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
		const at = list.indexOf(inList?.dataset.key)
		const next = event.key === "ArrowDown" ? at + 1 : Math.max(at, 0) - 1
		rowOf(list[(next + list.length) % list.length])?.focus()
	} else if (/^[1-9٠-٩]$/.test(event.key)) {
		const digit = "٠١٢٣٤٥٦٧٨٩".indexOf(event.key)
		const key = list[(digit === -1 ? Number(event.key) : digit) - 1]
		if (key) run(key)
	} else if (event.key === "Enter" || event.key === " ") {
		event.stopPropagation() // The focused button handles it
		return
	}
	event.preventDefault()
	event.stopPropagation()
}

function trapTab(event) {
	event.stopPropagation()
	const items = [...box.value.querySelectorAll("button")]
	const at = items.indexOf(document.activeElement)
	const edge = event.shiftKey ? at <= 0 : at === items.length - 1
	if (!edge) return
	event.preventDefault()
	items[event.shiftKey ? items.length - 1 : 0].focus()
}

watch(
	() => props.modelValue,
	async (open) => {
		if (!open) {
			shown.value = false
			window.removeEventListener("keydown", onKeydown, true)
			return
		}
		opener = document.activeElement
		window.addEventListener("keydown", onKeydown, true)
		await nextTick()
		;(rowOf(props.screen) || box.value?.querySelector(".mn__i"))?.focus({ preventScroll: true })
		requestAnimationFrame(() => (shown.value = true))
	},
)

onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown, true))
</script>
