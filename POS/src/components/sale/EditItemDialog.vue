<template>
	<WaDialog v-model="show" raw class="line-dlg ln2" :aria-label="__('Edit Item Details')" @keydown="handleDialogKeydown">
		<template v-if="localItem">
			<div class="dlg__head ln2-head">
				<span class="ln2-pic">
					<img v-if="localItem.image" :src="localItem.image" alt="" />
					<WaIcon v-else name="image" size="md" />
				</span>
				<div class="ln2-t">
					<h2 class="dlg__title" :title="localItem.item_name">{{ localItem.item_name }}</h2>
					<span><span class="num">{{ localItem.item_code }}</span> · <span class="num">{{ formatCurrency(localItem.price_list_rate || localItem.rate) }}</span> / {{ localItem.stock_uom || __("Nos", null, "UOM") }}</span>
				</div>
				<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Close')" @click="cancel"><WaIcon name="x" /></button>
			</div>

			<div class="ln2-body">
				<div class="ln2-f">
					<span class="ln2-l"><b>{{ __("Quantity") }} <em>({{ localUom }})</em></b></span>
					<div v-if="isSerialItem" class="ln2-ro"><span class="num">{{ localSerials.length }}</span><small>{{ __("From serial numbers") }}</small></div>
					<div v-else-if="localItem.is_resolved_barcode" class="ln2-ro"><span class="num">{{ localQuantity }}</span><small>{{ __("Locked") }}</small></div>
					<div v-else class="step step--light ln2-step">
						<button type="button" :aria-label="__('Decrease quantity')" @click="decrementQuantity"><WaIcon name="minus" /></button>
						<input
							ref="qtyInput"
							v-model.number="localQuantity"
							class="num"
							type="number"
							min="0.0001"
							step="any"
							inputmode="decimal"
							:aria-label="__('Quantity')"
							@focus="$event.target.select()"
							@input="handleQuantityInput"
							@blur="handleQuantityBlur"
						/>
						<button type="button" :aria-label="__('Increase quantity')" @click="incrementQuantity"><WaIcon name="plus2" /></button>
					</div>
				</div>

				<div class="ln2-f">
					<span class="ln2-l"><b>{{ __("Unit price") }}</b><small v-if="canEditRate">P</small></span>
					<label v-if="canEditRate" class="field ln2-in">
						<input
							ref="rateInput"
							v-model.number="localRate"
							class="num"
							type="number"
							min="0"
							step="0.01"
							inputmode="decimal"
							:aria-label="__('Unit price')"
							@focus="$event.target.select()"
							@input="calculateTotals"
						/>
						<small>{{ currencySymbol }}</small>
					</label>
					<div v-else class="ln2-ro" :title="rateEditDisabledReason"><span class="num">{{ localRate }}</span><small>{{ currencySymbol }}</small></div>
					<small v-if="hasPricingRules && settingsStore.allowUserToEditRate" class="ln2-why"><WaIcon name="lock" size="xs" />{{ __("Locked (offer applied)") }}</small>
				</div>

				<div v-if="localItem.is_resolved_barcode || uomOptions.length > 1" class="ln2-f ln2-f--wide">
					<span class="ln2-l"><b>{{ __("Unit") }}</b><small v-if="!localItem.is_resolved_barcode">U</small></span>
					<div v-if="localItem.is_resolved_barcode" class="ln2-ro"><b>{{ localUom }}</b><small>{{ __("Locked") }}</small></div>
					<div v-else-if="uomOptions.length <= 3" class="ln2-uoms" role="radiogroup" :aria-label="__('Unit')">
						<button
							v-for="option in uomOptions"
							:key="option.value"
							type="button"
							role="radio"
							:aria-checked="localUom === option.value"
							:class="{ 'is-on': localUom === option.value }"
							@click="localUom = option.value"
						>
							<b>{{ option.label }}</b>
							<small v-if="getConversionFactorForUom(option.value) !== 1"><span class="num">{{ getConversionFactorForUom(option.value) }}</span> {{ localItem.stock_uom }}</small>
						</button>
					</div>
					<SelectInput v-else v-model="localUom" :options="uomOptions" />
				</div>

				<div v-if="warehouseOptions.length > 1" class="ln2-f ln2-f--wide">
					<span class="ln2-l"><b>{{ __("Warehouse") }}</b></span>
					<SelectInput v-model="localWarehouse" :options="warehouseOptions" @change="handleWarehouseChange" />
				</div>

				<template v-if="settingsStore.allowItemDiscount">
					<div class="ln2-f">
						<span class="ln2-l"><b>{{ __("Discount") }}</b><small>D</small></span>
						<div class="ln2-disc">
							<label class="field ln2-in">
								<input
									ref="discountInput"
									v-model.number="discountValue"
									class="num"
									type="number"
									min="0"
									:max="discountType === 'percentage' ? 100 : undefined"
									step="0.01"
									inputmode="decimal"
									:aria-label="__('Item Discount')"
									@focus="$event.target.select()"
									@input="calculateDiscount"
								/>
							</label>
							<div class="seg" role="group" :aria-label="__('Discount Type')">
								<button
									v-for="option in discountTypeOptions"
									:key="option.value"
									type="button"
									:class="{ 'is-on': discountType === option.value }"
									:aria-pressed="discountType === option.value"
									:aria-label="option.label"
									:title="option.label"
									@click="setDiscountType(option.value)"
								>{{ option.value === "percentage" ? "%" : currencySymbol }}</button>
							</div>
						</div>
					</div>
					<div class="ln2-f">
						<span class="ln2-l"><b>{{ __("Discount amount") }}</b></span>
						<div class="ln2-ro"><span class="num">{{ formatNumber(calculatedDiscount) }}</span><small>{{ currencySymbol }}</small></div>
					</div>
				</template>

				<div v-if="isSerialItem" class="ln2-f ln2-f--wide">
					<span class="ln2-l"><b>{{ __("Serial Numbers") }}</b><small>{{ localSerials.length }}</small></span>
					<ul class="ln2-sn">
						<li v-for="serial in localSerials" :key="serial">
							<span class="num">{{ serial }}</span>
							<button
								type="button"
								class="btn btn--ghost btn--sm btn--icon"
								:disabled="localSerials.length <= 1"
								:aria-label="__('Remove serial')"
								:title="localSerials.length <= 1 ? __('Cannot remove last serial') : __('Remove serial')"
								@click="removeSerial(serial)"
							><WaIcon name="x" /></button>
						</li>
					</ul>
				</div>

				<div class="ln2-f ln2-f--wide">
					<span class="ln2-l"><b>{{ __("Remarks") }}</b></span>
					<label class="field ln2-note">
						<textarea v-model="localRemarks" rows="2" :placeholder="__('Add notes or special requests for this item')" :aria-label="__('Remarks')"></textarea>
					</label>
				</div>
			</div>

			<div class="ln2-total">
				<span>{{ __("Line total") }}
					<small class="num">{{ formatNumber(localRate) }} × {{ localQuantity }}<template v-if="calculatedDiscount > 0"> − {{ formatNumber(calculatedDiscount) }}</template></small>
				</span>
				<b class="num">{{ formatNumber(calculatedTotal) }}<small>{{ currencySymbol }}</small></b>
			</div>

			<div class="dlg__foot ln2-foot">
				<button type="button" class="btn btn--ghost ln2-del" @click="removeLine"><WaIcon name="trash" />{{ __("Delete line") }}</button>
				<button type="button" class="btn" @click="cancel">{{ __("Back") }}</button>
				<button type="button" class="btn btn--pri ln2-ok" :disabled="!canSave" @click="updateItem">
					<template v-if="isCheckingStock">{{ __("Checking Stock...") }}</template>
					<template v-else-if="!hasStock">{{ __("No Stock Available") }}</template>
					<template v-else><WaIcon name="tick" />{{ __("Save") }}<kbd class="kbd kbd--on-dark">Enter</kbd></template>
				</button>
			</div>
		</template>
	</WaDialog>
