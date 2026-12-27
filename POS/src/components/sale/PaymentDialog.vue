<template>
	<WaDialog
		v-model="show"
		raw
		class="pd3"
		:aria-label="dialogTitle"
		@keydown="onDialogKeydown"
	>
		<template #default="{ close }">
			<header class="dlg__head py-head">
				<h2 class="dlg__title">{{ dialogTitle }}</h2>
				<span v-if="customerLabel || items.length" class="py-cust">
					<template v-if="customerLabel">
						<WaIcon name="user" />
						<b>{{ customerLabel }}</b>
					</template>
					<!-- Phone: the item count opens the invoice summary -->
					<button
						v-if="items.length && isMobile"
						type="button"
						class="py-count num"
						:aria-expanded="summaryOpen"
						:aria-label="__('Invoice Summary')"
						@click="summaryOpen = !summaryOpen"
					>
						{{ itemCountLabel }}
						<WaIcon :name="summaryOpen ? 'caretUp' : 'caret'" size="xs" />
					</button>
					<span v-else-if="items.length" class="num">{{ itemCountLabel }}</span>
				</span>
				<span
					v-if="customerCreditEnabled && totalAvailableCredit !== 0"
					:class="['p2debt', totalAvailableCredit > 0 && 'is-credit']"
				>
					{{ totalAvailableCredit < 0 ? __("Outstanding Balance") : __("Credit Balance") }}
					<span class="num">{{
						money(totalAvailableCredit < 0 ? Math.abs(totalAvailableCredit) : remainingAvailableCredit)
					}}</span>
				</span>
				<button type="button" class="btn btn--ghost btn--icon" data-x :aria-label="__('Close')" @click="close">
					<WaIcon name="x" />
				</button>
			</header>

			<div class="py">
				<aside class="py-side">
					<div class="py-cap">
						<h3 class="py-cap__t">{{ __("Payment Method") }}</h3>
						<button
							v-if="canReset"
							type="button"
							class="btn btn--ghost btn--sm btn--icon"
							:aria-label="__('Clear all payments')"
							:title="__('Clear all payments')"
							@mousedown.prevent
							@click="clearAll"
						>
							<WaIcon name="trash" />
						</button>
					</div>

					<p v-if="loadingPaymentMethods && !paymentMethods.length" class="py-tip">{{ __("Loading...") }}</p>
					<p v-else-if="!methodButtons.length" class="py-tip">{{ __("No payment methods available") }}</p>
					<div v-else class="py-methods" role="group" :aria-label="__('Payment Method')">
						<button
							v-for="(m, index) in methodButtons"
							:key="m.key"
							type="button"
							:class="['p2m', m.total > 0 && 'is-used', m.active && 'is-act']"
							:aria-pressed="m.active"
							:disabled="m.disabled"
							@mousedown.prevent
							@click="m.select()"
						>
							<WaIcon :name="m.icon" />
							<span class="py-m__t">
								{{ m.label }}
								<small v-if="m.available !== null" class="num">{{ money(m.available) }}</small>
							</span>
							<b class="py-m__amt num">{{ m.total > 0 ? money(m.total) : "" }}</b>
							<kbd v-if="index < 9" class="py-m__k">Alt+{{ index + 1 }}</kbd>
						</button>
					</div>

					<section v-if="items.length && (!isMobile || summaryOpen)" class="py-inv" :aria-label="__('Invoice Summary')">
						<h3 class="py-cap__t">{{ __("Invoice Summary") }}</h3>
						<ul class="py-inv__list" tabindex="0">
							<li v-for="(item, index) in items" :key="index">
								<span class="py-inv__n">
									{{ item.item_name || item.item_code }}
									<span v-if="item.is_free_item" class="py-inv__free">({{ __("Free") }})</span>
									<small class="num">{{ item.qty || item.quantity }} × {{ money(item.rate || item.price_list_rate) }}</small>
									<small v-if="!item.is_free_item && item.free_qty > 0" class="py-inv__free">
										+ <span class="num">{{ item.free_qty }}</span> {{ item.uom || item.stock_uom }} ({{ __("Free") }})
									</small>
								</span>
								<b class="num">{{
									money(item.amount || (item.qty || item.quantity) * (item.rate || item.price_list_rate))
								}}</b>
							</li>
						</ul>
						<dl class="py-inv__sum">
							<template v-if="subtotal > 0">
								<dt>{{ __("Subtotal") }}</dt>
								<dd class="num">{{ money(subtotal) }}</dd>
							</template>
							<template v-if="taxAmount > 0">
								<dt>{{ __("Tax") }}</dt>
								<dd class="num">{{ money(taxAmount) }}</dd>
							</template>
							<template v-if="discountAmount > 0">
								<dt>{{ __("Discount") }}</dt>
								<dd class="num is-minus">−{{ money(discountAmount) }}</dd>
							</template>
						</dl>
						<div v-if="subtotal > 0 && (settingsStore.showOffers || settingsStore.showCoupon)" class="py-inv__acts">
							<button
								v-if="settingsStore.showOffers"
								type="button"
								class="btn btn--sm"
								:aria-label="__('View all available offers')"
								@click="emit('show-offers')"
							>
								<WaIcon name="tag" />{{ __("Offers") }}
								<span v-if="appliedOfferCount > 0" class="badge badge--pri num">{{ appliedOfferCount }}</span>
							</button>
							<button
								v-if="settingsStore.showCoupon"
								type="button"
								class="btn btn--sm"
								:aria-label="__('Apply coupon or gift card')"
								@click="emit('show-coupon')"
							>
								<WaIcon name="gift" />{{ __("Coupon") }}
							</button>
						</div>
					</section>

					<p class="py-tip py-tip--end">
						{{ __("To split the payment, change the amount then pick a second method. It takes the rest.") }}
					</p>
				</aside>

				<section class="py-main">
					<div class="py-sum">
						<div class="py-due">
							<span>{{ __("Amount to pay") }}</span>
							<b class="num">{{ money(grandTotal) }}</b>
							<small>{{ currencySymbol }}</small>
						</div>
						<div :class="['py-left', `is-${status.tone}`]" role="status">
							<span>{{ status.label }}</span>
							<b :class="{ num: !status.icon }">
								<WaIcon v-if="status.icon" :name="status.icon" size="md" />{{ status.value }}
							</b>
							<small>{{ __("Received") }} <span class="num">{{ money(totalPaid) }}</span></small>
						</div>
					</div>

					<!-- Sales Order: delivery date -->
					<label v-if="isSalesOrder" class="py-line">
						<span class="py-line__l">{{ __("Delivery Date") }}</span>
						<span class="field"><input v-model="deliveryDate" type="date" :min="today" /></span>
					</label>

					<!-- Sales persons: one (Single) or several sharing the commission (Multiple) -->
					<div v-if="settingsStore.enableSalesPersons" class="py-line py-sp">
						<span class="py-line__l">
							{{ settingsStore.isSingleSalesPerson ? __("Sales Person") : __("Sales Persons") }}
							<span class="py-req" aria-hidden="true">*</span>
						</span>
						<div class="py-sp__box">
							<div v-if="selectedSalesPersons.length" class="py-sp__chips">
								<span v-for="person in selectedSalesPersons" :key="person.sales_person" class="py-chip">
									{{ person.sales_person_name || person.sales_person }}
									<span v-if="!settingsStore.isSingleSalesPerson" class="num">{{ Math.round(person.allocated_percentage) }}%</span>
									<button
										type="button"
										:aria-label="settingsStore.isSingleSalesPerson ? __('Change sales person') : __('Remove')"
										:title="settingsStore.isSingleSalesPerson ? __('Change sales person') : __('Remove')"
										@click="removeSalesPerson(person.sales_person)"
									>
										<WaIcon name="x" size="xs" />
									</button>
								</span>
								<button
									v-if="selectedSalesPersons.length > 1"
									type="button"
									class="btn btn--ghost btn--sm"
									@click="clearSalesPersons"
								>
									{{ __("Clear all") }}
								</button>
							</div>
							<div v-if="!settingsStore.isSingleSalesPerson || !selectedSalesPersons.length" class="py-sp__pick">
								<div class="field">
									<input
										v-model="salesPersonSearch"
										type="text"
										autocomplete="off"
										:aria-label="__('Select sales person...')"
										:placeholder="
											loadingSalesPersons
												? __('Loading...')
												: selectedSalesPersons.length
													? __('Add another...')
													: __('Select sales person...')
										"
										@focus="onSalesPersonFocus"
										@blur="handleSalesPersonBlur"
										@keydown.enter.prevent="availableSalesPersons.length && addSalesPerson(availableSalesPersons[0])"
									/>
									<button
										type="button"
										class="py-sp__sync"
										:disabled="loadingSalesPersons"
										:aria-label="__('Refresh sales persons')"
										:title="__('Refresh sales persons')"
										@click="refreshSalesPersons"
									>
										<WaIcon name="sync" />
									</button>
								</div>
								<div v-if="salesPersonDropdownOpen && !loadingSalesPersons" class="py-sp__list">
									<button
										v-for="person in availableSalesPersons"
										:key="person.name"
										type="button"
										class="py-sp__opt"
										@mousedown.prevent
										@click="addSalesPerson(person)"
									>
										<span>{{ person.sales_person_name || person.name }}</span>
										<small v-if="person.commission_rate" class="num">{{ person.commission_rate }}% {{ __("comm.") }}</small>
									</button>
									<p v-if="!availableSalesPersons.length">
										{{ salesPersons.length === 0 ? __("No sales persons available") : __("All sales persons selected") }}
									</p>
								</div>
							</div>
						</div>
					</div>

					<!-- Payment rows: method | available balance | amount | delete -->
					<div ref="rowsRef" class="py-rows">
						<div
							v-for="entry in paymentEntries"
							:key="entry.key"
							:class="['pl', entry.key === activeKey && 'is-on']"
							@click="onRowClick(entry, $event)"
						>
							<span class="pl__m"><WaIcon :name="entryIcon(entry)" size="md" /><b>{{ __(entry.mode_of_payment) }}</b></span>
							<span v-if="entryCap(entry) !== Infinity" class="pl__ref pl__ref--none pl__src">
								{{ __("Available") }}&nbsp;<span class="num">{{ money(entryCap(entry)) }}</span>
							</span>
							<span v-else class="pl__ref pl__ref--none"></span>
							<label class="pl__amt">
								<input
									class="num"
									type="text"
									autocomplete="off"
									:inputmode="density === 'comfortable' ? 'none' : 'decimal'"
									:data-key="entry.key"
									:data-autofocus="entry.key === activeKey ? '' : null"
									:value="entry.key === activeKey ? numpadDisplay : amountText(entry.amount)"
									:aria-label="`${__('Amount')} — ${__(entry.mode_of_payment)}`"
									placeholder="0"
									@focus="onAmountFocus(entry, $event)"
									@input="onAmountInput(entry, $event)"
									@keydown.enter.prevent.stop="handleEnter"
									@keydown.down.prevent="moveActive(1)"
									@keydown.up.prevent="moveActive(-1)"
								/>
								<small>{{ currencySymbol }}</small>
							</label>
							<button
								type="button"
								class="pl__x"
								:disabled="paymentEntries.length === 1"
								:aria-label="`${__('Remove')} — ${__(entry.mode_of_payment)}`"
								:title="__('Remove')"
								@click="removePaymentEntry(entry)"
							>
								<WaIcon name="x" />
							</button>
						</div>
					</div>

					<button
						v-if="canWriteOff"
						type="button"
						:class="['btn', 'py-wo', applyWriteOff && 'is-on']"
						:aria-pressed="applyWriteOff"
						@click="applyWriteOff = !applyWriteOff"
					>
						<WaIcon :name="applyWriteOff ? 'tick' : 'minus'" />
						<span>{{ __("Write Off") }} <b class="num">{{ money(remainingAmount) }}</b></span>
						<small>{{ __("Max") }} <span class="num">{{ money(writeOffLimit) }}</span></small>
					</button>

					<p class="p2err" role="alert">{{ problem }}</p>

					<div class="py-entry">
						<div class="py-aside">
							<div v-if="quickButtons.length" class="py-quick" role="group" :aria-label="__('Quick amounts for {0}', [activeLabel])">
								<button
									v-for="q in quickButtons"
									:key="q.amount"
									type="button"
									:class="['py-q', 'num', q.exact && 'py-q--exact']"
									@mousedown.prevent
									@click="onQuickAmount(q)"
								>
									<small v-if="q.exact">{{ __("Exact") }}</small>{{ amountLabel(q.amount) }}
								</button>
							</div>

							<!-- Additional discount on the whole invoice -->
							<div v-if="settingsStore.allowAdditionalDiscount && subtotal > 0" class="py-line py-disc">
								<label class="py-line__l" :for="discountId">{{ __("Additional Discount") }}</label>
								<div class="py-disc__row">
									<div class="field">
										<input
											:id="discountId"
											v-model.number="localAdditionalDiscount"
											class="num"
											type="number"
											inputmode="decimal"
											min="0"
											step="any"
											:max="additionalDiscountType === 'percentage' ? 100 : subtotal"
											placeholder="0"
											@focus="$event.target.select()"
											@input="handleAdditionalDiscountChange"
											@keydown.up.prevent="incrementDiscount"
											@keydown.down.prevent="decrementDiscount"
											@keydown.enter.prevent.stop="focusActiveAmount"
										/>
									</div>
									<div class="seg" role="group" :aria-label="__('Additional Discount')">
										<button
											type="button"
											:class="{ 'is-on': additionalDiscountType === 'percentage' }"
											:aria-pressed="additionalDiscountType === 'percentage'"
											:aria-label="__('Percentage')"
											@click="setDiscountType('percentage')"
										>%</button>
										<button
											type="button"
											:class="{ 'is-on': additionalDiscountType === 'amount' }"
											:aria-pressed="additionalDiscountType === 'amount'"
											:aria-label="__('Amount')"
											@click="setDiscountType('amount')"
										>{{ currencySymbol }}</button>
									</div>
								</div>
								<small v-if="localAdditionalDiscount > 0" class="py-disc__v num">−{{ money(calculatedAdditionalDiscount) }}</small>
							</div>

							<label class="py-line py-note">
								<span class="py-line__l">{{ __("Remarks") }}</span>
								<textarea v-model="remarks" rows="1" :placeholder="__('Add invoice remarks here')"></textarea>
							</label>
						</div>

						<div class="py-pad" role="group" :aria-label="__('Enter Amount')">
							<button
								v-for="k in padKeys"
								:key="k.key"
								type="button"
								:class="k.cls"
								:aria-label="k.label"
								@mousedown.prevent
								@click="pressKey(k.key)"
							>
								<WaIcon v-if="k.icon" :name="k.icon" size="md" /><template v-else>{{ k.key }}</template>
							</button>
							<button type="button" class="py-fill" :disabled="!activeEntry" @mousedown.prevent @click="fillRemaining">
								<WaIcon name="fill" /><span>{{ __("Fill the rest") }}</span><kbd class="py-m__k">F5</kbd>
							</button>
						</div>
					</div>
				</section>

				<footer class="dlg__foot py-foot">
					<button type="button" class="btn" @click="close">{{ __("Back") }} <kbd class="kbd">Esc</kbd></button>
					<p class="py-net">
						<WaIcon :name="isOffline ? 'wifioff' : 'wifi'" />
						{{ isOffline ? __("Offline. The invoice is saved on this device.") : __("Online") }}
					</p>
					<button
						v-if="allowCreditSale"
						type="button"
						class="btn p2credit"
						:disabled="hasUserPayment || isSubmitting"
						@click="addCreditAccountPayment"
					>
						<WaIcon name="receipt" />
						<span>{{ isSubmitting ? __("Processing...") : __("Pay on Account") }}</span>
						<kbd class="kbd">Alt+A</kbd>
					</button>
					<button
						type="button"
						class="btn btn--pri btn--lg py-done"
						:disabled="!canComplete || isSubmitting"
						@click="submitPayment"
					>
						<WaIcon name="tick" />{{ isSubmitting ? __("Processing...") : paymentButtonText }}
						<kbd class="kbd kbd--on-dark">Enter</kbd>
					</button>
				</footer>
			</div>
		</template>
	</WaDialog>

	<!-- Change larger than the invoice itself is usually a typing mistake -->
	<WaDialog v-model="overpayConfirmVisible" :title="overpayConfirmTitle" class="py-confirm">
		<p>{{ overpayConfirmMessage }}</p>
		<template #foot>
			<button type="button" class="btn" data-autofocus @click="resolveOverpayConfirm(false)">{{ __("Cancel") }}</button>
			<button type="button" class="btn btn--pri" @click="resolveOverpayConfirm(true)">{{ __("Continue") }}</button>
		</template>
	</WaDialog>
