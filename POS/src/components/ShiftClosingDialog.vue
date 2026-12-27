<template>
	<Teleport to="body">
		<div
			v-if="open"
			ref="page"
			class="pagex deskx"
			role="dialog"
			:aria-label="__('Close Shift')"
			tabindex="-1"
			@keydown="onPageKey"
		>
			<header class="deskx__bar">
				<button
					type="button"
					class="btn btn--ghost btn--icon"
					:aria-label="showSuccessReport ? __('Close') : __('Back')"
					:disabled="submitResource.loading"
					@click="counterOpen ? (counterOpen = false) : closeDialog()"
				>
					<WaIcon name="chevronEnd" class="desk-fwd desk-back" />
				</button>
				<div class="deskx__t">
					<h1>{{ __('Close Shift') }}</h1>
					<small v-if="closingData">
						{{ closingData.pos_profile }} · {{ __('From') }}
						<bdi class="num">{{ formatDateTime(closingData.period_start_date) }}</bdi>
						<template v-if="shouldShowSummary"> · {{ __('Duration') }} {{ getShiftDuration() }}</template>
					</small>
				</div>
			</header>

			<!-- Load error -->
			<div v-if="!closingData && (closingDataResource.error || errorMessage)" class="desk-mid">
				<p class="desk-alert desk-alert--dg" role="alert">
					<WaIcon name="alert" />
					<span><b>{{ __('Failed to Load Shift Data') }}</b><small>{{ errorMessage || errorText(closingDataResource.error) }}</small></span>
				</p>
				<button type="button" class="btn" :disabled="closingDataResource.loading" @click="loadClosingData">
					<WaIcon name="sync" /><span>{{ __('Retry') }}</span>
				</button>
			</div>

			<p v-else-if="!closingData" class="desk-wait" role="status">{{ __('Loading shift data...') }}</p>

			<div v-else class="deskx__body">
				<p v-if="showIdleWarning && !showSuccessReport" class="desk-alert desk-alert--wn" role="status">
					<WaIcon name="warn" />
					<span>{{ __('This screen has been open for over a minute and the shift timer is stopped. Close the shift, or go back to continue.') }}</span>
				</p>

				<!-- Sales summary (never shown when expected amounts are hidden) -->
				<section v-if="shouldShowSummary && !counterOpen" class="panel desk-sum" :aria-label="__('Shift Summary')">
					<div class="shift-fig">
						<span>{{ __('Sales') }}</span>
						<b class="num">{{ money(grossSales) }}</b>
						<small>{{ __('{0} invoices', [closingData.sales_count || salesInvoiceCount]) }}</small>
					</div>
					<div v-if="hasReturns" class="shift-fig is-dg">
						<span>{{ __('Returns') }}</span>
						<b class="num"><bdi dir="ltr">−{{ money(closingData.returns_total) }}</bdi></b>
						<small>{{ __('{0} returns', [closingData.returns_count]) }}</small>
					</div>
					<div class="shift-fig">
						<span>{{ __('Net Sales') }}</span>
						<b class="num">{{ money(closingData.grand_total) }}</b>
						<small>{{ __('After returns') }}</small>
					</div>
					<div class="shift-fig">
						<span>{{ __('Tax Collected') }}</span>
						<b class="num">{{ money(totalTax) }}</b>
						<small>{{ __('Net tax') }}</small>
					</div>
				</section>

				<div :class="['shift', { 'desk-solo': !cashPayment || isMobile, 'is-counting': counterOpen }]">
					<!-- Helper: count the notes; the sum goes into the cash row -->
					<section v-if="cashPayment && (!isMobile || counterOpen)" class="panel shift-count" aria-labelledby="shiftCountTitle">
						<div class="panel__head">
							<div class="shift-head">
								<span class="shift-tile"><WaIcon name="cash" size="md" /></span>
								<div>
									<h2 id="shiftCountTitle" class="panel__title">{{ __('Count the cash') }}</h2>
									<span class="panel__note">{{ __('Type how many of each note. The total goes to the cash row.') }}</span>
								</div>
							</div>
						</div>
						<div class="shift-row shift-row--head" aria-hidden="true">
							<span>{{ __('Note') }}</span><span>{{ __('Count') }}</span><span>{{ __('Total') }}</span>
						</div>
						<div class="shift-rows" role="group" aria-labelledby="shiftCountTitle">
							<div v-for="note in notes" :key="note" class="shift-row">
								<label class="shift-den" :for="`shift-note-${note}`"><b class="num">{{ money(note) }}</b></label>
								<div class="shift-step">
									<button
										type="button"
										class="shift-step__btn"
										tabindex="-1"
										:disabled="locked || !counts[note]"
										:aria-label="__('One less of {0}', [note])"
										@click="setCount(note, (counts[note] || 0) - 1)"
									>
										<WaIcon name="minus" />
									</button>
									<input
										:id="`shift-note-${note}`"
										class="shift-step__in num"
										type="number"
										inputmode="numeric"
										min="0"
										step="1"
										placeholder="0"
										:value="counts[note] || ''"
										:disabled="locked"
										@input="setCount(note, $event.target.value)"
										@focus="$event.target.select()"
										@keydown="onAmountKey"
									/>
									<button
										type="button"
										class="shift-step__btn"
										tabindex="-1"
										:disabled="locked"
										:aria-label="__('One more of {0}', [note])"
										@click="setCount(note, (counts[note] || 0) + 1)"
									>
										<WaIcon name="plus" />
									</button>
								</div>
								<span :class="['shift-sub num', { 'is-zero': !counts[note] }]">{{ money(note * (counts[note] || 0)) }}</span>
							</div>
						</div>
						<div class="shift-total">
							<div class="shift-fig">
								<span>{{ __('Counted cash') }}</span>
								<b class="num shift-big">{{ money(cashPayment.closing_amount) }}</b>
							</div>
							<template v-if="shouldShowSummary">
								<div class="shift-fig">
									<span>{{ __('Expected cash') }}</span>
									<b class="num shift-mid">{{ money(cashPayment.expected_amount) }}</b>
								</div>
								<div v-if="cashPayment._touched" class="shift-fig shift-fig--diff">
									<span>{{ __('Variance') }}</span>
									<span :class="['badge shift-diff', `badge--${diffInfo(cashPayment.difference).cls}`]">
										{{ diffInfo(cashPayment.difference).word }}
										<span v-if="diffInfo(cashPayment.difference).amount" class="num">{{ diffInfo(cashPayment.difference).amount }}</span>
									</span>
								</div>
							</template>
							<button v-if="isMobile" type="button" class="btn btn--pri btn--lg shift-done" @click="counterOpen = false">
								<WaIcon name="check" /><span>{{ __('Done') }}</span>
							</button>
						</div>
					</section>

					<aside v-if="!counterOpen" class="shift-side">
						<section class="panel shift-modes shift-close" aria-labelledby="shiftMethodsTitle">
							<div class="panel__head">
								<div class="shift-head">
									<span class="shift-tile"><WaIcon name="table" size="md" /></span>
									<div>
										<h2 id="shiftMethodsTitle" class="panel__title">{{ __('Counted amounts') }}</h2>
										<span class="panel__note">{{ reconciliationMessage }}</span>
									</div>
								</div>
								<span v-if="showSuccessReport" class="badge badge--ok"><WaIcon name="tick" size="xs" />{{ __('Closed') }}</span>
							</div>

							<div class="shift-side__body">
								<div
									:class="['shift-mt', hideExpectedAmount ? 'shift-mt--open' : 'desk-mt']"
									role="table"
									:aria-label="__('Payment methods')"
								>
									<div class="shift-mt__r shift-mt__h" role="row">
										<span role="columnheader">{{ __('Payment Method') }}</span>
										<template v-if="!hideExpectedAmount">
											<span role="columnheader">{{ __('Opening') }}</span>
											<span role="columnheader">{{ __('Expected') }}</span>
										</template>
										<span role="columnheader">{{ __('Counted') }}</span>
										<span v-if="!hideExpectedAmount" role="columnheader">{{ __('Variance') }}</span>
									</div>
									<div
										v-for="(payment, idx) in closingData.payment_reconciliation"
										:key="idx"
										:class="['shift-mt__r', { 'is-missing': showMissing && !isEntered(payment) }]"
										role="row"
									>
										<span class="shift-mt__m" role="rowheader">
											<WaIcon :name="payment === cashPayment ? 'cash' : getPaymentIcon(payment.mode_of_payment)" size="xs" />
											<b>{{ payment.mode_of_payment }}</b>
										</span>
										<template v-if="!hideExpectedAmount">
											<span class="desk-mt__o" role="cell"><small>{{ __('Opening') }}</small><span class="num">{{ money(payment.opening_amount) }}</span></span>
											<span class="desk-mt__e" role="cell" :title="salesTitle(payment)"><small>{{ __('Expected') }}</small><span class="num">{{ money(payment.expected_amount) }}</span></span>
										</template>
										<span data-cl role="cell">
											<button
												v-if="isMobile && payment === cashPayment && !locked"
												type="button"
												class="btn btn--icon"
												:aria-label="__('Count the cash')"
												:title="__('Count the cash')"
												@click="counterOpen = true"
											>
												<WaIcon name="cash" />
											</button>
											<input
												:value="payment._touched ? payment.closing_amount : ''"
												class="shift-mt__in num"
												type="number"
												inputmode="decimal"
												min="0"
												step="0.01"
												placeholder="0"
												:disabled="locked"
												:aria-label="__('Enter actual amount for {0}', [payment.mode_of_payment])"
												:aria-invalid="showMissing && !isEntered(payment)"
												@input="onAmountInput(payment, $event.target.value)"
												@focus="$event.target.select()"
												@keydown="onAmountKey"
											/>
										</span>
										<span v-if="!hideExpectedAmount" class="desk-mt__d" role="cell">
											<span v-if="isEntered(payment)" :class="['shift-mt__d', `is-${diffInfo(payment.difference).cls}`]">
												{{ diffInfo(payment.difference).word }}
												<span v-if="diffInfo(payment.difference).amount" class="num">{{ diffInfo(payment.difference).amount }}</span>
											</span>
											<span v-else class="shift-mt__blind" :aria-label="__('Not counted yet')">—</span>
										</span>
									</div>
									<div v-if="!hideExpectedAmount" class="shift-mt__r shift-mt__t" role="row">
										<span role="rowheader">{{ __('Total') }}</span>
										<span class="desk-mt__o" role="cell"><small>{{ __('Opening') }}</small><span class="num">{{ money(getTotalOpening) }}</span></span>
										<span class="desk-mt__e" role="cell"><small>{{ __('Expected') }}</small><span class="num">{{ money(getTotalExpected) }}</span></span>
										<span class="desk-mt__c" role="cell"><small>{{ __('Counted') }}</small><span class="num">{{ money(getTotalActual) }}</span></span>
										<span class="desk-mt__d" role="cell">
											<span v-if="canSubmit" :class="['shift-mt__d', `is-${diffInfo(getTotalDifference).cls}`]">
												{{ diffInfo(getTotalDifference).word }}
												<span v-if="diffInfo(getTotalDifference).amount" class="num">{{ diffInfo(getTotalDifference).amount }}</span>
											</span>
											<span v-else class="shift-mt__blind" :aria-label="__('Not counted yet')">—</span>
										</span>
									</div>
								</div>

								<p v-if="submitResource.error || errorMessage" class="desk-alert desk-alert--dg" role="alert">
									<WaIcon name="alert" />
									<span><b>{{ __('Error Closing Shift') }}</b><small>{{ errorMessage || errorText(submitResource.error) }}</small></span>
									<button v-if="errorMessage" type="button" class="btn btn--sm btn--ghost btn--icon" :aria-label="__('Dismiss')" @click="errorMessage = ''"><WaIcon name="x" /></button>
								</p>

								<!-- Invoices kept on this device are not part of the numbers above -->
								<p v-if="syncStore.pendingInvoicesCount > 0 && !showSuccessReport" class="desk-alert desk-alert--wn" role="status">
									<WaIcon name="warn" />
									<span>
										<b>{{ __('{0} invoices not sent yet', [syncStore.pendingInvoicesCount]) }}</b>
										<small>{{ syncStore.isOffline ? __('They are saved on this device and are not in these totals.') : __('Send them before closing so the totals are right.') }}</small>
									</span>
									<button v-if="!syncStore.isOffline" type="button" class="btn btn--sm" :disabled="syncStore.isSyncing || locked" @click="sendPending">
										<WaIcon name="sync" /><span>{{ __('Send now') }}</span>
									</button>
								</p>

								<div v-if="showSuccessReport && cashPayment" class="shift-hand">
									<span>{{ __('Hand the counted cash to the manager') }}</span>
									<b class="num">{{ money(cashPayment.closing_amount) }}</b>
								</div>

								<p v-if="shouldShowSummary && invoiceCount === 0" class="desk-alert desk-alert--nf">
									<WaIcon name="info" />
									<span><b>{{ __('No Sales During This Shift') }}</b><small>{{ __('The counted amounts should equal the opening amounts.') }}</small></span>
								</p>

								<!-- Taxes -->
								<template v-if="shouldShowSummary && closingData.taxes && closingData.taxes.length > 0">
									<h3 class="shift-sec">{{ __('Taxes') }}</h3>
									<dl class="shift-dl desk-tax">
										<div v-for="(tax, idx) in closingData.taxes" :key="idx">
											<dt>{{ tax.account_head }} <span class="num">{{ formatQuantity(tax.rate) }}%</span></dt>
											<dd class="num">{{ money(tax.amount) }}</dd>
										</div>
										<div>
											<dt>{{ __('Total Tax Collected') }}</dt>
											<dd class="num">{{ money(totalTax) }}</dd>
										</div>
									</dl>
								</template>

								<!-- Invoices -->
								<template v-if="shouldShowSummary && invoiceCount > 0">
									<button
										type="button"
										class="desk-fold"
										:aria-expanded="showInvoiceDetails"
										aria-controls="shiftInvoices"
										@click="showInvoiceDetails = !showInvoiceDetails"
									>
										<WaIcon name="receipt" />
										<b>{{ __('Shift invoices') }}</b>
										<small class="num">{{ invoiceCount }}</small>
										<WaIcon name="caret" size="xs" class="desk-fold__c" />
									</button>
									<div v-show="showInvoiceDetails" id="shiftInvoices" class="desk-inv">
										<div v-for="(invoice, idx) in closingData.pos_transactions" :key="idx" class="desk-inv__r">
											<bdi class="num">{{ invoice.pos_invoice || invoice.sales_invoice || __('N/A') }}</bdi>
											<span class="desk-inv__c" :title="invoice.customer">{{ invoice.customer }}</span>
											<small class="num">{{ transactionTime(invoice.posting_date) }}</small>
											<span v-if="invoice.is_return" class="badge badge--dg">{{ __('Return') }}</span>
											<span v-else class="desk-inv__k">{{ __('Sale') }}</span>
											<b :class="['num', { 'is-dg': invoice.is_return }]"><bdi dir="ltr">{{ money(invoice.grand_total) }}</bdi></b>
										</div>
										<div class="desk-inv__r desk-inv__t">
											<span>{{ __('Net total') }}</span>
											<b class="num">{{ money(closingData.grand_total) }}</b>
										</div>
									</div>
								</template>
							</div>

							<div class="shift-acts desk-acts">
								<p v-if="showSuccessReport" class="desk-acts__m is-ok" role="status">
									<WaIcon name="tick" /><span>{{ __('The shift is closed') }}</span>
								</p>
								<p v-else-if="!canSubmit" :class="['desk-acts__m', { 'is-wn': showMissing }]" role="status">
									{{ __('Enter every amount. Type 0 if there is nothing.') }}
								</p>
								<button v-if="showSuccessReport" type="button" class="btn btn--pri btn--lg" @click="closeDialog">
									<WaIcon name="check" /><span>{{ __('Close') }}</span>
								</button>
								<!-- Stays clickable when amounts are missing, to point at the first one -->
								<button
									v-else
									ref="closeButton"
									type="button"
									class="btn btn--pri btn--lg shift-acts__main"
									:aria-disabled="!canSubmit || undefined"
									:disabled="submitResource.loading"
									@click="requestClose"
								>
									<WaIcon name="lock" />
									<span>{{ submitResource.loading ? __('Closing Shift...') : __('Close Shift') }}</span>
									<kbd class="kbd kbd--on-dark">Alt+Z</kbd>
								</button>
							</div>
						</section>
					</aside>
				</div>
			</div>
		</div>
	</Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from "vue"