</template>

<script setup>
import { useToast } from "@/composables/useToast"
import { usePOSSettingsStore } from "@/stores/posSettings"
import { useSerialNumberStore } from "@/stores/serialNumber"
import { getItemStock } from "@/utils/stockValidator"
import { formatCurrency as formatCurrencyUtil, formatCurrencyNumber, getCurrencySymbol, roundCurrency } from "@/utils/currency"
import { useDisplay } from "@/composables/useDisplay"
import { createResource } from "frappe-ui"
import { computed, nextTick, ref, watch } from "vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import SelectInput from "@/components/common/SelectInput.vue"

const { showSuccess, showError, showWarning } = useToast()
const settingsStore = usePOSSettingsStore()
const serialStore = useSerialNumberStore()
const { isMobile, isTouch } = useDisplay()

const props = defineProps({
	modelValue: Boolean,
	item: Object,
	warehouses: {
		type: Array,
		default: () => [],
	},
	currency: {
		type: String,
		default: "EGP",
	},
})

const emit = defineEmits(["update:modelValue", "update-item", "remove-item"])

// Local state
const localItem = ref(null)
const localQuantity = ref(1)
const localUom = ref("")
const localRate = ref(0)
const localWarehouse = ref("")
const localRemarks = ref("")
const discountType = ref("percentage")
const discountValue = ref(0)
const calculatedSubtotal = ref(0)
const calculatedDiscount = ref(0)
const calculatedTotal = ref(0)
const hasStock = ref(true)
const isCheckingStock = ref(false)
const isInitializingItem = ref(false)
const uomRateRequestId = ref(0)
const localSerials = ref([]) // List of serial numbers for this item
const removedSerials = ref([]) // Track serials removed during this edit session
const originalSerials = ref([]) // Original serials when dialog opened
const originalPriceListRate = ref(0) // Original price_list_rate when dialog opened (for rate edit validation)

