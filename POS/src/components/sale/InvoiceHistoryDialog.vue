<template>
	<WaDialog v-model="show" raw class="docs-dlg docs-dlg--list" :aria-label="__('Invoice History')">
		<template #default="{ close }">
			<header class="dlg__head">
				<h2 class="dlg__title">{{ __('Invoice History') }}</h2>
				<button
					type="button"
					class="btn btn--ghost btn--icon docs-end"
					:disabled="invoicesResource.loading"
					:aria-label="__('Refresh')"
					:title="__('Refresh')"
					@click="loadInvoices"
				><WaIcon name="sync" :class="{ 'is-spin': invoicesResource.loading }" /></button>
				<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Close')" @click="close"><WaIcon name="x" /></button>
			</header>
			<div class="inv-tools">
				<label class="field">
					<WaIcon name="search" />
					<input
						v-model="searchTerm"
						type="search"
						autocomplete="off"
						:data-autofocus="isMobile ? undefined : ''"
						:placeholder="__('Search by invoice number or customer...')"
						:aria-label="__('Search by invoice number or customer...')"
					/>
				</label>
			</div>

			<div class="inv-rows">
				<LoadingSpinner v-if="invoicesResource.loading && !isLoadingMore" :text="__('Loading invoices...')" />
				<div v-else-if="filteredInvoices.length === 0" class="inv-empty">
					<WaIcon name="receipt" size="lg" />
					<p>{{ __('No invoices found') }}</p>
				</div>
				<template v-else>
					<div v-for="invoice in filteredInvoices" :key="invoice.name" class="docs-hr" :class="{ 'is-ret': invoice.is_return }">
						<button type="button" class="docs-hr__main" :title="__('View Details')" @click="viewInvoice(invoice)">
							<span class="docs-hr__id"><b class="num">{{ invoice.name }}</b><small class="num">{{ formatDateTime(invoice.posting_date, invoice.posting_time) }}</small></span>
							<span class="docs-hr__who">{{ invoice.customer_name }}</span>
							<span class="badge" :class="invoice.is_return ? 'badge--dg' : statusTone(invoice)">{{ invoice.is_return ? __('Return') : __(invoice.status) }}</span>
							<b class="num docs-hr__sum">{{ formatCurrency(invoice.grand_total) }}</b>
						</button>
						<span class="docs-hr__acts">
							<button
								v-if="canCreateReturn(invoice)"
								type="button"
								class="btn btn--ghost btn--icon"
								:title="__('Create Return')"
								:aria-label="`${__('Create Return')} ${invoice.name}`"
								@click="openReturnModal(invoice)"
							><WaIcon name="back" /></button>
							<button
								v-if="canPrintInvoice(invoice.name, settingsStore, uiStore)"
								type="button"
								class="btn btn--ghost btn--icon"
								:title="__('Print')"
								:aria-label="`${__('Print')} ${invoice.name}`"
								@click="printInvoice(invoice)"
							><WaIcon name="print" /></button>
						</span>
					</div>
					<button v-if="hasMore" type="button" class="btn docs-more" :disabled="invoicesResource.loading" @click="loadMore">
						{{ __('Load More') }}
					</button>
				</template>
			</div>
		</template>
	</WaDialog>

	<!-- Return Invoice Dialog -->
	<ReturnInvoiceDialog
		v-model="showReturnDialog"
		:pos-profile="posProfile"
		:pos-opening-shift="posOpeningShift"
		:currency="currency"
		:preselected-invoice="selectedInvoiceForReturn"
		@return-created="handleReturnCreated"
	/>
</template>

<script setup>
import LoadingSpinner from "@/components/common/LoadingSpinner.vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { canPrintInvoice, statusTone } from "@/components/invoices/docs"
import { useDisplay } from "@/composables/useDisplay"
import { useFormatters } from "@/composables/useFormatters"
import { useToast } from "@/composables/useToast"
import {
	DEFAULT_CURRENCY,
	DEFAULT_LOCALE,
	formatCurrency as formatCurrencyUtil,
} from "@/utils/currency"
import { createResource } from "frappe-ui"
import { computed, ref, watch } from "vue"
import ReturnInvoiceDialog from "./ReturnInvoiceDialog.vue"
import { usePOSSettingsStore } from "@/stores/posSettings"
import { usePOSUIStore } from "@/stores/posUI"

const { showError } = useToast()
const settingsStore = usePOSSettingsStore()
const uiStore = usePOSUIStore()
const { isMobile } = useDisplay()
const { formatTime } = useFormatters()

