<template>
	<Teleport to="body">
		<div
			v-if="show"
			ref="page"
			class="pagex deskx"
			role="dialog"
			:aria-label="__('POS Settings')"
			tabindex="-1"
			@keydown="onPageKey"
		>
			<header class="deskx__bar">
				<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Back')" @click="goBack">
					<WaIcon name="chevronEnd" class="desk-fwd desk-back" />
				</button>
				<div class="deskx__t">
					<h1>{{ isMobile && detailOpen ? currentSection.title : __('Settings') }}</h1>
					<small v-if="hasUnsaved && isMobile" class="is-wn" role="status">{{ __('Changes not saved') }}</small>
					<small v-else>{{ settings.pos_profile || posProfile }}</small>
				</div>
				<span v-if="hasUnsaved && !isMobile" class="badge badge--wn" role="status">{{ __('Changes not saved') }}</span>
				<button
					type="button"
					:class="['btn', { 'btn--icon': isMobile }]"
					:disabled="loading || saving"
					:aria-label="__('Refresh')"
					@click="loadSettings"
				>
					<WaIcon name="sync" /><span v-if="!isMobile">{{ __('Refresh') }}</span>
				</button>
				<button type="button" class="btn btn--pri deskx__save" :disabled="loading || saving" @click="saveSettings">
					<WaIcon name="check" /><span>{{ saving ? __('Saving...') : __('Save') }}</span>
				</button>
			</header>

			<p v-if="loading && (settings.pos_profile || posProfile)" class="desk-wait" role="status">{{ __('Loading settings...') }}</p>

			<div v-else-if="!(settings.pos_profile || posProfile)" class="desk-mid">
				<p class="desk-alert desk-alert--nf">
					<WaIcon name="info" />
					<span><b>{{ __('No POS Profile Selected') }}</b><small>{{ __('Please select a POS Profile to configure settings') }}</small></span>
				</p>
			</div>

			<div v-else class="st">
				<nav class="st-nav" :aria-label="__('Settings sections')">
					<button
						v-for="(section, index) in sections"
						:key="section.key"
						type="button"
						:class="['st-nav__b', { 'is-on': section.key === activeTab }]"
						:aria-current="section.key === activeTab ? 'page' : undefined"
						@click="openSection(section.key)"
					>
						<WaIcon :name="section.icon" />
						<span>{{ section.title }}</span>
						<kbd class="kbd">{{ index + 1 }}</kbd>
					</button>
				</nav>

				<section class="st-body panel" :aria-label="currentSection.title">
					<header class="st-body__h">
						<span class="st-body__ic"><WaIcon :name="currentSection.icon" size="md" /></span>
						<div class="st-body__tt">
							<h2>{{ currentSection.title }}</h2>
							<small class="desk-note">{{ currentSection.note }}</small>
						</div>
					</header>

					<!-- This device -->
					<div v-if="activeTab === 'device'" class="st-form">
						<div v-for="choice in deviceChoices" :key="choice.key" class="st-row desk-row">
							<div class="st-row__t">
								<b :id="`desk-${choice.key}`">{{ choice.label }}</b>
								<small>{{ choice.hint }}</small>
							</div>
							<div class="st-seg" role="radiogroup" :aria-labelledby="`desk-${choice.key}`">
								<button
									v-for="option in choice.options"
									:key="option.value"
									type="button"
									role="radio"
									:aria-checked="choice.model.value === option.value"
									@click="choice.model.value = option.value"
								>
									{{ option.label }}
								</button>
							</div>
						</div>
						<CheckboxField
							v-if="!isMobile"
							v-model="isTouch"
							:label="__('Touch mode')"
							:description="__('Bigger buttons for a touch screen')"
						/>
					</div>

					<!-- Prices and discounts -->
					<div v-else-if="activeTab === 'sales'" class="st-form">
						<CheckboxField
							v-model="settings.tax_inclusive"
							:label="__('Prices include tax')"
							:description="__('When off, tax is added on top of the price. The open cart changes when you save.')"
						/>
						<CheckboxField
							v-model="settings.allow_user_to_edit_rate"
							:label="__('Allow changing the price')"
							:description="__('In the cart. Not possible while an offer is applied to the item.')"
						/>
						<CheckboxField
							v-model="settings.allow_user_to_edit_item_discount"
							:label="__('Allow item discount')"
							:description="__('Discount on one item, from the item window')"
						/>
						<CheckboxField
							v-model="settings.allow_user_to_edit_additional_discount"
							:label="__('Allow invoice discount')"
							:description="__('Discount on the whole invoice')"
						/>
						<CheckboxField
							v-model="settings.use_percentage_discount"
							:label="__('Discount as a percentage')"
							:description="__('Show discounts as a percentage, not an amount')"
						/>
						<NumberField
							v-model="settings.max_discount_allowed"
							:label="__('Highest discount')"
							:description="__('The cashier cannot give more. 0 means no limit.')"
							unit="%"
							:min="0"
							:max="100"
						/>
						<CheckboxField
							v-model="settings.disable_rounded_total"
							:label="__('Do not round the total')"
							:description="__('The total is shown exactly as it is')"
						/>
					</div>

					<!-- Payment and returns -->
					<div v-else-if="activeTab === 'payment'" class="st-form">
						<CheckboxField
							v-model="settings.allow_credit_sale"
							:label="__('Allow credit sale')"
							:description="__('The customer takes the goods and pays later')"
						/>
						<CheckboxField
							v-model="settings.allow_partial_payment"
							:label="__('Allow part payment')"
							:description="__('The customer pays part of the invoice now and the rest later')"
						/>
						<CheckboxField
							v-model="settings.allow_write_off_change"
							:label="__('Drop small remainders')"
							:description="__('A small unpaid amount can be written off')"
						/>
						<CheckboxField
							v-model="settings.allow_return"
							:label="__('Allow returns')"
							:description="__('The cashier can take goods back from the customer')"
						/>
					</div>

					<!-- Stock -->
					<div v-else-if="activeTab === 'stock'" class="st-form">
						<p v-if="warehouseOptions.length === 0" class="st-note">
							<WaIcon name="info" />{{ __('Loading warehouses...') }}
						</p>
						<SelectField
							v-else
							v-model="selectedWarehouse"
							:label="__('Store to sell from')"
							:options="warehouseOptions"
							:description="__('Quantities are updated after saving')"
						/>
						<CheckboxField
							v-model="settings.allow_negative_stock"
							:label="__('Sell without stock')"
							:description="__('Items can be sold even when the quantity is zero. The screen reloads after saving.')"
						/>

						<h3 class="desk-sec">
							{{ __('Automatic quantity update') }}
							<span :class="['badge', stockSyncStatus.enabled ? 'badge--ok' : 'desk-off']">
								{{ stockSyncStatus.enabled ? __('Working') : __('Stopped') }}
							</span>
						</h3>
						<CheckboxField
							v-model="stockSyncEnabled"
							:label="__('Update quantities automatically')"
							:description="__('For this device only. Applied right away.')"
						/>
						<template v-if="stockSyncEnabled">
							<NumberField
								v-model="stockSyncIntervalSeconds"
								:label="__('Update every')"
								:description="__('10 seconds or more')"
								:unit="__('seconds')"
								:min="10"
								:max="300"
								:step="10"
							/>
							<dl class="st-dl">
								<div>
									<dt>{{ __('Items followed') }}</dt>
									<dd class="num">{{ stockSyncStatus.itemCount || 0 }}</dd>
								</div>
								<div>
									<dt>{{ __('Warehouse') }}</dt>
									<dd>{{ stockSyncStatus.warehouse || __('Warehouse not set') }}</dd>
								</div>
								<div>
									<dt>{{ __('Last update') }}</dt>
									<dd>{{ formatSyncTime(stockSyncStatus.lastSync) }}</dd>
								</div>
								<div>
									<dt>{{ __('Internet use') }}</dt>
									<dd>{{ __('~{0} MB per hour', [Math.round((3600 / stockSyncIntervalSeconds) * 15 / 1024)]) }}</dd>
								</div>
							</dl>
						</template>
					</div>

					<!-- Printing -->
					<div v-else class="st-form">
						<CheckboxField
							v-model="settings.silent_print"
							:label="__('Print without a window')"
							:description="__('The receipt goes straight to the receipt printer, using the QZ Tray program')"
						/>

						<template v-if="settings.silent_print">
							<div class="st-row desk-row">
								<div class="st-row__t">
									<b>{{ __('QZ Tray program') }}</b>
									<small>
										{{ __('Must be installed and running on this computer.') }}
										<a href="https://qz.io/download/" target="_blank" rel="noopener">{{ __('Download it') }}</a>.
										{{ __('Without it, the normal print window opens.') }}
									</small>
								</div>
								<div class="desk-qz">
									<span :class="['badge', qzConnecting ? 'badge--wn' : qzConnected ? 'badge--ok' : 'badge--dg']" role="status">
										{{ qzConnecting ? __('Connecting...') : qzConnected ? __('Connected') : __('Not connected') }}
									</span>
									<button v-if="!qzConnected && !qzConnecting" type="button" class="btn btn--sm" @click="handleQzConnect">
										{{ __('Retry') }}
									</button>
								</div>
							</div>

							<div class="desk-printer">
								<SelectField
									v-model="selectedPrinter"
									:label="__('Printer')"
									:options="printerOptions"
									:description="qzPrinters.length === 0 && !loadingPrinters ? __('No printers found. Is QZ Tray running?') : ''"
								/>
								<button
									type="button"
									class="btn btn--icon"
									:disabled="loadingPrinters"
									:aria-label="__('Refresh printer list')"
									:title="__('Refresh printer list')"
									@click="handleRefreshPrinters"
								>
									<WaIcon name="sync" />
								</button>
							</div>

							<div class="st-row desk-row">
								<div class="st-row__t">
									<b>{{ __('Print permission') }}</b>
									<small v-if="qzCertStatus === 'trusted'">{{ __('Ready. Receipts print without asking.') }}</small>
									<small v-else-if="qzCertStatus === 'untrusted'">{{ __('Not installed here. Create the certificate file, download it, then add it to QZ Tray.') }}</small>
									<small v-else>{{ __('To stop QZ Tray asking every time, create the certificate file and add it on each device.') }}</small>
									<small v-if="qzCertReady && qzCertStatus !== 'trusted'">{{ __('After downloading: add the file to QZ Tray, then restart it.') }}</small>
								</div>
								<div class="desk-qz">
									<span :class="['badge', qzCertStatus === 'trusted' ? 'badge--ok' : qzCertStatus === 'untrusted' ? 'badge--dg' : 'badge--wn']">
										{{ qzCertStatus === 'trusted' ? __('Installed') : qzCertStatus === 'untrusted' ? __('Not Installed') : __('Not checked yet') }}
									</span>
									<button
										v-if="qzCertStatus !== 'trusted'"
										type="button"
										class="btn btn--sm"
										:disabled="qzCertLoading"
										@click="handleSetupQzCertificate"
									>
										<WaIcon name="shield" /><span>{{ qzCertLoading ? __('Loading...') : __('Create file') }}</span>
									</button>
									<button v-if="qzCertReady" type="button" class="btn btn--sm" @click="handleDownloadQzCertificate">
										{{ __('Download file') }}
									</button>
								</div>
							</div>
						</template>
					</div>
				</section>
			</div>
		</div>
	</Teleport>