</template>

<script setup>
import { usePOSSettingsStore } from "@/stores/posSettings"
import {
	DEFAULT_CURRENCY,
	formatCurrency as formatCurrencyUtil,
	formatCurrencyNumber,
	getCurrencySymbol,
	roundCurrency,
} from "@/utils/currency"
import { offlineWorker } from "@/utils/offline/workerClient"
import { logger } from "@/utils/logger"
import { createResource, call } from "frappe-ui"
import { computed, ref, watch, nextTick } from "vue"
import { useToast } from "@/composables/useToast"
import { useDisplay } from "@/composables/useDisplay"
import { usePaymentNumpad } from "@/composables/usePaymentNumpad"
import { useQuickAmounts } from "@/composables/useQuickAmounts"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"

const log = logger.create("PaymentDialog")
const settingsStore = usePOSSettingsStore()
const { showWarning, showInfo } = useToast()
const { isMobile, density } = useDisplay()

const props = defineProps({
	modelValue: Boolean,
	grandTotal: {
		type: Number,
		default: 0,
	},
	subtotal: {
		type: Number,
		default: 0,
	},
	posProfile: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
	isOffline: {
		type: Boolean,
		default: false,
	},
	allowPartialPayment: {
		type: Boolean,
		default: false,
	},
	allowCreditSale: {
		type: Boolean,
		default: false,
	},
	allowCustomerCreditPayment: {
		type: Boolean,
		default: false,
	},
	customer: {
		type: [String, Object],
		default: null,
	},
	remarks: {
		type: String,
		default: "",
	},
	items: {
		type: Array,
		default: () => [],
	},
	taxAmount: {
		type: Number,
		default: 0,
	},
	discountAmount: {
		type: Number,
		default: 0,
	},
	company: {
		type: String,
		default: "",
	},
	additionalDiscount: {
		type: Number,
		default: 0,
	},
	targetDoctype: {
		type: String,
		default: "Sales Invoice",
	},
	isSubmitting: {
		type: Boolean,
		default: false,
	},
	writeOffLimit: {
		type: Number,
		default: 0,
	},
	allowWriteOff: {
		type: Boolean,
		default: false,
	},
	/** Count of pricing rules / offers currently applied (for badge). */
	appliedOfferCount: {
		type: Number,
		default: 0,
	},
})

