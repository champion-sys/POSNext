<!--
  InvoiceCart.vue - the current invoice ("tk"): head, lines, selected-line bar and foot.
  Markup and class names follow the POS prototype (styles/pos-sale.css, pos-mobile.css);
  additions live in styles/pos-x-cart.css.

  Keyboard: F6/Alt+C customer, Alt+G move to the lines (then arrows, + - , Delete,
  Enter = edit, U = unit), F8 pay, F9 draft, Alt+E edit the selected line.
  From an empty search field + - Delete act on the selected line.
-->
<template>
	<section class="tk" :aria-label="__('Current invoice')">
		<div class="tk__head">
			<div class="tk__no" :title="cartStore.currentDraftId || undefined">
				<small>{{ docLabel }}</small>
				<b>{{ docTitle }}</b>
			</div>

			<div
				v-if="settingsStore.allowSalesOrder"
				class="vsw vsw--dark tk__doc"
				role="group"
				:aria-label="__('Type')"
			>
				<button
					type="button"
					:class="{ 'is-on': cartStore.targetDoctype === settingsStore.invoiceType }"
					:aria-pressed="cartStore.targetDoctype === settingsStore.invoiceType"
					@click="selectDocType(settingsStore.invoiceType)"
				>{{ __("Invoice") }}</button>
				<button
					type="button"
					:class="{ 'is-on': cartStore.targetDoctype === 'Sales Order' }"
					:aria-pressed="cartStore.targetDoctype === 'Sales Order'"
					@click="selectDocType('Sales Order')"
				>{{ __("Order") }}</button>
			</div>

			<button type="button" class="tk__menu" :aria-label="__('More')" :title="__('More')" @click="showMore = true">
				<WaIcon name="more" />
			</button>
			<button type="button" class="tk__close" :aria-label="__('Close cart')" @click="$emit('close-cart')">
				<WaIcon name="caret" size="md" />
			</button>
			<div class="vsw vsw--dark" role="group" :aria-label="__('Cart view')">
				<button
					v-for="view in CART_VIEWS"
					:key="view.key"
					type="button"
					:class="{ 'is-on': cartView === view.key }"
					:aria-pressed="cartView === view.key"
					:aria-label="view.label"
					:title="view.label"
					@click="cartView = view.key"
				><WaIcon :name="view.icon" /></button>
			</div>

			<div class="tk__who">
				<button type="button" class="tk__cust" :title="__('Select Customer')" @click="openCustomerPicker">
					<WaIcon name="user" />
					<span class="tk__cust-t">
						<span><bdi>{{ customerName || __('Select Customer') }}</bdi></span>
						<small v-if="customer?.mobile_no" class="num">{{ customer.mobile_no }}</small>
					</span>
					<kbd class="kbd kbd--on-dark">F6</kbd>
				</button>
				<button
					v-if="customer"
					type="button"
					class="tk__menu"
					:aria-label="__('Edit customer details')"
					:title="__('Edit customer details')"
					@click="$emit('edit-customer', customer)"
				><WaIcon name="edit" /></button>
				<button
					type="button"
					class="tk__menu"
					:aria-label="__('Create new customer')"
					:title="__('Create new customer')"
					@click="$emit('create-customer', '')"
				><WaIcon name="plus" /></button>
			</div>

			<div v-if="showPosOrderType" class="tk__svc">
				<OrderType
					v-model="orderTypeModel"
					data-testid="pos-order-type-no-customer"
					:label="__('Order Type')"
					:pos-profile="posProfile"
				/>
				<TableSelector
					v-if="showTableSelector"
					v-model="tableModel"
					:order-type="orderTypeModel"
					:disabled="!orderTypeModel"
				/>
			</div>
		</div>

		<!-- Empty: quick actions -->
		<div v-if="items.length === 0" ref="cartContainer" class="tk__lines">
			<div class="tk__empty">
				<WaIcon name="scan" size="lg" />
				<b>{{ __("Cart is Empty") }}</b>
				<p>{{ __("Scan a barcode or tap an item to start.") }}</p>
				<div class="tkq">
					<button
						v-for="action in quickActions"
						:key="action.event"
						type="button"
						class="tkq__b"
						data-nav="quick-action"
						:aria-disabled="action.disabled || undefined"
						:title="action.title"
						@click="action.disabled ? null : runQuickAction(action)"
					>
						<WaIcon :name="action.icon" size="md" />
						<span>{{ action.label }}</span>
						<kbd v-if="action.key" class="kbd">{{ action.key }}</kbd>
					</button>
				</div>
			</div>
		</div>

		<!-- Lines -->
		<div v-else ref="cartContainer" class="tk__lines" role="listbox" :aria-label="__('Invoice lines')">
			<div v-if="!isCards" class="tk__cols">
				<span>{{ __("Item") }}</span>
				<span class="ta-c">{{ __("Quantity") }}</span>
				<span class="ta-e">{{ __("Total") }}</span>
			</div>
			<div
				v-for="(item, index) in sortedItems"
				:key="lineKey(item)"
				:class="[
					'cart-item-row',
					isCards ? 'ln' : 'lc',
					{
						'is-sel': index === selectedLineIndex,
						'is-key': index === focusedCartItemIndex,
						'is-new': lineKey(item) === touchedKey,
						'is-free': item.is_free_item,
					},
				]"
				role="option"
				:aria-selected="index === selectedLineIndex"
				:data-line="lineKey(item)"
				@click="handleCartItemRowClick(item, index)"
				@dblclick="openEditDialog(item)"
			>
				<span v-if="isCards && !settingsStore.hideImages" class="ln__pic">
					<img v-if="item.image" class="pic" :src="item.image" alt="" decoding="async" />
					<WaIcon v-else name="image" size="md" />
				</span>
				<component :is="isCards ? 'div' : 'span'" :class="isCards ? 'ln__body' : 'lc__n'">
					<b :class="{ ln__name: isCards }" :title="`${item.item_name} — ${item.item_code}`">{{ item.item_name }}</b>
					<small :class="{ ln__meta: isCards }">
						<span class="lc__m">
							<span class="num">{{ formatAmount(item.rate) }}</span> ×
							<span class="num">{{ formatQuantity(item.quantity) }}</span>
							<button
								v-if="canChangeUom(item)"
								type="button"
								class="tk__uom"
								:title="__('Click to change unit')"
								aria-haspopup="listbox"
								:aria-expanded="openUomDropdown === uomKey(item)"
								@click.stop="toggleUomDropdown(item.item_code, item.uom)"
								@dblclick.stop
							>{{ uomLabel(item) }}<WaIcon name="caret" size="xs" /></button>
							<template v-else>{{ uomLabel(item) }}</template>
						</span>
						<span v-if="item.free_qty > 0 || item.is_free_item" class="ln__free">
							{{ item.is_free_item ? __("Free") : __("+{0} free", [item.free_qty]) }}
						</span>
						<span v-if="item.discount_amount > 0" class="ln__disc">
							{{ __("{0}% off", [formatQuantity(Number(item.discount_percentage || 0).toFixed(1))]) }}
						</span>
						<span v-if="item.is_rate_manually_edited" class="ln__disc">{{ __("Edited price") }}</span>
						<span v-if="showsWarehouse(item)" class="ln__wh">{{ item.warehouse }}</span>
						<span v-if="item.remarks" class="ln__note" :title="item.remarks"><WaIcon name="note" size="xs" />{{ item.remarks }}</span>
					</small>
				</component>

				<span :class="{ ln__ctl: isCards }" @click.stop="selectLine(index)" @dblclick.stop>
					<!-- Free line: the quantity follows the offer -->
					<span v-if="item.is_free_item" class="step step--ro"><b class="num">{{ formatQuantity(item.quantity) }}</b></span>
					<!-- Serial numbers decide the quantity -->
					<span v-else-if="item.has_serial_no && item.serial_no" class="step">
						<button type="button" :title="__('Edit serials')" :aria-label="__('Edit serials')" @click="openEditDialog(item)"><WaIcon name="edit" /></button>
						<b class="num step__w">{{ item.quantity }}</b>
					</span>
					<!-- Quantity came from a scale barcode -->
					<span v-else-if="item.is_resolved_barcode" class="step" :title="__('Quantity locked (barcode item)')">
						<button
							type="button"
							class="is-del"
							:title="__('Remove item')"
							:aria-label="__('Remove {0}', [item.item_name])"
							@click="$emit('remove-item', item.item_code, item.uom)"
						><WaIcon name="trash" /></button>
						<b class="num step__w">{{ formatQuantity(item.quantity) }}</b>
					</span>
					<span v-else class="step">
						<button
							type="button"
							:class="{ 'is-del': isLastStep(item) }"
							:aria-label="isLastStep(item) ? __('Remove {0}', [item.item_name]) : __('Decrease quantity')"
							:title="isLastStep(item) ? __('Remove item') : __('Decrease quantity')"
							@click="decrementQuantity(item)"
						><WaIcon :name="isLastStep(item) ? 'trash' : 'minus'" /></button>
						<input
							class="num"
							type="text"
							inputmode="decimal"
							autocomplete="off"
							:value="formatQuantity(item.quantity)"
							:aria-label="__('Quantity')"
							@focus="$event.target.select()"
							@input="updateQuantity(item, $event.target.value)"
							@blur="handleQuantityBlur(item)"
							@keydown.enter.stop.prevent="$event.target.blur()"
						/>
						<button type="button" :aria-label="__('Increase quantity')" :title="__('Increase quantity')" @click="incrementQuantity(item)"><WaIcon name="plus2" /></button>
					</span>
				</span>

				<span :class="[isCards ? 'ln__total' : 'lc__t', 'num']">{{ formatAmount(item.amount || item.rate * item.quantity) }}</span>
			</div>
		</div>

		<div class="tk__selbar" :hidden="!editableLine">
			<button v-if="editableLine" type="button" class="ln__opt" :title="__('Quantity, price, discount and note')" @click="openEditDialog(editableLine)">
				<WaIcon name="edit" />
				<span>{{ __("Edit line") }}</span>
				<small>{{ editableLine.item_name }}</small>
				<kbd class="kbd">Alt+E</kbd>
			</button>
		</div>

		<div class="tk__foot">
			<div class="tk__sums">
				<span>{{ __("Qty") }} <b class="num">{{ formatQuantity(totalQuantity) }}</b> · {{ __("Items") }} <b class="num">{{ items.length }}</b></span>
				<span class="tk__sum">{{ __("Sum") }} <b class="num">{{ formatAmount(displaySubtotal) }}</b></span>
				<span v-if="taxAmount > 0" class="tk__sum">{{ __("Tax") }} <b class="num">{{ formatAmount(taxAmount) }}</b></span>
				<span v-if="discountAmount > 0" class="tk__sum is-disc">{{ __("Discount") }} <b class="num">{{ formatAmount(-discountAmount) }}</b></span>
			</div>
			<div class="tk__acts">
				<button type="button" class="tk__act" :disabled="items.length === 0" :title="`${__('Hold order as draft')} (F9)`" @click="$emit('save-draft')">
					<WaIcon name="pause" />{{ __("Draft") }}<kbd class="kbd kbd--on-dark">F9</kbd>
				</button>
				<button v-if="settingsStore.showOffers" type="button" class="tk__act" :disabled="items.length === 0" :title="__('View all available offers')" @click="$emit('show-offers')">
					<WaIcon name="gift" />{{ __("Offers") }}<b v-if="appliedOfferCount > 0" class="tk__cnt num">{{ appliedOfferCount }}</b>
				</button>
				<button v-if="settingsStore.showCoupon" type="button" class="tk__act" :disabled="items.length === 0" :title="__('Apply coupon code')" @click="$emit('apply-coupon')">
					<WaIcon name="tag" />{{ __("Coupon") }}<b v-if="availableGiftCards.length > 0" class="tk__cnt num">{{ availableGiftCards.length }}</b>
				</button>
				<button type="button" class="tk__act" :disabled="items.length === 0" :title="`${__('Clear all items')} (Alt+Delete)`" @click="$emit('clear-cart')">
					<WaIcon name="trash" />{{ __("Cancel") }}
				</button>
			</div>
			<div class="tk__payrow">
				<button type="button" class="pay" :disabled="items.length === 0" :aria-label="__('Proceed to payment')" @click="handleProceedToPayment">
					<span class="pay__l">{{ __("Pay now") }}<kbd class="kbd kbd--on-accent kbd--keep">F8</kbd></span>
					<span class="pay__r"><b class="num">{{ formatAmount(displayGrandTotal) }}</b><small>{{ currencySymbol }}</small></span>
				</button>
			</div>
		</div>

		<!-- Unit menu, in <body> so the scrolling list cannot clip it -->
		<Teleport to="body">
			<div v-if="uomItem" ref="uomMenu" class="pop pop--fixed pop--uom" role="listbox" :aria-label="__('Unit')" :style="uomMenuStyle" @keydown="handleUomMenuKeydown">
				<button
					v-for="uom in uomChoices(uomItem)"
					:key="uom"
					type="button"
					role="option"
					:class="['pop__i', { 'is-on': uom === uomLabel(uomItem) }]"
					:aria-selected="uom === uomLabel(uomItem)"
					@click="selectUom(uomItem, uom)"
				><span class="pop__t">{{ uom }}</span><WaIcon v-if="uom === uomLabel(uomItem)" name="tick" /></button>
			</div>
		</Teleport>

		<!-- Invoice actions -->
		<WaDialog v-model="showMore" :title="__('Invoice actions')" class="sm-dlg more-dlg">
			<div class="more">
				<button type="button" class="more__b" @click="runMore(() => $emit('create-customer', ''))">
					<span class="more__i"><WaIcon name="plus" size="md" /></span>
					<span><b>{{ __("New Customer") }}</b></span>
				</button>
				<template v-if="customer">
					<button type="button" class="more__b" @click="runMore(() => $emit('edit-customer', customer))">
						<span class="more__i"><WaIcon name="user" size="md" /></span>
						<span><b>{{ __("Edit customer details") }}</b><small>{{ customerName }}</small></span>
					</button>
					<button type="button" class="more__b" @click="runMore(removeCustomer)">
						<span class="more__i"><WaIcon name="x" size="md" /></span>
						<span><b>{{ __("Remove customer") }}</b></span>
					</button>
				</template>
				<div v-if="items.length > 1" class="lf">
					<span class="sd-l">{{ __("Sort Cart") }}</span>
					<div class="seg seg--wrap" role="group" :aria-label="__('Sort cart items')">
						<button type="button" :class="{ 'is-on': !cartSortBy }" :aria-pressed="!cartSortBy" @click="handleCartSortToggle(null)">{{ __("No Sorting") }}</button>
						<button
							v-for="option in CART_SORT_OPTIONS"
							:key="option.field"
							type="button"
							:class="{ 'is-on': cartSortBy === option.field }"
							:aria-pressed="cartSortBy === option.field"
							@click="handleCartSortToggle(option.field)"
						>{{ option.label }}<WaIcon v-if="cartSortBy === option.field" :name="cartSortOrder === 'asc' ? 'caretUp' : 'caret'" size="xs" /></button>
					</div>
				</div>
			</div>
		</WaDialog>

		<EditItemDialog
			v-model="showEditDialog"
			:item="selectedItem"
			:warehouses="warehouses"
			:currency="currency"
			@update-item="handleUpdateItem"
			@remove-item="handleRemoveFromDialog"
		/>
	</section>