const props = defineProps({
	modelValue: Boolean,
	posProfile: String,
	posOpeningShift: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
})

function formatCurrency(amount) {
	return formatCurrencyUtil(Number.parseFloat(amount || 0), props.currency)
}

const emit = defineEmits([
	"update:modelValue",
	"create-return",
	"view-invoice",
	"print-invoice",
	"return-created",
])

const show = ref(props.modelValue)
const invoices = ref([])
const searchTerm = ref("")
const page = ref(0)
const pageSize = 20
const hasMore = ref(true)

// Return dialog state
const showReturnDialog = ref(false)
const selectedInvoiceForReturn = ref(null)

// Track if we're loading more (appending) vs fresh load (replacing)
const isLoadingMore = ref(false)

// Create resource for loading invoices
const invoicesResource = createResource({
	url: "frappe.client.get_list",
	makeParams() {
		return {
			doctype: settingsStore.invoiceType || "Sales Invoice",
			filters: {
				...(settingsStore.invoiceType === "Sales Invoice" && { is_pos: 1 }),
				...(props.posProfile && { pos_profile: props.posProfile }),
				...(!settingsStore.allowAccessToPreviousInvoices && props.posOpeningShift && { posa_pos_opening_shift: props.posOpeningShift }),
			},
			fields: [
				"name",
				"customer",
				"customer_name",
				"posting_date",
				"posting_time",
				"grand_total",
				"status",
				"docstatus",
				"is_return",
			],
			order_by: "modified desc",
			start: page.value * pageSize,
			page_length: pageSize,
		}
	},
	auto: false,
	onSuccess(data) {
		if (data && Array.isArray(data)) {
			const newInvoices = data.map((inv) => ({
				...inv,
				items_count: 0,
			}))

			if (isLoadingMore.value) {
				// Append to existing list
				invoices.value = [...invoices.value, ...newInvoices]
			} else {
				// Replace the list
				invoices.value = newInvoices
			}

			// Check if there are more results
			hasMore.value = data.length === pageSize
			isLoadingMore.value = false
		}
	},
	onError(error) {
		console.error("Error loading invoices:", error)
		showError(__("Failed to load invoices"))
		isLoadingMore.value = false
	},
})

watch(
	() => props.modelValue,
	(val) => {
		show.value = val
		if (val && props.posProfile) {
			invoicesResource.reload()
		}
	},
)

watch(show, (val) => {
	emit("update:modelValue", val)
})

// Clear selected invoice when return dialog closes
watch(showReturnDialog, (val) => {
	if (!val) {
		selectedInvoiceForReturn.value = null
	}
})

const filteredInvoices = computed(() => {
	if (!searchTerm.value) return invoices.value

	const term = searchTerm.value.toLowerCase()
	return invoices.value.filter(
		(inv) =>
			inv.name.toLowerCase().includes(term) ||
			inv.customer_name?.toLowerCase().includes(term),
	)
})

function loadInvoices() {
	if (props.posProfile) {
		// Reset to first page for fresh load
		page.value = 0
		isLoadingMore.value = false
		invoicesResource.reload()
	}
}

function loadMore() {
	page.value++
	isLoadingMore.value = true
	invoicesResource.reload()
}

function viewInvoice(invoice) {
	emit("view-invoice", invoice)
}

function printInvoice(invoice) {
	if (!canPrintInvoice(invoice.name, settingsStore, uiStore)) return
	emit("print-invoice", invoice)
}

function canCreateReturn(invoice) {
	// Can create return if:
	// 1. Returns are allowed in settings
	// 2. Not already a return invoice
	// 3. Status is not "Credit Note Issued" (already has a return)
	return (
		settingsStore.allowReturn &&
		invoice.docstatus === 1 &&
		!invoice.is_return &&
		invoice.status !== "Credit Note Issued"
	)
}

function openReturnModal(invoice) {
	selectedInvoiceForReturn.value = invoice
	showReturnDialog.value = true
}

function handleReturnCreated(returnInvoice) {
	// Refresh the invoice list to show updated statuses
	invoicesResource.reload()
	// Emit the event to parent
	emit("return-created", returnInvoice)
}

function formatDateTime(date, time) {
	const dateStr = new Date(date).toLocaleDateString(DEFAULT_LOCALE, {
		month: "short",
		day: "numeric",
		year: "numeric",
	})
	if (time) {
		return `${dateStr} ${formatTime(time)}`
	}
	return dateStr
}
</script>