const emit = defineEmits([
	"update:modelValue",
	"payment-completed",
	"update-additional-discount",
	"show-offers",
	"show-coupon",
])

const show = computed({
	get: () => props.modelValue,
	set: (val) => emit("update:modelValue", val),
})

const paymentMethods = ref([])
const loadingPaymentMethods = ref(false)

const remarks = ref("")
const summaryOpen = ref(false) // phone: invoice summary under the header
const discountId = "pos-additional-discount"

const CUSTOMER_CREDIT = "Customer Credit"

/**
 * Payment rows. `key` identifies a row on screen and is dropped from the payload.
 * The dialog opens with one row on the default method holding the full amount, so a
 * plain sale is a single press. Until the user changes it, that row follows the total.
 */
const paymentEntries = ref([])
const activeKey = ref(null)
const autoKey = ref(null)
let lastKey = 0
const customerCredit = ref([])
const customerBalance = ref({
	total_outstanding: 0,
	total_credit: 0,
	net_balance: 0,
})
const loadingCredit = ref(false)

// Wallet state
const walletInfo = ref({
	wallet_enabled: false,
	wallet_exists: false,
	wallet_balance: 0,
	wallet_name: null,
})
const loadingWallet = ref(false)
const walletPaymentMethods = ref(new Set()) // Set of mode_of_payment names that are wallet payments

// Delivery date for Sales Orders
const deliveryDate = ref("")
const today = new Date().toISOString().split("T")[0]
const isSalesOrder = computed(() => props.targetDoctype === "Sales Order")

const rowsRef = ref(null)

const {
	numpadDisplay,
	replaceNext,
	typed,
	numpadInput,
	numpadBackspace,
	setNumpadValue,
} = usePaymentNumpad({
	isEnabled: computed(() => props.modelValue && !overpayConfirmVisible.value),
	onEnter: () => handleEnter(),
	onChange: (value) => activeEntry.value && setAmount(activeEntry.value, value),
	precision: computed(() => settingsStore.decimalPrecision),
})

// Additional discount state
const localAdditionalDiscount = ref(0)
// Initialize discount type from settings (default to percentage if enabled, otherwise amount)
const additionalDiscountType = ref(
	settingsStore.usePercentageDiscount ? "percentage" : "amount",
)

const paymentMethodsResource = createResource({
	url: "pos_next.api.pos_profile.get_payment_methods",
	makeParams() {
		return {
			pos_profile: props.posProfile,
		}
	},
	auto: false,
	onSuccess(data) {
		paymentMethods.value = data?.message || data || []
		identifyWalletPaymentMethods()
		if (props.modelValue && !paymentEntries.value.length) startPayment()
	},
})

const customerCreditResource = createResource({
	url: "pos_next.api.credit_sales.get_available_credit",
	makeParams() {
		const customerName = props.customer?.name || props.customer
		log.debug("[PaymentDialog] Fetching credit for customer:", customerName)
		return {
			customer: customerName,
			company: props.company,
			pos_profile: props.posProfile,
		}
	},
	auto: false,
	onSuccess(data) {
		log.debug("[PaymentDialog] Customer credit loaded:", data)
		customerCredit.value = data || []
		// Note: loadingCredit is managed by customerBalanceResource since it provides the net_balance for UI
		log.debug(
			"[PaymentDialog] Total available credit:",
			totalAvailableCredit.value,
		)
	},
	onError(error) {
		log.error("[PaymentDialog] Error loading customer credit:", error)
		customerCredit.value = []
		// Note: loadingCredit is managed by customerBalanceResource since it provides the net_balance for UI
	},
})

const customerBalanceResource = createResource({
	url: "pos_next.api.credit_sales.get_customer_balance",
	makeParams() {
		const customerName = props.customer?.name || props.customer
		log.debug("[PaymentDialog] Fetching balance for customer:", customerName)
		return {
			customer: customerName,
			company: props.company,
		}
	},
	auto: false,
	onSuccess(data) {
		log.debug("[PaymentDialog] Customer balance loaded:", data)
		customerBalance.value = data || {
			total_outstanding: 0,
			total_credit: 0,
			net_balance: 0,
		}
		log.debug("[PaymentDialog] Net balance:", customerBalance.value.net_balance)
		loadingCredit.value = false
	},
	onError(error) {
		log.error("[PaymentDialog] Error loading customer balance:", error)
		customerBalance.value = {
			total_outstanding: 0,
			total_credit: 0,
			net_balance: 0,
		}
		loadingCredit.value = false
	},
})

// Wallet resource
const walletInfoResource = createResource({
	url: "pos_next.api.wallet.get_wallet_info",
	makeParams() {
		const customerName = props.customer?.name || props.customer
		log.debug(
			"[PaymentDialog] Fetching wallet info for customer:",
			customerName,
		)
		return {
			customer: customerName,
			company: props.company,
			pos_profile: props.posProfile,
		}
	},
	auto: false,
	onSuccess(data) {
		log.debug("[PaymentDialog] Wallet info loaded:", data)
		walletInfo.value = data || {
			wallet_enabled: false,
			wallet_exists: false,
			wallet_balance: 0,
			wallet_name: null,
		}
		loadingWallet.value = false
	},
	onError(error) {
		log.error("[PaymentDialog] Error loading wallet info:", error)
		walletInfo.value = {
			wallet_enabled: false,
			wallet_exists: false,
			wallet_balance: 0,
			wallet_name: null,
		}
		loadingWallet.value = false
	},
})

// Identify which payment methods are wallet payments (batch query)
async function identifyWalletPaymentMethods() {
	walletPaymentMethods.value = new Set()

	if (paymentMethods.value.length === 0) return

	try {
		// Single batch API call instead of N individual calls
		const methodNames = paymentMethods.value.map((m) => m.mode_of_payment)
		const result = await call(
			"pos_next.api.pos_profile.get_wallet_payment_flags",
			{
				methods: methodNames,
			},
		)

		if (result) {
			for (const [methodName, isWallet] of Object.entries(result)) {
				if (isWallet) {
					walletPaymentMethods.value.add(methodName)
					log.debug(
						"[PaymentDialog] Wallet payment method identified:",
						methodName,
					)
				}
			}
			// The opening row was placed before we knew its method is a wallet
			if (autoEntry.value && isWalletPaymentMethod(autoEntry.value.mode_of_payment)) startPayment()
		}
	} catch (error) {
		log.error("[PaymentDialog] Error checking wallet payment methods:", error)
	}
}

// Check if a payment method is a wallet payment
function isWalletPaymentMethod(methodName) {
	return walletPaymentMethods.value.has(methodName)
}

// Check if a payment method is a cash payment (allows overpayment/change)
function isCashPaymentMethod(method) {
	if (!method) return false
	// Check by account_type first (most reliable - from linked Account)
	const accountType = (method.account_type || "").toLowerCase()
	if (accountType === "cash") return true
	// Fallback to Mode of Payment type
	const type = (method.type || "").toLowerCase()
	if (type === "cash") return true
	// Check by mode_of_payment name as fallback
	const name = (method.mode_of_payment || "").toLowerCase()
	return name.includes("cash") || name.includes("نقد") || name.includes("نقدي")
}

