<template>
	<WaDialog v-model="isOpen" raw class="pick" :aria-label="dialogTitle">
			<header class="ln2-head">
				<span class="ln2-pic">
					<img v-if="item?.image" :src="item.image" alt="" />
					<WaIcon v-else name="image" size="lg" />
				</span>
				<span class="ln2-t">
					<h2 class="dlg__title">{{ item?.item_name }}</h2>
					<span>{{ dialogTitle }}</span>
				</span>
				<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Close')" @click="cancel">
					<WaIcon name="x" />
				</button>
			</header>

			<div class="dlg__body">
				<div v-if="loading" class="pick__none" role="status">
					<WaIcon name="sync" size="lg" class="is-spin" /><span>{{ __('Loading options...') }}</span>
				</div>

				<!-- Variants with one attribute (or none): one tap adds -->
				<div v-else-if="mode === 'variant' && options.length > 0 && isSimpleVariant" class="pick__rows">
					<button
						v-for="option in options"
						:key="option.item_code"
						type="button"
						class="pick__row"
						:class="{ 'is-on': selectedOption === option, 'is-muted': stockOf(option) <= 0 }"
						@click="chooseNow(option)"
					>
						<span v-if="option.data?.image" class="pick__pic"><img :src="option.data.image" alt="" loading="lazy" /></span>
						<span class="pick__t">
							<b>{{ Object.values(option.attributes).join(' / ') || option.label }}</b>
							<small>{{ option.description }}</small>
						</span>
						<span class="pick__e">
							<b class="num">{{ formatCurrency(option.rate || 0) }}</b>
							<small :class="{ 't-dg': stockOf(option) <= 0 }">{{ __('Stock: {0}', [stockOf(option)]) }}</small>
						</span>
					</button>
				</div>

				<!-- Variants with several attributes: choose each, then add -->
				<template v-else-if="mode === 'variant' && options.length > 0">
					<img
						v-if="matchedVariant?.data?.image"
						:src="matchedVariant.data.image"
						:alt="matchedVariant.label"
						class="pick__big"
					/>
					<div v-for="(values, attrName) in variantAttributesMap" :key="attrName" class="pick__f">
						<span class="pick__l">{{ attrName }}</span>
						<div class="pick__opts" role="group" :aria-label="attrName">
							<button
								v-for="value in values"
								:key="value"
								type="button"
								class="chip"
								:class="{ 'is-on': selectedAttributes[attrName] === value, 'is-none': !isValueAvailable(attrName, value) }"
								:aria-pressed="selectedAttributes[attrName] === value"
								@click="selectAttribute(attrName, value)"
							>
								{{ value }}
							</button>
						</div>
					</div>
					<div v-if="matchedVariant" class="pick__row pick__still">
						<span class="pick__t"><b>{{ matchedVariant.label }}</b><small>{{ matchedVariant.description }}</small></span>
						<span class="pick__e">
							<b class="num">{{ formatCurrency(matchedVariant.rate || 0) }}</b>
							<small :class="{ 't-dg': stockOf(matchedVariant) <= 0 }">{{ __('Stock: {0}', [stockOf(matchedVariant)]) }}</small>
						</span>
					</div>
					<p v-else-if="allAttributesSelected" class="pick__warn" role="status">
						<WaIcon name="warn" />{{ __('This combination is not available') }}
					</p>
				</template>

				<!-- Units: quantity first, then one tap on the unit adds -->
				<template v-else-if="mode === 'uom' && options.length > 0">
					<div class="pick__f">
						<label class="pick__l" for="pick-qty">{{ __('Quantity') }}</label>
						<div class="pick__qty">
							<span class="step--light ln2-step">
								<button type="button" :aria-label="__('Decrease quantity')" @click="decrementQuantity"><WaIcon name="minus" /></button>
								<input
									id="pick-qty"
									ref="quantityInput"
									v-model.number="quantity"
									type="number"
									min="1"
									step="1"
									inputmode="numeric"
									@blur="validateQuantity"
									@keydown.enter.prevent="confirm"
									@keydown.down.prevent="moveUnit(1)"
									@keydown.up.prevent="moveUnit(-1)"
								/>
								<button type="button" :aria-label="__('Increase quantity')" @click="incrementQuantity"><WaIcon name="plus2" /></button>
							</span>
							<span class="pick__quick">
								<button
									v-for="qty in [1, 5, 10, 20]"
									:key="qty"
									type="button"
									class="btn num"
									:class="{ 'is-on': quantity === qty }"
									@click="quantity = qty"
								>{{ qty }}</button>
							</span>
						</div>
					</div>
					<div class="pick__f">
						<span class="pick__l">{{ __('Tap the unit to add it') }}</span>
						<div class="pick__rows">
							<button
								v-for="(option, index) in options"
								:key="index"
								type="button"
								class="pick__row"
								:class="{ 'is-on': selectedOption === option }"
								@click="chooseNow(option)"
							>
								<span class="pick__t">
									<b>{{ option.label }}</b>
									<small v-if="option.conversion_factor !== 1">{{ option.description }}</small>
								</span>
								<span class="pick__e"><b class="num">{{ formatCurrency(option.rate || 0) }}</b></span>
							</button>
						</div>
					</div>
					<p v-if="stockWarning" class="pick__warn" role="status"><WaIcon name="warn" />{{ stockWarning }}</p>
				</template>

				<!-- Nothing to choose from -->
				<div v-else class="pick__none">
					<WaIcon name="warn" size="lg" />
					<b>{{ mode === 'variant' ? __('No Variants Available') : __('No Options Available') }}</b>
					<template v-if="mode === 'variant'">
						<TranslatedHTML
							:inner="__('This item template &lt;strong&gt;{0}&lt;strong&gt; has no variants created yet.', [item?.item_name])"
						/>
						<span>{{ __('To create variants:') }}</span>
						<ol>
							<TranslatedHTML
								:tag="'li'"
								:inner="__('1. Go to &lt;strong&gt;Item Master&lt;strong&gt; → &lt;strong&gt;{0}&lt;strong&gt;', [item?.item_code])"
							/>
							<TranslatedHTML
								:tag="'li'"
								:inner="__('2. Click &lt;strong&gt;&quot;Make Variants&quot;&lt;strong&gt; button')"
							/>
							<li>{{ __('3. Select attribute combinations') }}</li>
							<TranslatedHTML
								:tag="'li'"
								:inner="__('4. Click &lt;strong&gt;&quot;Create&quot;&lt;strong&gt;')"
							/>
						</ol>
					</template>
					<span v-else>{{ __('No additional units of measurement configured for this item.') }}</span>
				</div>
			</div>

			<footer class="dlg__foot">
				<button type="button" class="btn" @click="cancel">{{ __('Cancel') }}</button>
				<button
					v-if="options.length > 0 && !(mode === 'variant' && isSimpleVariant)"
					type="button"
					class="btn btn--pri"
					:disabled="!selectedOption"
					@click="confirm"
				>
					{{ __('Add') }}
					<template v-if="mode === 'uom' && selectedOption">
						<span class="num">{{ quantity || 1 }}</span> {{ selectedOption.label }} ·
						<span class="num">{{ formatCurrency((selectedOption.rate || 0) * (quantity || 1)) }}</span>
					</template>
				</button>
			</footer>
	</WaDialog>
