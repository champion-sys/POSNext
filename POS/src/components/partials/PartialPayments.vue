<template>
	<div
		v-if="show"
		ref="page"
		class="pagex deskx docs pm"
		role="dialog"
		:aria-label="__('Partial Payments')"
		tabindex="-1"
	>
		<header class="deskx__bar">
			<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Back')" @click="goBack">
				<WaIcon name="chevronEnd" class="desk-fwd desk-back" />
			</button>
			<div class="deskx__t">
				<h1>{{ __('Partial Payments') }}</h1>
				<small v-if="summary.count > 0" class="num">
					{{ summary.count === 1
						? __('{0} invoice - {1} outstanding', [summary.count, formatCurrency(summary.total_outstanding)])
						: __('{0} invoices - {1} outstanding', [summary.count, formatCurrency(summary.total_outstanding)]) }}
				</small>
			</div>
			<button type="button" class="btn btn--icon" :disabled="loading" :aria-label="__('Refresh')" :title="__('Refresh')" @click="loadInvoices">
				<WaIcon name="sync" :class="{ 'is-spin': loading }" />
			</button>
		</header>

		<div class="inv">
			<section class="panel inv-list" :aria-label="__('Partial Payments')">
				<p v-if="loading && !invoices.length" class="docs-none" role="status">{{ __('Loading invoices...') }}</p>
				<div v-else-if="invoices.length === 0" class="inv-empty">
					<WaIcon name="tick" size="lg" />
					<b>{{ __('No Partial Payments') }}</b>
					<p>{{ __('All invoices are either fully paid or unpaid') }}</p>
				</div>
				<div v-else class="inv-rows pm-first">
					<button
						v-for="invoice in invoices"
						:key="invoice.name"
						type="button"
						:class="['pm-row', { 'is-on': openInvoice?.name === invoice.name }]"
						:aria-current="openInvoice?.name === invoice.name ? 'true' : undefined"
						@click="openName = invoice.name"
					>
						<span class="pm-row__t">
							<b>{{ invoice.customer_name || invoice.customer }}</b>
							<small class="num">{{ invoice.name }} · {{ formatDate(invoice.posting_date) }}</small>
						</span>
						<span class="pm-row__e">
							<b class="num docs-dg">{{ formatCurrency(invoice.outstanding_amount) }}</b>
							<small>{{ __('Outstanding') }}</small>
						</span>
					</button>
				</div>
			</section>

			<section class="panel inv-detail" :aria-label="openInvoice?.name || __('Payment History')">
				<div v-if="!openInvoice" class="inv-empty">
					<WaIcon name="receipt" size="lg" />
					<p>{{ __('Select an invoice from the list') }}</p>
				</div>
				<template v-else>
					<header class="pm-head">
						<button type="button" class="btn btn--ghost btn--icon pm-back" :aria-label="__('Back')" @click="openName = null">
							<WaIcon name="chevronEnd" class="desk-fwd desk-back" />
						</button>
						<h2 class="num">{{ openInvoice.name }}</h2>
						<span :class="['badge', statusTone(openInvoice)]">{{ __(openInvoice.status) }}</span>
					</header>
					<div class="pm-form">
						<dl class="inv-meta pm-meta">
							<div><dt>{{ __('Total Amount') }}</dt><dd class="num">{{ formatCurrency(openInvoice.grand_total) }}</dd></div>
							<div><dt>{{ __('Paid') }}</dt><dd class="num docs-ok">{{ formatCurrency(openInvoice.paid_amount) }}</dd></div>
							<div><dt>{{ __('Outstanding') }}</dt><dd class="num docs-dg">{{ formatCurrency(openInvoice.outstanding_amount) }}</dd></div>
						</dl>
						<p class="pm-who">
							<WaIcon name="user" /><b>{{ openInvoice.customer_name || openInvoice.customer }}</b>
							<span class="num">{{ formatDate(openInvoice.posting_date) }} {{ formatTime(openInvoice.posting_time) }}</span>
						</p>
						<section v-if="openInvoice.payments?.length" class="pm-sec">
							<h3>{{ __('Payment History') }}</h3>
							<div class="inv-pays">
								<div v-for="(payment, idx) in openInvoice.payments" :key="idx" class="inv-pay">
									<span>
										<WaIcon :name="methodIcon(payment.mode_of_payment)" />{{ __(payment.mode_of_payment) }}
										<small class="panel__note">
											<span v-if="payment.posting_date" class="num">{{ formatDate(payment.posting_date) }}</span>
											<template v-if="payment.source"> · {{ getPaymentSourceLabel(payment.source) }}</template>
										</small>
									</span>
									<b class="num">{{ formatCurrency(payment.amount) }}</b>
								</div>
							</div>
						</section>
					</div>
					<footer class="inv-acts pm-acts">
						<button type="button" class="btn btn--pri docs-end" @click="selectInvoice(openInvoice)">
							<WaIcon name="cash" />{{ __('Add Payment') }}
						</button>
					</footer>
				</template>
			</section>
		</div>
	</div>

	<!-- Payment Dialog -->
	<PaymentDialog
		v-model="showPaymentDialog"
		:grand-total="selectedInvoice?.outstanding_amount || 0"
		:pos-profile="posProfile"
		:currency="currency"
		:is-offline="false"
		:allow-partial-payment="posSettingsStore.allowPartialPayment"
		@payment-completed="handlePaymentCompleted"
	/>