// Get available wallet balance for payment (considering already added wallet payments)
const availableWalletBalance = computed(() => {
	const totalWalletPayments = paymentEntries.value
		.filter((p) => isWalletPaymentMethod(p.mode_of_payment))
		.reduce((sum, p) => sum + (p.amount || 0), 0)
	return Math.max(0, walletInfo.value.wallet_balance - totalWalletPayments)
})

// Filter payment methods - hide wallet methods when loyalty is not enabled
const filteredPaymentMethods = computed(() => {
	return paymentMethods.value.filter((method) => {
		// If it's a wallet payment method, only show when loyalty/wallet is enabled
		if (isWalletPaymentMethod(method.mode_of_payment)) {
			return walletInfo.value.wallet_enabled
		}
		return true
	})
})

// Sales Persons state
const salesPersons = ref([])
const selectedSalesPersons = ref([])
const salesPersonSearch = ref("")
const loadingSalesPersons = ref(false)
const salesPersonDropdownOpen = ref(false)
const salesPersonDropdownRef = ref(null)

const salesPersonsResource = createResource({
	url: "pos_next.api.pos_profile.get_sales_persons",
	makeParams() {
		return {
			pos_profile: props.posProfile,
		}
	},
	auto: false,
	onSuccess(data) {
		log.debug("[PaymentDialog] Sales persons loaded:", data)
		const persons = data?.message || data || []
		salesPersons.value = persons
		loadingSalesPersons.value = false
		// Cache for offline use
		if (persons.length > 0 && props.posProfile) {
			const personsWithProfile = persons.map((p) => ({
				...p,
				pos_profile: props.posProfile,
			}))
			offlineWorker.cacheSalesPersons(personsWithProfile).catch(() => {})
		}
	},
	onError(error) {
		log.error("[PaymentDialog] Error loading sales persons:", error)
		salesPersons.value = []
		loadingSalesPersons.value = false
	},
})

// Computed: Available sales persons (exclude already selected, filter by search)
const availableSalesPersons = computed(() => {
	const selectedIds = selectedSalesPersons.value.map((p) => p.sales_person)
	const searchLower = (salesPersonSearch.value || "").toLowerCase()

	return salesPersons.value
		.filter((person) => {
			// Exclude already selected
			if (selectedIds.includes(person.name)) {
				return false
			}
			// Filter by search term if provided
			if (searchLower) {
				const name = (
					person.sales_person_name ||
					person.name ||
					""
				).toLowerCase()
				return name.includes(searchLower)
			}
			return true
		})
		.slice(0, 10) // Limit to 10 results for performance
})

// Computed: Total allocation percentage
const totalSalesAllocation = computed(() => {
	return selectedSalesPersons.value.reduce(
		(sum, p) => sum + (p.allocated_percentage || 0),
		0,
	)
})

// Computed: Validation - sales person is required when enabled and online
const isSalesPersonValid = computed(() => {
	// If sales persons feature is disabled, always valid
	if (!settingsStore.enableSalesPersons) {
		return true
	}
	// Skip validation when offline — sales persons can't be fetched,
	// don't block the sale. Team data is omitted from offline invoices.
	if (props.isOffline) {
		return true
	}
	// At least one sales person must be selected
	return selectedSalesPersons.value.length > 0
})

// Helper functions for sales persons
function addSalesPerson(person) {
	// For Single mode, replace the existing selection with 100%
	if (settingsStore.isSingleSalesPerson) {
		selectedSalesPersons.value = [
			{
				sales_person: person.name,
				sales_person_name: person.sales_person_name || person.name,
				allocated_percentage: 100,
				commission_rate: person.commission_rate,
			},
		]
		// Close dropdown after single selection
		salesPersonSearch.value = ""
		salesPersonDropdownOpen.value = false
	} else {
		// For Multiple mode, add to the list and redistribute evenly
		selectedSalesPersons.value.push({
			sales_person: person.name,
			sales_person_name: person.sales_person_name || person.name,
			allocated_percentage: 0, // Will be recalculated
			commission_rate: person.commission_rate,
		})
		// Redistribute commission evenly among all selected
		redistributeCommission()
		// Keep dropdown open for multiple selection, just clear search
		salesPersonSearch.value = ""
		// Keep dropdown open so user can continue selecting
	}
}

function removeSalesPerson(personName) {
	const index = selectedSalesPersons.value.findIndex(
		(p) => p.sales_person === personName,
	)
	if (index > -1) {
		selectedSalesPersons.value.splice(index, 1)
		// Redistribute commission among remaining
		if (selectedSalesPersons.value.length > 0) {
			redistributeCommission()
		}
	}
}

function clearSalesPersons() {
	selectedSalesPersons.value = []
	salesPersonSearch.value = ""
}

// Force re-fetch sales persons — from server when online, from cache when offline
async function refreshSalesPersons() {
	if (loadingSalesPersons.value) return
	loadingSalesPersons.value = true
	if (props.isOffline) {
		try {
			const cached = await offlineWorker.getCachedSalesPersons(props.posProfile)
			salesPersons.value = cached || []
		} catch {
			salesPersons.value = []
		}
		loadingSalesPersons.value = false
	} else {
		salesPersonsResource.fetch()
	}
}

// Auto-retry fetch when dropdown opens and list is empty
function onSalesPersonFocus() {
	salesPersonDropdownOpen.value = true
	// If list is empty and not loading, re-fetch as a safety net
	if (
		salesPersons.value.length === 0 &&
		!loadingSalesPersons.value &&
		props.posProfile
	) {
		refreshSalesPersons()
	}
}

// Redistribute commission evenly among all selected sales persons
function redistributeCommission() {
	const count = selectedSalesPersons.value.length
	if (count === 0) return

	const evenShare = 100 / count
	selectedSalesPersons.value.forEach((person) => {
		person.allocated_percentage = evenShare
	})
}

// Handle blur event for dropdown
function handleSalesPersonBlur() {
	// Delay closing to allow click events on dropdown items
	setTimeout(() => {
		salesPersonDropdownOpen.value = false
	}, 150)
}

// Load payment methods - from cache if offline, from server if online
async function loadPaymentMethods() {
	// Guard: Don't load if posProfile is not set or already loading
	if (!props.posProfile) {
		log.warn(
			"PaymentDialog: Cannot load payment methods - posProfile is not set",
		)
		return
	}

	// Skip if already loading or already loaded for this profile
	if (loadingPaymentMethods.value) {
		return
	}

	loadingPaymentMethods.value = true

	try {
		if (props.isOffline) {
			const cached = await offlineWorker.getCachedPaymentMethods(
				props.posProfile,
			)
			if (cached && cached.length > 0) {
				paymentMethods.value = cached
				if (props.modelValue && !paymentEntries.value.length) startPayment()
			}
		} else {
			// Load from server when online
			await paymentMethodsResource.fetch()
		}
	} catch (error) {
		log.error("Error loading payment methods:", error)
	} finally {
		loadingPaymentMethods.value = false
	}
}

// Currency symbol for display
const currencySymbol = computed(() => getCurrencySymbol(props.currency))

const totalPaid = computed(() => sumAmounts(paymentEntries.value))

// Rows that carry money: an empty row is only a place to type
const paidEntries = computed(() => paymentEntries.value.filter((entry) => entry.amount > 0))

// Customer credit payment is enabled if either:
// - allowCreditSale is enabled (allows going into debt AND using credit)
// - allowCustomerCreditPayment is enabled (only allows using positive credit)
const customerCreditEnabled = computed(() => {
	return props.allowCreditSale || props.allowCustomerCreditPayment
})

const totalAvailableCredit = computed(() => {
	// Use net_balance: negative means customer has credit, positive means they owe
	// Return negative of net_balance so positive = credit available, negative = outstanding
	return roundCurrency(-customerBalance.value.net_balance)
})

// Remaining credit after deducting what's already been applied as payment
const remainingAvailableCredit = computed(() => {
	const usedCredit = getMethodTotal("Customer Credit")
	const remaining = totalAvailableCredit.value - usedCredit
	return remaining > 0 ? roundCurrency(remaining) : 0
})

// Calculate the actual discount amount based on type (percentage or fixed amount)
const calculatedAdditionalDiscount = computed(() => {
	if (additionalDiscountType.value === "percentage") {
		return roundCurrency((props.subtotal * localAdditionalDiscount.value) / 100)
	}
	return roundCurrency(localAdditionalDiscount.value)
})

const remainingAmount = computed(() => {
	const remaining = roundCurrency(props.grandTotal) - totalPaid.value
	return remaining > 0 ? roundCurrency(remaining) : 0
})

const changeAmount = computed(() => {
	const change = totalPaid.value - roundCurrency(props.grandTotal)
	return change > 0 ? roundCurrency(change) : 0
})