</template>

<script setup>
import { DEFAULT_CURRENCY, formatCurrency as formatCurrencyUtil } from "@/utils/currency"
import { createResource } from "frappe-ui"
import { computed, nextTick, onUnmounted, ref, watch } from "vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import TranslatedHTML from "../common/TranslatedHTML.vue"
import { offlineState } from "@/utils/offline/offlineState"
import { getCachedVariants, cacheItems } from "@/utils/offline/items"

const props = defineProps({
	modelValue: Boolean,
	item: Object,
	mode: {
		type: String, // 'uom' or 'variant'
		default: "uom",
	},
	posProfile: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
})

const emit = defineEmits(["update:modelValue", "option-selected"])

const isOpen = computed({
	get: () => props.modelValue,
	set: (value) => emit("update:modelValue", value),
})

const loading = ref(false)
const options = ref([])
const selectedOption = ref(null)
const quantity = ref(1)
const selectedAttributes = ref({}) // For variant attribute selection
const quantityInput = ref(null)

// Computed properties for dialog customization
const dialogTitle = computed(() => {
	return props.mode === "variant"
		? __("Select Item Variant")
		: __("Select Unit of Measure")
})

// Computed: Stock warning when quantity exceeds available stock
const stockWarning = computed(() => {
	if (props.mode !== "uom" || !selectedOption.value) return null

	const availableStock = selectedOption.value.stock_qty ?? selectedOption.value.actual_qty ?? null
	if (availableStock === null) return null

	if (quantity.value > availableStock) {
		return __("Requested quantity ({0}) exceeds available stock ({1})", [quantity.value, Math.floor(availableStock)])
	}
	return null
})