const getItemDetailsResource = createResource({
	url: "pos_next.api.items.get_item_details",
	auto: false,
})

const show = computed({
	get: () => props.modelValue,
	set: (val) => emit("update:modelValue", val),
})

const availableUoms = computed(() => {
	if (!localItem.value || !localItem.value.item_uoms) return []
	return localItem.value.item_uoms.filter(
		(u) => u.uom !== localItem.value.stock_uom,
	)
})

const isSerialItem = computed(() => Boolean(localItem.value?.has_serial_no && localSerials.value.length > 0))
const canSave = computed(() => hasStock.value && !isCheckingStock.value)

const currencySymbol = computed(() => getCurrencySymbol(props.currency))

// Check if item has pricing rules applied (promotional offers)
const hasPricingRules = computed(() => {
	if (!localItem.value) return false
	return Boolean(localItem.value.pricing_rules) && localItem.value.pricing_rules.length > 0
})

// Rate editing is allowed only if:
// 1. POS Settings allows rate editing AND
// 2. Item does NOT have pricing rules (promotional offers) applied
const canEditRate = computed(() => {
	return settingsStore.allowUserToEditRate && !hasPricingRules.value
})

// Tooltip message for why rate editing is disabled
const rateEditDisabledReason = computed(() => {
	if (!settingsStore.allowUserToEditRate) {
		return __('Rate editing is disabled')
	}
	if (hasPricingRules.value) {
		return __('Locked (offer applied)')
	}
	return ''
})

// Options for SelectInput components
const uomOptions = computed(() => {
	if (!localItem.value) return []
	const options = [{ value: localItem.value.stock_uom, label: localItem.value.stock_uom }]
	if (availableUoms.value.length > 0) {
		availableUoms.value.forEach(uomData => {
			options.push({ value: uomData.uom, label: uomData.uom })
		})
	}
	return options
})

const warehouseOptions = computed(() => {
	if (props.warehouses.length > 0) {
		return props.warehouses.map(w => ({
			value: w.name,
			label: w.warehouse || w.name
		}))
	}
	return [{ value: localWarehouse.value, label: localWarehouse.value || __('Default') }]
})