</template>

<script setup>
import { DEFAULT_CURRENCY, formatCurrency as formatCurrencyUtil } from "@/utils/currency"
import { methodIcon, statusTone, usePageLayer } from "@/components/invoices/docs"
import WaIcon from "@/components/common/WaIcon.vue"
import PaymentDialog from "@/components/sale/PaymentDialog.vue"
import { usePOSSettingsStore } from "@/stores/posSettings"
import { useToast } from "@/composables/useToast"
import { useFormatters } from "@/composables/useFormatters"
import { useDisplay } from "@/composables/useDisplay"
import { call } from "frappe-ui"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"

const posSettingsStore = usePOSSettingsStore()
const { showSuccess, showError } = useToast()
const { formatDate, formatTime } = useFormatters()

const props = defineProps({
	modelValue: Boolean,
	posProfile: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
})

const emit = defineEmits(["update:modelValue"])

const show = ref(props.modelValue)
const loading = ref(false)
const invoices = ref([])
const summary = ref({
	count: 0,
	total_outstanding: 0,
	total_paid: 0,
})
const selectedInvoice = ref(null)
const showPaymentDialog = ref(false)
const page = ref(null)

// The invoice in the detail panel: the first one until the user picks (list first on a phone)
const { isMobile } = useDisplay()
const openName = ref(null)
const openInvoice = computed(
	() => invoices.value.find((inv) => inv.name === openName.value) || (isMobile.value ? null : invoices.value[0]) || null,
)

// Watchers
watch(
	() => props.modelValue,
	(val) => {
		show.value = val
		if (val) {
			loadInvoices()
			loadSummary()
		}
	},
)

watch(show, (val) => {
	emit("update:modelValue", val)
})

// Methods
function handleClose() {
	show.value = false
	openName.value = null
}

/** Back and Escape: from the invoice to the list on a phone, then out of the screen */
function goBack() {
	if (isMobile.value && openName.value) openName.value = null
	else handleClose()
}

usePageLayer(
	() => show.value,
	page,
	(event) => {
		if (event.key !== "Escape") return
		event.preventDefault()
		goBack()
	},
)

// Phone: the form is a page of its own over the list (see pos-mobile.css)
watch(
	() => show.value && isMobile.value && Boolean(openInvoice.value),
	(open) => {
		if (open) document.documentElement.dataset.page = "open"
		else delete document.documentElement.dataset.page
	},
)
onBeforeUnmount(() => delete document.documentElement.dataset.page)

async function loadInvoices() {
	if (!props.posProfile) return

	loading.value = true

	try {
		const result = await call("pos_next.api.partial_payments.get_partial_paid_invoices", {
			pos_profile: props.posProfile,
			limit: 50,
		})

		invoices.value = result || []
	} catch (error) {
		console.error("Error loading partial payments:", error)
		showError(error.message || __("Failed to load partial payments"))
	} finally {
		loading.value = false
	}
}

async function loadSummary() {
	if (!props.posProfile) return

	try {
		const result = await call("pos_next.api.partial_payments.get_partial_payment_summary", {
			pos_profile: props.posProfile,
		})

		summary.value = result || { count: 0, total_outstanding: 0, total_paid: 0 }
	} catch (error) {
		console.error("Error loading summary:", error)
	}
}

function selectInvoice(invoice) {
	console.log('[PartialPayments] Select invoice:', {
		invoice: invoice.name,
		allowPartialPayment: posSettingsStore.allowPartialPayment,
		posSettings: posSettingsStore.settings
	})
	selectedInvoice.value = invoice
	showPaymentDialog.value = true
}

async function handlePaymentCompleted(paymentData) {
	console.log('[PartialPayments] Payment completed:', {
		selectedInvoice: selectedInvoice.value?.name,
		paymentData: paymentData
	})

	if (!selectedInvoice.value) {
		console.warn('[PartialPayments] No invoice selected')
		return
	}

	try {
		console.log('[PartialPayments] Calling API to add payment...')
		const result = await call("pos_next.api.partial_payments.add_payment_to_partial_invoice", {
			invoice_name: selectedInvoice.value.name,
			payments: paymentData.payments,
		})

		console.log('[PartialPayments] API response:', result)

		showSuccess(__("Payment added successfully"))

		// Reload invoices and summary
		console.log('[PartialPayments] Reloading invoices and summary...')
		await loadInvoices()
		await loadSummary()

		selectedInvoice.value = null
	} catch (error) {
		console.error("[PartialPayments] Error adding payment:", error)
		showError(error.message || __("Failed to add payment"))
	}
}

function formatCurrency(amount) {
	return formatCurrencyUtil(Number.parseFloat(amount || 0), props.currency)
}

function getPaymentSourceLabel(source) {
	// Convert source to user-friendly label
	switch (source) {
		case 'POS':
			return 'POS'
		case 'POS Payment Entry':
			return 'POS'
		case 'Payment Entry':
			return __('Back Office')
		default:
			return source
	}
}


// Lifecycle
onMounted(() => {
	if (show.value) {
		loadInvoices()
		loadSummary()
	}
})
</script>
