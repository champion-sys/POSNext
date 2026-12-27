<template>
	<!-- One dialog, two steps: find the invoice, then choose what comes back -->
	<WaDialog
		:model-value="isOpen"
		raw
		class="inv-dlg docs-ret"
		:aria-label="returnModal.visible ? __('Process Return') : __('Create Return Invoice')"
		@update:model-value="closeReturnModal"
	>
		<!-- Step 1: find the invoice -->
		<template v-if="!returnModal.visible">
			<header class="dlg__head">
				<div class="inv-head">
					<span class="inv-tile inv-tile--ret"><WaIcon name="back" size="md" /></span>
					<h2 class="dlg__title">{{ __('Create Return Invoice') }}</h2>
				</div>
				<button
					type="button"
					class="btn btn--ghost btn--icon docs-end"
					:disabled="searchLocked || loadInvoicesResource.loading"
					:aria-label="__('Refresh')"
					:title="__('Refresh')"
					@click="loadInvoicesResource.reload()"
				><WaIcon name="sync" :class="{ 'is-spin': loadInvoicesResource.loading }" /></button>
				<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Close')" @click="closeReturnModal"><WaIcon name="x" /></button>
			</header>

			<div class="inv-tools docs-ret__find">
				<p v-if="isOffline" class="docs-note docs-note--wn">
					<WaIcon name="wifioff" />
					<span><b>{{ __('Offline Mode') }}</b> {{ __('Return invoices cannot be processed while offline. Please connect to the internet to search for invoices and create returns.') }}</span>
				</p>
				<p v-else-if="!settingsStore.allowReturn" class="docs-note docs-note--wn">
					<WaIcon name="lock" /><span>{{ __('Return operations restricted for this profile') }}</span>
				</p>
				<label class="field">
					<WaIcon name="search" />
					<input
						ref="invoiceSearchInput"
						v-model="invoiceListFilter"
						type="search"
						autocomplete="off"
						:data-autofocus="byFinger ? undefined : ''"
						:placeholder="isOffline ? __('Search unavailable offline') : __('Search by invoice, customer, or mobile...')"
						:aria-label="__('Select Invoice to Return')"
						:disabled="searchLocked"
						@input="activeIndex = -1"
						@keydown.down.prevent="moveActive(1)"
						@keydown.up.prevent="moveActive(-1)"
						@keydown.enter.prevent="openActiveOrSearch"
						@keydown.escape="onSearchEscape"
					/>
					<button v-if="invoiceListFilter" type="button" class="docs-x" :aria-label="__('Clear search')" @click="clearSearch">
						<WaIcon name="x" />
					</button>
				</label>
			</div>

			<div ref="listRef" class="inv-rows docs-ret__list">
				<LoadingSpinner v-if="loadInvoicesResource.loading && !filteredInvoiceList.length" :text="__('Loading invoices...')" />
				<template v-else>
					<button
						v-for="(invoice, index) in filteredInvoiceList"
						:key="invoice.name"
						type="button"
						class="inv-row"
						:class="{ 'is-on': index === activeIndex }"
						:disabled="!settingsStore.allowReturn || isOffline"
						@click="pickInvoice(invoice)"
					>
						<span class="inv-row__id"><b class="num">{{ invoice.name }}</b><small class="num">{{ formatDate(invoice.posting_date) }}</small></span>
						<span class="inv-row__who"><b>{{ invoice.customer_name }}</b><small v-if="invoice.contact_mobile" class="num" dir="ltr">{{ invoice.contact_mobile }}</small></span>
						<span class="inv-row__total"><b class="num">{{ formatCurrency(invoice.grand_total) }}</b></span>
						<span class="inv-row__tags"><span class="badge" :class="statusTone(invoice)">{{ __(invoice.status) }}</span></span>
					</button>
					<LoadingSpinner v-if="searchInvoiceByNumberResource.loading" :text="__('Looking for invoice in database')" />
					<div v-else-if="filteredInvoiceList.length === 0" class="inv-empty">
						<WaIcon :name="isOffline ? 'wifioff' : 'search'" size="lg" />
						<p><b>{{ isOffline ? __('No connection') : __('No invoices found') }}</b></p>
						<p>{{ isOffline ? __('Connect to the internet to load invoices') : __('Try a different search term or check the invoice number') }}</p>
					</div>
				</template>
			</div>
		</template>

		<!-- Step 2: items, refund, reason -->
		<template v-else>
			<header class="dlg__head">
				<div class="inv-head">
					<span class="inv-tile inv-tile--ret"><WaIcon name="back" size="md" /></span>
					<div>
						<h2 class="dlg__title">{{ __('Return from') }} <span class="num">{{ originalInvoice?.name }}</span></h2>
						<span v-if="originalInvoice" class="panel__note">
							{{ originalInvoice.customer_name }} · <span class="num">{{ formatDate(originalInvoice.posting_date) }}</span> · <span class="num">{{ formatCurrency(originalInvoice.grand_total) }}</span>
						</span>
					</div>
				</div>
				<button type="button" class="btn btn--ghost btn--icon docs-end" :aria-label="__('Close')" @click="closeReturnModal"><WaIcon name="x" /></button>
			</header>

			<LoadingSpinner v-if="!originalInvoice" :text="__('Loading invoice details...')" />

			<div v-else class="dlg__body inv-dlg__body">
				<div ref="itemsRef" class="inv-rl">
					<div class="inv-rl__head">
						<span>{{ __('Select Items to Return') }}</span>
						<button type="button" class="btn btn--sm btn--ghost" @click="toggleAll">
							<WaIcon :name="allSelected ? 'x' : 'check'" /><span>{{ allSelected ? __('Clear') : __('Select All') }}</span><kbd class="kbd">Ctrl+A</kbd>
						</button>
					</div>
					<div v-if="returnItems.length > 7" class="docs-ret__isearch">
						<label class="field">
							<WaIcon name="search" />
							<input v-model="itemSearchFilter" type="search" autocomplete="off" :placeholder="__('Search items by name or code...')" :aria-label="__('Search items by name or code...')" />
						</label>
					</div>
					<div class="inv-rl__rows">
						<div v-for="item in filteredReturnItems" :key="item.name" class="inv-rr" :class="{ 'is-on': item.selected }">
							<span class="inv-pic"><img v-if="item.image" :src="item.image" alt="" loading="lazy" /></span>
							<button type="button" class="inv-rr__name" :aria-pressed="item.selected" :title="item.item_code" @click="toggleItemSelection(item)">
								<b>{{ item.item_name }}</b>
								<small>
									<span class="num">{{ formatCurrency(item.price_list_rate || item.rate) }}</span> / {{ item.uom }}
									· {{ __('Can return {0}', [formatQuantity(item.quantity)]) }}
									<template v-if="item.already_returned > 0"> · <span class="docs-wn">{{ __('Returned before {0}', [formatQuantity(item.already_returned)]) }}</span></template>
									<template v-if="item.discount_per_unit > 0"> · {{ __('Discount') }} <span class="num">{{ formatCurrency(item.discount_per_unit) }}</span></template>
									<template v-if="item.tax_per_unit > 0"> · <span class="num">{{ item.tax_included_in_rate ? __('incl. {0} tax', [formatCurrency(item.tax_per_unit)]) : `${__('Tax')} ${formatCurrency(item.tax_per_unit)}` }}</span></template>
								</small>
							</button>
							<span class="shift-step inv-step">
								<button type="button" class="shift-step__btn" :aria-label="`− ${item.item_name}`" :disabled="!item.selected" @click="stepDown(item)"><WaIcon name="minus" /></button>
								<input
									class="shift-step__in num"
									type="number"
									inputmode="decimal"
									min="0"
									step="any"
									placeholder="0"
									:max="item.quantity"
									:value="item.selected ? item.return_qty : ''"
									:aria-label="`${__('Return Qty:')} ${item.item_name}`"
									@focus="$event.target.select()"
									@input="typeQuantity(item, $event)"
									@change="commitQuantity(item, $event)"
								/>
								<button type="button" class="shift-step__btn" :aria-label="`+ ${item.item_name}`" :disabled="item.selected && item.return_qty >= item.quantity" @click="stepUp(item)"><WaIcon name="plus" /></button>
							</span>
							<b class="num inv-rr__sum" :class="{ 'is-zero': !item.selected }">{{ formatCurrency(item.selected ? (item.rate_with_tax || item.rate) * item.return_qty : 0) }}</b>
						</div>
						<p v-if="filteredReturnItems.length === 0" class="inv-rr__empty">{{ returnItems.length ? __('No results found') : __('No items available for return') }}</p>
					</div>
				</div>

				<!-- Refund: hidden for credit sales, where nothing was paid -->
				<p v-if="isOriginalCreditSale" class="docs-note docs-note--wn">
					<WaIcon name="receipt" />
					<span><b>{{ __('Credit Sale Return') }}</b> {{ __('This invoice was paid on account (credit sale). The return will reverse the accounts receivable balance. No cash refund will be processed.') }}</span>
				</p>
				<div v-else class="inv-rf">
					<div class="inv-lbl">
						<span>{{ __('Refund Payment Methods') }}</span>
						<button v-if="!addToCustomerCredit" type="button" class="inv-link docs-end" @click="addPaymentRow">{{ __('Split on two methods') }}</button>
					</div>
					<div class="seg inv-methods" role="radiogroup" :aria-label="__('Refund Payment Methods')">
						<button
							v-for="method in methodChoices"
							:key="method"
							type="button"
							role="radio"
							:aria-checked="isMethodOn(method)"
							:class="{ 'is-on': isMethodOn(method) }"
							@click="chooseMethod(method)"
						><WaIcon :name="methodIcon(method)" />{{ method }}<small v-if="originalModes.has(method)">{{ __('original') }}</small></button>
						<button
							type="button"
							role="radio"
							:aria-checked="addToCustomerCredit"
							:class="{ 'is-on': addToCustomerCredit }"
							@click="addToCustomerCredit = true"
						><WaIcon name="user" />{{ __('Customer Credit') }}</button>
					</div>

					<div v-if="isSplit" class="docs-split">
						<div v-for="(payment, index) in refundPayments" :key="index" class="docs-split__r">
							<select v-model="payment.mode_of_payment" class="docs-select" :aria-label="__('Select method...')">
								<option value="">{{ __('Select method...') }}</option>
								<option v-for="method in methodChoices" :key="method" :value="method">{{ method }}</option>
							</select>
							<span class="field">
								<input
									class="num"
									type="text"
									inputmode="decimal"
									:value="payment.amount"
									:placeholder="__('Amount')"
									:aria-label="`${__('Amount')} ${payment.mode_of_payment}`"
									@focus="$event.target.select()"
									@input="payment.amount = parseFloat($event.target.value) || 0"
								/>
								<button type="button" class="docs-x" :title="__('Put the rest here')" :aria-label="__('Put the rest here')" @click="fillRest(payment)"><WaIcon name="fill" /></button>
							</span>
							<button type="button" class="btn btn--ghost btn--icon" :title="__('Remove')" :aria-label="__('Remove')" @click="removePaymentRow(index)"><WaIcon name="trash" /></button>
						</div>
					</div>
				</div>

				<div v-if="selectedItems.length > 0 && !isOriginalCreditSale" class="inv-hints">
					<span v-if="addToCustomerCredit" class="inv-hint"><WaIcon name="user" />{{ __('The return amount will be added to the customer credit balance. No cash refund will be given.') }}</span>
					<template v-else>
						<span v-if="isPartiallyPaid" class="inv-hint">
							<WaIcon name="info" />
							<span>
								{{ __('This invoice was partially paid. The refund will be split proportionally.') }}
								{{ __('Return Value:') }} <b class="num">{{ formatCurrency(returnTotal) }}</b>
								<template v-if="creditAdjustmentAmount > 0"> · {{ __('Credit Adjustment:') }} <b class="num">{{ formatCurrency(creditAdjustmentAmount) }}</b></template>
							</span>
						</span>
						<span v-if="isSplit && !paymentsMatch" class="inv-hint inv-hint--wn" role="status">
							<WaIcon name="alert" />
							<span>{{ __('Payment Total:') }} <b class="num">{{ formatCurrency(totalPaymentAmount) }}</b> · {{ __('It must equal {0}', [formatCurrency(refundTarget)]) }}</span>
						</span>
					</template>
				</div>

				<div class="inv-rf">
					<span class="inv-lbl">{{ __('Return Reason') }} ({{ __('optional') }})</span>
					<div class="inv-reasons seg" role="group" :aria-label="__('Return Reason')">
						<button
							v-for="reason in REASONS"
							:key="reason"
							type="button"
							:aria-pressed="!writingReason && returnReason === reason"
							:class="{ 'is-on': !writingReason && returnReason === reason }"
							@click="pickReason(reason)"
						>{{ reason }}</button>
						<button type="button" :aria-pressed="writingReason" :class="{ 'is-on': writingReason }" @click="writeReason">{{ __('Other reason') }}</button>
					</div>
					<div v-if="writingReason" class="field inv-note">
						<input ref="reasonInput" v-model="returnReason" type="text" autocomplete="off" :placeholder="__('Write the reason')" :aria-label="__('Return Reason')" />
					</div>
				</div>
			</div>

			<p v-if="submitError || !hasOpenShift" class="docs-err" role="alert">
				<WaIcon name="alert" /><span>{{ submitError || __('Open a shift before creating a return invoice.') }}</span>
			</p>

			<footer class="dlg__foot inv-dlg__foot">
				<div class="inv-dlg__sum">
					<span>{{ sumLabel }}</span>
					<b class="num">{{ formatCurrency(summaryRefundAmount) }}</b>
				</div>
				<button type="button" class="btn" @click="goBack">{{ preselectedInvoice?.name ? __('Cancel') : __('Back') }}</button>
				<button type="button" class="btn btn--pri" :disabled="!canCreateReturn || isSubmitting" :aria-busy="isSubmitting" @click="handleCreateReturn">
					<WaIcon :name="isSubmitting ? 'sync' : 'back'" :class="{ 'is-spin': isSubmitting }" /><span>{{ __('Create Return') }}</span>
				</button>
			</footer>
		</template>
	</WaDialog>

	<!-- Return Period Expired Dialog -->
	<WaDialog v-model="returnExpiredDialog.visible" class="docs-exp" :title="__('Return Period Expired')">
		<p class="docs-exp__no"><WaIcon name="clock" size="md" /><b class="num">{{ returnExpiredDialog.invoiceName }}</b></p>
		<p>{{ __('This invoice cannot be returned because the return period has expired.') }}</p>
		<dl class="docs-dl">
			<div><dt>{{ __('Invoice Date') }}</dt><dd class="num">{{ returnExpiredDialog.invoiceDate }}</dd></div>
			<div><dt>{{ __('Days Since Purchase') }}</dt><dd><span class="num">{{ returnExpiredDialog.daysSince }}</span> {{ __('days') }}</dd></div>
			<div><dt>{{ __('Return Allowed Within') }}</dt><dd><span class="num">{{ returnExpiredDialog.allowedDays }}</span> {{ __('days') }}</dd></div>
		</dl>
		<p class="panel__note">{{ __('Please contact your manager if you need to process this return.') }}</p>
		<template #foot="{ close }">
			<button type="button" class="btn btn--pri docs-end" data-autofocus @click="close">{{ __('OK') }}</button>
		</template>
	</WaDialog>