// ===========================================
// Write-Off Logic
// When enabled, allows small remaining amounts to be written off
// ===========================================

// Check if write-off is possible for the current remaining amount
const canWriteOff = computed(() => {
	// Write-off is only possible if:
	// 1. Write-off is allowed (setting enabled and limit > 0)
	// 2. There is a remaining amount to write off
	// 3. Remaining amount is within the write-off limit
	// 4. There is at least one payment entry
	return (
		props.allowWriteOff &&
		props.writeOffLimit > 0 &&
		remainingAmount.value > 0 &&
		remainingAmount.value <= props.writeOffLimit &&
		paidEntries.value.length > 0
	)
})

// State to track if user wants to write off
const applyWriteOff = ref(false)

// The amount to be written off (0 if not applying write-off)
const writeOffAmount = computed(() => {
	if (canWriteOff.value && applyWriteOff.value) {
		return remainingAmount.value
	}
	return 0
})

// Effective remaining amount after write-off
const effectiveRemainingAmount = computed(() => {
	if (applyWriteOff.value && canWriteOff.value) {
		return 0
	}
	return remainingAmount.value
})

// ===========================================
// Exact Amount Validation Logic
// When useExactAmount is enabled:
// - Cash only: allows overpayment (change)
// - Non-cash only: must be exact amount
// - Mixed (cash + non-cash): must be exact total
// ===========================================

// Check if exact amount mode is active
// Note: Backend validation in POS Settings already prevents enabling use_exact_amount
// together with allow_credit_sale or allow_partial_payment
const isExactAmountModeActive = computed(() => {
	return settingsStore.useExactAmount
})

// Check if payment entries contain any cash payments
const hasCashPayment = computed(() => {
	return paidEntries.value.some((entry) => {
		const method = paymentMethods.value.find(
			(m) => m.mode_of_payment === entry.mode_of_payment,
		)
		return isCashPaymentMethod(method)
	})
})

// Check if payment entries contain any non-cash payments
const hasNonCashPayment = computed(() => {
	return paidEntries.value.some((entry) => {
		const method = paymentMethods.value.find(
			(m) => m.mode_of_payment === entry.mode_of_payment,
		)
		return method && !isCashPaymentMethod(method) && !entry.is_customer_credit
	})
})

// Check if current payment scenario allows overpayment (change)
const allowsOverpayment = computed(() => {
	// If exact amount mode is not active, allow overpayment
	if (!isExactAmountModeActive.value) return true

	// If no payments yet, default to allowing overpayment
	if (paidEntries.value.length === 0) return true

	// Cash only: allows overpayment
	if (hasCashPayment.value && !hasNonCashPayment.value) return true

	// Non-cash or mixed: no overpayment allowed
	return false
})

// Check if current payment is valid according to exact amount rules
const isExactAmountValid = computed(() => {
	if (!isExactAmountModeActive.value) return true

	// If no payments, it's valid (nothing to validate yet)
	if (paidEntries.value.length === 0) return true

	// Cash only: always valid (allows overpayment)
	if (hasCashPayment.value && !hasNonCashPayment.value) return true

	// Non-cash or mixed: total paid must not exceed grand total
	return totalPaid.value <= roundCurrency(props.grandTotal)
})

const canComplete = computed(() => {
	// Check sales person validation first (mandatory when enabled)
	if (!isSalesPersonValid.value) {
		return false
	}

	// Check exact amount validation
	if (!isExactAmountValid.value) {
		return false
	}

	// If partial payment is allowed, can complete with any amount > 0
	if (props.allowPartialPayment) {
		return totalPaid.value > 0 && paidEntries.value.length > 0
	}

	// If write-off is applied and covers the remaining amount, can complete
	if (applyWriteOff.value && canWriteOff.value) {
		return paidEntries.value.length > 0
	}

	// Otherwise require full payment
	return remainingAmount.value === 0 && paidEntries.value.length > 0
})

// Without cart items the dialog is collecting money for an existing invoice
const completeLabel = computed(() => {
	if (isSalesOrder.value) return __("Complete Sales Order")
	return props.subtotal > 0 ? __("Complete Sale") : __("Complete Payment")
})

const paymentButtonText = computed(() => {
	// Show "Complete Payment" if fully paid or write-off covers remaining
	if (
		remainingAmount.value === 0 ||
		(applyWriteOff.value && canWriteOff.value)
	) {
		return completeLabel.value
	}
	if (props.allowPartialPayment && totalPaid.value > 0) {
		return __("Partial Payment")
	}
	return completeLabel.value
})

// ===========================================
// Payment rows
// ===========================================

const activeEntry = computed(() => paymentEntries.value.find((e) => e.key === activeKey.value) || null)
const autoEntry = computed(() => paymentEntries.value.find((e) => e.key === autoKey.value) || null)

function sumAmounts(entries) {
	return roundCurrency(entries.reduce((sum, entry) => sum + (entry.amount || 0), 0))
}

/** What is left for a row once all the other rows are counted */
function dueFor(entry) {
	const others = sumAmounts(paymentEntries.value.filter((e) => e.key !== entry?.key))
	return Math.max(0, roundCurrency(roundCurrency(props.grandTotal) - others))
}

function methodOf(entry) {
	return paymentMethods.value.find((m) => m.mode_of_payment === entry?.mode_of_payment)
}

/** Wallet and customer credit can only pay up to their balance */
function entryCap(entry) {
	if (entry.is_customer_credit) return Math.max(0, totalAvailableCredit.value)
	if (entry.is_wallet_payment) {
		const others = paymentEntries.value.filter((e) => e.is_wallet_payment && e.key !== entry.key)
		return Math.max(0, roundCurrency(walletInfo.value.wallet_balance - sumAmounts(others)))
	}
	return Number.POSITIVE_INFINITY
}

/** Cash is suggested in whole units, unless the total must match exactly */
function suggestedAmount(entry) {
	const due = dueFor(entry)
	const mixedExact = isExactAmountModeActive.value && hasNonCashPayment.value
	const amount = isCashPaymentMethod(methodOf(entry)) && !mixedExact ? Math.ceil(due) : due
	return Math.min(amount, entryCap(entry))
}

// The untouched row follows the total (additional discount, wallet or credit added)
watch(
	() => autoEntry.value && suggestedAmount(autoEntry.value),
	(amount) => {
		if (!autoEntry.value || amount === autoEntry.value.amount) return
		autoEntry.value.amount = amount
		if (activeKey.value === autoKey.value) showActiveAmount()
	},
)

/** Start over: one row on the default method with the full amount */
function startPayment() {
	paymentEntries.value = []
	activeKey.value = null
	autoKey.value = null
	const preferred = paymentMethods.value.find((m) => m.default) || paymentMethods.value[0]
	const method = isWalletPaymentMethod(preferred?.mode_of_payment)
		? getDefaultNonWalletMethod() || preferred
		: preferred
	if (!method) return
	const entry = appendEntry(methodEntry(method))
	entry.amount = suggestedAmount(entry)
	autoKey.value = entry.key
	activate(entry)
}

function methodEntry(method) {
	return {
		mode_of_payment: method.mode_of_payment,
		amount: 0,
		type: method.type || __("Cash"),
		is_wallet_payment: isWalletPaymentMethod(method.mode_of_payment),
	}
}

function appendEntry(entry) {
	paymentEntries.value.push({ ...entry, key: ++lastKey })
	return paymentEntries.value[paymentEntries.value.length - 1]
}

function dropEntry(entry) {
	paymentEntries.value = paymentEntries.value.filter((e) => e.key !== entry.key)
	if (autoKey.value === entry.key) autoKey.value = null
}

function amountText(amount) {
	return amount ? String(amount) : ""
}

function showActiveAmount() {
	setNumpadValue(activeEntry.value?.amount || 0)
	focusActiveAmount()
}

function focusActiveAmount() {
	nextTick(() => {
		const input = rowsRef.value?.querySelector(`[data-key="${activeKey.value}"]`)
		// The method buttons are one scrolling strip on a phone
		if (isMobile.value) document.querySelector(".pd3 .p2m.is-act")?.scrollIntoView({ block: "nearest", inline: "nearest" })
		if (!input) return
		input.focus({ preventScroll: true })
		input.select()
	})
}

function activate(entry) {
	activeKey.value = entry.key
	showActiveAmount()
}

function moveActive(step) {
	const at = paymentEntries.value.findIndex((e) => e.key === activeKey.value)
	const next = paymentEntries.value[at + step]
	if (next) activate(next)
}

/** The user set this amount: the row no longer follows the total */
function setAmount(entry, value) {
	if (autoKey.value === entry.key) autoKey.value = null
	const amount = Math.max(0, roundCurrency(value))
	const cap = entryCap(entry)
	entry.amount = Math.min(amount, cap)
	if (amount > cap) setNumpadValue(cap)
}