</template>

<script setup>
/**
 * ============================================================================
 * IMPORTS
 * ============================================================================
 */
import { usePOSCartStore } from "@/stores/posCart"
import { usePOSOrderTypesStore } from "@/stores/posOrderTypes"
import { usePOSSettingsStore } from "@/stores/posSettings"
import { usePOSOffersStore } from "@/stores/posOffers"
import { useCustomerSearchStore } from "@/stores/customerSearch"
import { usePOSShiftStore } from "@/stores/posShift"
import { useBootstrapStore } from "@/stores/bootstrap"
import {
	DEFAULT_CURRENCY,
	formatCurrencyNumber,
	getCurrencySymbol,
} from "@/utils/currency"
import { useFormatters } from "@/composables/useFormatters"
import { useCartSort } from "@/composables/useCartSort"
import { isOffline } from "@/utils/offline"
import { useDisplay } from "@/composables/useDisplay"
import { usePOSUIStore } from "@/stores/posUI"
import { createResource } from "frappe-ui"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import EditItemDialog from "./EditItemDialog.vue"
import OrderType from "./OrderType.vue"
import TableSelector from "./TableSelector.vue"

/**
 * ============================================================================
 * STORES & COMPOSABLES
 * ============================================================================
 */
const cartStore = usePOSCartStore() // Pinia store for cart state management
const orderTypesStore = usePOSOrderTypesStore() // to know has_tables of current order type
const settingsStore = usePOSSettingsStore() // Pinia store for POS settings
const offersStore = usePOSOffersStore() // Pinia store for offers/promotions
const customerSearchStore = useCustomerSearchStore() // Pinia store for customer search
const shiftStore = usePOSShiftStore() // Pinia store for shift details
const bootstrapStore = useBootstrapStore()
const uiStore = usePOSUIStore()
const { cartView, isMobile } = useDisplay()
const { formatQuantity } = useFormatters() // Quantity formatting utilities

