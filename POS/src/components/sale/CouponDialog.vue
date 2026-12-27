<template>
	<WaDialog v-model="show" :title="__('Coupon or gift card')" class="sm-dlg disc-dlg">
		<form v-if="!appliedDiscount" class="lf" @submit.prevent="applying || applyCoupon()">
			<label class="sd-l" for="coupon-code">{{ __("Coupon Code") }}</label>
			<div class="cpn">
				<span class="field" :class="{ 'is-err': errorMessage }">
					<WaIcon name="tag" />
					<input
						id="coupon-code"
						v-model="couponCode"
						data-autofocus
						type="text"
						autocomplete="off"
						autocapitalize="characters"
						:placeholder="__('Type or scan the code')"
						:disabled="applying"
						:aria-invalid="!!errorMessage"
						aria-describedby="coupon-error"
					/>
				</span>
				<button type="submit" class="btn btn--pri" :disabled="applying">{{ applying ? __("Checking...") : __("Apply") }}</button>
			</div>
		</form>
		<div v-else class="cpn-ok">
			<WaIcon name="tick" />
			<span><small>{{ __("Coupon applied") }}</small><b class="num">{{ appliedDiscount.code }}</b></span>
			<b class="num cpn-ok__v">{{ formatCurrency(-appliedDiscount.amount) }}</b>
		</div>
		<p v-if="errorMessage" id="coupon-error" class="lf__err cpn__err" role="alert">{{ errorMessage }}</p>

		<div v-if="giftCards.length > 0 && !appliedDiscount" class="lf cpn__cards">
			<span class="sd-l">{{ __("My Gift Cards ({0})", [giftCards.length]) }}</span>
			<div class="cl">
				<button v-for="card in giftCards" :key="card.coupon_code" type="button" class="cl__row" :disabled="applying" @click="applyGiftCard(card)">
					<WaIcon name="gift" />
					<div><b class="num">{{ card.coupon_code }}</b><small>{{ card.coupon_name }}</small></div>
				</button>
			</div>
		</div>

		<template #foot>
			<button v-if="appliedDiscount" type="button" class="btn btn--danger" @click="removeDiscount">{{ __("Remove") }}</button>
			<button type="button" class="btn sd-push" @click="show = false">{{ __("Close") }}</button>
		</template>
	</WaDialog>
</template>

<script setup>
import { DEFAULT_CURRENCY, formatCurrency as formatCurrencyUtil } from "@/utils/currency"
import { createResource } from "frappe-ui"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { ref, watch } from "vue"
import { useInvoice } from "@/composables/useInvoice"
import { useToast } from "@/composables/useToast"

// Get calculateDiscountAmount helper from composable
const { calculateDiscountAmount } = useInvoice()
const { showSuccess, showError, showWarning } = useToast()

const props = defineProps({
	modelValue: Boolean,
	subtotal: {
		type: Number,
		required: true,
		note: __("Cart subtotal BEFORE tax - used for discount calculations"),
	},
	taxAmount: {
		type: Number,
		default: 0,
	},
	grandTotal: {
		type: Number,
		default: 0,
	},
	items: Array,
	posProfile: String,
	customer: String,
	company: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
	appliedCoupon: {
		type: Object,
		default: null,
	},
})

const emit = defineEmits([
	"update:modelValue",
	"discount-applied",
	"discount-removed",
])

const show = ref(props.modelValue)
const couponCode = ref("")
const giftCards = ref([])
const appliedDiscount = ref(null)
const applying = ref(false)
const errorMessage = ref("")

// Resource to load gift cards
const giftCardsResource = createResource({
	url: "pos_next.api.offers.get_active_coupons",
	makeParams() {
		return {
			customer: props.customer,
			company: props.company,
		}
	},
	auto: false,
	onSuccess(data) {
		giftCards.value = data?.message || data || []
	},
})

// Resource to validate coupon
const couponResource = createResource({
	url: "pos_next.api.offers.validate_coupon",
	makeParams() {
		return {
			coupon_code: couponCode.value,
			customer: props.customer,
			company: props.company,
		}
	},
	auto: false,
})