</template>

<script setup>
import LoadingSpinner from "@/components/common/LoadingSpinner.vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { methodIcon, statusTone } from "@/components/invoices/docs"
import { useDisplay } from "@/composables/useDisplay"
import { useFormatters } from "@/composables/useFormatters"
import { useOfflineStatus } from "@/composables/useOfflineStatus"
import { useToast } from "@/composables/useToast"
import { usePOSSettingsStore } from "@/stores/posSettings"
import {
	DEFAULT_CURRENCY,
	formatCurrency as formatCurrencyUtil,
	roundCurrency,
} from "@/utils/currency"
import { createResource } from "frappe-ui"
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from "vue"

const { showSuccess, showError, showWarning } = useToast()
const { isOffline } = useOfflineStatus()
const settingsStore = usePOSSettingsStore()
const { formatQuantity, formatDate } = useFormatters()
const { density } = useDisplay()
// On touch screens a focused field opens the keyboard over the list
const byFinger = computed(() => density.value === "comfortable")

// ============================================
// Constants (hoisted for performance)
// ============================================
const INVOICE_PATTERN = /^(ACC-SINV|SINV|SI|INV|ACC)/i
const INVOICE_FORMAT_PATTERN = /^\d{4,}$/
const SEARCH_DEBOUNCE_MS = 300
// Saved as the remarks of the return, like a typed reason
const REASONS = [__("Damaged"), __("Wrong item"), __("Changed mind")]
const MIN_SERVER_SEARCH_LENGTH = 4

