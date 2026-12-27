<template>
	<Teleport to="body">
		<div
			v-if="show"
			ref="page"
			class="pagex deskx docs"
			role="dialog"
			:aria-label="__('Invoice Management')"
			tabindex="-1"
		>
			<header class="deskx__bar">
				<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Back')" @click="goBack">
					<WaIcon name="chevronEnd" class="desk-fwd desk-back" />
				</button>
				<div class="deskx__t">
					<h1>{{ __('Invoices') }}</h1>
					<small>{{ headNote }}</small>
				</div>
				<button
					type="button"
					class="btn"
					:class="{ 'btn--icon': isMobile }"
					:disabled="loading"
					:aria-label="__('Refresh')"
					@click="refreshCurrentTab"
				>
					<WaIcon name="sync" :class="{ 'is-spin': loading }" /><span v-if="!isMobile">{{ __('Refresh') }}</span>
				</button>
			</header>

			<div class="inv">
				<section class="panel inv-list" :aria-label="currentTabLabel">
					<nav class="sy-tabs docs-tabs" role="tablist" :aria-label="__('Tabs')">
						<button
							v-for="tab in tabs"
							:key="tab.id"
							type="button"
							role="tab"
							:aria-selected="activeTab === tab.id"
							@click="activeTab = tab.id"
						>
							{{ tab.label }}<span v-if="tab.badge() > 0" class="docs-n num" :class="{ 'is-wn': tab.id === 'partial' }">{{ tab.badge() }}</span>
						</button>
					</nav>

					<InvoiceFilters
						ref="filtersRef"
						:search-only="activeTab !== 'history'"
						:unique-customers="invoiceFilters.uniqueCustomers.value"
						:unique-products="invoiceFilters.uniqueProducts.value"
						:filter-stats="historyStats"
					/>

					<template v-if="activeTab === 'partial'">
						<div class="docs-segs docs-segs--row">
							<div class="seg inv-seg" role="group" :aria-label="__('Status')">
								<button
									v-for="option in unpaidOptions"
									:key="option.id"
									type="button"
									:class="{ 'is-on': unpaidFilter === option.id }"
									:aria-pressed="unpaidFilter === option.id"
									@click="unpaidFilter = option.id"
								>{{ option.label }}</button>
							</div>
						</div>
						<div v-if="filteredUnpaidSummary.count > 0" class="docs-due">
							<span>{{ __('Outstanding Payments') }}</span>
							<b class="num">{{ formatCurrency(filteredUnpaidSummary.total_outstanding) }}</b>
							<small>{{ __('{0} paid', [formatCurrency(filteredUnpaidSummary.total_paid)]) }}</small>
						</div>
						<p v-if="isOffline()" class="docs-note docs-note--wn">
							<WaIcon name="wifioff" />
							<span><b>{{ __('You are offline') }}</b> {{ __('Payments cannot be added while offline. Connect to the internet to add payments.') }}</span>
						</p>
					</template>

					<div ref="rowsRef" class="inv-rows" role="listbox" tabindex="0" :aria-label="currentTabLabel">
						<LoadingSpinner v-if="loading && activeTab === 'partial' && !rows.length" :text="__('Loading {0}...', [currentTabLabel])" />
						<div v-else-if="!rows.length" class="inv-empty">
							<WaIcon :name="filterStore.searchTerm ? 'search' : emptyState.icon" size="lg" />
							<p><b>{{ filterStore.searchTerm ? __('No invoices found') : emptyState.title }}</b></p>
							<p v-if="emptyState.text && !filterStore.searchTerm">{{ emptyState.text }}</p>
						</div>
						<div
							v-for="row in rows"
							:key="row.key"
							class="inv-row"
							:class="{ 'is-on': row.key === selectedKey, 'is-ret': row.isReturn }"
							role="option"
							:aria-selected="row.key === selectedKey"
							@click="openRow(row)"
							@dblclick="onRowDouble(row)"
						>
							<div class="inv-row__id"><b class="num">{{ row.label }}</b><small class="num">{{ row.time }}</small></div>
							<div class="inv-row__who"><b>{{ row.customer }}</b><small>{{ row.sub }}</small></div>
							<div class="inv-row__total"><b class="num">{{ formatCurrency(row.total) }}</b></div>
							<div class="inv-row__tags"><span v-if="row.badge" class="badge" :class="row.badge.tone">{{ row.badge.text }}</span></div>
						</div>
					</div>

					<div v-if="!isMobile" class="inv-foot">
						<span><kbd class="kbd">↑ ↓</kbd> {{ __('Move') }}</span>
						<span v-if="activeTab === 'drafts'"><kbd class="kbd">Enter</kbd> {{ __('Continue sale') }}</span>
						<span v-else-if="settingsStore.allowPrintPreviousInvoices"><kbd class="kbd">P</kbd> {{ __('Print') }}</span>
						<span><kbd class="kbd">Esc</kbd> {{ __('Back') }}</span>
					</div>
				</section>

				<section class="panel inv-detail" aria-live="polite">
					<div v-if="!selectedRow" class="inv-empty">
						<WaIcon name="receipt" size="lg" />
						<p>{{ __('Choose an invoice to see its details') }}</p>
					</div>

					<template v-else>
						<div class="panel__head inv-dhead">
							<div class="inv-head">
								<span class="inv-tile" :class="{ 'inv-tile--ret': selectedRow.isReturn }"><WaIcon :name="selectedRow.isReturn ? 'back' : 'receipt'" size="md" /></span>
								<div>
									<h2 class="panel__title"><span>{{ detailTitle }}</span> <span v-if="activeTab !== 'drafts'" class="num">{{ selectedRow.key }}</span></h2>
									<span class="panel__note">{{ __('{0} items', [detail.items?.length || selectedRow.itemCount || 0]) }}</span>
								</div>
							</div>
							<div v-if="selectedRow.badge" class="inv-badges"><span class="badge" :class="selectedRow.badge.tone">{{ selectedRow.badge.text }}</span></div>
						</div>

						<!-- Keyed: a new invoice starts scrolled to the top -->
						<div :key="selectedRow.key" class="docs-body">
							<InvoiceDetailBody
								:invoice="detail"
								:currency="currency"
								:complete="activeTab !== 'drafts' && Boolean(fullDetails[selectedRow.key])"
								:empty-text="detailLoading ? __('Loading...') : __('Items are shown when you are online')"
								@open-invoice="openOriginal"
							/>
						</div>

						<div class="inv-acts">
							<template v-if="activeTab === 'drafts'">
								<button type="button" class="btn btn--pri docs-main" @click="$emit('load-draft', selectedRow.raw)">
									<WaIcon name="cart" /><span>{{ __('Continue sale') }}</span><kbd class="kbd kbd--on-dark">Enter</kbd>
								</button>
								<button type="button" class="btn btn--danger" @click="$emit('delete-draft', selectedRow.raw.draft_id)">
									<WaIcon name="trash" /><span>{{ __('Delete draft') }}</span>
								</button>
							</template>
							<template v-else>
								<button
									v-if="canPay"
									type="button"
									class="btn btn--pri docs-main"
									:disabled="loadingInvoiceDetails || isOffline()"
									:title="isOffline() ? __('Payments cannot be added while offline') : undefined"
									@click="selectInvoiceForPayment(selectedRow.raw)"
								>
									<WaIcon name="cash" /><span>{{ __('Add Payment') }}</span>
								</button>
								<button
									v-if="canReturn"
									type="button"
									class="btn"
									:class="canPay ? '' : 'btn--pri docs-main'"
									:disabled="isOffline()"
									:title="isOffline() ? __('Returns need internet') : undefined"
									@click="openReturn(selectedRow.raw)"
								>
									<WaIcon name="back" /><span>{{ __('Return') }}</span>
								</button>
								<button v-if="canPrint" type="button" class="btn" @click="$emit('print-invoice', selectedRow.raw)">
									<WaIcon name="print" /><span>{{ __('Print') }}</span><kbd class="kbd">P</kbd>
								</button>
							</template>
						</div>
					</template>
				</section>
			</div>
		</div>
	</Teleport>

	<!-- Payment Dialog -->
	<PaymentDialog
		v-model="showPaymentDialog"
		:grand-total="selectedInvoice?.outstanding_amount || 0"
		:items="selectedInvoice?.items || []"
		:customer="selectedInvoice?.customer_name || selectedInvoice?.customer"
		:pos-profile="posProfile"
		:currency="currency"
		:is-offline="false"
		:allow-partial-payment="true"
		@payment-completed="handlePaymentCompleted"
	/>

	<ReturnInvoiceDialog
		v-model="showReturnDialog"
		:pos-profile="posProfile"
		:pos-opening-shift="posOpeningShift"
		:currency="currency"
		:preselected-invoice="invoiceForReturn"
		@return-created="handleReturnCreated"
	/>