</template>

<script setup>
import CheckboxField from "@/components/settings/CheckboxField.vue"
import NumberField from "@/components/settings/NumberField.vue"
import SelectField from "@/components/settings/SelectField.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { useDisplay } from "@/composables/useDisplay"
import { useToast } from "@/composables/useToast"
import { call, createResource } from "frappe-ui"
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue"
import { offlineWorker } from "@/utils/offline/workerClient"
import { logger } from "@/utils/logger"
import { usePOSEvents } from "@/composables/usePOSEvents"
import { useQzTray } from "@/composables/useQzTray"

const log = logger.create('POSSettings')
const { detectSettingsChanges, updateSettingsSnapshot, emitStockSyncConfigured } = usePOSEvents()
const { showSuccess, showError } = useToast()

const props = defineProps({
	modelValue: Boolean,
	posProfile: String,
	currentWarehouse: String,
})

const emit = defineEmits(["update:modelValue"])

const show = ref(props.modelValue)

// State
const activeTab = ref('device')
const loading = ref(true)
const saving = ref(false)
const warehousesList = ref([])
const selectedWarehouse = ref(props.currentWarehouse || "")
const settings = ref({
	pos_profile: props.posProfile || "",
	enabled: 1,
	// Core Settings
	max_discount_allowed: 0,
	use_percentage_discount: 0,
	allow_user_to_edit_additional_discount: 0,
	allow_user_to_edit_item_discount: 1,
	allow_user_to_edit_rate: 0,
	disable_rounded_total: 1,
	allow_credit_sale: 0,
	allow_return: 0,
	allow_write_off_change: 0,
	allow_partial_payment: 0,
	silent_print: 0,
	allow_negative_stock: 0,
	tax_inclusive: 0,
})