function onAmountFocus(entry, event) {
	if (activeKey.value !== entry.key) activeKey.value = entry.key
	setNumpadValue(entry.amount)
	nextTick(() => event.target.select())
}

function onAmountInput(entry, event) {
	activeKey.value = entry.key
	typed(event.target.value)
	// Vue leaves the field alone when the cleaned text did not change
	if (event.target.value !== numpadDisplay.value) event.target.value = numpadDisplay.value
}

function onRowClick(entry, event) {
	if (!event.target.closest("button, input")) activate(entry)
}

const padKeys = computed(() => {
	const digit = (key) => ({ key, label: key, cls: "" })
	const dot = settingsStore.decimalPrecision > 0
	return [
		..."789".split("").map(digit),
		{ key: "back", icon: "back", label: __("Delete last digit"), cls: "py-kf" },
		..."456".split("").map(digit),
		{ key: "000", label: "000", cls: "py-kf" },
		..."123".split("").map(digit),
		{ key: "0", label: "0", cls: dot ? "py-k0 py-k0--dot" : "py-k0" },
		...(dot ? [{ key: ".", label: ".", cls: "py-kd" }] : []),
	]
})

function pressKey(key) {
	if (!activeEntry.value) return
	const input = rowsRef.value?.querySelector(`[data-key="${activeKey.value}"]`)
	if (input && input === document.activeElement) {
		replaceNext.value = input.value !== "" && input.selectionStart === 0 && input.selectionEnd === input.value.length
	}
	if (key === "back") numpadBackspace()
	else numpadInput(key)
	nextTick(() => {
		if (!input) return
		if (input !== document.activeElement) input.focus({ preventScroll: true })
		replaceNext.value = false
		input.setSelectionRange(input.value.length, input.value.length)
	})
}

/** Give the active row everything that is still unpaid, to the last fraction */
function fillRemaining() {
	const entry = activeEntry.value
	if (!entry) return
	setAmount(entry, dueFor(entry))
	showActiveAmount()
}

function removePaymentEntry(entry) {
	if (paymentEntries.value.length < 2) return
	const at = paymentEntries.value.findIndex((e) => e.key === entry.key)
	dropEntry(entry)
	const next = activeEntry.value || paymentEntries.value[Math.max(0, at - 1)]
	activate(next)
}

/**
 * Add a payment row. It takes what is still unpaid; when everything is covered
 * already it takes over the share of the active row, so picking another method
 * is enough to switch.
 */
function addEntry(draft) {
	if (entryCap(draft) <= 0) {
		showWarning(__("No redeemable points available"))
		return
	}
	const source = autoEntry.value || (remainingAmount.value > 0 ? null : activeEntry.value)
	const share = source ? dueFor(source) : remainingAmount.value
	const entry = appendEntry(draft)
	entry.amount = Math.min(share, entryCap(entry))

	const rest = roundCurrency(share - entry.amount)
	if (source) {
		const wasAuto = autoKey.value === source.key
		if (rest > 0) source.amount = rest
		else dropEntry(source)
		if (wasAuto && rest <= 0) {
			autoKey.value = entry.key
			entry.amount = suggestedAmount(entry)
		}
	}
	activate(entry)
	if (rest > 0) payRestWithNextMethod(entry, source)
}

/** The wallet or the credit did not cover everything: go on with another method */
function payRestWithNextMethod(entry, source) {
	const method = methodOf(source) || getDefaultNonWalletMethod()
	if (!method) return
	const mode = source?.mode_of_payment || method.mode_of_payment
	const amount = remainingAmount.value || source?.amount || 0
	if (source) activate(source)
	else selectPaymentMethod(method)
	if (entry.is_wallet_payment) {
		showInfo(
			__("Points applied: {0}. Please pay remaining {1} with {2}", [
				formatCurrency(entry.amount),
				formatCurrency(amount),
				__(mode),
			]),
		)
	}
}

// Method buttons: the profile's methods, then the customer's credit balance
const methodButtons = computed(() => {
	const buttons = filteredPaymentMethods.value.map((method) => {
		const mode = method.mode_of_payment
		const wallet = isWalletPaymentMethod(mode)
		return {
			key: mode,
			label: __(mode),
			icon: methodIcon(method, wallet),
			total: getMethodTotal(mode),
			active: activeEntry.value?.mode_of_payment === mode && !activeEntry.value.is_customer_credit,
			available: wallet ? availableWalletBalance.value : null,
			disabled: wallet && availableWalletBalance.value <= 0 && getMethodTotal(mode) === 0,
			select: () => selectPaymentMethod(method),
		}
	})
	const used = getMethodTotal(CUSTOMER_CREDIT)
	if (customerCreditEnabled.value && (remainingAvailableCredit.value > 0 || used > 0)) {
		buttons.push({
			key: CUSTOMER_CREDIT,
			label: __("Credit Balance"),
			icon: "user",
			total: used,
			active: Boolean(activeEntry.value?.is_customer_credit),
			available: remainingAvailableCredit.value,
			disabled: false,
			select: applyCustomerCredit,
		})
	}
	return buttons
})

function methodIcon(method, wallet) {
	if (wallet) return "gift"
	const type = (method?.type || "").toLowerCase()
	const name = (method?.mode_of_payment || "").toLowerCase()
	if (type === "cash" || (!type && isCashPaymentMethod(method))) return "cash"
	if (/card|visa|mada|بطاق|شبك|مدى|فيزا/.test(`${type} ${name}`)) return "card"
	return "wallet"
}

function entryIcon(entry) {
	return entry.is_customer_credit ? "user" : methodIcon(methodOf(entry), entry.is_wallet_payment)
}

// Quick amounts for the active row: cash gets rounded notes, other methods the exact amount
const activeDue = computed(() => (activeEntry.value ? dueFor(activeEntry.value) : 0))
const activeLabel = computed(() => (activeEntry.value ? __(activeEntry.value.mode_of_payment) : ""))
const isActiveCash = computed(() => isCashPaymentMethod(methodOf(activeEntry.value)))
const { quickAmounts } = useQuickAmounts(activeDue, isActiveCash)

const quickButtons = computed(() => {
	const entry = activeEntry.value
	if (!entry || activeDue.value <= 0) return []
	const exactOnly = isExactAmountModeActive.value && (!isActiveCash.value || hasNonCashPayment.value)
	const cap = entryCap(entry)
	return quickAmounts.value
		.map((amount) => ({ amount, exact: amount === activeDue.value }))
		.filter((q) => q.amount <= cap && (q.exact || !exactOnly))
})

/** With a single row, "Exact" also completes the sale */
function onQuickAmount({ amount, exact }) {
	setAmount(activeEntry.value, amount)
	showActiveAmount()
	if (exact && paymentEntries.value.length === 1 && canComplete.value) submitPayment()
}

const canReset = computed(() => paymentEntries.value.length > 1 || (paymentEntries.value.length === 1 && !autoEntry.value))

// Pay on account is only for an invoice without payments; the amount we filled in does not count
const hasUserPayment = computed(() => paidEntries.value.some((entry) => entry.key !== autoKey.value))

// ===========================================
// Header, state and keyboard
// ===========================================

const dialogTitle = computed(() => (isSalesOrder.value ? __("Complete Sales Order") : __("Payment window")))
const customerLabel = computed(
	() => props.customer?.customer_name || props.customer?.name || props.customer || "",
)
const itemCountLabel = computed(() =>
	props.items.length === 1 ? __("1 item") : __("{0} items", [props.items.length]),
)

const problem = computed(() => {
	if (!isSalesPersonValid.value) return __("Sales person is required")
	if (!isExactAmountValid.value) return __("Total must equal invoice amount")
	return ""
})

const status = computed(() => {
	if (applyWriteOff.value && canWriteOff.value) {
		return { tone: "ok", label: __("Write Off"), value: money(writeOffAmount.value) }
	}
	if (remainingAmount.value > 0) {
		return { tone: "due", label: __("Remaining"), value: money(remainingAmount.value) }
	}
	if (changeAmount.value > 0) {
		return allowsOverpayment.value
			? { tone: "change", label: __("Change for the customer"), value: money(changeAmount.value) }
			: { tone: "err", label: __("Overpayment"), value: money(changeAmount.value) }
	}
	if (canComplete.value) {
		return { tone: "ok", label: __("Fully Paid"), value: __("Ready to complete"), icon: "tick" }
	}
	return {
		tone: "err",
		label: __("Fully Paid"),
		value: totalPaid.value > 0 ? __("Details missing") : __("Enter Amount"),
		icon: "warn",
	}
})

