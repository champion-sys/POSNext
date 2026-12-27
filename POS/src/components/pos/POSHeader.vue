<template>
	<header class="top">
		<button
			v-if="hasOpenShift"
			type="button"
			class="mnb"
			aria-haspopup="dialog"
			:aria-expanded="menuOpen"
			:title="`${__('Main menu')} (Ctrl+M)`"
			@click="$emit('menu-click')"
		>
			<WaIcon name="menu" /><span>{{ __("Main menu") }}</span>
		</button>

		<div class="top__brand">
			<span class="top__mark"><WaIcon name="store" size="md" /></span>
			<span class="top__titles">
				<b>{{ profileName || __("POS Next") }}</b>
				<small :title="shiftDuration || undefined">
					<span class="num">{{ clock }}</span>
					<template v-if="hasOpenShift && shiftDuration"> · {{ __("Shift open for {0}", [shortDuration]) }}</template>
				</small>
			</span>
		</div>

		<!-- Every other screen shows its title in its own head -->
		<span v-if="hasOpenShift && screen === 'sale'" class="scr">
			<WaIcon name="cart" /><span>{{ __("Sales screen") }}</span>
			<kbd class="kbd">F1</kbd>
		</span>

		<div class="top__end">
			<div v-if="!disableOfflineMode" class="top__grp">
				<button
					type="button"
					class="net"
					:class="net.state"
					:title="isOffline ? __('Offline ({0} pending)', [pendingInvoicesCount]) : __('Online - Click to sync')"
					:aria-label="isOffline ? __('Offline mode active') : __('Online mode active')"
					@click="$emit('sync-click')"
				>
					<WaIcon :name="net.icon" />
					<span class="net__txt"><b>{{ net.label }}</b><small v-if="net.sub">{{ net.sub }}</small></span>
				</button>
				<button
					v-if="pendingInvoicesCount > 0 && !isSyncing"
					type="button"
					class="net-q is-wn"
					:title="__('Offline Invoices')"
					@click="$emit('sync-click')"
				>
					<WaIcon name="clock" /><span class="num">{{ __("{0} waiting", [pendingInvoicesCount]) }}</span>
				</button>
			</div>
			<span class="top__sep" aria-hidden="true"></span>

			<div class="top__grp">
				<button
					type="button"
					class="btn btn--ghost btn--sm top__b"
					:class="{ 'is-busy': isRefreshing }"
					:title="isRefreshing ? __('Refreshing...') : __('Refresh items and customers')"
					:aria-label="isRefreshing ? __('Refreshing...') : __('Refresh items and customers')"
					@click="$emit('refresh-click')"
				>
					<WaIcon name="sync" />
				</button>

				<div ref="cacheRef" class="top-pop-w" @focusout="onCacheFocusOut">
					<button
						type="button"
						class="btn btn--ghost btn--sm top__b top__cache"
						:class="cacheState"
						:title="getCacheAriaLabel()"
						:aria-label="getCacheAriaLabel()"
						:aria-expanded="showCacheTooltip"
						@click="showCacheTooltip = !showCacheTooltip"
						@keydown.esc.stop="showCacheTooltip = false"
					>
						<WaIcon name="device" /><i class="top__dot" aria-hidden="true"></i>
						<span v-if="cacheSyncing && cacheStats?.items > 0" class="num top__cnt">{{ formatCompactNumber(cacheStats.items) }}</span>
					</button>
					<div v-if="showCacheTooltip" class="top-pop" tabindex="-1" @keydown.esc.stop="showCacheTooltip = false">
						<div class="top-pop__h">
							<b>{{ __("Cache") }}</b>
							<span class="badge" :class="cacheBadge">{{ getCacheStatus() }}</span>
						</div>
						<dl>
							<div><dt>{{ __("Items:") }}</dt><dd class="num">{{ formatNumber(cacheStats?.items || 0) }}</dd></div>
							<div v-if="cacheStats?.lastSync"><dt>{{ __("Last Sync:") }}</dt><dd class="num">{{ formatLastSync() }}</dd></div>
							<div v-if="!cacheSyncing && stockSyncActive"><dt>{{ __("Auto-Sync:") }}</dt><dd>{{ __("Active") }}</dd></div>
						</dl>
						<button
							type="button"
							class="btn btn--sm btn--danger"
							:disabled="isOffline"
							:title="isOffline ? __('Cannot clear cache while offline') : __('Clear all cached data')"
							@click="handleClearCacheClick"
						>
							<WaIcon name="trash" />{{ __("Clear Cache") }}
						</button>
					</div>
				</div>

				<button
					v-if="hasOpenShift"
					type="button"
					class="btn btn--ghost btn--sm top__b top__print"
					:title="printerTitle"
					:aria-label="printerTitle"
					@click="$emit('printer-click')"
				>
					<WaIcon name="print" />
					<i v-if="silentPrintEnabled" class="top__dot" :class="qzConnected ? 'is-ok' : 'is-dg'" aria-hidden="true"></i>
				</button>
			</div>
			<span class="top__sep" aria-hidden="true"></span>

			<div class="top__grp">
				<span class="top__sp" role="radiogroup" :aria-label="__('Spacing')">
					<button type="button" role="radio" :aria-checked="spacing === 'dense'" @click="spacing = 'dense'">{{ __("Compact") }}</button>
					<button type="button" role="radio" :aria-checked="spacing === 'cozy'" @click="spacing = 'cozy'">{{ __("Comfortable") }}</button>
				</span>
				<button
					id="touchBtn"
					type="button"
					class="btn btn--ghost btn--sm top__b"
					:aria-pressed="isTouch"
					:aria-label="__('Touch mode')"
					:title="__('Touch mode: bigger buttons for fingers')"
					@click="isTouch = !isTouch"
				>
					<WaIcon name="hand" /><span>{{ __("Touch mode") }}</span>
				</button>
				<button
					v-if="hasOpenShift"
					id="keysBtn"
					type="button"
					class="btn btn--ghost btn--sm top__b top__keys"
					:title="`${__('Keyboard Shortcuts')} (?)`"
					:aria-label="__('Keyboard Shortcuts')"
					@click="$emit('shortcuts-click')"
				>
					<WaIcon name="keyboard" />
				</button>
				<LanguageSwitcher />
			</div>
			<span class="top__sep" aria-hidden="true"></span>

			<div class="top__grp">
				<span class="who" :title="userName">
					<img v-if="userImage" class="who__av" :src="userImage" alt="" />
					<span v-else class="who__av" aria-hidden="true">{{ initials }}</span>
					<span class="who__name">{{ userName }}</span>
				</span>
				<button
					v-if="hasOpenShift"
					type="button"
					class="btn btn--ghost btn--sm top__b"
					:title="`${__('Lock Screen')} (Ctrl+L)`"
					:aria-label="__('Lock Screen')"
					@click="$emit('lock-click')"
				>
					<WaIcon name="lock" />
				</button>
			</div>
		</div>
	</header>