// Stock Sync Settings (localStorage persisted)
const stockSyncEnabled = ref(false)
const stockSyncIntervalSeconds = ref(60) // Default 60 seconds
const stockSyncStatus = ref({
	enabled: false,
	warehouse: null,
	itemCount: 0,
	intervalMs: 60000,
	lastSync: null,
	running: false
})

// QZ Tray composable
const {
	qzConnected,
	qzConnecting,
	qzCertStatus,
	printers: qzPrinters,
	selectedPrinter,
	loadingPrinters,
	printerOptions,
	certLoading: qzCertLoading,
	certReady: qzCertReady,
	handleConnect: handleQzConnect,
	refreshPrinters: handleRefreshPrinters,
	generateCertificate: handleSetupQzCertificate,
	downloadCertificate: handleDownloadQzCertificate,
} = useQzTray()

// Warehouse options
const warehouseOptions = computed(() => {
	if (warehousesList.value.length === 0) return []
	return warehousesList.value.map((w) => ({
		label: w.warehouse_name || w.name,
		value: w.name,
	}))
})

// ============================================================================
// PAGE: sections, device choices, back and keyboard
// ============================================================================

const { isMobile, isTouch, spacing, itemView, cartView } = useDisplay()

const page = ref(null)
const detailOpen = ref(false) // Phone: a section is open over the list
let opener = null

