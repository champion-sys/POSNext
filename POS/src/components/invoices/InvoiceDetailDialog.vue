<template>
	<WaDialog v-model="show" raw class="docs-dlg" :aria-label="__('Invoice Details')">
		<template #default="{ close }">
			<header class="dlg__head">
				<div class="inv-head">
					<span class="inv-tile" :class="{ 'inv-tile--ret': invoiceData?.is_return }"><WaIcon :name="invoiceData?.is_return ? 'back' : 'receipt'" size="md" /></span>
					<div>
						<h2 class="dlg__title">{{ invoiceData?.is_return ? __('Return Invoice') : __('Invoice Details') }}</h2>
						<span class="panel__note num">{{ invoiceData?.name || invoiceName }}</span>
					</div>
				</div>
				<span v-if="invoiceData && !invoiceData.is_return && invoiceData.status" class="badge docs-end" :class="statusTone(invoiceData)">{{ __(invoiceData.status) }}</span>
				<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Close')" @click="close"><WaIcon name="x" /></button>
			</header>

			<LoadingSpinner v-if="loading" :text="__('Loading invoice details...')" />
			<div v-else-if="invoiceData" class="docs-body">
				<InvoiceDetailBody :invoice="invoiceData" :currency="currency" :empty-text="__('No items')" @open-invoice="openOther" />
			</div>
			<div v-else class="inv-empty" role="alert">
				<WaIcon name="alert" size="lg" />
				<p>{{ __('Failed to load invoice details') }}</p>
			</div>

			<footer class="dlg__foot">
				<button type="button" class="btn docs-start" @click="close">{{ __('Close') }}</button>
				<button v-if="invoiceData && canPrintInvoice(invoiceData.name, settingsStore, uiStore)" type="button" class="btn btn--pri" @click="handlePrint">
					<WaIcon name="print" /><span>{{ __('Print') }}</span>
				</button>
			</footer>
		</template>
	</WaDialog>
</template>

<script setup>
import LoadingSpinner from "@/components/common/LoadingSpinner.vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import InvoiceDetailBody from "@/components/invoices/InvoiceDetailBody.vue"
import { canPrintInvoice, statusTone } from "@/components/invoices/docs"
import { DEFAULT_CURRENCY } from "@/utils/currency"
import { logger } from "@/utils/logger"
import { hydrateLocalOnlyInvoice, isLocalOnlyInvoiceName } from "@/utils/printInvoice"
import { call } from "frappe-ui"
import { ref, watch } from "vue"
import { usePOSSettingsStore } from "@/stores/posSettings"
import { usePOSUIStore } from "@/stores/posUI"
const settingsStore = usePOSSettingsStore()
const uiStore = usePOSUIStore()

const log = logger.create('InvoiceDetailDialog')

const props = defineProps({
	modelValue: Boolean,
	invoiceName: String,
	posProfile: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
})

const emit = defineEmits(["update:modelValue", "print-invoice"])

const show = ref(props.modelValue)
const loading = ref(false)
const invoiceData = ref(null)

watch(
	() => props.modelValue,
	(val) => {
		show.value = val
		if (val && props.invoiceName) {
			loadInvoiceDetails()
		}
	},
)

watch(show, (val) => {
	emit("update:modelValue", val)
	if (!val) invoiceData.value = null // Clear data when closing
})

// The original invoice of a return opens in the same dialog
function openOther(name) {
	loadInvoiceDetails(name)
}

async function loadInvoiceDetails(name = props.invoiceName) {
	if (!name) return

	loading.value = true
	try {
		if (isLocalOnlyInvoiceName(name)) {
			// Hydrate from sessionStorage first, fall back to IndexedDB so a
			// post-reload detail view still resolves offline receipts.
			const cached = await hydrateLocalOnlyInvoice({ name })
			if (cached?.items?.length > 0) {
				const result = JSON.parse(JSON.stringify(cached))
				result.items = result.items.map((item) => ({
					...item,
					quantity: item.quantity ?? item.qty,
				}))
				invoiceData.value = result
				return
			}
			invoiceData.value = null
			return
		}

		const result = await call("pos_next.api.invoices.get_invoice", {
			invoice_name: name,
		})

		// Map server 'qty' to 'quantity' for internal consistency
		if (result && result.items) {
			result.items = result.items.map((item) => ({
				...item,
				quantity: item.qty,
			}))
		}
		invoiceData.value = result
	} catch (error) {
		log.error("Error loading invoice details:", error)
		invoiceData.value = null
	} finally {
		loading.value = false
	}
}

function handlePrint() {
	if (!invoiceData.value) return
	if (!canPrintInvoice(invoiceData.value.name, settingsStore, uiStore)) return
	emit("print-invoice", invoiceData.value)
}
</script>