function handleProceedToPayment() {
	emit("proceed-to-payment")
}

/**
 * ============================================================================
 * PROPS
 * ============================================================================
 * @prop {Array} items - Cart items array with item details (item_code, quantity, rate, etc.)
 * @prop {Object} customer - Selected customer object (name, customer_name, mobile_no)
 * @prop {Number} subtotal - Cart subtotal before tax and discounts
 * @prop {Number} taxAmount - Total tax amount
 * @prop {Number} discountAmount - Total discount amount applied
 * @prop {Number} grandTotal - Final total (subtotal - discount + tax)
 * @prop {String} posProfile - Current POS Profile name
 * @prop {String} currency - Currency code for formatting (e.g., "USD", "EUR")
 * @prop {Array} appliedOffers - List of currently applied promotional offers
 * @prop {Array} warehouses - Available warehouses for item selection
 */
const props = defineProps({
	items: {
		type: Array,
		default: () => [],
	},
	customer: Object,
	subtotal: {
		type: Number,
		default: 0,
	},
	taxAmount: {
		type: Number,
		default: 0,
	},
	discountAmount: {
		type: Number,
		default: 0,
	},
	grandTotal: {
		type: Number,
		default: 0,
	},
	posProfile: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
	appliedOffers: {
		type: Array,
		default: () => [],
	},
	warehouses: {
		type: Array,
		default: () => [],
	},
	showPosOrderType: {
		type: Boolean,
		default: false,
	},
	defaultPosOrderType: {
		type: String,
		default: "Dine In",
	},
	showPosTableNo: {
		type: Boolean,
		default: false,
	},
})

/**
 * ============================================================================
 * EMITS
 * ============================================================================
 * Events emitted to parent component for cart operations
 */