</template>

<script setup>
import LoadingSpinner from "@/components/common/LoadingSpinner.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import InvoiceDetailBody from "@/components/invoices/InvoiceDetailBody.vue"
import InvoiceFilters from "@/components/invoices/InvoiceFilters.vue"
import { canPrintInvoice, statusTone, usePageLayer } from "@/components/invoices/docs"
import PaymentDialog from "@/components/sale/PaymentDialog.vue"
import ReturnInvoiceDialog from "@/components/sale/ReturnInvoiceDialog.vue"
import { useDisplay } from "@/composables/useDisplay"
import { useInvoiceFilters } from "@/composables/useInvoiceFilters"
import { useInvoiceFiltersStore } from "@/stores/invoiceFilters"
import { usePOSSettingsStore } from "@/stores/posSettings"
import { usePOSUIStore } from "@/stores/posUI"
import { DEFAULT_CURRENCY, formatCurrency as formatCurrencyUtil } from "@/utils/currency"
import { useFormatters } from "@/composables/useFormatters"
import { useToast } from "@/composables/useToast"
import { call } from "frappe-ui"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { isOffline } from "@/utils/offline/offlineState"
import {
	cacheUnpaidInvoices,
	getCachedUnpaidInvoices,
	cacheUnpaidSummary,
	getCachedUnpaidSummary,
} from "@/utils/offline/sync"
import { logger } from "@/utils/logger"

