<template>
	<WaDialog
		v-model="show"
		raw
		class="pick pick--wide"
		:class="{ 'pick--search': isSearchMode }"
		:aria-label="__('Stock Lookup')"
		@close="emit('close')"
	>
			<header class="ln2-head">
				<span v-if="isSearchMode && selectedItemCode" class="ln2-pic">
					<img v-if="selectedItemImage" :src="selectedItemImage" alt="" />
					<WaIcon v-else name="image" size="lg" />
				</span>
				<span class="ln2-t">
					<h2 class="dlg__title">{{ __('Stock Lookup') }}</h2>
					<span>{{ isSearchMode && !selectedItemCode ? __('Search for items across warehouses') : displayItemName }}</span>
				</span>
				<button v-if="isSearchMode && selectedItemCode" type="button" class="btn" @click="clearSelectedItem">
					<WaIcon name="search" />{{ __('Search Again') }}
				</button>
				<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Close')" @click="closeDialog"><WaIcon name="x" /></button>
			</header>

			<div class="dlg__body">
				<!-- Search -->
				<label v-if="isSearchMode && !selectedItemCode" class="field">
					<WaIcon :name="searching ? 'sync' : 'search'" :class="{ 'is-spin': searching }" />
					<input
						ref="searchInputRef"
						v-model="searchQuery"
						data-autofocus
						type="text"
						autocomplete="off"
						:placeholder="__('Search by item name, code, or scan barcode')"
						@input="handleSearchInput"
						@keydown.enter.prevent="selectFirstResult"
						@keydown.down.prevent="navigateResults(1)"
						@keydown.up.prevent="navigateResults(-1)"
						@keydown.escape.stop.prevent="handleEscape"
						@focus="showSearchResults = searchResults.length > 0 || searchQuery.length >= 1"
					/>
					<button v-if="searchQuery" type="button" class="cmd__x" :aria-label="__('Clear search')" @click.prevent="clearSearch"><WaIcon name="x" /></button>
				</label>

				<div v-if="isSearchMode && !selectedItemCode && showSearchResults && searchResults.length > 0" ref="resultsRef" class="pick__rows">
					<button
						v-for="(item, index) in searchResults"
						:key="item.item_code"
						type="button"
						class="pick__row"
						:class="{ 'is-on': selectedResultIndex === index }"
						@click="selectItem(item)"
						@mouseenter="selectedResultIndex = index"
					>
						<span class="pick__pic">
							<img v-if="item.image" :src="item.image" alt="" loading="lazy" />
							<WaIcon v-else name="image" size="lg" />
						</span>
						<span class="pick__t">
							<b><component :is="part.hit ? 'mark' : 'span'" v-for="(part, i) in matchParts(item.item_name, searchQuery)" :key="i">{{ part.text }}</component></b>
							<small><component :is="part.hit ? 'mark' : 'span'" v-for="(part, i) in matchParts(item.item_code, searchQuery)" :key="i">{{ part.text }}</component></small>
						</span>
						<span class="pick__e">
							<b class="num" :class="(item.actual_qty || 0) > 0 ? 't-ok' : 't-dg'">{{ Math.floor(item.actual_qty || 0) }} {{ item.stock_uom || __('Nos') }}</b>
							<small v-if="item.rate" class="num">{{ formatPrice(item.rate) }}</small>
						</span>
					</button>
				</div>
				<div v-else-if="isSearchMode && !selectedItemCode && searchQuery.length >= 1 && !searching && searchResults.length === 0" class="pick__none" role="status">
					<WaIcon name="search" size="lg" />
					<b>{{ __('No items found for "{0}"', [searchQuery]) }}</b>
					<span>{{ __('Try a different search term') }}</span>
				</div>
				<div v-else-if="isSearchMode && !selectedItemCode && !searchQuery" class="pick__none">
					<WaIcon name="search" size="lg" />
					<b>{{ __('Search for an item') }}</b>
					<span>{{ __('Start typing to see suggestions') }}</span>
				</div>

				<!-- Which variants to look up -->
				<template v-if="showVariantSelection">
					<div v-if="loadingVariants" class="pick__none" role="status">
						<WaIcon name="sync" size="lg" class="is-spin" /><span>{{ __('Loading variants...') }}</span>
					</div>
					<template v-else-if="variants.length > 0">
						<div class="pick__l">
							<span>{{ __('Select Variants') }}</span>
							<span>
								<button type="button" class="pick__link" @click="selectAllVariants">{{ __('Select All') }}</button>
								<button type="button" class="pick__link" @click="deselectAllVariants">{{ __('Deselect All') }}</button>
							</span>
						</div>
						<div class="pick__rows">
							<button
								v-for="variant in variants"
								:key="variant.item_code"
								type="button"
								class="pick__row"
								:class="{ 'is-on': isVariantSelected(variant) }"
								:aria-pressed="isVariantSelected(variant)"
								@click="toggleVariantSelection(variant)"
							>
								<span class="pick__box"><WaIcon v-if="isVariantSelected(variant)" name="tick" /></span>
								<span class="pick__pic">
									<img v-if="variant.image" :src="variant.image" alt="" loading="lazy" />
									<WaIcon v-else name="image" size="lg" />
								</span>
								<span class="pick__t">
									<b>{{ variant.item_name }}</b>
									<small>{{ [variant.item_code, ...Object.entries(variant.attributes || {}).map(([k, v]) => `${k}: ${v}`)].join(' · ') }}</small>
								</span>
							</button>
						</div>
					</template>
					<div v-else class="pick__none"><b>{{ __('No variants found') }}</b></div>
				</template>

				<!-- Result -->
				<div v-else-if="loading" class="pick__none" role="status">
					<WaIcon name="sync" size="lg" class="is-spin" /><span>{{ __('Checking warehouse availability...') }}</span>
				</div>
				<div v-else-if="error" class="pick__none" role="alert">
					<WaIcon name="warn" size="lg" />
					<b>{{ error }}</b>
					<button type="button" class="btn" @click="loadAvailability">{{ __('Try Again') }}</button>
				</div>
				<!-- Several variants: grouped by warehouse -->
				<template v-else-if="warehouses.length > 0 && selectedVariants.length > 1">
					<section v-for="(warehouseGroup, warehouseName) in groupedWarehouses" :key="warehouseName" class="pick__group">
						<header>
							<b>{{ warehouseGroup[0].warehouse_name }}</b>
							<small>{{ warehouseGroup[0].company }} · {{ warehouseGroup.length }} {{ warehouseGroup.length === 1 ? __('variant') : __('variants') }}</small>
						</header>
						<div v-for="warehouse in warehouseGroup" :key="`${warehouse.warehouse}-${warehouse.item_code}`" class="pick__row pick__still">
							<span class="pick__t"><b>{{ getVariantName(warehouse.item_code) }}</b><small>{{ warehouse.item_code }}</small></span>
							<span class="pick__e">
								<b class="num" :class="warehouse.available_qty > 0 ? 't-ok' : 't-dg'">{{ Math.floor(warehouse.available_qty) }} {{ getVariantUom(warehouse.item_code) }}</b>
								<small v-if="warehouse.reserved_qty > 0" class="t-wn">{{ __('{0} reserved', [Math.floor(warehouse.reserved_qty)]) }}</small>
								<small v-if="warehouse.actual_qty !== warehouse.available_qty">{{ __('Actual Stock') }}: <span class="num">{{ Math.floor(warehouse.actual_qty) }}</span></small>
								<small v-if="warehouse.rate" class="num">{{ formatPrice(warehouse.rate) }}</small>
							</span>
						</div>
					</section>
				</template>
				<div v-else-if="warehouses.length > 0" class="pick__rows">
					<div v-for="warehouse in warehouses" :key="warehouse.warehouse" class="pick__row pick__still">
						<span class="pick__t">
							<b>{{ warehouse.warehouse_name }}</b>
							<small>{{ warehouse.company }}<template v-if="warehouse.item_code && selectedVariants.length === 1"> · {{ getVariantName(warehouse.item_code) }}</template></small>
						</span>
						<span class="pick__e">
							<b class="num" :class="warehouse.available_qty > 0 ? 't-ok' : 't-dg'">{{ Math.floor(warehouse.available_qty) }} {{ warehouse.item_code ? getVariantUom(warehouse.item_code) : displayUom }}</b>
							<small v-if="selectedBarcodeUom && convertToBarcodeUom(warehouse.available_qty) !== null">≈ {{ Math.floor(convertToBarcodeUom(warehouse.available_qty) * 100) / 100 }} {{ selectedBarcodeUom }}</small>
							<small v-if="warehouse.reserved_qty > 0" class="t-wn">{{ __('{0} reserved', [Math.floor(warehouse.reserved_qty)]) }}</small>
							<small v-if="warehouse.actual_qty !== warehouse.available_qty">{{ __('Actual Stock') }}: <span class="num">{{ Math.floor(warehouse.actual_qty) }}</span></small>
						</span>
					</div>
				</div>
				<div v-else-if="isReady && (selectedItemCode || itemCode)" class="pick__none">
					<WaIcon name="warn" size="lg" />
					<b>{{ __('No stock available') }}</b>
					<span>{{ __('This item is out of stock in all warehouses') }}</span>
				</div>
			</div>

			<footer class="dlg__foot">
				<span v-if="!showVariantSelection && (selectedItemCode || itemCode) && warehouses.length > 0" class="pick__sum">
					<span>
						{{ __('Total Available') }} <b class="num">{{ totalAvailable }}</b> {{ displayUom }}
						<template v-if="warehouses.length > 1">{{ __('in {0} warehouses', [warehouses.length]) }}</template>
						<template v-else>{{ __('in 1 warehouse') }}</template>
					</span>
					<span v-if="selectedBarcodeUom && convertToBarcodeUom(totalAvailable) !== null">≈ {{ Math.floor(convertToBarcodeUom(totalAvailable) * 100) / 100 }} {{ selectedBarcodeUom }}</span>
				</span>
				<button
					v-if="showVariantSelection && variants.length > 0"
					type="button"
					class="btn btn--pri"
					:disabled="selectedVariants.length === 0"
					@click="confirmVariantSelection"
				>
					{{ __('Show stock') }} <span class="num">({{ selectedVariants.length }})</span>
				</button>
				<button v-else type="button" class="btn sd-push" @click="closeDialog">{{ __('Close') }}</button>
			</footer>
	</WaDialog>