const emit = defineEmits([
	"update-quantity", // (itemCode, newQty, uom?) - Update item quantity
	"remove-item", // (itemCode, uom?) - Remove item from cart
	"select-customer", // (customer) - Select/change customer
	"edit-customer", // (customer) - Open edit customer dialog
	"create-customer", // (searchText) - Open create customer dialog
	"proceed-to-payment", // () - Navigate to payment screen
	"clear-cart", // () - Clear all items from cart
	"save-draft", // () - Save current cart as draft/hold order
	"apply-coupon", // () - Open coupon application dialog
	"show-coupons", // () - Show available coupons
	"show-offers", // () - Show available offers dialog
	"remove-offer", // (offerId) - Remove applied offer
	"update-uom", // (itemCode, newUom) - Change item's unit of measure
	"edit-item", // (item) - Open item edit dialog
	"view-shift", // () - View current shift details
	"show-drafts", // () - Show draft/held orders
	"show-history", // () - Show invoice history
	"show-return", // () - Open return invoice dialog
	"close-shift", // () - Close current shift
	"close-cart", // () - Phone: close the cart sheet
])

// Cart sort composable (must be after defineProps)
const {
	cartSortBy,
	cartSortOrder,
	sortedItems,
	CART_SORT_OPTIONS,
	handleCartSortToggle,
} = useCartSort(() => props.items)

const CART_VIEWS = [
	{ key: "table", icon: "table", label: __("Table") },
	{ key: "cards", icon: "doc", label: __("Detailed") },
]
// A phone always shows the lines with pictures
const isCards = computed(() => isMobile.value || cartView.value === "cards")
const cartContainer = ref(null)
const showMore = ref(false)

/**
 * ============================================================================
 * REACTIVE STATE
 * ============================================================================
 */
const availableGiftCards = ref([]) // Available gift cards for current customer

// Edit item dialog state
const showEditDialog = ref(false) // Controls edit dialog visibility
const selectedItem = ref(null) // Item being edited

const lineKey = (item) => `${item.item_code}-${item.uom || ""}${item.is_free_item ? "-free" : ""}`

/**
 * Selected line: always one, shown by the highlight and the "Edit line" bar.
 * focusedCartItemIndex is that line while the arrow keys drive the list, else -1.
 */
const selectedKey = ref(null)
const linesHaveKeys = ref(false)
const touchedKey = ref(null) // Line just added or increased, flashes once
const selectedLineIndex = computed(() =>
	sortedItems.value.findIndex((item) => lineKey(item) === selectedKey.value),
)
const focusedCartItemIndex = computed({
	get: () => (linesHaveKeys.value ? selectedLineIndex.value : -1),
	set: (index) => {
		linesHaveKeys.value = index >= 0
		if (index >= 0 && sortedItems.value[index]) selectedKey.value = lineKey(sortedItems.value[index])
	},
})
const editableLine = computed(() => {
	const item = sortedItems.value[selectedLineIndex.value]
	return item && !item.is_free_item ? item : null
})

// Follow the cart: select what was just added, or the neighbour of a removed line
let knownLines = new Map()
let touchTimer = null
watch(
	() => sortedItems.value.map((item) => [lineKey(item), Number(item.quantity) || 0]),
	(lines) => {
		const grown = lines.filter(([key, qty]) => !key.endsWith("-free") && qty > (knownLines.get(key) ?? 0))
		const lastIndex = [...knownLines.keys()].indexOf(selectedKey.value)
		knownLines = new Map(lines)
		if (grown.length) {
			const key = grown[grown.length - 1][0]
			selectedKey.value = key
			touchedKey.value = key
			clearTimeout(touchTimer)
			touchTimer = setTimeout(() => (touchedKey.value = null), 600)
			scrollSelectedLineIntoView()
		} else if (!knownLines.has(selectedKey.value)) {
			const next = lines[Math.min(Math.max(lastIndex, 0), lines.length - 1)]
			selectedKey.value = next ? next[0] : null
		}
		if (!lines.length) linesHaveKeys.value = false
	},
	{ immediate: true },
)

// UOM dropdown state - tracks which item's UOM dropdown is open (by item_code)
const openUomDropdown = ref(null)

// Order type selection model (value is stored in cart/invoice store)
const orderTypeModel = computed({
	get: () => cartStore.posOrderType,
	set: (val) => cartStore.setPosOrderType(val),
})

// Table selector visibility (only when order type supports tables + profile allows it)
const currentOrderTypeOption = computed(() => {
	const opts = orderTypesStore.orderTypeOptions ?? []
	return opts.find((o) => o.value === orderTypeModel.value)
})
const showTableSelector = computed(() => {
	// Must have order type feature enabled + table feature enabled on profile
	if (!props.showPosOrderType || !props.showPosTableNo) return false

	// Must have a selected order type
	if (!orderTypeModel.value) return false

	// Look up the currently selected order type in the loaded list
	const opt = currentOrderTypeOption.value

	// Only show the table picker if the selected order type actually supports tables
	return !!opt?.has_tables
})

const tableModel = computed({
	get: () => cartStore.posTableNo,
	set: (val) => cartStore.setPosTableNo(val),
})

const isCloseShiftAllowed = computed(() => {
	const allowedRole = shiftStore.currentProfile?.role_allowed_to_closing_shift
	if (!allowedRole) return true

	const userRoles = bootstrapStore.getPreloadedRoles()
	return userRoles.includes(allowedRole)
})

// Clear table when the selected order type no longer supports tables
watch(currentOrderTypeOption, (opt) => {
	if (!opt?.has_tables) {
		tableModel.value = null
	}
})

// Keep default order type when showPosOrderType is enabled (user selection not overridden)
watch(
	() => [
		props.showPosOrderType,
		props.defaultPosOrderType,
		cartStore.posProfile,
	],
	([show, def]) => {
		if (!show) {
			return
		}
		// Initialize only when empty to avoid overriding the user selection
		if (!orderTypeModel.value) {
			orderTypeModel.value = def || "Dine In"
		}
	},
	{ immediate: true },
)

/**
 * ============================================================================
 * API RESOURCES
 * ============================================================================
 * These resources handle data fetching from the server with offline support.
 * Data is cached in the service worker for offline access.
 */

/**
 * Customer Loading
 *
 * Uses the shared customerSearchStore for customer data.
 * This ensures customers are synced across all components (InvoiceCart, CustomerDialog).
 * New customers are immediately available after creation without page refresh.
 */
// Load customers via the shared Pinia store (if not already loaded)
watch(
	() => props.posProfile,
	(posProfile) => {
		if (posProfile) {
			customerSearchStore.loadAllCustomers(posProfile)
		}
	},
	{ immediate: true },
)

// Load offers on component init (uses shared store method to prevent duplicate fetches)
// ensureOffersFetched handles both online/offline cases and caching
if (props.posProfile) {
	offersStore.ensureOffersFetched(props.posProfile)
}