const sections = computed(() => [
	{ key: "device", icon: "monitor", title: __("This device"), note: __("For this device only. Applied right away.") },
	{ key: "sales", icon: "tag", title: __("Prices and discounts"), note: __("For every device that uses this POS profile") },
	{ key: "payment", icon: "wallet", title: __("Payment and returns"), note: __("For every device that uses this POS profile") },
	{ key: "stock", icon: "store", title: __("Store and quantities"), note: __("For every device that uses this POS profile") },
	{ key: "print", icon: "print", title: __("Printing"), note: __("For every device that uses this POS profile") },
])
const currentSection = computed(() => sections.value.find((section) => section.key === activeTab.value))

const deviceChoices = computed(() => {
	const choices = [
		{
			key: "spacing",
			label: __("Spacing"),
			hint: __("Compact shows more on the screen"),
			model: spacing,
			options: [{ value: "dense", label: __("Compact") }, { value: "cozy", label: __("Cozy") }],
		},
		{
			key: "items",
			label: __("Items view"),
			hint: __("How items look on the sale screen"),
			model: itemView,
			options: [
				{ value: "list", label: __("List") },
				// The phone has one card size
				...(isMobile.value ? [] : [{ value: "small", label: __("Small cards") }]),
				{ value: "medium", label: isMobile.value ? __("Cards") : __("Large cards") },
			],
		},
	]
	if (!isMobile.value) {
		choices.push({
			key: "cart",
			label: __("Cart view"),
			hint: __("How the items in the cart look"),
			model: cartView,
			options: [{ value: "table", label: __("Table") }, { value: "cards", label: __("Cards") }],
		})
	}
	return choices
})