import { storeToRefs } from "pinia"
import { useShift, shiftState } from "../composables/useShift"
import { useFormatters } from "../composables/useFormatters"
import { usePOSSettingsStore } from "../stores/posSettings"
import { usePOSShiftStore } from "../stores/posShift"
import { usePOSSyncStore } from "../stores/posSync"
import { useDisplay } from "../composables/useDisplay"
import { formatCurrencyNumber, roundCurrency } from "../utils/currency"
import { offlineWorker } from "../utils/offline/workerClient"
import WaIcon from "./common/WaIcon.vue"

const props = defineProps({
	modelValue: {
		type: Boolean,
		required: true,
	},
	// Empty while no shift is open; the screen then never loads
	openingShift: {
		type: String,
		default: "",
	},
})

const emit = defineEmits(["update:modelValue", "shift-closed"])

const open = computed({
	get: () => props.modelValue,
	set: (value) => emit("update:modelValue", value),
})

const { getClosingShiftData, submitClosingShift } = useShift()
const { formatQuantity, formatDateTime, formatDate, formatTime } = useFormatters()
const { isMobile } = useDisplay()
const syncStore = usePOSSyncStore()
const posSettingsStore = usePOSSettingsStore()
const { hideExpectedAmount } = storeToRefs(posSettingsStore)