/**
 * Gift Cards Resource
 *
 * Fetches active coupon codes and gift cards for the selected customer.
 * - Only fetches when a customer is selected and online
 * - Reloads when customer changes (via watcher)
 * - Used for the "Coupon" button badge count
 *
 * @endpoint pos_next.api.offers.get_active_coupons
 */
const giftCardsResource = createResource({
	url: "pos_next.api.offers.get_active_coupons",
	makeParams() {
		return {
			customer: props.customer?.name || props.customer,
			company: props.posProfile, // Will get company from profile
		}
	},
	auto: false,
	onSuccess(data) {
		availableGiftCards.value = data?.message || data || []
	},
})

/**
 * Watch for customer changes to load their gift cards.
 * Reloads gift cards resource when customer is selected (and online).
 * Clears gift cards when customer is removed or offline.
 */
watch(
	() => props.customer,
	(newCustomer) => {
		if (newCustomer && props.posProfile && !isOffline()) {
			giftCardsResource.reload()
		} else {
			availableGiftCards.value = []
		}
	},
)

/**
 * ============================================================================
 * COMPUTED PROPERTIES
 * ============================================================================
 */

/**
 * Count of currently applied promotional offers.
 * Used for the badge on the "Offers" button.
 * @returns {Number} Count of applied offers
 */
const appliedOfferCount = computed(() => (props.appliedOffers || []).length)

const customerName = computed(() => {
	const customer = props.customer
	return customer ? customer.customer_name || customer.name || String(customer) : ""
})

// The invoice gets its number from the server on save, so none is shown before that
const docLabel = computed(() =>
	cartStore.targetDoctype === "Sales Order" ? __("Order") : __("Invoice"),
)
const docTitle = computed(() => {
	const stamp = /^DRAFT-(\d{13})-/.exec(cartStore.currentDraftId || "")
	if (stamp) {
		const time = new Date(Number(stamp[1])).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
		return __("Draft {0}", [time])
	}
	if (cartStore.currentDraftId) return __("Draft")
	return cartStore.targetDoctype === "Sales Order" ? __("New order") : __("New invoice")
})

const quickActions = computed(() => [
	{ event: "view-shift", icon: "clock", label: __("View Shift"), key: "Alt+W", title: __("View current shift details") },
	{ event: "show-drafts", icon: "pause", label: __("Drafts"), key: "Alt+D", title: __("View draft invoices") },
	{ event: "show-history", icon: "receipt", label: __("History"), key: "Alt+H", title: __("View invoice history") },
	{
		event: "show-return",
		icon: "back",
		label: __("Return"),
		key: "Alt+R",
		disabled: !settingsStore.allowReturn,
		title: settingsStore.allowReturn
			? __("Process return invoice")
			: __("Return operations restricted for this profile"),
	},
	{ event: "create-customer", payload: "", icon: "user", label: __("New Customer"), title: __("Create new customer") },
	{
		event: "close-shift",
		icon: "lock",
		label: __("Close Shift"),
		disabled: !isCloseShiftAllowed.value,
		title: isCloseShiftAllowed.value
			? __("Close current shift")
			: __("Close shift restricted to authorized roles"),
	},
])

function runQuickAction(action) {
	if ("payload" in action) emit(action.event, action.payload)
	else emit(action.event)
}

function runMore(action) {
	showMore.value = false
	action()
}

/**
 * Total quantity of all items in cart (including free items).
 * Sums quantity + free_qty for each cart item.
 * @returns {Number} Total item quantity
 */
const totalQuantity = computed(() => {
	return props.items.reduce((sum, item) => {
		const qty = item.quantity || 0
		// For dedicated free item rows, quantity IS the free qty — don't double-count
		const freeQty = item.is_free_item ? 0 : item.free_qty || 0
		return sum + qty + freeQty
	}, 0)
})

/**
 * Display subtotal adjusted for tax-inclusive mode.
 *
 * When tax is inclusive, the raw subtotal from the store includes tax.
 * For clear cashier display, we show:
 * - Subtotal: Net amount (before tax) = gross - tax
 * - Tax: The extracted tax amount
 * - Grand Total: gross amount = Subtotal + Tax
 *
 * When tax is exclusive, subtotal is already net (before tax).
 *
 * @returns {Number} Subtotal amount to display (net amount before tax)
 */
const displaySubtotal = computed(() => {
	if (cartStore.taxInclusive) {
		// Tax inclusive: subtotal from store is gross (includes tax)
		// Display the net amount (before tax) for clarity
		return props.subtotal - props.taxAmount
	}
	// Tax exclusive: subtotal is already net (before tax)
	return props.subtotal
})

/**
 * Display grand total that visually equals Subtotal + Tax - Discount.
 *
 * This ensures the math is intuitive for cashiers:
 * Grand Total = displaySubtotal + Tax - Discount
 *
 * @returns {Number} Grand total amount to display
 */
const displayGrandTotal = computed(() => {
	// Always: displaySubtotal + tax - discount
	// This makes the display consistent and intuitive
	return displaySubtotal.value + props.taxAmount - props.discountAmount
})

/**
 * ============================================================================
 * FUNCTIONS
 * ============================================================================
 */

/**
 * Customer picker (CustomerDialog, owned by the page) — creates, searches and selects.
 */
function openCustomerPicker() {
	focusedCartItemIndex.value = -1
	window.dispatchEvent(new CustomEvent("pos-next:customer-search-active"))
	uiStore.showCustomerDialog = true
}

function removeCustomer() {
	emit("select-customer", null)
}

const currencySymbol = computed(() => getCurrencySymbol(props.currency))

/** Amount as plain number: the currency is written once, on the pay button. */
function formatAmount(amount) {
	return formatCurrencyNumber(Number.parseFloat(amount || 0), undefined, settingsStore.decimalPrecision)
}

/** Line warehouse, only when it is not the one the profile sells from */
function showsWarehouse(item) {
	return props.warehouses.length > 1 && item.warehouse && item.warehouse !== shiftStore.profileWarehouse
}

// ─────────────────────────────────────────────────────────────────────────────
// Quantity Control Functions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Intelligently determine the step size based on current quantity.
 * - Whole numbers (1, 2, 3): step by 1
 * - Multiples of 0.5 (1.5, 2.5): step by 0.5
 * - Multiples of 0.25 (0.25, 0.75): step by 0.25
 * - Multiples of 0.1 (0.1, 0.3): step by 0.1
 * - Other decimals: step by 0.01
 */