const log = logger.create("InvoiceManagement")
const { showSuccess, showError } = useToast()
const { formatDate, formatTime } = useFormatters()
const { isMobile, isTouch } = useDisplay()
const settingsStore = usePOSSettingsStore()
const uiStore = usePOSUIStore()


const props = defineProps({
	modelValue: Boolean,
	posProfile: String,
	posOpeningShift: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
	// Pass in data from parent stores
	historyInvoices: {
		type: Array,
		default: () => [],
	},
	draftInvoices: {
		type: Array,
		default: () => [],
	},
})

const emit = defineEmits([
	"update:modelValue",
	"view-invoice",
	"print-invoice",
	"load-draft",
	"delete-draft",
	"refresh-history",
	"return-created",
])

const show = ref(props.modelValue)
const loading = ref(false)
const activeTab = ref("history")

// Initialize filter store and composable
const filterStore = useInvoiceFiltersStore()

// Create a computed ref for history invoices to use with filter composable
const historyInvoicesRef = computed(() => props.historyInvoices)
const invoiceFilters = useInvoiceFilters(historyInvoicesRef)

// Unpaid invoices data
const unpaidInvoices = ref([])
const unpaidFilter = ref("all") // "all", "partial", "unpaid"
const unpaidSummary = ref({
	count: 0,
	total_outstanding: 0,
	total_paid: 0,
})
const selectedInvoice = ref(null)
const showPaymentDialog = ref(false)

// Filtered unpaid invoices based on payment amounts
const filteredUnpaidInvoices = computed(() => {
	if (unpaidFilter.value === "partial") {
		// Partially paid: status is 'Partly Paid' only
		return unpaidInvoices.value.filter((inv) => inv.status === 'Partly Paid')
	}
	if (unpaidFilter.value === "unpaid") {
		// Totally unpaid: status is 'Unpaid'
		return unpaidInvoices.value.filter((inv) => inv.status === 'Unpaid')
	}
	if (unpaidFilter.value === "overdue") {
		// Overdue: invoice status is Overdue
		return unpaidInvoices.value.filter((inv) => inv.status === 'Overdue')
	}
	return unpaidInvoices.value // "all"
})

// Filtered summary based on selected filter
const filteredUnpaidSummary = computed(() => {
	const filtered = filteredUnpaidInvoices.value

	return {
		count: filtered.length,
		total_outstanding: filtered.reduce(
			(sum, inv) => sum + (inv.outstanding_amount || 0),
			0,
		),
		total_paid: filtered.reduce((sum, inv) => sum + (inv.paid_amount || 0), 0),
	}
})

// Return invoices (filtered from history)
const returnInvoices = computed(() => {
	const allInvoices = Array.isArray(props.historyInvoices)
		? props.historyInvoices
		: []
	return allInvoices.filter((inv) => inv.is_return)
})