// Unsaved changes, compared with what the server last returned
const savedState = ref("")
const currentState = computed(() => JSON.stringify([settings.value, selectedWarehouse.value]))
const hasUnsaved = computed(() => Boolean(savedState.value) && savedState.value !== currentState.value)

function openSection(key) {
	activeTab.value = key
	detailOpen.value = true
}

function goBack() {
	if (isMobile.value && detailOpen.value) detailOpen.value = false
	else handleClose()
}

// The phone list/detail switch lives in pos-mobile.css, on <html data-page>
function markPage(isOpen) {
	if (isOpen) document.documentElement.dataset.page = "open"
	else delete document.documentElement.dataset.page
}
watch(detailOpen, markPage)

function onPageKey(event) {
	if (event.key === "Tab") {
		// Keep Tab inside: the sale screen is hidden behind this page
		const items = [...page.value.querySelectorAll("button, input, select, a[href]")].filter(
			(el) => !el.disabled && el.offsetParent !== null,
		)
		if (!items.length) return
		const last = items[items.length - 1]
		const at = document.activeElement
		if (event.shiftKey ? at === items[0] || at === page.value : at === last) {
			event.preventDefault()
			;(event.shiftKey ? last : items[0]).focus()
		}
		return
	}
	if (event.ctrlKey || event.altKey || event.metaKey || event.target.matches("input, select")) return
	const section = sections.value[Number(event.key) - 1]
	if (section) {
		event.preventDefault()
		openSection(section.key)
	}
}

function onEscape(event) {
	if (event.key !== "Escape" || event.defaultPrevented) return
	if (document.querySelector(".dlg-overlay")) return
	event.preventDefault()
	goBack()
}

function onShow(isOpen) {
	window.removeEventListener("keydown", onEscape)
	detailOpen.value = false
	if (isOpen) {
		opener = document.activeElement
		savedState.value = ""
		window.addEventListener("keydown", onEscape)
		nextTick(() => page.value?.focus({ preventScroll: true }))
	} else {
		if (opener?.isConnected) opener.focus({ preventScroll: true })
		opener = null
	}
}

onUnmounted(() => {
	window.removeEventListener("keydown", onEscape)
	if (detailOpen.value) markPage(false)
})

// Resources
const warehousesResource = createResource({
	url: "pos_next.api.pos_profile.get_warehouses",
	makeParams() {
		return {
			pos_profile: props.posProfile,
		}
	},
	auto: false,
	onSuccess(data) {
		const warehouses = data?.message || data || []
		warehousesList.value = warehouses
	},
	onError(error) {
		warehousesList.value = []
	},
})

// Track original allow_negative_stock value for detecting changes
const originalAllowNegativeStock = ref(null)

const settingsResource = createResource({
	url: "pos_next.pos_next.doctype.pos_settings.pos_settings.get_pos_settings",
	makeParams() {
		return {
			pos_profile: props.posProfile,
		}
	},
	onSuccess(data) {
		if (data) {
			Object.assign(settings.value, data)
			settings.value.pos_profile = props.posProfile
			// Store original value
			originalAllowNegativeStock.value = data.allow_negative_stock
			// Update event system snapshot
			updateSettingsSnapshot(settings.value)
			savedState.value = currentState.value
		}
		loading.value = false
	},
	onError(error) {
		loading.value = false
		showError(__("Failed to load settings"))
	},
})

// Watchers
watch(
	() => props.modelValue,
	(val) => {
		show.value = val
		if (val) {
			loadSettings()
		}
	},
)

watch(show, (val) => {
	onShow(val)
	emit("update:modelValue", val)
})

// Watch for currentWarehouse prop changes and always sync
watch(
	() => props.currentWarehouse,
	(newWarehouse) => {
		if (newWarehouse) {
			selectedWarehouse.value = newWarehouse
		}
	},
	{ immediate: true },
)