function handleEnter() {
	if (props.isSubmitting) return
	if (canComplete.value && effectiveRemainingAmount.value === 0) {
		submitPayment()
		return
	}
	// A part payment is saved with its button, never by a stray Enter
	showWarning(problem.value || `${__("Remaining")}: ${formatCurrency(remainingAmount.value)}`)
}

function onDialogKeydown(event) {
	const digit = event.altKey && /^(?:Digit|Numpad)([1-9])$/.exec(event.code)
	if (digit) {
		const button = methodButtons.value[digit[1] - 1]
		if (button && !button.disabled) button.select()
	} else if (event.altKey && event.code === "KeyA") {
		if (props.allowCreditSale && !hasUserPayment.value && !props.isSubmitting) addCreditAccountPayment()
	} else if (event.altKey && event.key === "Backspace") {
		if (activeEntry.value) removePaymentEntry(activeEntry.value)
	} else if (event.key === "F5") {
		fillRemaining()
	} else return
	event.preventDefault()
	event.stopPropagation()
}

// Preload payment methods and sales persons when posProfile is set.
// Watches both posProfile AND enableSalesPersons to fix a race condition:
// posProfile is available immediately (from shiftStore), but POS settings
// load asynchronously (from bootstrap/API). When settings load after the
// posProfile watcher fires, enableSalesPersons is still "Disabled" (default)
// and the sales persons fetch gets skipped entirely. By watching both
// dependencies, the fetch triggers as soon as both conditions are met,
// regardless of which resolves first.
watch(
	() => [props.posProfile, settingsStore.enableSalesPersons],
	([newProfile, salesPersonsEnabled]) => {
		if (!newProfile) return

		// Payment methods have their own internal loading guard
		loadPaymentMethods()

		// Fetch sales persons only when: feature is enabled, not already loaded, and not in-flight
		if (
			salesPersonsEnabled &&
			salesPersons.value.length === 0 &&
			!loadingSalesPersons.value
		) {
			refreshSalesPersons()
		}
	},
	{ immediate: true },
)

// Pre-fetch customer balance when customer changes (before dialog opens)
// This ensures data is available immediately when dialog opens
watch(
	() => [
		props.customer,
		props.company,
		props.allowCreditSale,
		props.allowCustomerCreditPayment,
	],
	([customer, company, allowCreditSale, allowCustomerCreditPayment]) => {
		const creditEnabled = allowCreditSale || allowCustomerCreditPayment
		if (creditEnabled && customer && company) {
			log.debug("[PaymentDialog] Pre-fetching customer balance for:", customer)
			customerBalanceResource.fetch()
			customerCreditResource.fetch()
		}
	},
	{ immediate: true },
)

watch(show, (newVal) => {
	if (newVal) {
		// Reset state when dialog opens (but NOT customerBalance - it's pre-fetched)
		remarks.value = props.remarks || ""
		summaryOpen.value = false
		customerCredit.value = []
		// Refetch credit sources every time the dialog opens. The pre-fetch
		// watcher only fires when customer/company changes, so reopening the
		// dialog for the same customer would otherwise leave credit_details
		// empty and break "Apply Customer Credit" with an allocation error.
		// customerBalance is also refetched so the displayed balance reflects
		// any redemptions made by other cashiers since the last open.
		const creditEnabled =
			props.allowCreditSale || props.allowCustomerCreditPayment
		if (creditEnabled && props.customer && props.company) {
			customerBalanceResource.fetch()
			customerCreditResource.fetch()
		}
		selectedSalesPersons.value = []
		salesPersonSearch.value = ""
		applyWriteOff.value = false // Reset write-off state
		// Set default delivery date to today for Sales Orders
		deliveryDate.value = isSalesOrder.value ? today : ""

		// Debug logging
		log.debug("[PaymentDialog] Dialog opened with props:", {
			allowCreditSale: props.allowCreditSale,
			allowCustomerCreditPayment: props.allowCustomerCreditPayment,
			allowWriteOff: props.allowWriteOff,
			writeOffLimit: props.writeOffLimit,
			customer: props.customer,
			company: props.company,
			posProfile: props.posProfile,
		})

		// The default method with the full amount, if the methods are already loaded
		startPayment()

		if (creditEnabled) {
			log.debug(
				"[PaymentDialog] Customer credit/balance refetch triggered, current balance:",
				customerBalance.value,
			)
		}

		// Load wallet info if customer is selected
		if (props.customer && props.company) {
			log.debug("[PaymentDialog] Loading wallet info...")
			loadingWallet.value = true
			walletInfoResource.fetch()
		} else {
			// Reset wallet info only if no customer
			walletInfo.value = {
				wallet_enabled: false,
				wallet_exists: false,
				wallet_balance: 0,
				wallet_name: null,
			}
		}
	}
})

/** Pick a method: go to its row, or add one */
function selectPaymentMethod(method) {
	log.debug("[PaymentDialog] Selected payment method:", method.mode_of_payment)
	const existing = paymentEntries.value.find(
		(e) => e.mode_of_payment === method.mode_of_payment && !e.is_customer_credit,
	)
	if (!existing) {
		addEntry(methodEntry(method))
		return
	}
	activate(existing)
	if (!existing.amount) fillRemaining()
}

// Helper to get default non-wallet payment method
function getDefaultNonWalletMethod() {
	// First try to find the default method that's not a wallet payment
	const defaultMethod = paymentMethods.value.find(
		(m) => m.default && !isWalletPaymentMethod(m.mode_of_payment),
	)
	if (defaultMethod) return defaultMethod

	// Otherwise, find any non-wallet method (preferably Cash)
	const cashMethod = paymentMethods.value.find(
		(m) =>
			!isWalletPaymentMethod(m.mode_of_payment) &&
			(m.mode_of_payment.toLowerCase().includes("cash") ||
				m.type?.toLowerCase() === "cash"),
	)
	if (cashMethod) return cashMethod

	// Fall back to first non-wallet method
	return paymentMethods.value.find(
		(m) => !isWalletPaymentMethod(m.mode_of_payment),
	)
}

// Overpayment confirmation
const overpayConfirmVisible = ref(false)
const overpayConfirmTitle = ref("")
const overpayConfirmMessage = ref("")
let overpayConfirmResolve = null

function showOverpayConfirm({ title, message }) {
	return new Promise((resolve) => {
		overpayConfirmTitle.value = title
		overpayConfirmMessage.value = message
		overpayConfirmResolve = resolve
		overpayConfirmVisible.value = true
	})
}

function resolveOverpayConfirm(result) {
	const resolve = overpayConfirmResolve
	overpayConfirmResolve = null
	overpayConfirmVisible.value = false
	resolve?.(result)
}

// Closing the confirm dialog (Escape, outside click) counts as "no"
watch(overpayConfirmVisible, (visible) => {
	if (!visible && overpayConfirmResolve) {
		const resolve = overpayConfirmResolve
		overpayConfirmResolve = null
		resolve(false)
	}
})

/**
 * Complete, after asking about a change larger than the invoice itself:
 * usually an extra zero or a scanned barcode in the amount field.
 */
async function submitPayment() {
	if (!props.modelValue || props.isSubmitting || !canComplete.value || overpayConfirmVisible.value) return
	const grandTotal = roundCurrency(props.grandTotal)
	if (hasCashPayment.value && allowsOverpayment.value && grandTotal > 0 && changeAmount.value > grandTotal) {
		const confirmed = await showOverpayConfirm({
			title: __("Large Overpayment"),
			message: __("Change due would be {0}. Continue?", [formatCurrency(changeAmount.value)]),
		})
		if (!confirmed) {
			focusActiveAmount()
			return
		}
	}
	completePayment()
}

// Apply existing customer credit to payment
function applyCustomerCredit() {
	const existing = paymentEntries.value.find((e) => e.is_customer_credit)
	if (existing) {
		activate(existing)
		if (!existing.amount) fillRemaining()
		return
	}
	addEntry({
		mode_of_payment: CUSTOMER_CREDIT,
		amount: 0,
		type: "Credit",
		is_customer_credit: true,
	})
}

/** Rows with money, in the shape the invoice expects */
function paymentPayload() {
	return paidEntries.value.map(({ key, ...entry }) => {
		if (!entry.is_customer_credit) return entry
		return {
			...entry,
			credit_details: customerCredit.value.map((credit) => ({
				...credit,
				credit_to_redeem: 0, // Will be calculated on backend
			})),
		}
	})
}

// Add "Pay on Account" - Credit Sale (invoice with outstanding amount)
function addCreditAccountPayment() {
	if (!props.modelValue) return // second press while the dialog is closing
	log.debug("[PaymentDialog] Add credit account payment (Pay Later):", {
		grandTotal: props.grandTotal,
		currentPaid: totalPaid.value,
		remainingAmount: remainingAmount.value,
	})

	// Close dialog and complete as credit sale (0 payment)
	// The backend will create an invoice with outstanding amount
	const paymentData = {
		payments: [], // No payments - full amount on credit
		change_amount: 0,
		is_partial_payment: false,
		is_credit_sale: true, // Mark as credit sale
		paid_amount: 0,
		outstanding_amount: props.grandTotal,
		remarks: remarks.value,
	}

	log.debug(
		"[PaymentDialog] Emitting credit sale payment-completed:",
		paymentData,
	)
	emit("payment-completed", paymentData)
	show.value = false
}