const shiftStore = usePOSShiftStore()

const closingData = ref(null)
const closingDataResource = getClosingShiftData
const submitResource = submitClosingShift
const showInvoiceDetails = ref(false)
const showSuccessReport = ref(false) // Track if shift is closed and showing report
const errorMessage = ref('') // User-friendly error message
const showIdleWarning = ref(false)
let _idleWarningTimer = null

const page = ref(null)
const closeButton = ref(null)
const currency = ref("") // Kept from opening the screen: the profile is cleared once the shift is closed
const cashModes = ref(new Set()) // Modes of type "Cash", from the payment methods cached on this device
const counts = ref({}) // Notes counted: {value: how many}. Only a helper, never sent
const counterOpen = ref(false) // Phone: the note counter replaces the table
const showMissing = ref(false)
let opener = null

// Watch dialog open state
watch(open, async (isOpen) => {
	if (isOpen && props.openingShift) {
		opener = document.activeElement
		currency.value = shiftStore.profileCurrency
		counts.value = {}
		counterOpen.value = false
		showMissing.value = false
		nextTick(() => page.value?.focus({ preventScroll: true }))
		window.addEventListener("keydown", onEscape)
		loadLocalInfo()

		// Pause the shift duration counter in the header
		shiftStore.shiftTimerPaused = true
		showIdleWarning.value = false

		// Warn user if dialog stays open for more than 1 minute
		_idleWarningTimer = setTimeout(() => {
			showIdleWarning.value = true
		}, 60_000)

		// Refresh POS settings to get latest hideExpectedAmount value
		await posSettingsStore.reloadSettings()
		loadClosingData()
	} else {
		window.removeEventListener("keydown", onEscape)
		if (opener?.isConnected) opener.focus({ preventScroll: true })
		opener = null

		// Resume the shift duration counter
		shiftStore.shiftTimerPaused = false
		showIdleWarning.value = false
		if (_idleWarningTimer) {
			clearTimeout(_idleWarningTimer)
			_idleWarningTimer = null
		}
	}
})

