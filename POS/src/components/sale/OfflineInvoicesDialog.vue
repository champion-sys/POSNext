<template>
	<Teleport to="body">
		<div v-if="show" ref="page" class="pagex deskx docs" role="dialog" :aria-label="__('Offline Invoices')" tabindex="-1">
			<header class="deskx__bar">
				<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Back')" @click="show = false">
					<WaIcon name="chevronEnd" class="desk-fwd desk-back" />
				</button>
				<div class="deskx__t"><h1>{{ __('Offline Invoices') }}</h1></div>
			</header>

			<div class="sy docs-sy">
				<section class="sy-head">
					<div class="sy-st" :class="`is-${state.tone}`" role="status">
						<span class="sy-st__i"><WaIcon :name="state.icon" size="md" /></span>
						<div class="sy-st__t"><b>{{ state.title }}</b><small>{{ state.hint }}</small></div>
						<div v-if="!isOffline && invoices.length > 0" class="sy-head__acts">
							<button type="button" class="btn btn--pri btn--lg" :disabled="isSyncing" @click="syncAll">
								<WaIcon name="sync" :class="{ 'is-spin': isSyncing }" /><span>{{ isSyncing ? __('Sending...') : __('Send all now') }}</span>
							</button>
						</div>
					</div>
					<div v-if="invoices.length > 0" class="sy-kpis">
						<div class="sy-kpi" :class="{ 'is-dg': failed.length }"><span>{{ __('Failed to send') }}</span><b class="num">{{ failed.length }}</b></div>
						<div class="sy-kpi" :class="{ 'is-wn': invoices.length > failed.length }"><span>{{ __('Waiting') }}</span><b class="num">{{ invoices.length - failed.length }}</b></div>
						<div class="sy-kpi"><span>{{ __('Total') }}</span><b class="num">{{ formatCurrency(totalAmount) }}</b></div>
					</div>
				</section>

				<section class="sy-panel panel">
					<div class="sy-body">
						<LoadingSpinner v-if="loading" :text="null" />
						<div v-else-if="invoices.length === 0" class="sy-empty">
							<WaIcon name="tick" size="lg" /><b>{{ __('No pending offline invoices') }}</b>
						</div>
						<ul v-else class="docs-q">
							<li v-for="invoice in sorted" :key="invoice.id" class="docs-q__r" :class="{ 'is-dg': invoice.retry_count > 0 }">
								<button type="button" class="docs-q__main" :title="__('View Details')" @click="viewDetails(invoice)">
									<span class="docs-q__who">
										<b>{{ customerName(invoice) }}</b>
										<small>{{ __('{0} items', [invoice.data.items?.length || 0]) }}<template v-if="invoice.data.payments?.length"> · {{ paymentsText(invoice) }}</template></small>
									</span>
									<span class="docs-q__at num">{{ formatDate(invoice.timestamp) }}</span>
									<b class="docs-q__sum num">{{ formatCurrency(invoice.data.grand_total || 0) }}</b>
									<span class="docs-q__tags">
										<span v-if="invoice.data?.was_printed" class="badge badge--nf" :title="__('Receipt was printed — customer may hold a physical copy')"><WaIcon name="print" size="xs" />{{ __('Printed') }}</span>
										<span v-if="invoice.retry_count > 0" class="badge badge--dg"><WaIcon name="alert" size="xs" />{{ __('Not sent') }}</span>
										<span v-else class="badge badge--wn"><WaIcon name="clock" size="xs" />{{ __('Waiting') }}</span>
									</span>
								</button>
								<span class="docs-q__acts">
									<button
										v-if="settingsStore.allowEditOfflineInvoice"
										type="button"
										class="btn btn--sm"
										:disabled="isSyncing || invoice.data?.was_printed"
										:title="editTitle(invoice)"
										@click="editInvoice(invoice)"
									><WaIcon name="note" /><span>{{ __('Edit') }}</span></button>
									<button
										v-if="canPrint(invoice)"
										type="button"
										class="btn btn--sm btn--icon"
										:title="invoice.data?.was_printed ? __('Reprint receipt (already printed once)') : __('Print receipt')"
										:aria-label="__('Print receipt')"
										@click="printInvoice(invoice)"
									><WaIcon name="print" /></button>
									<button
										v-if="settingsStore.allowDeleteOfflineInvoice"
										type="button"
										class="btn btn--sm btn--icon btn--danger"
										:disabled="isSyncing"
										:title="isSyncing ? __('Sync in progress — deletion disabled') : __('Delete')"
										:aria-label="__('Delete')"
										@click="deleteInvoice(invoice)"
									><WaIcon name="trash" /></button>
								</span>
								<p v-if="invoice.retry_count > 0" class="docs-q__why">{{ whyFailed(invoice) }}</p>
							</li>
						</ul>
					</div>
				</section>
			</div>
		</div>
	</Teleport>

	<!-- Details -->
	<WaDialog v-model="showDetails" class="docs-dlg" :title="__('Invoice Details')">
		<template v-if="selectedInvoice">
			<dl class="docs-dl">
				<div><dt>{{ __('Customer') }}</dt><dd>{{ customerName(selectedInvoice) }}</dd></div>
				<div><dt>{{ __('Date & Time') }}</dt><dd class="num">{{ formatDate(selectedInvoice.timestamp) }}</dd></div>
			</dl>
			<dl class="docs-dl docs-dl--items">
				<div v-for="(item, idx) in selectedInvoice.data.items" :key="idx">
					<dt>{{ item.item_name || item.item_code }} × <span class="num">{{ item.quantity || item.qty }}</span></dt>
					<dd class="num">{{ formatCurrency(item.amount || 0) }}</dd>
				</div>
			</dl>
			<dl class="docs-dl">
				<div><dt>{{ __('Subtotal') }}</dt><dd class="num">{{ formatCurrency(selectedInvoice.data.total || 0) }}</dd></div>
				<div v-if="selectedInvoice.data.total_tax"><dt>{{ __('Tax') }}</dt><dd class="num">{{ formatCurrency(selectedInvoice.data.total_tax) }}</dd></div>
				<div v-if="selectedInvoice.data.total_discount"><dt>{{ __('Discount') }}</dt><dd class="num">-{{ formatCurrency(selectedInvoice.data.total_discount) }}</dd></div>
				<div v-for="(payment, idx) in selectedInvoice.data.payments || []" :key="idx"><dt>{{ payment.mode_of_payment }}</dt><dd class="num">{{ formatCurrency(payment.amount) }}</dd></div>
				<div class="docs-dl__sum"><dt>{{ __('Grand Total') }}</dt><dd class="num">{{ formatCurrency(selectedInvoice.data.grand_total || 0) }}</dd></div>
			</dl>
		</template>
	</WaDialog>

	<!-- Delete confirmation: the sale exists only on this device -->
	<WaDialog v-model="showDeleteConfirm" class="docs-exp" :title="__('Delete Offline Invoice')">
		<template v-if="invoiceToDelete">
			<p>{{ __('Are you sure you want to delete this offline invoice?') }}</p>
			<dl class="docs-dl">
				<div><dt>{{ __('Customer') }}</dt><dd>{{ customerName(invoiceToDelete) }}</dd></div>
				<div><dt>{{ __('Items') }}</dt><dd class="num">{{ invoiceToDelete.data.items?.length || 0 }}</dd></div>
				<div><dt>{{ __('Amount') }}</dt><dd class="num">{{ formatCurrency(invoiceToDelete.data.grand_total || 0) }}</dd></div>
			</dl>
			<p class="docs-dg">{{ __('This action cannot be undone.') }}</p>
		</template>
		<template #foot>
			<button type="button" class="btn docs-start" data-autofocus @click="showDeleteConfirm = false">{{ __('Cancel') }}</button>
			<button type="button" class="btn btn--danger" @click="confirmDelete"><WaIcon name="trash" /><span>{{ __('Delete Invoice') }}</span></button>
		</template>
	</WaDialog>