const props = defineProps({
	modelValue: Boolean,
	posProfile: String,
	posOpeningShift: String,
	currency: { type: String, default: DEFAULT_CURRENCY },
	preselectedInvoice: { type: Object, default: null },
})

const emit = defineEmits(["update:modelValue", "return-created"])

// State
const originalInvoice = ref(null)
// Stores the return document created by ERPNext's make_sales_return().
// Contains sales_team, taxes, and other child tables copied from the original invoice.
const preparedReturnDoc = ref(null)
const returnItems = ref([])
const returnReason = ref("")
const paymentMethods = ref([])
const refundPayments = ref([])
const invoiceList = ref([])
const invoiceListFilter = ref("")
const itemSearchFilter = ref("")
const submitError = ref("")
const isSubmitting = ref(false)
// When true, return amount is added to customer credit balance instead of cash refund
const addToCustomerCredit = ref(false)

// Search step
const invoiceSearchInput = ref(null)
const listRef = ref(null)
const itemsRef = ref(null)
const activeIndex = ref(-1)
const reasonInput = ref(null)
const writingReason = ref(false)

// Invoice payment tracking
const isOriginalCreditSale = ref(false)
const isPartiallyPaid = ref(false)
const originalPaidAmount = ref(0)
const originalOutstandingAmount = ref(0)