function getSmartStep(quantity) {
	// Check if it's a whole number
	if (quantity === Math.floor(quantity)) {
		return 1
	}

	// Round to 4 decimal places to avoid floating point errors
	const rounded = Math.round(quantity * 10000) / 10000

	// Check if it's a multiple of 0.5
	if (Math.abs(rounded % 0.5) < 0.0001) {
		return 0.5
	}

	// Check if it's a multiple of 0.25
	if (Math.abs(rounded % 0.25) < 0.0001) {
		return 0.25
	}

	// Check if it's a multiple of 0.1
	if (Math.abs(rounded % 0.1) < 0.0001) {
		return 0.1
	}

	// For other decimals, use 0.01 for fine control
	return 0.01
}

/**
 * Increment item quantity using smart step.
 * Uses getSmartStep to determine appropriate increment value.
 *
 * @param {Object} item - Cart item to increment
 */
function incrementQuantity(item) {
	// Prevent editing resolved barcode items
	if (item.is_resolved_barcode) return

	const step = getSmartStep(item.quantity)
	const newQty = Math.round((item.quantity + step) * 10000) / 10000
	emit("update-quantity", item.item_code, newQty, item.uom)
}

/**
 * Decrement item quantity using smart step.
 * Removes item if quantity would become zero or negative.
 *
 * @param {Object} item - Cart item to decrement
 */
function decrementQuantity(item) {
	// Prevent editing resolved barcode items
	if (item.is_resolved_barcode) return

	const step = getSmartStep(item.quantity)
	const newQty = Math.round((item.quantity - step) * 10000) / 10000

	if (newQty <= 0) {
		// If quantity would be 0 or negative, remove the item
		emit("remove-item", item.item_code, item.uom)
	} else {
		emit("update-quantity", item.item_code, newQty, item.uom)
	}
}

/** The next "−" removes the line */
function isLastStep(item) {
	return item.quantity - getSmartStep(item.quantity) <= 0.00001
}

/**
 * Update quantity from direct input (manual typing).
 * Allows any positive number during typing without rounding.
 *
 * @param {Object} item - Cart item to update
 * @param {String} value - New quantity value from input
 */

function updateQuantity(item, value) {
	// Prevent editing resolved barcode items
	if (item.is_resolved_barcode) return

	const qty = Number.parseFloat(value)

	// If the input isn't a valid number (e.g., user cleared the field), do nothing
	if (Number.isNaN(qty)) return

	// If quantity is zero or negative, remove the item from the cart
	if (qty <= 0) return emit("remove-item", item.item_code, item.uom)

	// For positive numbers, update quantity immediately (no rounding here while typing)
	emit("update-quantity", item.item_code, qty, item.uom)
}

/**
 * Handle quantity input blur - validate and round.
 * Called when user leaves the quantity input field.
 * - Removes item if quantity is 0 or invalid
 * - Rounds to 4 decimal places for consistency
 *
 * @param {Object} item - Cart item that lost focus
 */
function handleQuantityBlur(item) {
	// When user leaves the input field, round and validate
	if (!item.quantity || item.quantity <= 0) {
		// If quantity is 0 or invalid, remove the item
		emit("remove-item", item.item_code, item.uom)
	} else {
		// Round to 4 decimal places for consistency
		const roundedQty = Math.round(item.quantity * 10000) / 10000
		if (roundedQty !== item.quantity) {
			emit("update-quantity", item.item_code, roundedQty, item.uom)
		}
	}
}

// ─────────────────────────────────────────────────────────────────────────────
// UOM (Unit of Measure) Functions
// ─────────────────────────────────────────────────────────────────────────────

const uomMenu = ref(null)
const uomMenuStyle = ref({})
const uomKey = (item) => `${item.item_code}-${item.uom}`
const uomLabel = (item) => item.uom || item.stock_uom || __("Nos", null, "UOM")
const canChangeUom = (item) =>
	!item.is_free_item && !item.is_resolved_barcode && item.item_uoms?.length > 0
const uomChoices = (item) => [
	...new Set([item.stock_uom || __("Nos", null, "UOM"), ...item.item_uoms.map((uomData) => uomData.uom)]),
]
const uomItem = computed(() =>
	openUomDropdown.value === null
		? null
		: sortedItems.value.find((item) => canChangeUom(item) && uomKey(item) === openUomDropdown.value) || null,
)

/**
 * Toggle UOM dropdown visibility for an item.
 * Uses unique key combining item_code + uom to handle same item with different UOMs.
 */
async function toggleUomDropdown(itemCode, uom) {
	const key = `${itemCode}-${uom}`
	openUomDropdown.value = openUomDropdown.value === key ? null : key
	if (!uomItem.value) return

	const row = findLineElement(lineKey(uomItem.value))
	const anchor = row?.querySelector(".tk__uom")
	if (!anchor) return
	const rect = anchor.getBoundingClientRect()
	const rtl = document.documentElement.dir === "rtl"
	const height = uomChoices(uomItem.value).length * 48 + 2
	const up = rect.bottom + height + 8 > window.innerHeight && rect.top > height
	uomMenuStyle.value = {
		[rtl ? "right" : "left"]: `${Math.max(8, rtl ? window.innerWidth - rect.right : rect.left)}px`,
		...(up ? { bottom: `${window.innerHeight - rect.top + 4}px` } : { top: `${rect.bottom + 4}px` }),
	}
	await nextTick()
	const current = uomMenu.value?.querySelector(".is-on") || uomMenu.value?.querySelector("button")
	current?.focus()
}

function handleUomMenuKeydown(event) {
	event.stopPropagation()
	if (event.key === "Escape" || event.key === "Tab") {
		event.preventDefault()
		openUomDropdown.value = null
	} else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
		event.preventDefault()
		const buttons = [...uomMenu.value.querySelectorAll("button")]
		const step = event.key === "ArrowDown" ? 1 : -1
		const at = buttons.indexOf(document.activeElement)
		buttons[(at + step + buttons.length) % buttons.length]?.focus()
	}
}

/**
 * Select a UOM from dropdown - changes UOM and closes dropdown
 * Handles merging if target UOM already exists in cart
 */
async function selectUom(item, newUom) {
	if (item.uom === newUom) {
		openUomDropdown.value = null
		return
	}

	const currentUom = item.uom || item.stock_uom
	await cartStore.changeItemUOM(item.item_code, newUom, currentUom)
	openUomDropdown.value = null
	emit("update-uom", item.item_code, newUom)
}