/**
 * Validates quantity input ensuring it's a valid positive integer
 */
function validateQuantity() {
	// Handle invalid, negative, or decimal values
	if (!quantity.value || isNaN(quantity.value) || quantity.value < 1) {
		quantity.value = 1
	} else {
		// Round to nearest integer for UOM quantities
		quantity.value = Math.max(1, Math.round(quantity.value))
	}
}

// Quantity counter functions
function incrementQuantity() {
	quantity.value = Math.max(1, quantity.value + 1)
}

function decrementQuantity() {
	if (quantity.value > 1) {
		quantity.value = quantity.value - 1
	}
}

// Computed: Build a map of all available attribute values
const variantAttributesMap = computed(() => {
	if (props.mode !== "variant" || options.value.length === 0) return {}

	const attrMap = {}
	options.value.forEach((option) => {
		Object.entries(option.attributes || {}).forEach(([key, value]) => {
			if (!attrMap[key]) {
				attrMap[key] = new Set()
			}
			attrMap[key].add(value)
		})
	})

	// Convert Sets to sorted Arrays
	const result = {}
	Object.keys(attrMap).forEach((key) => {
		result[key] = Array.from(attrMap[key]).sort()
	})

	return result
})

// One attribute (size only, colour only): a plain list, one tap adds
const isSimpleVariant = computed(() => Object.keys(variantAttributesMap.value).length <= 1)

function stockOf(option) {
	return option.stock ?? option.data?.actual_qty ?? 0
}

// Dims a value no variant has together with the other chosen values
function isValueAvailable(attributeName, value) {
	return options.value.some(
		(option) =>
			option.attributes[attributeName] === value &&
			Object.entries(selectedAttributes.value).every(
				([key, chosen]) => key === attributeName || option.attributes[key] === chosen,
			),
	)
}

// Computed: Check if all attributes are selected
const allAttributesSelected = computed(() => {
	const attrKeys = Object.keys(variantAttributesMap.value)
	return (
		attrKeys.length > 0 &&
		attrKeys.every((key) => selectedAttributes.value[key])
	)
})

// Computed: Find variant that matches selected attributes
const matchedVariant = computed(() => {
	if (!allAttributesSelected.value) return null

	return options.value.find((option) => {
		return Object.entries(selectedAttributes.value).every(([key, value]) => {
			return option.attributes[key] === value
		})
	})
})

/**
 * Transform raw variant data into option format for the UI
 */
function mapVariantsToOptions(variants) {
	return variants.map((v) => ({
		type: "variant",
		item_code: v.item_code,
		label: v.item_name,
		description: v.item_code,
		attributes: v.attributes || {},
		rate: v.rate || v.price_list_rate || 0,
		priceLabel: __('per {0}', [v.stock_uom]),
		stock: v.actual_qty ?? 0,
		data: v,
	}))
}

/**
 * Load variants from IndexedDB cache (for offline mode or API fallback)
 */
async function loadVariantsFromCache() {
	try {
		const cachedVariants = await getCachedVariants(props.item?.item_code)
		options.value = cachedVariants?.length > 0 ? mapVariantsToOptions(cachedVariants) : []
	} catch (error) {
		console.error("Error loading variants from cache:", error)
		options.value = []
	} finally {
		loading.value = false
	}
}

// Resource for fetching variants from API
const variantsResource = createResource({
	url: "pos_next.api.items.get_item_variants",
	makeParams() {
		return {
			template_item: props.item?.item_code,
			pos_profile: props.posProfile,
		}
	},
	auto: false,
	async onSuccess(data) {
		const variants = data?.message || data || []
		options.value = mapVariantsToOptions(variants)
		loading.value = false

		// Cache variants for offline use
		if (variants.length > 0) {
			cacheItems(variants).catch((err) => console.error("Error caching variants:", err))
		}
	},
	async onError(error) {
		console.error("Error loading variants:", error)
		// Try cache as fallback (user might have just gone offline)
		await loadVariantsFromCache()
	},
})

// Load options when dialog opens
watch(
	() => props.modelValue,
	(isOpen) => {
		if (isOpen && props.item) {
			loadOptions()
		}
		if (isOpen && props.mode === "uom") {
			nextTick(() => {
				setTimeout(() => {
					// On touch screens this would raise the keyboard over the units
					if (window.matchMedia("(pointer: coarse)").matches) return
					quantityInput.value?.focus()
					quantityInput.value?.select()
				}, 100)
			})
		}
	},
)