</template>

<script setup>
/**
 * WarehouseAvailabilityDialog.vue
 *
 * Stock Lookup Dialog - Shows item availability across warehouses
 *
 * Modes:
 * - 'item': Single item mode - shows availability for a specific item (default)
 * - 'search': Search mode - allows searching for any item with autocomplete
 *
 * RTL Support: Fully compatible with right-to-left languages
 * Translations: All user-facing strings use __() for i18n
 */
import { ref, computed, watch, nextTick } from 'vue'
import { call } from 'frappe-ui'
import WaDialog from '@/components/common/WaDialog.vue'
import WaIcon from '@/components/common/WaIcon.vue'
import { __ } from '@/utils/translation'

const props = defineProps({
	modelValue: Boolean,
	// For single item mode (backward compatible)
	itemCode: String,
	itemName: String,
	uom: {
		type: String,
		default: 'Nos'
	},
	company: String,
	currency: {
		type: String,
		default: ''
	},
	// For search mode
	posProfile: String,
	// Mode: 'item' for single item (default), 'search' for general search
	mode: {
		type: String,
		default: 'item'
	}
})

const emit = defineEmits(['update:modelValue', 'close'])

// v-model binding for Dialog
const show = computed({
	get: () => props.modelValue,
	set: (val) => emit('update:modelValue', val)
})