// Filtered history using the composable (exclude returns, show in separate tab)
const filteredHistoryInvoices = computed(() => {
	// Filter out return invoices, then apply all filters from the store
	const allInvoices = Array.isArray(props.historyInvoices)
		? props.historyInvoices
		: []
	const nonReturnInvoices = allInvoices.filter((inv) => !inv.is_return)

	// Use the filter composable with non-return invoices
	const tempInvoicesRef = computed(() => nonReturnInvoices)
	const tempFilters = useInvoiceFilters(tempInvoicesRef)

	return tempFilters.filteredInvoices.value
})

// Tabs configuration
const tabs = computed(() => [
	{ id: "history", label: __("Invoices"), badge: () => filteredHistoryInvoices.value.length },
	{ id: "partial", label: __("Unpaid"), badge: () => unpaidInvoices.value.length },
	{ id: "drafts", label: __("Drafts"), badge: () => props.draftInvoices.length },
	{ id: "returns", label: __("Returns"), badge: () => returnInvoices.value.length },
])

const currentTabLabel = computed(() => {
	return tabs.value.find((t) => t.id === activeTab.value)?.label || ""
})

const unpaidOptions = computed(() => {
	const count = (status) => unpaidInvoices.value.filter((inv) => inv.status === status).length
	return [
		{ id: "all", label: __("All ({0})", [unpaidInvoices.value.length]) },
		{ id: "partial", label: __("Partially Paid ({0})", [count("Partly Paid")]) },
		{ id: "unpaid", label: __("Unpaid ({0})", [count("Unpaid")]) },
		{ id: "overdue", label: __("Overdue ({0})", [count("Overdue")]) },
	]
})

const historyStats = computed(() => ({
	filtered: filteredHistoryInvoices.value.length,
	total: props.historyInvoices.length - returnInvoices.value.length,
}))

const headNote = computed(() => {
	const sales = filteredHistoryInvoices.value
	const total = sales.reduce((sum, inv) => sum + (inv.grand_total || 0), 0)
	return `${__("{0} invoices", [sales.length])} · ${formatCurrency(total)}`
})

const emptyState = computed(
	() =>
		({
			partial: { icon: "tick", title: __("No Unpaid Invoices"), text: __("All invoices are fully paid") },
			drafts: { icon: "pause", title: __("No draft invoices"), text: __("Save invoices as drafts to continue later") },
			returns: { icon: "back", title: __("No return invoices"), text: __("Return invoices will appear here") },
		})[activeTab.value] || { icon: "receipt", title: __("No invoices found"), text: "" },
)

// --- List rows: one shape for the four tabs ---------------------------------
/** On the narrow phone row: the time for today, the date for older ones */
function rowTime(date, time) {
	const day = formatDate(date)
	if (!isMobile.value) return `${day} ${time}`
	return day === formatDate(new Date()) ? time : day
}

function invoiceRow(invoice, sub) {
	return {
		key: invoice.name,
		label: invoice.name,
		time: rowTime(invoice.posting_date, formatTime(invoice.posting_time)),
		customer: invoice.customer_name || invoice.customer,
		sub,
		total: invoice.grand_total,
		itemCount: invoice.items?.length,
		badge: { tone: statusTone(invoice), text: __(invoice.status) },
		isReturn: false,
		raw: invoice,
	}
}

function draftRow(draft) {
	const created = draft.created_at ? new Date(draft.created_at) : null
	return {
		key: String(draft.draft_id),
		// The draft id is a long random code: the cashier knows it by customer and time
		label: __("Draft"),
		time: created ? rowTime(created, created.toTimeString().slice(0, 5)) : "",
		customer: draft.customer?.customer_name || draft.customer?.name || draft.customer || __("Walk-in Customer"),
		sub: (draft.items || []).map((item) => `${item.item_name} (${item.quantity || item.qty})`).join("، "),
		total: calculateDraftTotal(draft.items),
		itemCount: draft.items?.length,
		badge: null,
		isReturn: false,
		raw: draft,
	}
}