// ─────────────────────────────────────────────────────────────────────────────
// Item Edit Dialog Functions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Open the edit item dialog for an item.
 * Creates a copy of the item to avoid mutating the original.
 * Used for serial number items and advanced editing.
 *
 * @param {Object} item - Cart item to edit
 */
function openEditDialog(item) {
	if (item.is_free_item) return
	selectedKey.value = lineKey(item)
	selectedItem.value = { ...item }
	showEditDialog.value = true
}

function selectLine(index) {
	const item = sortedItems.value[index]
	if (item) selectedKey.value = lineKey(item)
}

/**
 * Click on a line: selects it and gives it the keyboard. A second (double) click,
 * the bar below, or Alt+E opens the edit dialog. A phone has no highlight, so one tap edits.
 */
function handleCartItemRowClick(item, index) {
	focusedCartItemIndex.value = index
	if (isMobile.value) openEditDialog(item)
}

function handleRemoveFromDialog(item) {
	emit("remove-item", item.item_code, item.uom)
}

/**
 * Handle item update from edit dialog.
 * Updates item via cart store and emits for parent compatibility.
 *
 * @param {Object} updatedItem - Updated item data from dialog
 */
async function handleUpdateItem(updatedItem) {
	// Get the original UOM from selectedItem (before any changes)
	const originalUom = selectedItem.value?.uom || selectedItem.value?.stock_uom
	// Use store method to update item, passing original UOM to identify correct item
	await cartStore.updateItemDetails(
		updatedItem.item_code,
		updatedItem,
		originalUom,
	)
	// Also emit for parent component compatibility
	emit("edit-item", updatedItem)
}

// ─────────────────────────────────────────────────────────────────────────────
// Event Handlers & Lifecycle
// ─────────────────────────────────────────────────────────────────────────────

function selectDocType(type) {
	cartStore.setTargetDoctype(type)
}

/**
 * Clicks outside: close the unit menu and stop driving the lines with the keyboard.
 *
 * @param {MouseEvent} event - Click event
 */
function handleOutsideClick(event) {
	const target = event.target
	if (!(target instanceof Element)) return

	if (openUomDropdown.value !== null && !target.closest(".pop--uom, .tk__uom")) {
		openUomDropdown.value = null
	}
	if (linesHaveKeys.value && !target.closest(".cart-item-row")) {
		focusedCartItemIndex.value = -1
	}
}

function getQuickActionButtons() {
	return Array.from(document.querySelectorAll('[data-nav="quick-action"]'))
}

function handleQuickActionKeyDown(event) {
	if (event.key === "Escape") {
		const activeEl = document.activeElement
		if (activeEl && activeEl.getAttribute("data-nav") === "quick-action") {
			event.preventDefault()
			const searchInput = document.getElementById("item-search")
			searchInput?.focus()
		}
		return
	}

	if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key))
		return

	const activeEl = document.activeElement
	if (!activeEl || activeEl.getAttribute("data-nav") !== "quick-action") return

	const buttons = getQuickActionButtons()
	const index = buttons.indexOf(activeEl)
	if (index === -1) return

	event.preventDefault()
	event.stopPropagation()

	const cols = 3
	const rows = 2
	const total = buttons.length
	const isRtlLayout = typeof document !== "undefined" && document.documentElement.dir === "rtl"

	let row = Math.floor(index / cols)
	let col = index % cols

	if (event.key === "ArrowRight") {
		if (isRtlLayout) {
			col = col > 0 ? col - 1 : cols - 1
		} else {
			col = col < cols - 1 ? col + 1 : 0
		}
	} else if (event.key === "ArrowLeft") {
		if (isRtlLayout) {
			col = col < cols - 1 ? col + 1 : 0
		} else {
			col = col > 0 ? col - 1 : cols - 1
		}
	} else if (event.key === "ArrowDown") {
		row = row < rows - 1 ? row + 1 : 0
	} else if (event.key === "ArrowUp") {
		row = row > 0 ? row - 1 : rows - 1
	}

	const nextIndex = row * cols + col
	if (nextIndex >= 0 && nextIndex < total) {
		buttons[nextIndex]?.focus()
	}
}

function findLineElement(key) {
	return cartContainer.value?.querySelector(`[data-line="${CSS.escape(key)}"]`)
}

function scrollSelectedLineIntoView() {
	nextTick(() => {
		if (selectedKey.value) findLineElement(selectedKey.value)?.scrollIntoView({ block: "nearest" })
	})
}

/** Move the keyboard to the lines; the search field lets go, as with F3 on the items. */
function focusCartLines() {
	if (!props.items?.length) return
	focusedCartItemIndex.value = Math.max(selectedLineIndex.value, 0)
	if (document.activeElement?.id === "item-search") document.activeElement.blur()
	scrollSelectedLineIntoView()
}

// Dialogs and full pages have their own keys
const isLayerOpen = () => !!document.querySelector('.dlg-overlay, .pagex, [role="dialog"], [role="alertdialog"]')

function handleGlobalShortcutKeyDown(event) {
	if (event.defaultPrevented || isLayerOpen()) return
	const activeEl = document.activeElement

	// ── Focus-switching shortcuts must fire even when another input is active ──
	// Handle Alt+C (customer) and F6 before the isTyping guard so
	// they always work regardless of which element currently has focus.
	// event.code: the same key on an Arabic keyboard layout
	const altKey = event.altKey
		? /^Key[A-Z]$/.test(event.code) ? event.code.slice(3).toLowerCase() : event.key.toLowerCase()
		: ""
	if (altKey === "c" || (!event.altKey && event.key === "F6")) {
		event.preventDefault()
		openCustomerPicker()
		return
	}

	const isTyping =
		activeEl &&
		(activeEl.tagName === "TEXTAREA" ||
			activeEl.isContentEditable ||
			(activeEl.tagName === "INPUT" &&
				activeEl.id !== "item-search"))

	if (isTyping) return

	const key = altKey || event.key.toLowerCase()

	// Reset focused cart item selection when moving focus to items panel or quick actions
	if (event.altKey) {
		if (key === "i" || key === "s" || key === "q") {
			focusedCartItemIndex.value = -1
		}
	} else {
		if (event.key === "F2" || event.key === "F3" || event.key === "F4") {
			focusedCartItemIndex.value = -1
		}
	}

	// 1. Global Actions (both empty and non-empty cart)
	if (event.altKey) {
		if (key === "g") {
			event.preventDefault()
			focusCartLines()
			return
		}
		if (key === "e") {
			event.preventDefault()
			if (editableLine.value) openEditDialog(editableLine.value)
			return
		}
		if (key === "enter") {
			event.preventDefault()
			event.stopImmediatePropagation()
			if (props.items && props.items.length > 0) {
				handleProceedToPayment()
			}
			return
		}
		if (key === "x") {
			event.preventDefault()
			if (props.items && props.items.length > 0) {
				emit("save-draft")
			}
			return
		}
		if (key === "backspace" || key === "delete") {
			event.preventDefault()
			event.stopPropagation()
			event.stopImmediatePropagation()
			if (props.items && props.items.length > 0) {
				emit("clear-cart")
			}
			return
		}
	} else {
		// Function keys
		if (event.key === "F8") {
			event.preventDefault()
			if (props.items && props.items.length > 0) {
				handleProceedToPayment()
			}
			return
		}
		if (event.key === "F9") {
			event.preventDefault()
			if (props.items && props.items.length > 0) {
				emit("save-draft")
			}
			return
		}
	}

	// Never act on a character that belongs to the search or to a scan
	const search = activeEl?.id === "item-search" ? activeEl : null
	const hasModifier = event.altKey || event.ctrlKey || event.metaKey
	if (search?.value || hasModifier) return handleEmptyCartKeys(event)

	handleLineKeys(event, activeEl, search)
	// A key used here must not also change the item last clicked in the items panel
	if (event.defaultPrevented) return event.stopImmediatePropagation()

	handleEmptyCartKeys(event)
}