// Close dialog helper
function closeDialog() {
	emit('update:modelValue', false)
	emit('close')
}

// Determine if we're in search mode
const isSearchMode = computed(() => props.mode === 'search')

// Search state
const searchQuery = ref('')
const searchResults = ref([])
const searching = ref(false)
const selectedResultIndex = ref(-1)
const showSearchResults = ref(false)
const searchInputRef = ref(null)
const resultsRef = ref(null)
let searchDebounce = null

// Selected item state (for search mode)
const selectedItemCode = ref('')
const selectedItemName = ref('')
const selectedItemImage = ref('')
const selectedUom = ref('Nos')
const selectedItemHasVariants = ref(false)
const selectedBarcodeUom = ref('') // Single barcode UOM if different from default
const selectedItemUoms = ref([]) // Conversion factors for UOMs

// Variant state
const variants = ref([])
const selectedVariants = ref([])
const loadingVariants = ref(false)
const showVariantSelection = ref(false)

// Warehouse availability state
const loading = ref(false)
const error = ref(null)
const warehouses = ref([])
const isReady = ref(false) // Gate to prevent showing content before data is ready

// Computed display values
const displayItemName = computed(() => {
	if (isSearchMode.value) {
		return selectedItemName.value || ''
	}
	return props.itemName || props.itemCode || ''
})