// UI state
const returnModal = reactive({ visible: false })
// With a preselected invoice there is no search step: nothing shows until it is checked
const isOpen = computed(
	() => returnModal.visible || (props.modelValue && !props.preselectedInvoice?.name),
)
const searchLocked = computed(() => isOffline.value || !settingsStore.allowReturn)
const returnExpiredDialog = reactive({
	visible: false,
	invoiceName: "",
	invoiceDate: "",
	daysSince: 0,
	allowedDays: 0,
})

// Resource for loading recent invoices (only those with items available for return)
const loadInvoicesResource = createResource({
	url: "pos_next.api.invoices.get_returnable_invoices",
	makeParams() {
		return {
			limit: 50,
			pos_profile: props.posProfile,
		}
	},
	auto: false,
	onSuccess(data) {
		if (data) {
			invoiceList.value = data
		}
	},
	onError(error) {
		console.error("Error loading invoices:", error)
		showError(__("Failed to load recent invoices"))
	},
})

// Resource for searching a specific invoice by number (searches entire database)
const searchInvoiceByNumberResource = createResource({
	url: "pos_next.api.invoices.search_invoice_by_number",
	auto: false,
	onSuccess(data) {
		if (data && data.length > 0) {
			// Merge search results with existing invoice list, avoiding duplicates
			const existingNames = new Set(invoiceList.value.map((inv) => inv.name))
			const newInvoices = data.filter((inv) => !existingNames.has(inv.name))
			if (newInvoices.length > 0) {
				// Add to the beginning of the list so they appear first
				invoiceList.value = [...newInvoices, ...invoiceList.value]
			}
		}
	},
	onError(error) {
		console.error("Error searching invoice:", error)
	},
})

// Resource for loading payment methods from POS Profile
const loadPaymentMethodsResource = createResource({
	url: "frappe.client.get",
	makeParams() {
		return {
			doctype: "POS Profile",
			name: props.posProfile,
			fields: JSON.stringify(["name", "payments"]),
		}
	},
	auto: false,
	onSuccess(data) {
		if (data && data.payments) {
			paymentMethods.value = data.payments
			// Re-initialize refund payments now that we know the current
			// profile's modes. initializePaymentsFromInvoice() may have
			// already run (from fetchInvoiceResource.onSuccess) before
			// paymentMethods were loaded — in that case it skipped the
			// foreign mode remap. Now that modes are available, re-run
			// to validate and remap any foreign modes from cross-branch
			// returns. See initializePaymentsFromInvoice() JSDoc for details.
			if (originalInvoice.value) {
				initializePaymentsFromInvoice()
				syncSinglePayment()
			}
		}
	},
	onError(error) {
		console.error("Error loading payment methods:", error)
	},
})

// Resource for fetching a prepared return invoice.
// Uses ERPNext's make_sales_return() which creates a properly structured return document
// with all child tables (sales_team, taxes, etc.) copied from the original invoice.
// This ensures sales commissions are correctly reversed when processing returns.
const fetchInvoiceResource = createResource({
	url: "pos_next.api.invoices.prepare_return_invoice",
	auto: false,
	onSuccess(data) {
		if (data) {
			// Store the complete return document from make_sales_return.
			// This includes sales_team entries needed for commission reversal.
			preparedReturnDoc.value = data

			// The API returns original invoice data in _original_invoice for reference
			const origInvoice = data._original_invoice || {}

			// Filter items that still have quantity available for return.
			// The API calculates remaining_qty by subtracting previously returned quantities.
			const availableItems = data.items.filter((item) => item.remaining_qty > 0)

			if (availableItems.length === 0) {
				showWarning(
					__("All items from this invoice have already been returned"),
				)
				originalInvoice.value = null
				preparedReturnDoc.value = null
				returnItems.value = []
				leaveReturnStep()
				return
			}

			// Store original invoice data for display in the UI
			originalInvoice.value = {
				name: data.return_against,
				customer: data.customer,
				customer_name: origInvoice.customer_name || data.customer_name,
				company: data.company,
				posting_date: origInvoice.posting_date,
				grand_total: origInvoice.grand_total,
				paid_amount: origInvoice.paid_amount,
				outstanding_amount: origInvoice.outstanding_amount,
				payments: origInvoice.payments || [],
				docstatus: 1, // Already validated by backend
				is_return: 0,
			}

			// Map items for UI display and selection.
			// - sales_invoice_item: links to original item row for accurate return tracking
			// - remaining_qty: maximum quantity user can return for this item
			returnItems.value = availableItems.map((item) => ({
				...item,
				name: item.sales_invoice_item,
				quantity: item.remaining_qty,
				selected: false,
				return_qty: item.remaining_qty,
				original_qty: item.original_qty,
			}))
			returnItems.value.forEach(normalizeItemQuantity)

			// Calculate payment totals from original invoice for refund handling
			const totalPaidFromPayments =
				origInvoice.payments?.reduce(
					(sum, p) => sum + Math.abs(p.amount || 0),
					0,
				) || 0
			originalPaidAmount.value =
				origInvoice.paid_amount || totalPaidFromPayments || 0
			originalOutstandingAmount.value = origInvoice.outstanding_amount || 0

			// Detect credit sale (Pay on Account): no payments recorded OR full amount outstanding.
			// Credit sales don't require cash refund - they reverse the accounts receivable.
			const hasNoPayments =
				!origInvoice.payments || origInvoice.payments.length === 0
			const isFullyUnpaid =
				Math.abs(origInvoice.outstanding_amount - origInvoice.grand_total) <
				0.01
			isOriginalCreditSale.value =
				hasNoPayments || (totalPaidFromPayments < 0.01 && isFullyUnpaid)

			// Detect partial payment: some amount paid but still has outstanding balance.
			// Partial payments require proportional refund calculation.
			isPartiallyPaid.value =
				originalPaidAmount.value > 0 && originalOutstandingAmount.value > 0

			// Load payment methods if not already loaded
			if (paymentMethods.value.length === 0 && props.posProfile) {
				loadPaymentMethodsResource.reload()
			}

			// Set up refund payment rows based on original invoice payments
			initializePaymentsFromInvoice()
		}
	},
	onError(error) {
		console.error("Error fetching invoice:", error)
		// Close the return modal since we can't proceed
		leaveReturnStep()
		// Extract and show the actual error message (e.g., return period expired)
		const errorMsg = extractErrorMessage(
			error,
			__("Failed to load invoice details"),
		)
		showError(errorMsg)
	},
})