onBeforeUnmount(() => {
	window.removeEventListener("keydown", onEscape)
	shiftStore.shiftTimerPaused = false
	if (_idleWarningTimer) {
		clearTimeout(_idleWarningTimer)
		_idleWarningTimer = null
	}
})

async function loadClosingData() {
	try {
		errorMessage.value = '' // Clear any previous errors

		const data = await closingDataResource.submit({
			opening_shift: props.openingShift,
		})

		// Make payment_reconciliation reactive
		if (data.payment_reconciliation) {
			data.payment_reconciliation = data.payment_reconciliation.map((payment) =>
				reactive({
					...payment,
					closing_amount: payment.closing_amount ?? null,
					difference: 0,
					_touched: false,
				}),
			)

			// Calculate initial differences
			data.payment_reconciliation.forEach((payment) => {
				calculateDifference(payment)
			})
		}

		closingData.value = data

		// Auto-expand invoice details if there are few invoices
		if (invoiceCount.value > 0 && invoiceCount.value <= 10) {
			showInvoiceDetails.value = true
		}
	} catch (error) {
		console.error("Error loading closing data:", error)
		errorMessage.value = __('Unable to load shift data. Please check your connection and try again.')
	}
}

function calculateDifference(payment) {
	const closing = Number.parseFloat(payment.closing_amount) || 0
	const expected = Number.parseFloat(payment.expected_amount) || 0
	payment.difference = closing - expected
}