const displayUom = computed(() => {
	if (isSearchMode.value) {
		return selectedUom.value || 'Nos'
	}
	return props.uom || 'Nos'
})

const totalAvailable = computed(() => {
	if (!warehouses.value || warehouses.value.length === 0) return 0
	return Math.floor(warehouses.value.reduce((sum, w) => sum + (w.available_qty || 0), 0))
})

// Group warehouses by warehouse name when multiple variants selected
const groupedWarehouses = computed(() => {
	if (selectedVariants.value.length <= 1) return {}
	
	const grouped = {}
	for (const warehouse of warehouses.value) {
		const key = warehouse.warehouse || warehouse.warehouse_name
		if (!grouped[key]) {
			grouped[key] = []
		}
		grouped[key].push(warehouse)
	}
	return grouped
})

// Helper functions for variant info
function getVariantName(itemCode) {
	const variant = variants.value.find(v => v.item_code === itemCode)
	return variant ? variant.item_name : itemCode
}

function getVariantUom(itemCode) {
	const variant = variants.value.find(v => v.item_code === itemCode)
	return variant ? (variant.stock_uom || 'Nos') : displayUom.value
}

// Initialize and load based on mode
watch(() => props.modelValue, async (newVal) => {
	if (newVal) {
		// Set loading immediately to prevent flash of empty content
		loading.value = true
		isReady.value = false
		error.value = null

		if (isSearchMode.value) {
			// Search mode - clear state and focus search
			resetSearchState()
			isReady.value = true
			loading.value = false
			await nextTick()
			focusSearch()
		} else if (props.itemCode) {
			// Item mode - check if item has variants first
			// We need to fetch item details to check has_variants
			try {
				const itemResponse = await call('pos_next.api.items.get_items', {
					pos_profile: props.posProfile,
					search_term: props.itemCode,
					start: 0,
					limit: 1
				})
				const item = itemResponse?.[0]
				if (item && item.has_variants) {
					selectedItemCode.value = props.itemCode
					selectedItemName.value = props.itemName || props.itemCode
					selectedItemHasVariants.value = true
					isReady.value = true
					await loadVariants()
				} else {
					// No variants, directly load availability
					isReady.value = true
					await loadAvailability()
				}
			} catch (err) {
				console.error('Error checking item variants:', err)
				// Fallback to direct load
				isReady.value = true
				await loadAvailability()
			}
		} else {
			// No item code provided
			isReady.value = true
			loading.value = false
		}
	} else {
		// Reset when dialog closes
		resetSearchState()
		warehouses.value = []
		error.value = null
		isReady.value = false
	}
}, { immediate: true })