// Watch for tax_inclusive changes to provide immediate feedback
const originalTaxInclusive = ref(null)
watch(
	() => settings.value.tax_inclusive,
	(newValue, oldValue) => {
		// Store original value on first load
		if (originalTaxInclusive.value === null && oldValue !== undefined) {
			originalTaxInclusive.value = oldValue
		}

		// Only show feedback if value actually changed from original
		if (originalTaxInclusive.value !== null && newValue !== originalTaxInclusive.value) {
			const mode = newValue ? 'inclusive' : 'exclusive'
			log.info(`Tax mode toggled to: ${mode}`)
		}
	}
)

// Methods
function handleClose() {
	show.value = false
}

async function loadSettings() {
	if (!props.posProfile) return
	loading.value = true
	settings.value.pos_profile = props.posProfile

	// Always set the current warehouse from props (from current shift/profile)
	selectedWarehouse.value = props.currentWarehouse || ""

	try {
		// Load warehouses first using call API directly
		const warehousesData = await call(
			"pos_next.api.pos_profile.get_warehouses",
			{
				pos_profile: props.posProfile,
			},
		)

		// Handle frappe-ui call response format { message: [...] }
		warehousesList.value = warehousesData?.message || warehousesData || []

		// Load settings
		settingsResource.reload()
	} catch (error) {
		log.error("Error loading warehouses:", error)
		warehousesList.value = []
		// Still load settings even if warehouses fail
		settingsResource.reload()
	}
}

async function saveSettings() {
	if (!props.posProfile) {
		showError(__("POS Profile not found"))
		return
	}

	saving.value = true
	const oldWarehouse = props.currentWarehouse
	const warehouseChanged = selectedWarehouse.value !== oldWarehouse
	const negativeStockChanged = originalAllowNegativeStock.value !== settings.value.allow_negative_stock
	const taxInclusiveChanged = originalTaxInclusive.value !== null && originalTaxInclusive.value !== settings.value.tax_inclusive

	// Capture old settings for change detection
	const oldSettings = {
		...settings.value,
		warehouse: oldWarehouse // Include warehouse in change detection
	}

	try {
		// Save POS Settings (without warehouse)
		const result = await call(
			"pos_next.pos_next.doctype.pos_settings.pos_settings.update_pos_settings",
			{
				pos_profile: props.posProfile,
				settings: settings.value,
			},
		)

		if (result) {
			Object.assign(settings.value, result)
			settings.value.pos_profile = props.posProfile
			// Update original values after successful save
			originalAllowNegativeStock.value = result.allow_negative_stock
			originalTaxInclusive.value = result.tax_inclusive
		}

		// Update warehouse in POS Profile if changed
		if (warehouseChanged && selectedWarehouse.value) {
			const warehouseResult = await call(
				"pos_next.api.pos_profile.update_warehouse",
				{
					pos_profile: props.posProfile,
					warehouse: selectedWarehouse.value,
				},
			)

			if (warehouseResult && warehouseResult.success) {
				// Add warehouse to new settings for change detection
				// (detectSettingsChanges below will emit settings:warehouse-changed via event bus)
				settings.value.warehouse = selectedWarehouse.value
			}
		}

		savedState.value = currentState.value

		// Detect and emit settings changes through event system
		// This will notify all listeners (POSSale, stock store, cart store, etc.)
		detectSettingsChanges(settings.value, oldSettings)

		// IMPORTANT: Page reload for critical stock policy change
		// The allow_negative_stock setting affects deep stock validation logic
		// throughout the app, including:
		// - Stock validation in cart operations (posCart.js:59)
		// - Stock enforcement checks (posSettings.js:268)
		// - Item addition logic and error handling
		// A page reload ensures all components get the fresh setting and
		// prevents inconsistent state. Event listeners are still notified
		// before reload for any cleanup needed.
		if (negativeStockChanged) {
			log.info("Stock policy changed, reloading page for consistency...")
			window.location.reload()
			return
		}

		// Show success toast for other changes
		let successMessage = __("Settings saved successfully")
		if (warehouseChanged && taxInclusiveChanged) {
			successMessage = __("Settings saved, warehouse updated, and tax mode changed. Cart will be recalculated.")
		} else if (warehouseChanged) {
			successMessage = __("Settings saved and warehouse updated. Reloading stock...")
		} else if (taxInclusiveChanged) {
			successMessage = settings.value.tax_inclusive
				? __('Settings saved. Tax mode is now "inclusive". Cart will be recalculated.')
				: __('Settings saved. Tax mode is now "exclusive". Cart will be recalculated.')
		}

		showSuccess(successMessage)
	} catch (error) {
		log.error("Error saving settings:", error)
		showError(error.message || __("Failed to save settings"))
	} finally {
		saving.value = false
	}
}