const discountTypeOptions = computed(() => [
	{ value: 'percentage', label: __('Percentage (%)') },
	{ value: 'amount', label: __('Amount') }
])

// Initialize local state when item changes
watch(
	() => [props.item, props.modelValue],
	([newItem, isOpen]) => {

		if (newItem && isOpen) {

			isInitializingItem.value = true

			localItem.value = { ...newItem }

			localQuantity.value = newItem.quantity || 1

			localUom.value =
				newItem.uom ||
				newItem.stock_uom ||
				__("Nos")

			localRate.value = newItem.rate || 0

			originalPriceListRate.value =
				newItem.price_list_rate ||
				newItem.rate ||
				0

			localWarehouse.value =
				newItem.warehouse ||
				props.warehouses[0]?.name ||
				""

			// IMPORTANT
			localRemarks.value = newItem.remarks || ""

			// Serials
			if (newItem.has_serial_no && newItem.serial_no) {

				const serials = newItem.serial_no
					.split("\n")
					.filter(s => s.trim())

				localSerials.value = [...serials]
				originalSerials.value = [...serials]
				removedSerials.value = []

				localQuantity.value = serials.length

			} else {

				localSerials.value = []
				originalSerials.value = []
				removedSerials.value = []
			}

			// Discounts
			if (
				newItem.discount_percentage &&
				newItem.discount_percentage > 0
			) {

				discountType.value = "percentage"
				discountValue.value =
					newItem.discount_percentage

			} else if (
				newItem.discount_amount &&
				newItem.discount_amount > 0
			) {

				discountType.value = "amount"
				discountValue.value =
					newItem.discount_amount

			} else {

				discountType.value = "percentage"
				discountValue.value = 0
			}

			hasStock.value = true
			isCheckingStock.value = false

			calculateTotals()

			isInitializingItem.value = false
		}
	},
	{
		immediate: true,
		deep: true
	}
)

watch(localUom, (newUom, oldUom) => {
	if (!newUom || newUom === oldUom || isInitializingItem.value) return
	handleUomChange(newUom)
})

/**
 * Intelligently determine the step size based on current quantity
 */
function getSmartStep(quantity) {
	if (quantity === Math.floor(quantity)) {
		return 1
	}
	const rounded = Math.round(quantity * 10000) / 10000
	if (Math.abs((rounded % 0.5)) < 0.0001) {
		return 0.5
	}
	if (Math.abs((rounded % 0.25)) < 0.0001) {
		return 0.25
	}
	if (Math.abs((rounded % 0.1)) < 0.0001) {
		return 0.1
	}
	return 0.01
}

function incrementQuantity() {
	const step = getSmartStep(localQuantity.value)
	localQuantity.value = Math.round((localQuantity.value + step) * 10000) / 10000
	calculateTotals()
}

function decrementQuantity() {
	const step = getSmartStep(localQuantity.value)
	const newQty = Math.round((localQuantity.value - step) * 10000) / 10000

	if (newQty > 0) {
		localQuantity.value = newQty
		calculateTotals()
	}
}

function handleQuantityInput() {
	if (localQuantity.value > 0 && !isNaN(localQuantity.value)) {
		calculateTotals()
	}
}

function handleQuantityBlur() {
	if (!localQuantity.value || localQuantity.value <= 0 || isNaN(localQuantity.value)) {
		localQuantity.value = 1
	} else {
		localQuantity.value = Math.round(localQuantity.value * 10000) / 10000
	}
	calculateTotals()
}

function getConversionFactorForUom(uom) {
	if (!localItem.value) return 1
	if (uom === localItem.value.stock_uom) return 1
	const uomData = localItem.value.item_uoms?.find((itemUom) => itemUom.uom === uom)
	return uomData?.conversion_factor || 1
}