// Resource for submitting the return invoice to the server
const createReturnResource = createResource({
	url: "pos_next.api.invoices.submit_invoice",
	makeParams() {
		// Use the prepared return document as the base.
		// This document was created by ERPNext's make_sales_return() and contains
		// the sales_team entries from the original invoice.
		const baseDoc = preparedReturnDoc.value || {}

		const invoiceData = {
			doctype: preparedReturnDoc.value?.doctype || "Sales Invoice",
			pos_profile: props.posProfile,
			posa_pos_opening_shift: props.posOpeningShift,
			customer: baseDoc.customer || originalInvoice.value.customer,
			company: baseDoc.company || originalInvoice.value.company,
			is_return: 1,
			return_against: baseDoc.return_against || originalInvoice.value.name,
			// Setting to 0 ensures GL entries point to original invoice,
			// which reduces its outstanding amount and updates its status
			update_outstanding_for_self: 0,
			is_pos: 1,
			update_stock: 1,
			// Include sales_team from the prepared document.
			// This ensures sales commission is reversed for the returned items.
			sales_team:
				baseDoc.sales_team?.map((member) => ({
					sales_person: member.sales_person,
					allocated_percentage: member.allocated_percentage || 0,
				})) || [],
			// Build items array from user's selection with negative quantities for return
			items: selectedItems.value.map((item) => ({
				item_code: item.item_code,
				item_name: item.item_name,
				qty: -Math.abs(item.return_qty),
				rate: item.rate,
				warehouse: item.warehouse,
				uom: item.uom,
				conversion_factor: item.conversion_factor || 1,
				// Link to original invoice item row for accurate return tracking in ERPNext
				sales_invoice_item: item.name,
			})),
			// Flag to indicate return amount should be added to customer credit balance
			add_to_customer_balance: addToCustomerCredit.value,
			// Payment amounts are negative for refunds
			// If addToCustomerCredit is true, send empty payments array so outstanding stays negative
			// This negative outstanding becomes customer credit balance
			payments: addToCustomerCredit.value
				? []
				: refundPayments.value.map((payment) => ({
						mode_of_payment: payment.mode_of_payment,
						amount: -Math.abs(payment.amount),
				  })),
			remarks:
				returnReason.value ||
				__("Return against {0}", [originalInvoice.value.name]),
		}

		// Return in the correct format: invoice as JSON string
		return {
			invoice: JSON.stringify(invoiceData),
			data: JSON.stringify({}),
		}
	},
	auto: false,
	transform(data) {
		// Check if the response contains an error even on "success"
		if (data && data.exc) {
			throw data
		}
		return data
	},
	onSuccess(data) {
		submitError.value = ""
		isSubmitting.value = false
		emit("return-created", data)

		// Reload the invoice list to remove fully returned invoices
		loadInvoicesResource.reload()

		// Close return modal and go back to invoice list
		closeReturnModal()
		showSuccess(__("Return invoice {0} created successfully", [data.name]))
	},
	onError(error) {
		isSubmitting.value = false
		const errorMsg = extractErrorMessage(error)
		submitError.value = errorMsg
		console.error("Error creating return - full error object:", error)
	},
})

// Lifecycle hooks
onMounted(() => {
	if (props.posProfile) {
		loadPaymentMethodsResource.reload()
	}
	document.addEventListener("keydown", handleKeyboardShortcuts)
})

onUnmounted(() => {
	document.removeEventListener("keydown", handleKeyboardShortcuts)
	// Clean up any pending debounced search
	if (serverSearchTimeout) {
		clearTimeout(serverSearchTimeout)
		serverSearchTimeout = null
	}
})

// Watchers
let openedFor = null // Preselected invoice handled when the dialog opened
watch(
	() => props.modelValue,
	(val) => {
		if (val) {
			openedFor = props.preselectedInvoice?.name || null
			if (openedFor) {
				// Skip the search step
				checkValidityAndOpenModal(openedFor, true)
			} else {
				loadInvoicesResource.reload()
			}
		} else {
			resetForm()
		}
	},
)

// Watch for preselectedInvoice changes to handle subsequent return requests
// This handles the case when the dialog is opened again with a different invoice
watch(
	() => props.preselectedInvoice,
	(newInvoice, oldInvoice) => {
		// Only trigger if modelValue is true and we have a new invoice
		if (
			props.modelValue &&
			newInvoice?.name &&
			newInvoice.name !== oldInvoice?.name &&
			newInvoice.name !== openedFor
		) {
			openedFor = newInvoice.name
			checkValidityAndOpenModal(newInvoice.name, true)
		}
	},
)

// Clear search input when expired dialog closes
watch(
	() => returnExpiredDialog.visible,
	(val) => {
		if (!val) {
			invoiceListFilter.value = ""
		}
	},
)

// Computed properties
const selectedItems = computed(() =>
	returnItems.value.filter((item) => item.selected && item.return_qty > 0),
)

const filteredReturnItems = computed(() => {
	if (!itemSearchFilter.value) return returnItems.value
	const searchTerm = itemSearchFilter.value.toLowerCase()
	return returnItems.value.filter(
		(item) =>
			item.item_name?.toLowerCase().includes(searchTerm) ||
			item.item_code?.toLowerCase().includes(searchTerm),
	)
})

const hasOpenShift = computed(() => Boolean(props.posOpeningShift))

// Use rate_with_tax (includes tax) for accurate refund calculation
const returnTotal = computed(() =>
	roundCurrency(
		selectedItems.value.reduce(
			(sum, item) =>
				sum +
				roundCurrency(item.return_qty * (item.rate_with_tax || item.rate)),
			0,
		),
	),
)

const totalPaymentAmount = computed(() =>
	roundCurrency(
		refundPayments.value.reduce(
			(sum, payment) => sum + (Number(payment.amount) || 0),
			0,
		),
	),
)