const rows = computed(() => {
	if (activeTab.value === "history") {
		return filteredHistoryInvoices.value.map((inv) => invoiceRow(inv, __("{0} items", [inv.items?.length || 0])))
	}
	let list
	if (activeTab.value === "partial") {
		list = filteredUnpaidInvoices.value.map((inv) => ({
			...invoiceRow(inv, __("{0} paid", [formatCurrency(inv.paid_amount)])),
			total: inv.outstanding_amount,
		}))
	} else if (activeTab.value === "drafts") {
		list = props.draftInvoices.map(draftRow)
	} else {
		list = returnInvoices.value.map((inv) => ({
			...invoiceRow(inv, inv.return_against ? __("Against: {0}", [inv.return_against]) : ""),
			total: -Math.abs(inv.grand_total),
			badge: { tone: "badge--dg", text: __("Return") },
			isReturn: true,
		}))
	}
	const term = filterStore.searchTerm?.trim().toLowerCase()
	if (!term) return list
	return list.filter((row) => row.key.toLowerCase().includes(term) || String(row.customer || "").toLowerCase().includes(term))
})

// --- Selected invoice -------------------------------------------------------
const page = ref(null)
const rowsRef = ref(null)
const filtersRef = ref(null)
const selectedKey = ref(null)
const detailOpen = ref(false) // phone: the detail page covers the list
const fullDetails = ref({}) // get_invoice replies of this visit
const detailLoading = ref(false)
let detailTimer = null

const selectedRow = computed(() => rows.value.find((row) => row.key === selectedKey.value) || null)

const detailTitle = computed(() => {
	if (activeTab.value === "drafts") return __("Draft")
	return selectedRow.value?.isReturn ? __("Return") : __("Invoice")
})

const detail = computed(() => {
	const row = selectedRow.value
	if (!row) return {}
	if (activeTab.value === "drafts") {
		const created = row.raw.created_at ? new Date(row.raw.created_at) : null
		return {
			customer_name: row.customer,
			posting_date: created,
			posting_time: created?.toTimeString(),
			items: (row.raw.items || []).map((item) => ({ ...item, amount: (item.quantity || item.qty || 0) * (item.rate || 0) })),
			grand_total: row.total,
		}
	}
	const full = fullDetails.value[row.key]
	// The unpaid list knows the date and source of every payment
	const payments = activeTab.value === "partial" ? row.raw.payments : undefined
	return { ...row.raw, ...full, ...(payments?.length ? { payments } : {}) }
})

const canPay = computed(() => !selectedRow.value.isReturn && selectedRow.value.raw.outstanding_amount > 0)
const canReturn = computed(
	() =>
		settingsStore.allowReturn &&
		detail.value.docstatus === 1 &&
		!detail.value.is_return &&
		detail.value.status !== "Credit Note Issued",
)
const canPrint = computed(() => canPrintInvoice(selectedRow.value.raw.name, settingsStore, uiStore))

function loadDetail() {
	clearTimeout(detailTimer)
	detailLoading.value = false
	const name = selectedRow.value?.raw.name
	if (!show.value || !name || activeTab.value === "drafts" || fullDetails.value[name] || isOffline()) return
	if (isMobile.value && !detailOpen.value) return
	detailLoading.value = true
	// Moving fast with the arrows only loads the invoice it stops on
	detailTimer = setTimeout(async () => {
		try {
			const result = await call("pos_next.api.invoices.get_invoice", { invoice_name: name })
			if (result) fullDetails.value = { ...fullDetails.value, [name]: result }
		} catch (error) {
			// The list row still shows the main figures
			log.error("Error loading invoice details:", error)
		} finally {
			if (selectedKey.value === name) detailLoading.value = false
		}
	}, 120)
}

function setPhonePage(open) {
	if (open) document.documentElement.dataset.page = "open"
	else delete document.documentElement.dataset.page
}

function openRow(row) {
	selectedKey.value = row.key
	if (isMobile.value) detailOpen.value = true
}

function onRowDouble(row) {
	if (activeTab.value === "drafts") emit("load-draft", row.raw)
}

function openOriginal(name) {
	const listed = filteredHistoryInvoices.value.some((inv) => inv.name === name)
	if (!listed) return emit("view-invoice", { name })
	activeTab.value = "history"
	filterStore.searchTerm = ""
	nextTick(() => (selectedKey.value = name))
}

function move(step) {
	if (!rows.value.length) return
	const at = rows.value.findIndex((row) => row.key === selectedKey.value)
	selectedKey.value = rows.value[Math.min(rows.value.length - 1, Math.max(0, at + step))].key
	nextTick(() => rowsRef.value?.querySelector(".inv-row.is-on")?.scrollIntoView({ block: "nearest" }))
}