watch(
	() => props.modelValue,
	(val) => {
		show.value = val
		if (val) {
			loadGiftCards()
			errorMessage.value = ""
			couponCode.value = ""
			// Sync with external state
			appliedDiscount.value = props.appliedCoupon
		}
	},
)

watch(show, (val) => {
	emit("update:modelValue", val)
})

// Watch for external coupon removal
watch(
	() => props.appliedCoupon,
	(val) => {
		appliedDiscount.value = val
	},
)

async function loadGiftCards() {
	if (!props.customer || !props.company) return
	try {
		await giftCardsResource.reload()
	} catch (error) {
		console.error("Error loading gift cards:", error)
	}
}

function applyGiftCard(card) {
	couponCode.value = card.coupon_code
	applyCoupon()
}

function getCouponBaseAmount(coupon) {
	const grandTotal = Number.parseFloat(props.grandTotal || 0)
	const taxAmount = Number.parseFloat(props.taxAmount || 0)
	const netTotal = Math.max(grandTotal - taxAmount, 0)

	return coupon.apply_on === "Grand Total" ? grandTotal : netTotal
}

async function applyCoupon() {
	if (!couponCode.value.trim()) {
		errorMessage.value = __("Please enter a coupon code")
		return
	}

	applying.value = true
	errorMessage.value = ""

	try {
		await couponResource.reload()
		// Frappe wraps response in { message: {...} }
		const result = couponResource.data?.message || couponResource.data

		// Handle if result is the actual response object
		const validationData = typeof result === 'object' && result.valid !== undefined ? result : couponResource.data

		if (!validationData || !validationData.valid) {
			errorMessage.value =
				validationData?.message || __("The coupon code you entered is not valid")
			showError(errorMessage.value)
			return
		}

		const coupon = validationData.coupon
		const baseAmount = getCouponBaseAmount(coupon)

		// Check minimum amount on the configured coupon base
		if (coupon.min_amount && baseAmount < coupon.min_amount) {
			errorMessage.value = __('This coupon requires a minimum purchase of {0}', [formatCurrency(coupon.min_amount)])
			showWarning(errorMessage.value)
			return
		}

		// Calculate discount on subtotal (before tax) using centralized helper
		// Transform server coupon format to discount object format
		const discountObj = {
			percentage: coupon.discount_type === "Percentage" ? coupon.discount_percentage : 0,
			amount: coupon.discount_type === "Amount" ? coupon.discount_amount : 0,
		}

		let discountAmount = calculateDiscountAmount(discountObj, baseAmount)

		// Apply maximum discount limit if specified
		if (coupon.max_amount && discountAmount > coupon.max_amount) {
			discountAmount = coupon.max_amount
		}

		// Clamp discount to the selected coupon base to prevent negative totals
		discountAmount = Math.min(discountAmount, baseAmount)

		appliedDiscount.value = {
			name: coupon.coupon_name || coupon.coupon_code,
			code: couponCode.value.toUpperCase(),
			percentage: coupon.discount_type === "Percentage" ? coupon.discount_percentage : 0,
			amount: discountAmount,
			type: coupon.discount_type,
			coupon: coupon,
			apply_on: coupon.apply_on,
			base_amount: baseAmount,
		}

		emit("discount-applied", appliedDiscount.value)

		showSuccess(__('{0} applied successfully', [couponCode.value.toUpperCase()]))

		errorMessage.value = ""
	} catch (error) {
		console.error("Error applying coupon:", error)
		errorMessage.value = __("Failed to apply coupon. Please try again.")
		showError(errorMessage.value)
	} finally {
		applying.value = false
	}
}

function removeDiscount() {
	appliedDiscount.value = null
	emit("discount-removed")
	showSuccess(__("Discount has been removed"))
}

function formatCurrency(amount) {
	return formatCurrencyUtil(Number.parseFloat(amount || 0), props.currency)
}
</script>