function resetSearchState() {
	searchQuery.value = ''
	searchResults.value = []
	selectedResultIndex.value = -1
	showSearchResults.value = false
	selectedItemCode.value = ''
	selectedItemName.value = ''
	selectedItemImage.value = ''
	selectedUom.value = 'Nos'
	selectedItemHasVariants.value = false
	selectedBarcodeUom.value = ''
	selectedItemUoms.value = []
	variants.value = []
	selectedVariants.value = []
	showVariantSelection.value = false
	warehouses.value = []
	error.value = null
	// Don't reset isReady here - it's managed by the watch
}

function focusSearch() {
	if (searchInputRef.value) {
		searchInputRef.value.focus()
	}
}

async function handleSearchInput() {
	selectedResultIndex.value = -1
	showSearchResults.value = true

	if (searchDebounce) {
		clearTimeout(searchDebounce)
	}

	// Start searching after just 1 character for faster autocomplete
	if (searchQuery.value.length < 1) {
		searchResults.value = []
		searching.value = false
		return
	}

	searching.value = true

	// Shorter debounce for snappier autocomplete (150ms)
	searchDebounce = setTimeout(async () => {
		await performSearch()
	}, 150)
}

async function performSearch() {
	if (searchQuery.value.length < 1) {
		searching.value = false
		return
	}

	try {
		const response = await call('pos_next.api.items.get_items', {
			pos_profile: props.posProfile,
			search_term: searchQuery.value,
			start: 0,
			limit: 15 // Show more results for better autocomplete
		})

		searchResults.value = response || []

		// Auto-select first result for quick enter
		if (searchResults.value.length > 0) {
			selectedResultIndex.value = 0
		}
	} catch (err) {
		console.error('Error searching items:', err)
		searchResults.value = []
	} finally {
		searching.value = false
	}
}

function navigateResults(direction) {
	if (searchResults.value.length === 0) return

	const newIndex = selectedResultIndex.value + direction

	if (newIndex >= 0 && newIndex < searchResults.value.length) {
		selectedResultIndex.value = newIndex

		// Scroll selected item into view
		nextTick(() => {
			resultsRef.value?.children[newIndex]?.scrollIntoView({ block: 'nearest' })
		})
	}
}

function selectFirstResult() {
	if (searchResults.value.length > 0) {
		const index = selectedResultIndex.value >= 0 ? selectedResultIndex.value : 0
		selectItem(searchResults.value[index])
	}
}

async function selectItem(item) {
	// Set loading state before clearing search results
	loading.value = true

	selectedItemCode.value = item.item_code
	selectedItemName.value = item.item_name
	selectedItemImage.value = item.image || ''
	selectedUom.value = item.stock_uom || item.uom || 'Nos'
	selectedItemHasVariants.value = item.has_variants || false
	selectedItemUoms.value = item.item_uoms || []

	// Check if barcode_uoms has a single value different from default UOM
	const barcodeUoms = item.barcode_uoms ? item.barcode_uoms.split(',').map(u => u.trim()).filter(u => u) : []
	if (barcodeUoms.length === 1 && barcodeUoms[0] !== selectedUom.value) {
		selectedBarcodeUom.value = barcodeUoms[0]
	} else {
		selectedBarcodeUom.value = ''
	}

	searchQuery.value = ''
	searchResults.value = []
	showSearchResults.value = false
	selectedResultIndex.value = -1

	// Check if item has variants
	if (selectedItemHasVariants.value) {
		await loadVariants()
	} else {
		// No variants, directly load availability
		await loadAvailability()
	}
}

function handleEscape() {
	if (showSearchResults.value && searchResults.value.length > 0) {
		// First escape closes dropdown
		showSearchResults.value = false
	} else if (searchQuery.value) {
		// Second escape clears search
		clearSearch()
	} else {
		// Third escape closes dialog
		closeDialog()
	}
}

function clearSearch() {
	searchQuery.value = ''
	searchResults.value = []
	selectedResultIndex.value = -1
	showSearchResults.value = false
	focusSearch()
}

function clearSelectedItem() {
	selectedItemCode.value = ''
	selectedItemName.value = ''
	selectedItemImage.value = ''
	selectedUom.value = 'Nos'
	selectedItemHasVariants.value = false
	selectedBarcodeUom.value = ''
	selectedItemUoms.value = []
	variants.value = []
	selectedVariants.value = []
	showVariantSelection.value = false
	warehouses.value = []
	error.value = null
	nextTick(() => {
		focusSearch()
	})
}