const maxRefundableAmount = computed(() => {
	if (!originalInvoice.value) return 0
	if (!isPartiallyPaid.value && !isOriginalCreditSale.value)
		return returnTotal.value

	const grandTotal = Math.abs(originalInvoice.value.grand_total) || 1
	const returnRatio = returnTotal.value / grandTotal
	return roundCurrency(
		Math.min(returnTotal.value, originalPaidAmount.value * returnRatio),
	)
})

// Amount that goes toward credit balance (for partially paid invoices)
const creditAdjustmentAmount = computed(() =>
	isPartiallyPaid.value
		? roundCurrency(Math.max(0, returnTotal.value - maxRefundableAmount.value))
		: 0,
)

// Summary display helpers for the Return Summary section
const showPartialBreakdown = computed(
	() => isPartiallyPaid.value && !isOriginalCreditSale.value,
)
const sumLabel = computed(() => {
	if (isOriginalCreditSale.value) return __("Off the customer's debt")
	if (addToCustomerCredit.value) return __("Customer Credit")
	return __("Refund to customer")
})
const summaryRefundAmount = computed(() =>
	showPartialBreakdown.value ? maxRefundableAmount.value : returnTotal.value,
)

// What the refund methods must add up to
const refundTarget = computed(() => (isPartiallyPaid.value ? maxRefundableAmount.value : returnTotal.value))
const paymentsMatch = computed(() => Math.abs(totalPaymentAmount.value - refundTarget.value) < 0.01)

const allSelected = computed(
	() =>
		filteredReturnItems.value.length > 0 &&
		filteredReturnItems.value.every((item) => item.selected && item.return_qty === item.quantity),
)

const originalModes = computed(() => new Set((originalInvoice.value?.payments || []).map((p) => p.mode_of_payment)))
const methodChoices = computed(() => {
	const modes = paymentMethods.value.map((m) => m.mode_of_payment)
	// Profile methods not loaded: offer what the invoice was paid with
	return modes.length ? modes : refundPayments.value.map((p) => p.mode_of_payment).filter(Boolean)
})
const isSplit = computed(() => !addToCustomerCredit.value && refundPayments.value.length > 1)

const canCreateReturn = computed(() => {
	if (!settingsStore.allowReturn) return false
	const hasSelectedItems = selectedItems.value.length > 0
	if (!hasSelectedItems || !hasOpenShift.value) return false
	// Credit sale returns and "add to customer credit" returns don't need payment validation
	if (isOriginalCreditSale.value || addToCustomerCredit.value) return true

	const payments = refundPayments.value
	if (isPartiallyPaid.value) {
		if (!payments.length) return true
		const hasValidPayments = payments.every(
			(payment) => payment.mode_of_payment && payment.amount >= 0,
		)
		return (
			hasValidPayments &&
			Math.abs(totalPaymentAmount.value - maxRefundableAmount.value) < 0.01
		)
	}

	if (!payments.length) return false
	const hasValidPayments = payments.every(
		(payment) => payment.mode_of_payment && payment.amount > 0,
	)
	return (
		hasValidPayments &&
		Math.abs(totalPaymentAmount.value - returnTotal.value) < 0.01
	)
})

// Shared filter function to avoid duplicate code
const filterInvoicesByTerm = (invoices, searchTerm) => {
	if (!searchTerm) return invoices
	const term = searchTerm.toLowerCase()
	return invoices.filter(
		(invoice) =>
			invoice.name.toLowerCase().includes(term) ||
			invoice.customer_name?.toLowerCase().includes(term) ||
			invoice.contact_mobile?.toLowerCase().includes(term),
	)
}

// Memoized search term to avoid recalculating in multiple computeds
const normalizedSearchTerm = computed(
	() => invoiceListFilter.value?.trim() || "",
)

const filteredInvoiceList = computed(() => {
	return filterInvoicesByTerm(invoiceList.value, normalizedSearchTerm.value)
})

// Debounce timer for server search (will be cleaned up on unmount)
let serverSearchTimeout = null

// Helper to check if search term looks like an invoice number
const looksLikeInvoiceNumber = (term) =>
	INVOICE_PATTERN.test(term) ||
	INVOICE_FORMAT_PATTERN.test(term) ||
	term.includes("-")

// Watch for search input changes and auto-search server when no local matches
watch(normalizedSearchTerm, (searchTerm) => {
	// Clear any pending search
	if (serverSearchTimeout) {
		clearTimeout(serverSearchTimeout)
		serverSearchTimeout = null
	}

	// Early exit conditions
	if (!searchTerm || searchTerm.length < MIN_SERVER_SEARCH_LENGTH) return
	if (!looksLikeInvoiceNumber(searchTerm)) return

	// Check if we already have this in local results (reuse filtered list)
	if (filteredInvoiceList.value.length > 0) return

	// Debounce server search
	serverSearchTimeout = setTimeout(() => {
		searchInvoiceByNumberResource.submit({
			search_term: searchTerm,
			pos_profile: props.posProfile,
		})
	}, SEARCH_DEBOUNCE_MS)
})

// Auto-populate payment amount when return total changes (single payment only)
watch(returnTotal, syncSinglePayment)

function syncSinglePayment() {
	if (!returnModal.visible || isOriginalCreditSale.value) return
	if (refundPayments.value.length !== 1 || returnTotal.value <= 0) return

	refundPayments.value[0].amount = isPartiallyPaid.value
		? roundCurrency(maxRefundableAmount.value)
		: returnTotal.value
}

// Methods
function extractErrorMessage(
	error,
	fallbackMessage = __("Failed to create return invoice"),
) {
	if (!error) return fallbackMessage
	if (error.messages?.length) return error.messages.join(", ")

	if (error._server_messages) {
		try {
			const serverMessages = JSON.parse(error._server_messages)
			const firstMessage = serverMessages[0] && JSON.parse(serverMessages[0])
			if (firstMessage?.message) return firstMessage.message
		} catch (parseError) {
			// Ignore JSON parse errors, continue to other extraction methods
		}
	}

	if (typeof error.exc === "string") {
		const validationMatch = error.exc.match(/ValidationError: (.+?)\\n/)
		if (validationMatch) return validationMatch[1]
	}

	if (error.httpStatusText && error.httpStatusText !== "Expectation Failed")
		return error.httpStatusText
	if (error.message && error.message !== "ValidationError") return error.message
	return fallbackMessage
}