// New function to handle closing amount updates with proper reactivity
function updateClosingAmount(payment, value) {
	payment.closing_amount = value
	payment._touched = true
	calculateDifference(payment)
}

const canSubmit = computed(() => {
	if (!closingData.value || !closingData.value.payment_reconciliation)
		return false

	// Check if all closing amounts have been manually entered
	return closingData.value.payment_reconciliation.every(
		(payment) =>
			payment._touched &&
			payment.closing_amount !== null &&
			payment.closing_amount !== undefined &&
			payment.closing_amount !== "",
	)
})

async function submitClosing() {
	if (!closingData.value) return

	try {
		errorMessage.value = '' // Clear any previous errors

		// Ensure all differences are calculated
		if (closingData.value.payment_reconciliation) {
			closingData.value.payment_reconciliation.forEach((payment) => {
				calculateDifference(payment)
			})
		}

		// Submit to server
		await submitResource.submit({ closing_shift: closingData.value })

		// If hideExpectedAmount is enabled, show success report before closing
		if (hideExpectedAmount.value) {
			showSuccessReport.value = true
			// Auto-expand invoice details in success report
			if (invoiceCount.value > 0 && invoiceCount.value <= 10) {
				showInvoiceDetails.value = true
			}
		} else {
			// Normal mode: close immediately
			emit("shift-closed")
			closeDialog()
		}
	} catch (error) {
		console.error("Error submitting closing shift:", error)
		errorMessage.value = __('Failed to close shift. Please verify all amounts and try again.')
	}
}