function handleLineKeys(event, activeEl, search) {
	// + − Delete on the selected line, straight from the empty search or a button of the cart
	if (
		focusedCartItemIndex.value === -1 &&
		editableLine.value &&
		(search || activeEl?.closest?.(".tk")) &&
		["+", "-", "Delete"].includes(event.key)
	) {
		event.preventDefault()
		const line = editableLine.value
		if (event.key === "+") incrementQuantity(line)
		else if (event.key === "-") decrementQuantity(line)
		else emit("remove-item", line.item_code, line.uom)
		return
	}

	// 2. Active highlighted Cart Item Controls
	if (focusedCartItemIndex.value !== -1 && props.items && props.items.length > 0) {
		const focusedItem = sortedItems.value[focusedCartItemIndex.value]
		if (focusedItem) {
			if (event.key === "ArrowUp") {
				event.preventDefault()
				if (focusedCartItemIndex.value > 0) {
					focusedCartItemIndex.value--
					scrollSelectedLineIntoView()
				}
				return
			}
			if (event.key === "ArrowDown") {
				event.preventDefault()
				if (focusedCartItemIndex.value < sortedItems.value.length - 1) {
					focusedCartItemIndex.value++
					scrollSelectedLineIntoView()
				}
				return
			}
			const isRtlLayout = typeof document !== "undefined" && document.documentElement.dir === "rtl"
			const isArrowRight = event.key === "ArrowRight"
			const isArrowLeft = event.key === "ArrowLeft"
			const isPlus = event.key === "+"
			const isMinus = event.key === "-"

			const shouldIncrement = (isArrowRight && !isRtlLayout) || (isArrowLeft && isRtlLayout) || isPlus
			const shouldDecrement = (isArrowLeft && !isRtlLayout) || (isArrowRight && isRtlLayout) || isMinus

			if (shouldIncrement) {
				event.preventDefault()
				if (!focusedItem.is_free_item) {
					incrementQuantity(focusedItem)
				}
				return
			}
			if (shouldDecrement) {
				event.preventDefault()
				if (!focusedItem.is_free_item) {
					decrementQuantity(focusedItem)
				}
				return
			}
			if (event.key === "Delete" || event.key === "Backspace") {
				event.preventDefault()
				if (!focusedItem.is_free_item) {
					emit("remove-item", focusedItem.item_code, focusedItem.uom)
				}
				return
			}
			// A focused button keeps its own Enter and Space
			if ((event.key === "Enter" || event.key === " ") && activeEl?.tagName === "BUTTON") return
			if (event.key === "Enter") {
				if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
				event.preventDefault()
				if (!focusedItem.is_free_item) {
					openEditDialog(focusedItem)
				}
				return
			}
			if (event.key.toLowerCase() === "u" || event.key === " ") {
				event.preventDefault()
				if (!focusedItem.is_resolved_barcode && focusedItem.item_uoms && focusedItem.item_uoms.length > 0) {
					toggleUomDropdown(focusedItem.item_code, focusedItem.uom)
				}
				return
			}
			if (event.key === "Escape") {
				event.preventDefault()
				focusedCartItemIndex.value = -1
				document.getElementById("item-search")?.focus({ preventScroll: true })
				return
			}
			// Anything else typed or scanned belongs to the search
			if (event.key.length === 1) {
				focusedCartItemIndex.value = -1
				document.getElementById("item-search")?.focus({ preventScroll: true })
			}
		}
	}
}

function handleEmptyCartKeys(event) {
	// 3. Only trigger when cart is empty
	if (props.items && props.items.length === 0) {
		if (event.altKey) {
			const key = /^Key[A-Z]$/.test(event.code) ? event.code.slice(3).toLowerCase() : event.key.toLowerCase()
			if (key === "q") {
				event.preventDefault()
				const buttons = getQuickActionButtons()
				buttons[0]?.focus()
				return
			}
			if (key === "w") {
				event.preventDefault()
				emit("view-shift")
				return
			}
			if (key === "d") {
				event.preventDefault()
				emit("show-drafts")
				return
			}
			if (key === "h") {
				event.preventDefault()
				emit("show-history")
				return
			}
			if (key === "r" && settingsStore.allowReturn) {
				event.preventDefault()
				emit("show-return")
				return
			}
		} else if (event.key === "F4") {
			event.preventDefault()
			const buttons = getQuickActionButtons()
			buttons[0]?.focus()
			return
		}

		// Arrow keys navigation when quick action button is focused
		handleQuickActionKeyDown(event)
	}
}

/**
 * Component mounted - register global listeners.
 */
onMounted(() => {
	if (typeof document === "undefined") return
	// Use mousedown instead of click to catch events before they are swallowed by other handlers
	document.addEventListener("mousedown", handleOutsideClick)
	window.addEventListener("keydown", handleGlobalShortcutKeyDown)
})

/**
 * Component unmounting - cleanup global listeners.
 */
onBeforeUnmount(() => {
	if (typeof document === "undefined") return
	clearTimeout(touchTimer)
	document.removeEventListener("mousedown", handleOutsideClick)
	window.removeEventListener("keydown", handleGlobalShortcutKeyDown)
})
</script>