function goBack() {
	if (detailOpen.value) detailOpen.value = false
	else handleClose()
}

usePageLayer(() => show.value, page, (event) => {
	const { target, key } = event
	const inField = target.matches?.("input, select, textarea")
	const plain = !event.ctrlKey && !event.altKey && !event.metaKey
	if (key === "Escape") {
		event.preventDefault()
		if (!detailOpen.value && filterStore.searchTerm) filterStore.searchTerm = ""
		else goBack()
	} else if (!plain || (inField && target.type !== "search")) {
		return
	} else if (key === "ArrowDown" || key === "ArrowUp") {
		event.preventDefault()
		move(key === "ArrowDown" ? 1 : -1)
	} else if (key === "/" && !inField) {
		event.preventDefault()
		filtersRef.value?.focus()
	} else if (event.code === "KeyP" && !inField && selectedRow.value && activeTab.value !== "drafts" && canPrint.value) {
		event.preventDefault()
		emit("print-invoice", selectedRow.value.raw)
	} else if (key === "Enter" && activeTab.value === "drafts" && selectedRow.value && !target.closest?.("button")) {
		event.preventDefault()
		emit("load-draft", selectedRow.value.raw)
	}
})

// Desktop shows the first invoice at once; the choice survives a refresh
watch(
	rows,
	(list) => {
		if (list.some((row) => row.key === selectedKey.value)) return
		selectedKey.value = list[0]?.key ?? null
		detailOpen.value = false
	},
	{ immediate: true },
)
watch([selectedKey, activeTab, detailOpen, show], loadDetail)
watch(detailOpen, setPhonePage)
watch(activeTab, () => (detailOpen.value = false))
watch(show, async (open) => {
	detailOpen.value = false
	if (!open) return
	fullDetails.value = {}
	await nextTick()
	if (!isMobile.value && !isTouch.value) filtersRef.value?.focus()
})
onBeforeUnmount(() => {
	clearTimeout(detailTimer)
	if (detailOpen.value) setPhonePage(false)
})

// --- Return of the selected invoice -----------------------------------------
const showReturnDialog = ref(false)
const invoiceForReturn = ref(null)

function openReturn(invoice) {
	invoiceForReturn.value = invoice
	showReturnDialog.value = true
}

watch(showReturnDialog, (open) => {
	if (!open) invoiceForReturn.value = null
})

function handleReturnCreated(returnInvoice) {
	fullDetails.value = {}
	loadUnpaidInvoices()
	loadUnpaidSummary()
	emit("refresh-history")
	emit("return-created", returnInvoice)
}

// Watchers
watch(
	() => props.modelValue,
	(val) => {
		show.value = val
		if (val) {
			loadUnpaidInvoices()
			loadUnpaidSummary()
			// Also request history refresh if we don't have data
			if (props.historyInvoices.length === 0) {
				emit("refresh-history")
			}
		}
	},
)

watch(show, (val) => {
	emit("update:modelValue", val)
})

// Watch for tab changes to emit refresh event for history/returns tabs
watch(activeTab, (newTab) => {
	// Always emit refresh event when switching to history or returns tabs
	// This ensures up-to-date outstanding amounts and invoice data
	if (newTab === "history" || newTab === "returns") {
		emit("refresh-history")
	} else if (newTab === "partial") {
		// Refresh unpaid invoices when switching to partial tab
		loadUnpaidInvoices()
		loadUnpaidSummary()
	}
})

// Methods
function handleClose() {
	show.value = false
}

async function refreshCurrentTab() {
	fullDetails.value = {}
	loadDetail()
	if (activeTab.value === "partial") {
		await Promise.all([loadUnpaidInvoices(), loadUnpaidSummary()])
	} else if (activeTab.value === "history") {
		// Request parent to refresh history data
		emit("refresh-history")
	} else if (activeTab.value === "drafts") {
		// Drafts are passed from parent, emit event if needed
		emit("refresh-history")
	} else if (activeTab.value === "returns") {
		// Returns would also need a refresh
		emit("refresh-history")
	}
}