async function getRateForUom(uom) {
	if (!localItem.value) return 0

	const posProfile = settingsStore.settings?.pos_profile || localItem.value.pos_profile
	if (localItem.value.item_code && posProfile) {
		try {
			const itemDetails = await getItemDetailsResource.submit({
				item_code: localItem.value.item_code,
				pos_profile: posProfile,
				qty: localQuantity.value || 1,
				uom,
			})
			const serverRate = Number(itemDetails?.price_list_rate ?? itemDetails?.rate)
			if (!isNaN(serverRate) && serverRate > 0) {
				return serverRate
			}
		} catch (error) {
			console.error("Error fetching UOM item price rate:", error)
		}
	}

	if (localItem.value.uom_prices?.[uom] !== undefined) {
		return Number(localItem.value.uom_prices[uom]) || 0
	}

	return Number(localItem.value.price_list_rate || localItem.value.rate || localRate.value || 0)
}

async function handleUomChange(newUom) {
	const selectedUom = newUom || localUom.value
	if (!localItem.value || !selectedUom) {
		calculateTotals()
		return
	}

	const requestId = ++uomRateRequestId.value
	const fetchedRate = await getRateForUom(selectedUom)
	if (requestId !== uomRateRequestId.value) return

	const newRate = roundCurrency(fetchedRate)
	const newConversionFactor = getConversionFactorForUom(selectedUom)

	localRate.value = newRate
	originalPriceListRate.value = newRate
	localItem.value.uom = selectedUom
	localItem.value.conversion_factor = newConversionFactor
	localItem.value.rate = newRate
	localItem.value.price_list_rate = newRate

	calculateTotals()
}

async function handleWarehouseChange() {
	if (!localItem.value || !localWarehouse.value) return

	isCheckingStock.value = true
	try {
		const availableStock = await getItemStock(
			localItem.value.item_code,
			localWarehouse.value,
		)

		if (availableStock === 0) {
			hasStock.value = false
			showError(
				__('"{0}" is not available in warehouse "{1}". Please select another warehouse.',
				[localItem.value.item_name, localWarehouse.value])
			)
		} else if (availableStock < localQuantity.value) {
			hasStock.value = false
			showWarning(
				__('Only {0} units of "{1}" available in "{2}". Current quantity: {3}', [
					availableStock,
					localItem.value.item_name,
					localWarehouse.value,
					localQuantity.value
				])
			)
		} else {
			hasStock.value = true
			showSuccess(
				__('{0} units available in "{1}"', [availableStock, localWarehouse.value])
			)
		}
	} catch (error) {
		console.error("Error checking warehouse stock:", error)
		hasStock.value = true
	} finally {
		isCheckingStock.value = false
	}
}

function handleDiscountTypeChange() {
	discountValue.value = 0
	calculateTotals()
}

function calculateDiscount() {
	if (discountValue.value !== null && discountValue.value !== undefined && !isNaN(discountValue.value)) {
		discountValue.value = roundCurrency(discountValue.value)
	}

	if (discountType.value === "percentage") {
		if (discountValue.value > 100) {
			discountValue.value = 100
		}
		calculatedDiscount.value = roundCurrency((calculatedSubtotal.value * discountValue.value) / 100)
	} else {
		// Cap what is applied, not the typed value: while the price is being retyped
		// the subtotal is briefly tiny, and a 50 discount must stay 50
		calculatedDiscount.value = roundCurrency(
			Math.min(discountValue.value || 0, calculatedSubtotal.value)
		)
	}
	calculatedTotal.value = roundCurrency(calculatedSubtotal.value - calculatedDiscount.value)
}

function calculateTotals() {
	calculatedSubtotal.value = localRate.value * localQuantity.value
	calculateDiscount()
}

function removeSerial(serialNo) {
	const index = localSerials.value.indexOf(serialNo)
	if (index > -1) {
		localSerials.value.splice(index, 1)
		removedSerials.value.push(serialNo)
		localQuantity.value = localSerials.value.length
		calculateTotals()
	}
}

function formatCurrency(amount) {
	return formatCurrencyUtil(Number.parseFloat(amount || 0), props.currency)
}