// Watch mode and item changes to reload options
watch([() => props.mode, () => props.item], ([, newItem]) => {
	if (props.modelValue && newItem) {
		loadOptions()
	}
})

/**
 * Load options based on mode (variant or UOM)
 */
async function loadOptions() {
	clearTimeout(sentTimer)
	sentTimer = null
	selectedOption.value = null
	quantity.value = props.item.resolved_qty || 1
	selectedAttributes.value = {} // Reset attribute selection

	if (props.mode === "variant") {
		loading.value = true

		if (offlineState.isOffline) {
			await loadVariantsFromCache()
		} else {
			variantsResource.reload()
		}
	} else {
		// Load UOM options
		options.value = buildUomOptions()
		if (options.value.length > 0) {
			// Check if item has a single barcode UOM to auto-select
			const barcodeUoms = props.item?.barcode_uoms
				? props.item.barcode_uoms.split(",").filter(Boolean)
				: []

			if (barcodeUoms.length === 1) {
				// Find and select the matching UOM option
				const uom = props.item.resolved_uom || barcodeUoms[0]
				const matchingOption = options.value.find((opt) => opt.uom === uom)
				selectedOption.value = matchingOption || options.value[0]
			} else {
				// Default to first option (stock UOM)
				selectedOption.value = options.value[0]
			}
		}
		loading.value = false
	}
}

// Watch matched variant and auto-select it
watch(matchedVariant, (variant) => {
	if (variant) {
		selectedOption.value = variant
	} else {
		selectedOption.value = null
	}
})

function buildUomOptions() {
	if (!props.item) return []

	const uomOptions = []

	// Stock UOM option
	uomOptions.push({
		type: "uom",
		uom: props.item.stock_uom,
		conversion_factor: 1,
		label: props.item.stock_uom,
		description: __("Stock unit"),
		rate: getUomPrice(props.item.stock_uom, 1),
		priceLabel: __('per {0}', [props.item.stock_uom]),
	})

	// Additional UOMs
	if (props.item.item_uoms && props.item.item_uoms.length > 0) {
		props.item.item_uoms.forEach((uomData) => {
			uomOptions.push({
				type: "uom",
				uom: uomData.uom,
				conversion_factor: uomData.conversion_factor,
				label: uomData.uom,
				description: __('1 {0} = {1} {2}', [uomData.uom, uomData.conversion_factor, props.item.stock_uom]),
				rate: getUomPrice(uomData.uom, uomData.conversion_factor),
				priceLabel: __('per {0}', [uomData.uom]),
			})
		})
	}

	return uomOptions
}

function getUomPrice(uom, conversionFactor) {
	if (!props.item) return 0

	// Check if we have UOM-specific prices
	if (props.item.uom_prices && props.item.uom_prices[uom]) {
		return props.item.uom_prices[uom]
	}

	// Calculate price based on conversion factor
	// If 1 Gram = 0.001 Kg, then price per Gram = price per Kg * 0.001
	const baseRate = props.item.rate || 0
	return baseRate * conversionFactor
}

function selectAttribute(attributeName, value) {
	selectedAttributes.value[attributeName] = value
	// Force reactivity
	selectedAttributes.value = { ...selectedAttributes.value }
}

function moveUnit(step) {
	const at = options.value.indexOf(selectedOption.value) + step
	if (options.value[at]) selectedOption.value = options.value[at]
}

function chooseNow(option) {
	selectedOption.value = option
	confirm()
}

// The parent may need a moment (price of the unit): a second tap must not add twice
let sentTimer = null
onUnmounted(() => clearTimeout(sentTimer))

function confirm() {
	if (selectedOption.value && !sentTimer) {
		sentTimer = setTimeout(() => (sentTimer = null), 600)
		if (props.mode === "uom") validateQuantity()
		// Emit first, let parent decide if dialog should close
		// Parent can keep dialog open by switching mode (variant → UOM)
		const option = { ...selectedOption.value }
		if (props.mode === "uom") {
			option.quantity = quantity.value
		}
		emit("option-selected", option)
	}
}

function cancel() {
	selectedOption.value = null
	selectedAttributes.value = {}
	isOpen.value = false
}

function formatCurrency(amount) {
	return formatCurrencyUtil(Number.parseFloat(amount || 0), props.currency)
}
</script>