async function loadUnpaidInvoices() {
	if (!props.posProfile) return

	// Start loading immediately - show skeleton while fetching
	loading.value = true

	// Load cached data immediately for instant display
	try {
		const cachedInvoices = await getCachedUnpaidInvoices(props.posProfile, {
			limit: 100,
		})
		if (cachedInvoices && cachedInvoices.length > 0) {
			unpaidInvoices.value = cachedInvoices
			loading.value = false // Hide skeleton once we have cached data
			log.debug("Loaded", cachedInvoices.length, "unpaid invoices from cache (instant)")
		}
	} catch (cacheError) {
		log.debug("No cached unpaid invoices available")
	}

	// If offline, we're done - use only cached data
	if (isOffline()) {
		log.info("Offline mode - using cached unpaid invoices")
		loading.value = false
		return
	}

	// Fetch fresh data from server in background
	try {
		const result = await call(
			"pos_next.api.partial_payments.get_unpaid_invoices",
			{
				pos_profile: props.posProfile,
				pos_opening_shift: props.posOpeningShift,
				limit: 100,
			},
		)

		unpaidInvoices.value = result || []

		// Cache for offline use
		if (result && result.length > 0) {
			cacheUnpaidInvoices(result, props.posProfile)
		}
	} catch (error) {
		log.error("Error loading unpaid invoices:", error)

		// If we already have cached data, don't show error
		if (unpaidInvoices.value.length === 0) {
			showError(error.message || __("Failed to load unpaid invoices"))
		}
	} finally {
		loading.value = false
	}
}

async function loadUnpaidSummary() {
	if (!props.posProfile) return

	// Load cached summary immediately for instant display
	try {
		const cachedSummary = await getCachedUnpaidSummary(props.posProfile)
		if (cachedSummary && (cachedSummary.count > 0 || cachedSummary.total_outstanding > 0)) {
			unpaidSummary.value = cachedSummary
			log.debug("Loaded unpaid summary from cache (instant)")
		}
	} catch (cacheError) {
		log.debug("No cached unpaid summary available")
	}

	// If offline, we're done - use only cached data
	if (isOffline()) {
		log.info("Offline mode - using cached unpaid summary")
		return
	}

	// Fetch fresh summary from server in background
	try {
		const result = await call(
			"pos_next.api.partial_payments.get_unpaid_summary",
			{
				pos_profile: props.posProfile,
			},
		)

		unpaidSummary.value = result || {
			count: 0,
			total_outstanding: 0,
			total_paid: 0,
		}

		// Cache for offline use
		if (result) {
			cacheUnpaidSummary(result, props.posProfile)
		}
	} catch (error) {
		log.error("Error loading summary:", error)
		// If we already have cached data, don't show any error - silent fail
	}
}

const loadingInvoiceDetails = ref(false)

async function selectInvoiceForPayment(invoice) {
	loadingInvoiceDetails.value = true
	try {
		// Fetch full invoice details including items for the payment dialog
		const details = await call("pos_next.api.partial_payments.get_partial_payment_details", {
			invoice_name: invoice.name,
		})
		selectedInvoice.value = details
		showPaymentDialog.value = true
	} catch (error) {
		log.error("Error loading invoice details:", error)
		// Fallback to basic invoice data
		selectedInvoice.value = invoice
		showPaymentDialog.value = true
	} finally {
		loadingInvoiceDetails.value = false
	}
}

async function handlePaymentCompleted(paymentData) {
	if (!selectedInvoice.value) return

	try {
		await call("pos_next.api.partial_payments.add_payment_to_partial_invoice", {
			invoice_name: selectedInvoice.value.name,
			payments: paymentData.payments,
		})

		showSuccess(__("Payment added successfully"))
		fullDetails.value = {}
		loadDetail()

		// Reload invoices and summary for partial tab
		await loadUnpaidInvoices()
		await loadUnpaidSummary()

		// Also refresh history data to show updated outstanding amounts
		emit("refresh-history")

		selectedInvoice.value = null
	} catch (error) {
		console.error("Error adding payment:", error)
		showError(error.message || __("Failed to add payment"))
	}
}

function formatCurrency(amount) {
	return formatCurrencyUtil(Number.parseFloat(amount || 0), props.currency)
}

function calculateDraftTotal(items) {
	if (!items || items.length === 0) return 0
	return items.reduce(
		(sum, item) => sum + (item.quantity || item.qty || 0) * (item.rate || 0),
		0,
	)
}

// Lifecycle
onMounted(() => {
	// Load saved filter presets from localStorage
	filterStore.loadSavedFiltersFromStorage()

	if (show.value) {
		loadUnpaidInvoices()
		loadUnpaidSummary()
	}
})
</script>