function updateItem() {
	const isRateManuallyEdited = localRate.value !== originalPriceListRate.value

	if (settingsStore.allowUserToEditRate && isRateManuallyEdited) {
		if (localRate.value <= 0) {
			showError(__('Rate must be greater than zero'))
			return
		}

		const maxDiscount = settingsStore.maxDiscountAllowed
		if (maxDiscount > 0 && localRate.value < originalPriceListRate.value) {
			const discountPercent = ((originalPriceListRate.value - localRate.value) / originalPriceListRate.value) * 100
			const roundedDiscount = Math.round(discountPercent * 100) / 100

			if (roundedDiscount > maxDiscount) {
				showError(
					__('Rate reduction of {0}% exceeds maximum allowed discount of {1}%', [
						roundedDiscount.toFixed(2),
						maxDiscount
					])
				)
				return
			}
		}
	}

	const updatedItem = {
		...localItem.value,
		quantity: localQuantity.value,
		uom: localUom.value,
		rate: localRate.value,
		price_list_rate: originalPriceListRate.value,
		warehouse: localWarehouse.value,
		remarks: localRemarks.value,
		discount_percentage:
			discountType.value === "percentage" ? discountValue.value : 0,
		discount_amount:
			discountType.value === "amount" ? calculatedDiscount.value : 0,
		is_rate_manually_edited: isRateManuallyEdited ? 1 : 0,
		original_rate: isRateManuallyEdited ? originalPriceListRate.value : null,
	}

	if (localItem.value.has_serial_no) {
		updatedItem.serial_no = localSerials.value.join('\n')
		updatedItem.quantity = localSerials.value.length

		if (removedSerials.value.length > 0) {
			serialStore.returnSerials(localItem.value.item_code, removedSerials.value)
		}
	}

	emit("update-item", updatedItem)
	show.value = false
}

// ── Dialog controls ──
const qtyInput = ref(null)
const rateInput = ref(null)
const discountInput = ref(null)

// Ready to type the quantity; on touch the keyboard would cover the form
watch(show, async (isOpen) => {
	if (!isOpen || isMobile.value || isTouch.value) return
	await nextTick()
	qtyInput.value?.focus()
})

function setDiscountType(type) {
	if (discountType.value === type) return
	discountType.value = type
	handleDiscountTypeChange()
}

function removeLine() {
	emit("remove-item", props.item)
	show.value = false
}

function formatNumber(amount) {
	return formatCurrencyNumber(Number.parseFloat(amount || 0), undefined, settingsStore.decimalPrecision)
}

// A scanner types digits a few ms apart and ends with Enter: that is not a quantity
let burst = { count: 0, at: 0, field: null, before: "" }
function trackBurst(event) {
	const isFast = event.timeStamp - burst.at < 50 && burst.field === event.target
	if (!isFast) burst = { count: 0, at: 0, field: event.target, before: event.target.value ?? "" }
	burst.count++
	burst.at = event.timeStamp
}

/** Enter saves; P price, D discount, U next unit */
function handleDialogKeydown(event) {
	const field = event.target
	if (field.tagName === "TEXTAREA" || event.ctrlKey || event.metaKey || event.altKey) return
	if (/^\d$/.test(event.key)) return trackBurst(event)

	if (event.key === "Enter") {
		if (field.tagName === "BUTTON") return
		event.preventDefault()
		if (burst.count >= 8 && event.timeStamp - burst.at < 100) {
			if (burst.field?.tagName === "INPUT") {
				burst.field.value = burst.before
				burst.field.dispatchEvent(new Event("input", { bubbles: true }))
				burst.field.select()
			}
			burst.count = 0
			return
		}
		if (!canSave.value) return
		if (field === qtyInput.value) handleQuantityBlur()
		updateItem()
	} else if (event.code === "KeyP" && rateInput.value) {
		event.preventDefault()
		rateInput.value.focus()
	} else if (event.code === "KeyD" && discountInput.value) {
		event.preventDefault()
		discountInput.value.focus()
	} else if (event.code === "KeyU" && !localItem.value?.is_resolved_barcode && uomOptions.value.length > 1) {
		event.preventDefault()
		const at = uomOptions.value.findIndex((option) => option.value === localUom.value)
		localUom.value = uomOptions.value[(at + 1) % uomOptions.value.length].value
	}
}

function cancel() {
	show.value = false
}
</script>