function normalizeItemQuantity(item) {
	const maxQuantity = Number(item.quantity) || 0
	const currentQuantity = Number(item.return_qty)
	// Weighed items are returned in fractions (0.5 kg), so only zero and below fall back to one
	const validQuantity = currentQuantity > 0 ? currentQuantity : 1
	item.return_qty = Math.min(validQuantity, maxQuantity || validQuantity)
}

function validateSelectedItems() {
	const invalidItems = selectedItems.value.filter(
		(item) => item.return_qty > item.quantity,
	)
	if (!invalidItems.length) return true

	invalidItems.forEach(normalizeItemQuantity)
	const errorDetails = invalidItems
		.map((item) =>
			__("{0}: maximum {1}", [item.item_name || item.item_code, item.quantity]),
		)
		.join("\n")
	const errorMessage = __(
		"Adjust return quantities before submitting.\n\n{0}",
		[errorDetails],
	)
	submitError.value = errorMessage
	return false
}

function addPaymentRow() {
	// The next unused method is ready: usually only the amount is left to type
	const used = new Set(refundPayments.value.map((payment) => payment.mode_of_payment))
	refundPayments.value.push({ mode_of_payment: methodChoices.value.find((method) => !used.has(method)) || "", amount: 0 })
}

function removePaymentRow(paymentIndex) {
	refundPayments.value.splice(paymentIndex, 1)
	syncSinglePayment()
}

function fillRest(payment) {
	const others = totalPaymentAmount.value - (Number(payment.amount) || 0)
	payment.amount = Math.max(0, roundCurrency(refundTarget.value - others))
}

function isMethodOn(method) {
	return !addToCustomerCredit.value && !isSplit.value && refundPayments.value[0]?.mode_of_payment === method
}

/** One tap refunds everything with this method */
function chooseMethod(method) {
	addToCustomerCredit.value = false
	refundPayments.value = [{ mode_of_payment: method, amount: refundTarget.value }]
}

function pickReason(reason) {
	const same = !writingReason.value && returnReason.value === reason
	writingReason.value = false
	returnReason.value = same ? "" : reason
}

function writeReason() {
	if (!writingReason.value) returnReason.value = ""
	writingReason.value = true
	nextTick(() => reasonInput.value?.focus())
}

/**
 * Cross-branch return — frontend safety net (Layer 2).
 *
 * Pre-fills refund payment rows from the original invoice's payments.
 * The backend (prepare_return_invoice) already remaps foreign payment modes
 * by type (Cash→Cash, Bank→Bank) via _remap_foreign_payment_modes. This
 * function provides a second line of defense: if a mode in the original
 * invoice doesn't exist in the current POS profile's paymentMethods, it
 * falls back to the profile's default (first) mode.
 *
 * Timing:
 *   - Called from fetchInvoiceResource.onSuccess (may run before
 *     paymentMethods are loaded from the async profile fetch).
 *   - If paymentMethods is empty, we skip the remap and trust the
 *     backend's remapped values. loadPaymentMethodsResource.onSuccess
 *     will re-call this function once methods are available.
 *
 * The payment mode dropdown (<select>) only shows modes from the current
 * profile's paymentMethods. A foreign mode would appear as an unselectable
 * value, so this remap also ensures the dropdown works correctly.
 */
function initializePaymentsFromInvoice() {
	if (isOriginalCreditSale.value) {
		refundPayments.value = []
		return
	}

	const defaultMode = paymentMethods.value[0]?.mode_of_payment || ""

	const invoicePayments = originalInvoice.value?.payments
	if (invoicePayments?.length) {
		// Only remap when paymentMethods are loaded. When null (not yet loaded),
		// the backend has already remapped via _remap_foreign_payment_modes,
		// so the modes are safe to use as-is.
		const currentModes = paymentMethods.value.length
			? new Set(paymentMethods.value.map((m) => m.mode_of_payment))
			: null

		refundPayments.value = invoicePayments.map((payment) => ({
			mode_of_payment:
				currentModes && !currentModes.has(payment.mode_of_payment)
					? defaultMode
					: payment.mode_of_payment,
			amount: isPartiallyPaid.value ? 0 : Math.abs(payment.amount),
		}))
	} else {
		refundPayments.value = [
			{
				mode_of_payment: defaultMode,
				amount: 0,
			},
		]
	}
}

// Resource for checking invoice return validity (defined early for use in helpers)
const checkInvoiceValidityResource = createResource({
	url: "pos_next.api.invoices.check_invoice_return_validity",
	auto: false,
})

/**
 * Shared validity handler - processes validity response and shows appropriate UI
 * Returns true if invoice is valid, false otherwise
 */
function handleValidityResponse(validity) {
	if (validity.valid) return true

	if (validity.error_type === "return_period_expired") {
		Object.assign(returnExpiredDialog, {
			invoiceName: validity.invoice_name,
			invoiceDate: validity.invoice_date,
			daysSince: validity.days_since,
			allowedDays: validity.allowed_days,
			visible: true,
		})
	} else if (validity.error_type === "not_found") {
		showError(validity.message || __("Invoice not found"))
	} else {
		showError(validity.message || __("Cannot process return for this invoice"))
	}
	return false
}

/**
 * Opens return modal after fetching invoice details
 */
function openReturnModal(invoice) {
	resetReturn()
	fetchInvoiceResource.fetch({
		invoice_name: invoice.name,
		pos_opening_shift: props.posOpeningShift,
	})
	returnModal.visible = true
}

/**
 * Check validity and open return modal if valid
 * @param {string} invoiceName - Invoice name to check
 * @param {boolean} fallbackOnError - If true, opens modal directly on validity check error
 */