</template>

<script setup>
import LoadingSpinner from "@/components/common/LoadingSpinner.vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { canPrintInvoice, usePageLayer } from "@/components/invoices/docs"
import { DEFAULT_CURRENCY, formatCurrency as formatCurrencyUtil } from "@/utils/currency"
import { computed, ref, watch } from "vue"
import { usePOSSettingsStore } from "@/stores/posSettings"
import { usePOSUIStore } from "@/stores/posUI"
import { useToast } from "@/composables/useToast"

const props = defineProps({
	modelValue: Boolean,
	isOffline: {
		type: Boolean,
		default: false,
	},
	pendingInvoices: {
		type: Array,
		default: () => [],
	},
	isSyncing: {
		type: Boolean,
		default: false,
	},
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
})

const emit = defineEmits([
	"update:modelValue",
	"sync-all",
	"delete-invoice",
	"edit-invoice",
	"print-invoice",
	"refresh",
])

const show = computed({
	get: () => props.modelValue,
	set: (val) => emit("update:modelValue", val),
})

const settingsStore = usePOSSettingsStore()
const uiStore = usePOSUIStore()
const { showWarning } = useToast()

const loading = ref(false)
const invoices = ref([])
const selectedInvoice = ref(null)
const showDetails = ref(false)
const showDeleteConfirm = ref(false)
const invoiceToDelete = ref(null)
const page = ref(null)

usePageLayer(() => show.value, page, (event) => {
	if (event.key !== "Escape") return
	event.preventDefault()
	show.value = false
})

const failed = computed(() => invoices.value.filter((invoice) => invoice.retry_count > 0))
// Failed first: they need attention
const sorted = computed(() => [...failed.value, ...invoices.value.filter((invoice) => !(invoice.retry_count > 0))])
const totalAmount = computed(() => invoices.value.reduce((sum, invoice) => sum + (invoice.data.grand_total || 0), 0))