function closeDialog() {
	// Emit shift-closed event if we're closing from success report
	if (showSuccessReport.value) {
		emit("shift-closed")
	}

	open.value = false
	closingData.value = null
	showInvoiceDetails.value = false
	showSuccessReport.value = false // Reset report view
	errorMessage.value = '' // Clear error messages
}

// UI State Computed Properties
const shouldShowSummary = computed(() =>
	!hideExpectedAmount.value
)

const isInEntryMode = computed(() =>
	hideExpectedAmount.value && !showSuccessReport.value
)

const reconciliationMessage = computed(() => {
	if (showSuccessReport.value && hideExpectedAmount.value) {
		return __('The amounts were saved')
	}
	if (hideExpectedAmount.value) {
		return __('Type the amount you counted for each payment method')
	}
	return __('Count the money and type what you found')
})

// Computed properties for real-time recalculation
const invoiceCount = computed(() => {
	if (!closingData.value) return 0
	const transactions = closingData.value.pos_transactions || []
	return transactions.length
})

// Check if there are any return invoices
const hasReturns = computed(() => {
	if (!closingData.value) return false
	return (closingData.value.returns_count || 0) > 0
})

// Count of sales invoices (non-returns)
const salesInvoiceCount = computed(() => {
	if (!closingData.value) return 0
	const transactions = closingData.value.pos_transactions || []
	return transactions.filter(t => !t.is_return).length
})