function clearAll() {
	startPayment()
}

// ──────────────────────────────────────────
// Cashier Sound Effect (Web Audio API)
// ──────────────────────────────────────────
function playCashierSound() {
	try {
		const AudioCtx = window.AudioContext || window.webkitAudioContext
		if (!AudioCtx) return
		const ctx = new AudioCtx()

		const now = ctx.currentTime

		// Helper: play a tone burst
		const playTone = (freq, startTime, duration, gainPeak, type = 'sine') => {
			const osc = ctx.createOscillator()
			const gain = ctx.createGain()
			osc.type = type
			osc.frequency.setValueAtTime(freq, startTime)
			gain.gain.setValueAtTime(0, startTime)
			gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.01)
			gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration)
			osc.connect(gain)
			gain.connect(ctx.destination)
			osc.start(startTime)
			osc.stop(startTime + duration + 0.05)
		}

		// "Cha" — cash drawer thunk (low thump)
		const bufferSize = ctx.sampleRate * 0.12
		const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
		const data = buffer.getChannelData(0)
		for (let i = 0; i < bufferSize; i++) {
			data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 4)
		}
		const noise = ctx.createBufferSource()
		noise.buffer = buffer
		const noiseFilter = ctx.createBiquadFilter()
		noiseFilter.type = 'lowpass'
		noiseFilter.frequency.value = 200
		const noiseGain = ctx.createGain()
		noiseGain.gain.setValueAtTime(0.6, now)
		noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12)
		noise.connect(noiseFilter)
		noiseFilter.connect(noiseGain)
		noiseGain.connect(ctx.destination)
		noise.start(now)
		noise.stop(now + 0.15)

		// "Ching" — metallic bell strike (high harmonics)
		playTone(1400, now + 0.04, 0.5, 0.35, 'triangle')
		playTone(2200, now + 0.04, 0.4, 0.20, 'sine')
		playTone(3100, now + 0.05, 0.25, 0.10, 'sine')

		// Coin rattle shimmer
		playTone(1800, now + 0.08, 0.3, 0.12, 'triangle')
		playTone(2600, now + 0.10, 0.25, 0.08, 'sine')

		// Auto-close the context after sound finishes
		setTimeout(() => ctx.close(), 800)
	} catch {
		// Silently ignore — browser may block AudioContext without user gesture
	}
}

function completePayment() {
	if (!props.modelValue) return // second press while the dialog is closing
	log.debug("[PaymentDialog] Complete payment called:", {
		canComplete: canComplete.value,
		totalPaid: totalPaid.value,
		grandTotal: props.grandTotal,
		allowPartialPayment: props.allowPartialPayment,
		paymentEntries: paidEntries.value,
		salesPersons: selectedSalesPersons.value,
		writeOff: {
			canWriteOff: canWriteOff.value,
			applyWriteOff: applyWriteOff.value,
			writeOffAmount: writeOffAmount.value,
		},
	})

	if (!canComplete.value) {
		log.warn("[PaymentDialog] Cannot complete - validation failed")
		return
	}

	// Play cashier sound immediately on valid payment
	playCashierSound()

	// Calculate if this is a partial payment (considering write-off)
	const effectivePaid = totalPaid.value + writeOffAmount.value
	const isPartial = effectivePaid < props.grandTotal


	const paymentData = {
		payments: paymentPayload(),
		change_amount: changeAmount.value,
		is_partial_payment: isPartial,
		paid_amount: totalPaid.value,
		outstanding_amount: isPartial
			? remainingAmount.value - writeOffAmount.value
			: 0,
		sales_team:
			selectedSalesPersons.value.length > 0 ? selectedSalesPersons.value : null,
		delivery_date: isSalesOrder.value ? deliveryDate.value : null,
		// Write-off data
		write_off_amount: writeOffAmount.value,
		is_write_off: writeOffAmount.value > 0,
		remarks: remarks.value,
	}

	log.debug("[PaymentDialog] Emitting payment-completed:", paymentData)

	emit("payment-completed", paymentData)

	show.value = false
}

function formatCurrency(amount) {
	return formatCurrencyUtil(
		Number.parseFloat(amount || 0),
		props.currency,
		undefined,
		settingsStore.decimalPrecision,
	)
}

/** Number without the symbol, which is shown once beside it */
function money(amount) {
	return formatCurrencyNumber(Number.parseFloat(amount || 0), undefined, settingsStore.decimalPrecision)
}

/** Whole quick amounts read like bank notes, without decimals */
function amountLabel(amount) {
	return Number.isInteger(amount) ? formatCurrencyNumber(amount, undefined, 0) : money(amount)
}

// Get total amount for a specific payment method
function getMethodTotal(methodName) {
	return paymentEntries.value
		.filter((entry) => entry.mode_of_payment === methodName)
		.reduce((sum, entry) => sum + (entry.amount || 0), 0)
}

// Additional discount handlers
function handleAdditionalDiscountChange() {
	let discountValue = localAdditionalDiscount.value || 0 // an emptied field is ""
	let discountAmount = 0

	// If percentage mode, calculate amount
	if (additionalDiscountType.value === "percentage") {
		// Validate against max_discount_allowed if configured
		if (
			settingsStore.maxDiscountAllowed > 0 &&
			discountValue > settingsStore.maxDiscountAllowed
		) {
			localAdditionalDiscount.value = settingsStore.maxDiscountAllowed
			discountValue = settingsStore.maxDiscountAllowed
			// Show warning toast
			showWarning(
				__("Maximum allowed discount is {0}%", [
					settingsStore.maxDiscountAllowed,
				]),
			)
		}

		// Ensure percentage is between 0-100
		if (discountValue > 100) {
			localAdditionalDiscount.value = 100
			discountValue = 100
		}

		// Convert percentage to amount
		discountAmount = (props.subtotal * discountValue) / 100
	} else {
		// Amount mode
		discountAmount = discountValue

		// For amount mode, check if it exceeds percentage limit when converted
		if (settingsStore.maxDiscountAllowed > 0 && props.subtotal > 0) {
			const percentageEquivalent = (discountAmount / props.subtotal) * 100
			if (percentageEquivalent > settingsStore.maxDiscountAllowed) {
				const maxAmount =
					(props.subtotal * settingsStore.maxDiscountAllowed) / 100
				localAdditionalDiscount.value = maxAmount
				discountAmount = maxAmount
				// Show warning toast
				showWarning(
					__("Maximum allowed discount is {0}% ({1} {2})", [
						settingsStore.maxDiscountAllowed,
						props.currency,
						maxAmount.toFixed(2),
					]),
				)
			}
		}
	}

	// Ensure discount doesn't exceed subtotal
	if (discountAmount > props.subtotal) {
		if (additionalDiscountType.value === "amount") {
			localAdditionalDiscount.value = props.subtotal
		}
		discountAmount = props.subtotal
	}

	// Ensure non-negative
	if (discountAmount < 0) {
		localAdditionalDiscount.value = 0
		discountAmount = 0
	}

	emit("update-additional-discount", discountAmount)
}

function setDiscountType(type) {
	additionalDiscountType.value = type
	handleAdditionalDiscountTypeChange()
}

function handleAdditionalDiscountTypeChange() {
	// Don't reset - preserve last value when toggling type
	// Just recalculate to ensure it's within limits
	handleAdditionalDiscountChange()
}

function incrementDiscount() {
	const step = additionalDiscountType.value === "percentage" ? 1 : 5
	localAdditionalDiscount.value = (localAdditionalDiscount.value || 0) + step
	handleAdditionalDiscountChange()
}

function decrementDiscount() {
	const step = additionalDiscountType.value === "percentage" ? 1 : 5
	const newValue = (localAdditionalDiscount.value || 0) - step
	localAdditionalDiscount.value = newValue < 0 ? 0 : newValue
	handleAdditionalDiscountChange()
}

// Watch for dialog open to sync additional discount from parent
watch(
	() => props.modelValue,
	(isOpen) => {
		if (isOpen) {
			// Only sync when dialog opens, not continuously
			// The cart keeps the amount: turn it back into a percentage in percentage mode
			const amount = props.additionalDiscount || 0
			localAdditionalDiscount.value =
				additionalDiscountType.value === "percentage" && props.subtotal > 0
					? Number(((amount / props.subtotal) * 100).toFixed(4))
					: amount
		}
	},
)
</script>