/** The answer first: is everything sent, and what to do */
const state = computed(() => {
	const count = invoices.value.length
	if (props.isOffline) {
		return {
			tone: "wn",
			icon: "wifioff",
			title: __("Offline: selling continues"),
			hint: count
				? __("{0} invoices are saved on this device and are sent when the internet is back", [count])
				: __("New invoices are saved on this device and are sent when the internet is back"),
		}
	}
	if (failed.value.length) {
		return {
			tone: "dg",
			icon: "warn",
			title: __("Not sent: {0}", [failed.value.length]),
			hint: __("Press Send all now. If it fails again, tell your manager."),
		}
	}
	if (count) {
		return {
			tone: "wn",
			icon: "clock",
			title: __("Waiting to be sent: {0}", [count]),
			hint: __("Press Send all now to send them to the server."),
		}
	}
	return { tone: "ok", icon: "tick", title: __("All invoices are sent"), hint: __("Nothing is waiting on this device") }
})

function customerName(invoice) {
	const customer = invoice.data.customer
	return invoice.data.customer_name || customer?.customer_name || customer?.name || customer || __("Walk-in Customer")
}

function paymentsText(invoice) {
	return invoice.data.payments.map((p) => `${p.mode_of_payment} ${formatCurrency(p.amount)}`).join(" · ")
}

/** The server message is stored after the last automatic attempt */
function whyFailed(invoice) {
	const tries = __("{0} failed attempts", [invoice.retry_count])
	// Some errors hold only the method name, which tells the cashier nothing
	const reason = /^(pos_next|frappe)\./.test(invoice.error || "") ? "" : invoice.error
	return reason ? `${reason} · ${tries}` : tries
}

function editTitle(invoice) {
	if (invoice.data?.was_printed) return __("Printed invoices cannot be edited — use Return to issue a credit note")
	return props.isSyncing ? __("Sync in progress — editing disabled") : __("Edit Invoice")
}

function canPrint(invoice) {
	return settingsStore.allowPrintOfflineInvoice && canPrintInvoice(invoice.offline_id, settingsStore, uiStore)
}

// Load invoices when dialog opens
watch(show, async (newVal) => {
	if (newVal) {
		await loadInvoices()
	}
})

// Watch for prop changes (e.g., after delete or sync)
watch(() => props.pendingInvoices, (newInvoices) => {
	invoices.value = newInvoices
})

// A failed attempt changes the queue too: ask the parent for the new state
watch(() => props.isSyncing, (syncing) => {
	if (!syncing && show.value) emit("refresh")
})

async function loadInvoices() {
	loading.value = true
	try {
		// Get invoices from parent component
		invoices.value = props.pendingInvoices
	} catch (error) {
		console.error("Error loading offline invoices:", error)
	} finally {
		loading.value = false
	}
}

function formatCurrency(amount) {
	return formatCurrencyUtil(amount, props.currency)
}

function formatDate(timestamp) {
	const date = new Date(timestamp)
	const now = new Date()
	const diffInSeconds = Math.floor((now - date) / 1000)

	if (diffInSeconds < 60) return __("Just now")
	if (diffInSeconds < 3600)
		return __('{0} minutes ago', [Math.floor(diffInSeconds / 60)])
	if (diffInSeconds < 86400)
		return __('{0} hours ago', [Math.floor(diffInSeconds / 3600)])

	return date.toLocaleDateString() + " " + date.toLocaleTimeString()
}

function viewDetails(invoice) {
	selectedInvoice.value = invoice
	showDetails.value = true
}

function editInvoice(invoice) {
	if (!settingsStore.allowEditOfflineInvoice) {
		showWarning(__("Editing of offline invoices is disabled in POS Settings"))
		return
	}
	if (props.isSyncing) return
	if (invoice.data?.was_printed) return
	emit("edit-invoice", invoice)
	show.value = false
}

function printInvoice(invoice) {
	if (!settingsStore.allowPrintOfflineInvoice) {
		showWarning(__("Printing of offline invoices is disabled in POS Settings"))
		return
	}
	if (!canPrintInvoice(invoice.offline_id, settingsStore, uiStore)) {
		showWarning(__("Printing previous invoices is disabled in POS Settings"))
		return
	}

	// Emit the offline_id — the parent's handlePrintInvoice hydrates from
	// sessionStorage first, then IndexedDB, so reprinting works across reloads.
	emit("print-invoice", { name: invoice.offline_id })
}

function syncAll() {
	emit("sync-all")
}

function deleteInvoice(invoice) {
	if (!settingsStore.allowDeleteOfflineInvoice) {
		showWarning(__("Deletion of offline invoices is disabled in POS Settings"))
		return
	}
	if (props.isSyncing) return
	invoiceToDelete.value = invoice
	showDeleteConfirm.value = true
}

async function confirmDelete() {
	if (invoiceToDelete.value) {
		// Close dialog immediately for better UX
		showDeleteConfirm.value = false
		const invoiceId = invoiceToDelete.value.id
		invoiceToDelete.value = null

		// Emit the delete event and let parent handle the refresh
		// The watcher on pendingInvoices will update the list automatically
		emit("delete-invoice", invoiceId)
	}
}
</script>