const totalTax = computed(() => {
	if (!closingData.value || !closingData.value.taxes) return 0
	return closingData.value.taxes.reduce(
		(sum, tax) => sum + Number.parseFloat(tax.amount || 0),
		0,
	)
})

const grossSales = computed(() => {
	if (!closingData.value) return 0
	return closingData.value.sales_total ?? closingData.value.grand_total ?? 0
})
const getTotalExpected = computed(() => {
	if (!closingData.value || !closingData.value.payment_reconciliation) return 0
	return closingData.value.payment_reconciliation.reduce(
		(sum, payment) => sum + Number.parseFloat(payment.expected_amount || 0),
		0,
	)
})

const getTotalActual = computed(() => {
	if (!closingData.value || !closingData.value.payment_reconciliation) return 0
	return closingData.value.payment_reconciliation.reduce(
		(sum, payment) => sum + Number.parseFloat(payment.closing_amount || 0),
		0,
	)
})

const getTotalDifference = computed(() => {
	return getTotalActual.value - getTotalExpected.value
})

function getSalesForPayment(payment) {
	return (
		Number.parseFloat(payment.expected_amount || 0) -
		Number.parseFloat(payment.opening_amount || 0)
	)
}

function getShiftDuration() {
	if (!closingData.value || !closingData.value.period_start_date) return __("N/A")

	// Use the same timezone-safe approach as the header timer
	const { _initialElapsedMs, _receivedAt } = shiftState.value
	const diff = _initialElapsedMs + (Date.now() - (_receivedAt || Date.now()))
	if (diff < 0) return __("N/A")

	const days = Math.floor(diff / (1000 * 60 * 60 * 24))
	const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
	const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))

	if (days > 0) {
		const dayLabel = days === 1 ? __('Day') : __('Days')
		return __('{0} {1} {2}h {3}m', [days, dayLabel, hours, minutes])
	}
	if (hours > 0) {
		return __('{0}h {1}m', [hours, minutes])
	}
	return __('{0}m', [minutes])
}

function getPaymentIcon(method) {
	const methodLower = method.toLowerCase()

	if (methodLower.includes("cash")) return "cash"
	if (["card", "credit", "debit", "بطاقة"].some((word) => methodLower.includes(word))) return "card"
	return "wallet"
}

// ============================================================================
// DISPLAY HELPERS
// ============================================================================

function money(value) {
	return formatCurrencyNumber(Number.parseFloat(value) || 0).replace(/\.0+$/, "")
}

function errorText(error) {
	return error?.messages?.[0] || error?.message || String(error || "")
}

function transactionTime(value) {
	return typeof value === "string" && !value.includes(":") ? formatDate(value) : formatTime(value)
}

/** Difference as colour + word; rounded so that 0.001 does not read as a shortage */
function diffInfo(value) {
	const diff = roundCurrency(value)
	if (!diff) return { cls: "ok", word: __("Matches") }
	if (diff > 0) return { cls: "nf", word: __("Extra"), amount: money(diff) }
	return { cls: "dg", word: __("Missing"), amount: money(-diff) }
}

function salesTitle(payment) {
	const sales = getSalesForPayment(payment)
	return sales > 0 ? `${__("Sales")} +${money(sales)}` : __("No sales")
}

const getTotalOpening = computed(() =>
	(closingData.value?.payment_reconciliation || []).reduce(
		(sum, payment) => sum + Number.parseFloat(payment.opening_amount || 0),
		0,
	),
)

const locked = computed(() => showSuccessReport.value || submitResource.loading)

function isEntered(payment) {
	return (
		payment._touched &&
		payment.closing_amount !== null &&
		payment.closing_amount !== undefined &&
		payment.closing_amount !== ""
	)
}