// Auto-connect and discover printers when silent_print is toggled on
watch(
	() => settings.value.silent_print,
	async (enabled) => {
		if (enabled) {
			await handleQzConnect()
		}
	}
)

// ============================================================================
// STOCK SYNC FUNCTIONS
// ============================================================================

// Load stock sync settings from localStorage
function loadStockSyncSettings() {
	try {
		const saved = localStorage.getItem('pos_stock_sync_settings')
		if (saved) {
			const parsed = JSON.parse(saved)
			stockSyncEnabled.value = parsed.enabled ?? false
			stockSyncIntervalSeconds.value = parsed.intervalSeconds ?? 60
		}
	} catch (error) {
		log.error('Failed to load stock sync settings:', error)
	}
}

// Save stock sync settings to localStorage
function saveStockSyncSettings() {
	try {
		localStorage.setItem('pos_stock_sync_settings', JSON.stringify({
			enabled: stockSyncEnabled.value,
			intervalSeconds: stockSyncIntervalSeconds.value
		}))
	} catch (error) {
		log.error('Failed to save stock sync settings:', error)
	}
}

// Update stock sync status
async function updateStockSyncStatus() {
	try {
		const status = await offlineWorker.getStockSyncStatus()
		stockSyncStatus.value = status
	} catch (error) {
		log.error('Failed to get stock sync status:', error)
	}
}

// Apply stock sync configuration to worker
async function applyStockSyncConfig() {
	try {
		const intervalMs = stockSyncIntervalSeconds.value * 1000

		if (stockSyncEnabled.value) {
			// Configure and start sync
			await offlineWorker.configureStockSync({
				intervalMs
			})
			await offlineWorker.startStockSync()
		} else {
			// Stop sync
			await offlineWorker.stopStockSync()
		}

		// Update status
		await updateStockSyncStatus()

		// Save to localStorage
		saveStockSyncSettings()

		// Emit sync configuration change event
		emitStockSyncConfigured({
			enabled: stockSyncEnabled.value,
			intervalMs: intervalMs
		})
	} catch (error) {
		log.error('Failed to apply stock sync config:', error)
	}
}

// Format sync time for display
function formatSyncTime(timestamp) {
	if (!timestamp) return __('Never')

	const now = Date.now()
	const diff = now - timestamp

	if (diff < 60000) {
		return __('{0}s ago', [Math.floor(diff / 1000)])
	} else if (diff < 3600000) {
		return __('{0}m ago', [Math.floor(diff / 60000)])
	} else {
		const date = new Date(timestamp)
		return date.toLocaleTimeString()
	}
}

// Watch for changes and apply
watch(stockSyncEnabled, () => {
	applyStockSyncConfig()
})

watch(stockSyncIntervalSeconds, () => {
	if (stockSyncEnabled.value) {
		applyStockSyncConfig()
	}
})

// Lifecycle hooks
onMounted(async () => {
	// Load settings
	loadStockSyncSettings()

	// Update status initially
	await updateStockSyncStatus()

	// Poll status every 5 seconds
	const statusInterval = setInterval(() => {
		updateStockSyncStatus()
	}, 5000)

	// Cleanup on unmount
	onUnmounted(() => {
		clearInterval(statusInterval)
	})
})
</script>