/**
 * Convert quantity from stock UOM to barcode UOM
 * @param {number} qty - Quantity in stock UOM
 * @returns {number|null} Converted quantity or null if conversion not possible
 */
function convertToBarcodeUom(qty) {
	if (!selectedBarcodeUom.value || !selectedItemUoms.value.length) return null

	const uomData = selectedItemUoms.value.find(u => u.uom === selectedBarcodeUom.value)
	if (!uomData || !uomData.conversion_factor) return null

	// Convert: stock_qty / conversion_factor = barcode_uom_qty
	return qty / uomData.conversion_factor
}

async function loadVariants() {
	const templateItem = isSearchMode.value ? selectedItemCode.value : props.itemCode
	if (!templateItem || !props.posProfile) return

	loadingVariants.value = true
	variants.value = []
	selectedVariants.value = []
	showVariantSelection.value = true
	error.value = null

	try {
		const response = await call('pos_next.api.items.get_item_variants', {
			template_item: templateItem,
			pos_profile: props.posProfile
		})

		variants.value = response || []
		
		// If no variants found, load availability for the template item itself
		if (variants.value.length === 0) {
			showVariantSelection.value = false
			loadAvailability()
		}
	} catch (err) {
		console.error('Error loading variants:', err)
		error.value = err.message || __('Failed to load variants')
		showVariantSelection.value = false
	} finally {
		loadingVariants.value = false
	}
}

function toggleVariantSelection(variant) {
	const index = selectedVariants.value.findIndex(v => v.item_code === variant.item_code)
	if (index >= 0) {
		selectedVariants.value.splice(index, 1)
	} else {
		selectedVariants.value.push(variant)
	}
}

function isVariantSelected(variant) {
	return selectedVariants.value.some(v => v.item_code === variant.item_code)
}

function confirmVariantSelection() {
	if (selectedVariants.value.length === 0) {
		error.value = __('Please select at least one variant')
		return
	}
	showVariantSelection.value = false
	loadAvailability()
}

function selectAllVariants() {
	selectedVariants.value = [...variants.value]
}

function deselectAllVariants() {
	selectedVariants.value = []
}

async function loadAvailability() {
	const targetItemCode = isSearchMode.value ? selectedItemCode.value : props.itemCode

	if (!targetItemCode) return

	loading.value = true
	error.value = null
	warehouses.value = []

	try {
		// If variants are selected, use item_codes parameter
		if (selectedVariants.value.length > 0) {
			const itemCodes = selectedVariants.value.map(v => v.item_code)
			const response = await call('pos_next.api.items.get_item_warehouse_availability', {
				item_codes: JSON.stringify(itemCodes),
				company: props.company
			})
			warehouses.value = response || []
		} else {
			// Single item (backward compatible)
			const response = await call('pos_next.api.items.get_item_warehouse_availability', {
				item_code: targetItemCode,
				company: props.company
			})
			warehouses.value = response || []
		}
	} catch (err) {
		console.error('Error loading warehouse availability:', err)
		error.value = err.message || __('Failed to load warehouse availability')
	} finally {
		loading.value = false
	}
}

/**
 * Split text into parts so the template can mark what matches the search
 * (no v-html: item names are user data)
 * @returns {Array<{text: string, hit: boolean}>}
 */
function matchParts(text, query) {
	if (!text) return []
	if (!query) return [{ text, hit: false }]

	const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
	return text
		.split(new RegExp(`(${escapedQuery})`, 'gi'))
		.map((part, index) => ({ text: part, hit: index % 2 === 1 }))
		.filter((part) => part.text)
}

/**
 * Format price with locale-aware formatting
 * @param {number} price - Price value
 * @returns {string} Formatted price
 */
function formatPrice(price) {
	if (!price) return ''
	const num = Number(price)
	if (isNaN(num)) return ''
	return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
</script>