// ============================================================================
// NOTE COUNTER (helper: fills the cash amount, nothing else)
// ============================================================================

const NOTES = {
	YER: [1000, 500, 250, 200, 100, 50],
	SAR: [500, 200, 100, 50, 20, 10, 5, 1],
}
const notes = computed(() => NOTES[currency.value] || [])

const cashPayment = computed(() => {
	if (!notes.value.length) return null
	const payments = closingData.value?.payment_reconciliation || []
	return (
		payments.find((payment) => cashModes.value.has(payment.mode_of_payment)) ||
		payments.find((payment) => /cash|نقد|كاش/i.test(payment.mode_of_payment)) ||
		null
	)
})

function setCount(note, value) {
	counts.value = { ...counts.value, [note]: Math.max(0, Math.floor(Number(value) || 0)) }
	const total = notes.value.reduce((sum, n) => sum + n * (counts.value[n] || 0), 0)
	updateClosingAmount(cashPayment.value, String(total))
}

function onAmountInput(payment, value) {
	if (payment === cashPayment.value) counts.value = {}
	updateClosingAmount(payment, value)
}

/** Read from this device only: cash modes and invoices waiting to be sent */
async function loadLocalInfo() {
	syncStore.updatePendingCount()
	try {
		const methods = await offlineWorker.getCachedPaymentMethods(shiftStore.profileName)
		cashModes.value = new Set(
			(methods || []).filter((method) => method.type === "Cash").map((method) => method.mode_of_payment),
		)
	} catch (error) {
		console.error("Error reading cached payment methods:", error)
	}
}

/** Send the waiting invoices, then reload the expected amounts and keep what was typed */
async function sendPending() {
	const typed = (closingData.value?.payment_reconciliation || [])
		.filter((payment) => payment._touched)
		.map((payment) => [payment.mode_of_payment, payment.closing_amount])
	try {
		await syncStore.syncAllPending()
	} catch (error) {
		errorMessage.value = errorText(error)
		return
	}
	await loadClosingData()
	for (const [mode, amount] of typed) {
		const payment = closingData.value?.payment_reconciliation?.find((p) => p.mode_of_payment === mode)
		if (payment) updateClosingAmount(payment, amount)
	}
}

// ============================================================================
// KEYBOARD
// ============================================================================

function requestClose() {
	if (locked.value) return
	if (canSubmit.value) return submitClosing()
	showMissing.value = true
	counterOpen.value = false
	nextTick(() => page.value?.querySelector(".is-missing .shift-mt__in")?.focus())
}

// Enter and the arrows walk through the amounts, then reach the close button
function onAmountKey(event) {
	if (event.ctrlKey || event.altKey || !["Enter", "ArrowDown", "ArrowUp"].includes(event.key)) return
	event.preventDefault()
	const inputs = [...page.value.querySelectorAll(".shift-step__in, .shift-mt__in")]
	const next = inputs.indexOf(event.target) + (event.key === "ArrowUp" ? -1 : 1)
	if (inputs[next]) inputs[next].focus()
	else if (event.key === "Enter") closeButton.value?.focus()
}

function onPageKey(event) {
	if (event.altKey && event.code === "KeyZ" && closingData.value && !showSuccessReport.value) {
		event.preventDefault()
		requestClose()
		return
	}
	if (event.key !== "Tab") return
	// Keep Tab inside: the sale screen is hidden behind this page
	const items = [...page.value.querySelectorAll("button, input")].filter(
		(el) => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null,
	)
	if (!items.length) return
	const at = event.shiftKey ? 0 : items.length - 1
	if (document.activeElement === items[at] || (event.shiftKey && document.activeElement === page.value)) {
		event.preventDefault()
		items[event.shiftKey ? items.length - 1 : 0].focus()
	}
}

function onEscape(event) {
	if (event.key !== "Escape" || event.defaultPrevented || submitResource.loading) return
	if (document.querySelector(".dlg-overlay")) return
	event.preventDefault()
	if (counterOpen.value) counterOpen.value = false
	else closeDialog()
}
</script>