async function checkValidityAndOpenModal(invoiceName, fallbackOnError = false) {
	try {
		const validity = await checkInvoiceValidityResource.fetch({
			invoice_name: invoiceName,
		})
		if (handleValidityResponse(validity)) {
			openReturnModal({ name: invoiceName })
		} else {
			leaveReturnStep()
		}
	} catch (error) {
		console.error("Error checking invoice validity:", error)
		if (fallbackOnError) {
			// Fallback to direct open if validity check fails
			openReturnModal({ name: invoiceName })
		} else {
			showError(__("Failed to check invoice"))
		}
	}
}

/**
 * Search for an invoice directly by invoice number.
 */
async function searchInvoiceDirectly() {
	const searchTerm = normalizedSearchTerm.value
	if (!searchTerm || !looksLikeInvoiceNumber(searchTerm)) return
	await checkValidityAndOpenModal(searchTerm, false)
}

function closeReturnModal() {
	returnModal.visible = false
	resetForm()
	// Notify parent that the return dialog is closed
	emit("update:modelValue", false)
}

/** Back to the search step, or out when the invoice was chosen elsewhere */
function leaveReturnStep() {
	if (props.preselectedInvoice?.name) closeReturnModal()
	else returnModal.visible = false
}

function goBack() {
	leaveReturnStep()
	resetReturn()
	if (!byFinger.value) nextTick(() => invoiceSearchInput.value?.focus())
}

watch(originalInvoice, (invoice) => {
	if (invoice && !byFinger.value) nextTick(() => itemsRef.value?.querySelector(".shift-step__in")?.focus({ preventScroll: true }))
})

function toggleAll() {
	if (allSelected.value) deselectAllItems()
	else selectAllFilteredItems()
}

function selectAllFilteredItems() {
	filteredReturnItems.value.forEach((item) => {
		item.selected = true
		item.return_qty = item.quantity
	})
}

function deselectAllItems() {
	returnItems.value.forEach((item) => {
		item.selected = false
	})
}

function toggleItemSelection(item) {
	item.selected = !item.selected
	if (item.selected) item.return_qty = item.quantity
}

function handleKeyboardShortcuts(event) {
	if (!returnModal.visible) return

	const isModifierPressed = event.ctrlKey || event.metaKey

	// Ctrl/Cmd+A selects all filtered items (respects search filter)
	if (isModifierPressed && event.key === "a") {
		event.preventDefault()
		selectAllFilteredItems()
	}
	if (
		isModifierPressed &&
		event.key === "Enter" &&
		canCreateReturn.value &&
		!isSubmitting.value
	) {
		event.preventDefault()
		handleCreateReturn()
	}
}

// The counter starts at 0 = not returned; anything above selects the item
function stepUp(item) {
	if (!item.selected) {
		item.selected = true
		item.return_qty = 1
		normalizeItemQuantity(item)
	} else {
		item.return_qty = Math.min(item.return_qty + 1, item.quantity)
	}
}

function stepDown(item) {
	if (item.return_qty > 1) item.return_qty = Math.max(1, item.return_qty - 1)
	else item.selected = false
}

function typeQuantity(item, event) {
	const value = Number.parseFloat(event.target.value)
	item.selected = value > 0
	if (item.selected) item.return_qty = value
}

function commitQuantity(item, event) {
	if (item.selected) normalizeItemQuantity(item)
	event.target.value = item.selected ? item.return_qty : ""
}

async function handleCreateReturn() {
	if (!canCreateReturn.value || isSubmitting.value) return
	if (!hasOpenShift.value) {
		const message = __("Open a shift before creating a return invoice.")
		submitError.value = message
		return
	}

	if (!validateSelectedItems()) {
		return
	}

	submitError.value = ""
	isSubmitting.value = true

	try {
		const result = await createReturnResource.submit()

		// Check if result contains an error (HTTP 417 might return error in response body)
		if (result && result.exc) {
			throw result
		}
	} catch (error) {
		console.error("Caught error in handleCreateReturn:", error)
		if (!submitError.value) {
			const errorMsg = extractErrorMessage(error)
			submitError.value = errorMsg
		}
	} finally {
		isSubmitting.value = false
	}
}

/** Clears the chosen invoice; the search list stays */
function resetReturn() {
	originalInvoice.value = null
	preparedReturnDoc.value = null
	returnItems.value = []
	returnReason.value = ""
	writingReason.value = false
	refundPayments.value = []
	itemSearchFilter.value = ""

	submitError.value = ""
	isSubmitting.value = false

	// Reset payment tracking state
	isOriginalCreditSale.value = false
	isPartiallyPaid.value = false
	originalPaidAmount.value = 0
	originalOutstandingAmount.value = 0
	addToCustomerCredit.value = false
}

function resetForm() {
	resetReturn()
	invoiceList.value = []
	invoiceListFilter.value = ""
	activeIndex.value = -1
	returnModal.visible = false
}

function formatCurrency(amount) {
	return formatCurrencyUtil(Number.parseFloat(amount || 0), props.currency)
}

// --- Search step ------------------------------------------------------------
function moveActive(step) {
	const count = filteredInvoiceList.value.length
	if (!count) return
	activeIndex.value = (Math.max(activeIndex.value, step > 0 ? -1 : 0) + step + count) % count
	nextTick(() => listRef.value?.querySelector(".is-on")?.scrollIntoView({ block: "nearest" }))
}

function pickInvoice(invoice) {
	// A searched invoice may be too old: check the return period first
	if (normalizedSearchTerm.value) checkValidityAndOpenModal(invoice.name, true)
	else openReturnModal(invoice)
}

function openActiveOrSearch() {
	const list = filteredInvoiceList.value
	const term = normalizedSearchTerm.value.toLowerCase()
	const hit =
		list[activeIndex.value] ||
		(term && (list.find((inv) => inv.name.toLowerCase() === term) || (list.length === 1 && list[0])))
	if (hit) pickInvoice(hit)
	else searchInvoiceDirectly()
}

function onSearchEscape(event) {
	if (!invoiceListFilter.value) return // The dialog closes
	event.preventDefault()
	clearSearch()
}

function clearSearch() {
	invoiceListFilter.value = ""
	activeIndex.value = -1
	invoiceSearchInput.value?.focus()
}
</script>