</template>

<script setup>
import LanguageSwitcher from "@/components/common/LanguageSwitcher.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { useDisplay } from "@/composables/useDisplay"
import { DEFAULT_LOCALE } from "@/utils/currency"
import { computed, ref } from "vue"

const { isTouch, spacing } = useDisplay()

const showCacheTooltip = ref(false)
const cacheRef = ref(null)

const emit = defineEmits([
	"sync-click",
	"printer-click",
	"refresh-click",
	"menu-click",
	"clear-cache",
	"shortcuts-click",
	"lock-click",
])

function handleClearCacheClick() {
	showCacheTooltip.value = false
	emit("clear-cache")
}

function onCacheFocusOut(event) {
	if (!cacheRef.value?.contains(event.relatedTarget)) showCacheTooltip.value = false
}

const props = defineProps({
	currentTime: {
		type: String,
		required: true,
	},
	shiftDuration: {
		type: String,
		default: null,
	},
	hasOpenShift: {
		type: Boolean,
		default: false,
	},
	profileName: {
		type: String,
		default: null,
	},
	isOffline: {
		type: Boolean,
		default: false,
	},
	isSyncing: {
		type: Boolean,
		default: false,
	},
	pendingInvoicesCount: {
		type: Number,
		default: 0,
	},
	userName: {
		type: String,
		default: "",
	},
	userImage: {
		type: String,
		default: null,
	},
	/** Key of the screen in view */
	screen: {
		type: String,
		default: "sale",
	},
	menuOpen: {
		type: Boolean,
		default: false,
	},
	cacheSyncing: {
		type: Boolean,
		default: false,
	},
	cacheStats: {
		type: Object,
		default: () => ({ items: 0, lastSync: null }),
	},
	stockSyncActive: {
		type: Boolean,
		default: false,
	},
	isRefreshing: {
		type: Boolean,
		default: false,
	},
	silentPrintEnabled: {
		type: Boolean,
		default: false,
	},
	qzConnected: {
		type: Boolean,
		default: false,
	},
	disableOfflineMode: {
		type: Boolean,
		default: false,
	},
})

const net = computed(() => {
	if (props.isSyncing) return { state: "is-sync", icon: "sync", label: __("Sending invoices...") }
	if (props.isOffline) return { state: "is-off", icon: "wifioff", label: __("Offline"), sub: __("You can keep selling") }
	return { state: "is-on", icon: "wifi", label: __("Online") }
})

const printerTitle = computed(() => {
	if (!props.silentPrintEnabled) return __("Print Invoice")
	return props.qzConnected ? __("Silent Print: Connected") : __("Silent Print: Disconnected")
})

// The clock ticks every second; the bar shows minutes only, so it stays calm
const clock = computed(() => props.currentTime.split(":").slice(0, 2).join(":"))
const shortDuration = computed(() => (props.shiftDuration || "").split(" ").slice(0, 4).join(" "))

const initials = computed(() => {
	const parts = props.userName.split(" ").filter(Boolean)
	const text = parts.length > 1 ? parts[0][0] + parts[1][0] : props.userName.slice(0, 2)
	return text.toUpperCase()
})

const cacheState = computed(() => {
	if (!props.cacheStats?.items) return "is-dg"
	return props.cacheSyncing ? "is-wn is-busy" : "is-ok"
})
const cacheBadge = computed(() => {
	if (!props.cacheStats?.items) return "badge--dg"
	return props.cacheSyncing ? "badge--wn" : "badge--ok"
})

// Cache status helpers
function getCacheStatus() {
	if (!props.cacheStats || props.cacheStats.items === 0) {
		return __("Empty")
	}
	if (props.cacheSyncing) {
		return __("Syncing")
	}
	return __("Ready")
}

function formatLastSync() {
	if (!props.cacheStats?.lastSync) {
		return __("Never")
	}
	const date = new Date(props.cacheStats.lastSync)
	return date.toLocaleTimeString(DEFAULT_LOCALE, {
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
	})
}

function getCacheAriaLabel() {
	if (!props.cacheStats || props.cacheStats.items === 0) {
		return __("Cache empty")
	}
	if (props.cacheSyncing) {
		return __("Cache syncing")
	}
	return __("Cache ready")
}

function formatNumber(num) {
	if (!num) return '0'
	return num.toLocaleString()
}

function formatCompactNumber(num) {
	if (!num) return '0'
	if (num >= 1000) {
		return (num / 1000).toFixed(num >= 10000 ? 0 : 1) + 'K'
	}
	return num.toString()
}
</script>
