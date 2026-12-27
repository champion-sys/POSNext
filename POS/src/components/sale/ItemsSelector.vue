<template>
	<section class="cat" :class="{ 'is-min': catsCollapsed }" :aria-label="__('Items')">
		<!-- Search / barcode row -->
		<div class="cmd">
			<div class="field" :class="{ 'is-check': priceMode, 'is-scan': scannerEnabled }">
				<button
					type="button"
					class="cmd__scan"
					data-nav="search-bar"
					:class="{ 'is-on': scannerEnabled }"
					:aria-pressed="scannerEnabled"
					:title="scannerEnabled ? __('Barcode Scanner: ON (Click to disable)') : __('Barcode Scanner: OFF (Click to enable)')"
					:aria-label="scannerEnabled ? __('Disable barcode scanner') : __('Enable barcode scanner')"
					@click="toggleBarcodeScanner"
				>
					<WaIcon name="scan" size="md" />
				</button>
				<input
					id="item-search"
					ref="searchInputRef"
					name="item-search"
					data-nav="search-bar"
					type="text"
					autocomplete="off"
					:inputmode="keyboardHidden ? 'none' : 'text'"
					:value="searchTerm"
					:placeholder="searchPlaceholder"
					:aria-label="__('Search items')"
					@input="handleSearchInput"
					@keydown="handleInputKeyDown"
					@click="handleSearchClick"
					@focus="focusedItemIndex = -1"
					@pointerdown="keyboardHidden = false"
					@blur="keyboardHidden = isCoarsePointer"
				/>
				<button
					v-if="searchTerm"
					type="button"
					class="cmd__x"
					:aria-label="__('Clear search')"
					@click="clearSearchByButton"
				>
					<WaIcon name="x" />
				</button>
				<button
					type="button"
					class="cmd__auto"
					data-nav="search-bar"
					:class="{ 'is-on': autoAddEnabled }"
					:aria-pressed="autoAddEnabled"
					:title="autoAddEnabled ? __('Auto-Add: ON - Press Enter to add items to cart') : __('Auto-Add: OFF - Click to enable automatic cart addition on Enter')"
					:aria-label="autoAddEnabled ? __('Disable auto-add') : __('Enable auto-add')"
					@click="toggleAutoAdd"
				>
					{{ __('Auto') }}
				</button>
				<span class="kbd" aria-hidden="true">F2</span>
			</div>

			<button
				type="button"
				class="pcheck"
				data-nav="search-bar"
				:class="{ 'is-on': priceMode }"
				:aria-pressed="priceMode"
				:aria-label="__('Check price')"
				:title="`${__('Check a price without adding the item')} (Alt+F)`"
				@click="togglePriceMode()"
			>
				<WaIcon name="tag" /><span>{{ __('Check price') }}</span>
			</button>

			<div ref="sortWrapRef" class="srt">
				<button
					type="button"
					class="pcheck srt__b"
					data-nav="search-bar"
					:class="{ 'is-set': sortBy }"
					aria-haspopup="true"
					:aria-expanded="showSortDropdown"
					:title="sortBy
						? (sortOrder === 'asc'
							? __('Sorted by {0} A-Z', [getSortLabel(sortBy)])
							: __('Sorted by {0} Z-A', [getSortLabel(sortBy)]))
						: `${__('Sort items')} (Alt+O)`"
					:aria-label="__('Sort items')"
					@click="toggleSortDropdown"
				>
					<span class="wa-ico wa-ico--sm" aria-hidden="true">
						<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 4v12M3.5 13l3 3 3-3M13.5 16V4M10.5 7l3-3 3 3" /></svg>
					</span>
				</button>
				<div v-if="showSortDropdown" class="srt__menu">
					<b class="srt__t">{{ __('Sort Items') }}</b>
					<button
						type="button"
						:class="{ 'is-on': !sortBy, 'is-focus': focusedSortIndex === 0 }"
						@click="handleSortToggle(null)"
					>
						<WaIcon name="x" /><span>{{ __('No Sorting') }}</span>
					</button>
					<button
						v-for="(option, index) in sortOptions"
						:key="option.field"
						type="button"
						:class="{ 'is-on': sortBy === option.field, 'is-focus': focusedSortIndex === index + 1 }"
						@click="handleSortToggle(option.field)"
					>
						<WaIcon :name="option.icon" /><span>{{ option.label }}</span>
						<WaIcon v-if="sortBy === option.field" :name="sortOrder === 'asc' ? 'caretUp' : 'caret'" />
					</button>
					<!-- Phone: the search field has no room for this switch -->
					<button
						v-if="isMobile"
						type="button"
						class="srt__auto"
						:class="{ 'is-on': autoAddEnabled }"
						:aria-pressed="autoAddEnabled"
						@click="toggleAutoAdd"
					>
						<WaIcon name="bolt" /><span>{{ __('Add scanned items automatically') }}</span>
						<WaIcon v-if="autoAddEnabled" name="tick" />
					</button>
				</div>
			</div>

			<div class="vsw" role="group" :aria-label="__('Item view')">
				<button
					v-for="option in VIEW_OPTIONS"
					:key="option.key"
					type="button"
					data-nav="search-bar"
					:data-v="option.key"
					:class="{ 'is-on': view === option.key }"
					:aria-pressed="view === option.key"
					:aria-label="option.label"
					:title="`${option.label} (Alt+V)`"
					@click="setViewMode(option.key)"
				>
					<WaIcon :name="option.icon" /><span>{{ option.label }}</span>
				</button>
			</div>
		</div>

		<!-- Price check: shows the price, adds nothing -->
		<div v-if="priceMode" class="pcp" role="status">
			<div v-if="!priceItem" class="pcp__idle">
				<WaIcon name="tag" size="md" />
				<span>
					<b>{{ __('Price check mode') }}</b>
					<small>{{ __('Scan or tap an item to see its price. Nothing is added to the invoice.') }}</small>
				</span>
			</div>
			<template v-else>
				<span v-if="!settingsStore.hideImages" class="pcp__pic">
					<img v-if="priceItem.image" class="pic" :src="priceItem.image" :alt="priceItem.item_name" />
					<span v-else class="pic-none"><WaIcon name="image" size="lg" /></span>
				</span>
				<div class="pcp__d">
					<b class="pcp__n">{{ priceItem.item_name }}</b>
					<div class="pcp__price">
						<b class="num">{{ formatPrice(priceItem.rate || priceItem.price_list_rate) }}</b>
						<span>{{ currencySymbol }} / {{ uomOf(priceItem) }}</span>
					</div>
					<div v-if="priceUnits.length" class="pcp__u">
						<span v-for="unit in priceUnits" :key="unit.uom">
							<b class="num">{{ formatPrice(unit.price) }}</b> {{ unit.uom }}
							<small class="num">× {{ unit.factor }}</small>
						</span>
					</div>
					<span v-if="priceStock" :class="['pcp__s', priceStock.tone === 'is-out' ? 't-dg' : priceStock.tone === 'is-low' ? 't-wn' : '']">
						{{ __('Stock') }} <b class="num">{{ priceStock.qty }}</b> {{ priceItem.stock_uom }}
					</span>
				</div>
				<button type="button" class="btn" @click="addPriceItem">
					<WaIcon name="plus2" />{{ __('Add to invoice') }}
				</button>
			</template>
		</div>

		<!-- Item groups (or brands): one scrolling row -->
		<div class="cats-w" :class="{ 'has-next': catsHasNext, 'has-prev': catsHasPrev }">
			<button type="button" class="cats__nav cats__nav--prev" tabindex="-1" :aria-label="__('Previous')" @click="scrollCats(-1)">
				<WaIcon name="chevronEnd" />
			</button>
			<div ref="catsRef" class="cats" role="tablist" :aria-label="__('Item Groups')" @scroll.passive="updateCatsEdge">
				<button
					v-for="option in filterTabs"
					:key="option.value ?? ''"
					type="button"
					role="tab"
					data-nav="filter"
					:class="[isMobile && !settingsStore.hideImages ? 'mcat' : 'chip', { 'is-on': isActiveTab(option) }]"
					:aria-selected="isActiveTab(option)"
					@click="option.value === null ? handleAllFilterClick() : handleFilterClick(option.value)"
				>
					<template v-if="isMobile && !settingsStore.hideImages">
						<span class="mcat__pic">
							<WaIcon v-if="option.value === null" name="grid" size="lg" />
							<img v-else-if="groupThumbs[option.value]" class="pic" :src="groupThumbs[option.value]" alt="" decoding="async" />
							<WaIcon v-else name="tag" size="lg" />
						</span>
						<span class="mcat__t">{{ option.label }}</span>
					</template>
					<template v-else>
						{{ option.label }}<small v-if="knownCounts[countKey(option.value)]">{{ knownCounts[countKey(option.value)] }}</small>
					</template>
				</button>
			</div>
			<button type="button" class="cats__nav cats__nav--next" tabindex="-1" :aria-label="__('Next')" @click="scrollCats(1)">
				<WaIcon name="chevronStart" />
			</button>
		</div>

		<!-- Loading / nothing to show -->
		<div v-if="cards.length === 0" class="lst lst--empty cat__items">
			<div v-if="loading" class="grid__empty" role="status">
				<WaIcon name="sync" size="lg" class="is-spin" />
				<span>{{ __('Loading items...') }}</span>
			</div>
			<div v-else class="grid__empty" role="status">
				<WaIcon name="search" size="lg" />
				<template v-if="searchTerm">
					<b>{{ selectedFilterLabel ? __('No results for {0} in {1}', [searchTerm, selectedFilterLabel]) : __('No results for {0}', [searchTerm]) }}</b>
					<span>{{ __('Try a shorter word, or scan the barcode') }}</span>
					<button v-if="selectedFilterLabel" type="button" class="btn" @click="handleAllFilterClick">
						{{ __('Search in all items') }}
					</button>
				</template>
				<b v-else-if="selectedFilterLabel">{{ __('No results in {0}', [selectedFilterLabel]) }}</b>
				<b v-else>{{ __('No items available') }}</b>
			</div>
		</div>

		<!-- Phone: store cards. A tap adds; then − count + replaces the add button -->
		<div
			v-else-if="isMobile"
			ref="itemsScroller"
			class="mgrid cat__items"
			:class="{ 'mgrid--list': view === 'list', 'is-noimg': settingsStore.hideImages }"
			@scroll.passive="handleScroll"
		>
			<article
				v-for="(card, index) in cards"
				:key="card.code"
				v-memo="[index, focusedItemIndex === index, viewKey, listRun, ...card.memo]"
				class="mc"
				:class="{ 'is-in': card.qty, 'is-hl': focusedItemIndex === index }"
				:data-item-index="index"
				:data-item-code="card.code"
				:data-n="card.qty || null"
				:aria-disabled="card.soldOut || null"
				v-on="cardEvents(card.code)"
			>
				<span v-if="!settingsStore.hideImages" class="mc__img">
					<LazyImage v-if="card.image" :src="card.image" container-class="pic-box" img-class="pic" root-margin="200px">
						<template #error><span class="pic-none"><WaIcon name="image" size="lg" /></span></template>
					</LazyImage>
					<span v-else class="pic-none"><WaIcon name="image" size="lg" /></span>
					<span v-if="card.soldOut" class="mc__out">{{ SOLD_OUT }}</span>
				</span>
				<span class="mc__name">{{ card.name }}<small v-if="card.sub" class="it__code">{{ card.sub }}</small></span>
				<span class="mc__info">
					<span class="mc__price num">{{ card.price }}<small>{{ currencySymbol }}{{ card.per }}</small></span>
					<span v-if="card.stock && (!card.soldOut || settingsStore.hideImages)" class="it__stock" :class="card.tone">{{ card.stock }}</span>
				</span>
				<span
					v-if="card.step"
					class="mc__ctl mc__step"
					@touchstart.stop.passive
					@touchmove.stop.passive
					@touchend.stop
					@pointerdown.stop
					@mousedown.stop
					@click.stop
				>
					<button type="button" :aria-label="card.qty === '1' ? __('Remove') : __('Decrease quantity')" @click="stepItem(card.code, -1)">
						<WaIcon :name="card.qty === '1' ? 'trash' : 'minus'" />
					</button>
					<b :key="card.qty" class="num is-bump">{{ card.qty }}</b>
					<button type="button" :aria-label="__('Increase quantity')" @click="stepItem(card.code, 1)"><WaIcon name="plus2" /></button>
				</span>
				<button v-else-if="!card.soldOut" type="button" class="mc__ctl mc__add" :aria-label="`${__('Add')} ${card.name}`">
					<b v-if="card.qty" class="num">{{ card.qty }}</b>
					<WaIcon v-else name="plus2" size="md" />
				</button>
			</article>
		</div>

		<!-- List -->
		<div v-else-if="view === 'list'" class="lst cat__items" :class="{ 'is-nostock': settingsStore.hideQuantity }">
			<div class="lst__head">
				<span>{{ __('Item') }}</span>
				<span v-if="!settingsStore.hideQuantity" class="ta-e">{{ __('Stock') }}</span>
				<span class="ta-e">{{ __('Price') }}</span>
				<span class="ta-e">{{ __('In cart') }}</span>
			</div>
			<div ref="itemsScroller" class="lst__body" @scroll.passive="handleScroll">
				<button
					v-for="(card, index) in cards"
					:key="card.code"
					v-memo="[index, focusedItemIndex === index, viewKey, listRun, ...card.memo]"
					type="button"
					class="lr"
					:class="{ 'is-hl': focusedItemIndex === index }"
					:data-item-index="index"
					:data-item-code="card.code"
					:aria-disabled="card.soldOut || null"
					v-on="cardEvents(card.code)"
				>
					<span class="lr__name">
						<span v-if="!settingsStore.hideImages" class="lr__pic">
							<LazyImage v-if="card.image" :src="card.image" container-class="pic-box" img-class="pic" root-margin="200px">
								<template #error><span class="pic-none"><WaIcon name="image" /></span></template>
							</LazyImage>
							<span v-else class="pic-none"><WaIcon name="image" /></span>
						</span>
						<span class="lr__txt"><b :title="card.name">{{ card.name }}</b><small v-if="card.sub">{{ card.sub }}</small></span>
					</span>
					<span v-if="!settingsStore.hideQuantity" class="it__stock" :class="card.tone">{{ card.stock }}</span>
					<span class="lr__price num">{{ card.price }}<small v-if="card.per">{{ card.per }}</small></span>
					<span class="lr__q"><span v-if="card.qty" :key="card.qty" class="it__inq num is-bump">{{ card.qty }}</span></span>
				</button>
			</div>
		</div>

		<!-- Cards: small (picture beside the text) and large (picture above it) -->
		<div
			v-else
			ref="itemsScroller"
			class="cat__items"
			:class="[view === 'small' ? 'ims' : 'imm', { 'is-noimg': settingsStore.hideImages, 'has-sub': hasSub }]"
			@scroll.passive="handleScroll"
		>
			<button
				v-for="(card, index) in cards"
				:key="card.code"
				v-memo="[index, focusedItemIndex === index, viewKey, listRun, ...card.memo]"
				type="button"
				:class="[cardClass, { 'is-hl': focusedItemIndex === index }]"
				:data-item-index="index"
				:data-item-code="card.code"
				:aria-disabled="card.soldOut || null"
				:title="card.name"
				v-on="cardEvents(card.code)"
			>
				<span v-if="!settingsStore.hideImages" :class="`${cardClass}__img`" :data-out="SOLD_OUT">
					<LazyImage v-if="card.image" :src="card.image" container-class="pic-box" img-class="pic" root-margin="200px">
						<template #error><span class="pic-none"><WaIcon name="image" size="lg" /></span></template>
					</LazyImage>
					<span v-else class="pic-none"><WaIcon name="image" size="lg" /></span>
				</span>
				<span :class="`${cardClass}__txt`">
					<span :class="`${cardClass}__name`">{{ card.name }}</span>
					<small v-if="card.sub" class="it__code">{{ card.sub }}</small>
					<span class="it__row">
						<span class="it__price num">{{ card.price }}<small v-if="card.per">{{ card.per }}</small></span>
						<span v-if="card.stock" class="it__stock" :class="card.tone">{{ card.stock }}</span>
					</span>
				</span>
				<span v-if="card.qty" :key="card.qty" class="it__inq num is-bump">{{ card.qty }}</span>
			</button>
		</div>

		<!-- Pages, search count, background sync -->
		<div v-if="showFoot" class="cat__foot">
			<span v-if="cacheSyncing" class="cat__note" role="status">
				<WaIcon name="sync" size="xs" class="is-spin" />{{ __('Syncing catalog in background... {0} items cached', [cacheStats.items]) }}
			</span>
			<span v-if="loadingMore" class="cat__note" role="status">
				<WaIcon name="sync" size="xs" class="is-spin" />{{ __('Loading more items...') }}
			</span>
			<span v-else-if="searchTerm && filteredItems.length > 0" class="cat__note">{{ __('{0} items found', [filteredItems.length]) }}</span>
			<nav v-if="totalPages > 1" class="pgn" :aria-label="__('Pages')">
				<span class="pgn__range num">
					{{ __('{0} - {1} of {2}', [
						(((currentPage - 1) * itemsPerPage) + 1),
						Math.min(currentPage * itemsPerPage, paginationTotal),
						paginationTotal
					]) }}
				</span>
				<button type="button" class="btn btn--sm pgn__end" data-nav="pagination" :disabled="currentPage === 1" :aria-label="__('Go to first page')" @click="goToPage(1)">{{ __('First') }}</button>
				<button type="button" class="btn btn--sm btn--icon" data-nav="pagination" :disabled="currentPage === 1" :aria-label="__('Go to previous page')" @click="previousPage"><WaIcon name="chevronEnd" /></button>
				<button
					v-for="page in getPaginationRange()"
					:key="page"
					type="button"
					class="btn btn--sm pgn__p num"
					data-nav="pagination"
					:class="{ 'btn--pri': currentPage === page }"
					:aria-current="currentPage === page ? 'page' : null"
					:aria-label="__('Go to page {0}', [page])"
					@click="goToPage(page)"
				>{{ page }}</button>
				<span class="pgn__now num">{{ currentPage }} / {{ totalPages }}</span>
				<button type="button" class="btn btn--sm btn--icon" data-nav="pagination" :disabled="currentPage === totalPages" :aria-label="__('Go to next page')" @click="nextPage"><WaIcon name="chevronStart" /></button>
				<button type="button" class="btn btn--sm pgn__end" data-nav="pagination" :disabled="currentPage === totalPages" :aria-label="__('Go to last page')" @click="goToPage(totalPages)">{{ __('Last') }}</button>
			</nav>
		</div>

		<!-- Stock in other warehouses (long press or right click on an item) -->
		<WarehouseAvailabilityDialog
			v-if="warehouseDialogItem"
			v-model="showWarehouseDialog"
			:item-code="warehouseDialogItem.itemCode"
			:item-name="warehouseDialogItem.itemName"
			:uom="warehouseDialogItem.uom"
			:company="warehouseDialogItem.company"
		/>
	</section>
</template>

<script setup>
import LazyImage from "@/components/common/LazyImage.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import WarehouseAvailabilityDialog from "@/components/sale/WarehouseAvailabilityDialog.vue"
import { useItemSearchStore } from "@/stores/itemSearch"
import { usePOSSettingsStore } from "@/stores/posSettings"
import { usePOSCartStore } from "@/stores/posCart"
import { useDisplay } from "@/composables/useDisplay"
import { useDialogState } from "@/composables/useDialogState"
import { useSearchInput } from "@/composables/useSearchInput"
import {
	DEFAULT_CURRENCY,
	formatCurrencyNumber,
	getCurrencySymbol,
} from "@/utils/currency"
import { useToast } from "@/composables/useToast"
import { storeToRefs } from "pinia"
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from "vue"
import {
	createOptimizedClickHandler,
	throttleRAF,
} from "@/utils/lowEndOptimizations"
import { performanceConfig } from "@/utils/performanceConfig"
import { shouldValidateItemStock } from "@/utils/stockValidator"

const props = defineProps({
	posProfile: String,
	cartItems: {
		type: Array,
		default: () => [],
	},
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
})

const emit = defineEmits(["item-selected"])

// Use composables
const { isMobile, itemView } = useDisplay()
const settingsStore = usePOSSettingsStore()
const cartStore = usePOSCartStore()
const { showError, showWarning } = useToast()
const { isAnyDialogOpen } = useDialogState()
const focusedItemIndex = ref(-1)

function getStockQtyToShow(item) {
	// `item.actual_qty` / `item.stock_qty` is "display stock" (server stock minus cart reservations).
	// For the selector badge we want to show the actual warehouse stock as-is.
	return item?.original_stock ?? item?.actual_qty ?? item?.stock_qty ?? 0
}

// Use Pinia store
const itemStore = useItemSearchStore()
const {
	filteredItems,
	searchTerm,
	selectedItemGroup,
	selectedBrand,
	itemGroups,
	brands,
	loading,
	loadingMore,
	hasMore,
	cacheSyncing,
	cacheStats,
	sortBy,
	sortOrder,
	totalServerItems,
} = storeToRefs(itemStore)

// Search input composable — owns search/scanner state, timers, concurrency
const {
	searchInputRef,
	scannerEnabled,
	autoAddEnabled,
	handleSearchInput,
	handleKeyDown,
	handleSearchClick,
	toggleBarcodeScanner,
	toggleAutoAdd,
	focusSearchInput,
	clearSearchAndResetInput,
	cleanup: cleanupSearchInput,
} = useSearchInput({
	itemStore,
	onItemFound: selectItem,
	showWarning,
	isAnyDialogOpen,
})

// Local state
// Large cards unless this user chose another view (kept on the device by useDisplay)
const VIEW_OPTIONS = Object.freeze([
	{ key: "list", icon: "vlist", label: __("List") },
	{ key: "small", icon: "vsmall", label: __("Small") },
	{ key: "medium", icon: "vmedium", label: __("Large") },
])
const SOLD_OUT = __("Sold out")
// Phone: store cards or list, no small cards
const view = computed(() =>
	isMobile.value && itemView.value === "small" ? "medium" : itemView.value,
)
const sortWrapRef = ref(null)
// Touch screens: the search field takes focus for the scanner without raising
// the on-screen keyboard; a tap on the field raises it
const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches
const keyboardHidden = ref(isCoarsePointer)
const priceMode = ref(false) // Scan or tap shows the price, nothing is added
const priceItem = ref(null)
const showSortDropdown = ref(false) // Sort dropdown visibility
const focusedSortIndex = ref(-1) // Tracks keyboard navigation index in sort dropdown
const skipPageReset = ref(false) // Skip page reset when navigating via pagination

// Warehouse availability dialog state
const showWarehouseDialog = ref(false)
const warehouseDialogItem = ref(null)

const itemsScroller = ref(null)

// Long result lists are drawn in steps while scrolling
const RENDER_STEP = 120
const renderLimit = ref(RENDER_STEP)

// Pagination state (for client-side display)
const currentPage = ref(1)
const itemsPerPage = ref(performanceConfig.get("itemsPerPage") || 100)
const lastFilterSignature = ref("")

// Computed paginated items — server fetches one page at a time,
// so filteredItems already contains only the current page's items.
const displayedItems = computed(() => {
	if (!filteredItems.value) return []
	return filteredItems.value
})

// Total item count for pagination display
const paginationTotal = computed(() => {
	if (searchTerm.value?.trim()) return filteredItems.value?.length || 0
	return totalServerItems.value || filteredItems.value?.length || 0
})

// Total pages is based on server-side total count (not local array length).
// During search, fall back to local results since server count is for browsing.
const totalPages = computed(() => {
	if (searchTerm.value?.trim()) {
		// During search, we don't paginate server-side — show all results
		return 1
	}
	if (totalServerItems.value > 0) {
		return Math.ceil(totalServerItems.value / itemsPerPage.value)
	}
	if (!filteredItems.value) return 0
	return Math.ceil(filteredItems.value.length / itemsPerPage.value)
})

const SEARCH_PLACEHOLDERS = Object.freeze({
	check: __("Scan or type an item to see its price"),
	auto: __("Auto-Add ON - Type or scan barcode"),
	scanner: __("Scanner ON - Enable Auto for automatic addition"),
	default: __("Scan the barcode or type the item name"),
	phone: __("Search or scan barcode"),
})

// Sort configuration
const BASE_SORT_OPTIONS = Object.freeze([
	{
		field: "name",
		label: __("Name"),
		icon: "doc",
	},
	{
		field: "quantity",
		label: __("Quantity"),
		icon: "sigma",
	},
	{
		field: "price",
		label: __("Price"),
		icon: "cash",
	},
	{
		field: "item_code",
		label: __("Item Code"),
		icon: "code",
	},
])

const CONTEXT_SORT_OPTIONS = Object.freeze({
	brand: {
		field: "brand",
		label: __("Brand"),
		icon: "tag",
	},
	item_group: {
		field: "item_group",
		label: __("Item Group"),
		icon: "grid",
	},
})

const searchMode = computed(() => {
	if (priceMode.value) {
		return "check"
	}

	if (autoAddEnabled.value) {
		return "auto"
	}

	if (scannerEnabled.value) {
		return "scanner"
	}

	return isMobile.value ? "phone" : "default"
})

const searchPlaceholder = computed(() => SEARCH_PLACEHOLDERS[searchMode.value])
const isBrandSortActive = computed(() => sortBy.value === "brand")
const sortOptions = computed(() => {
	// Context switcher:
	// - In Item Group mode, offer Brand.
	// - In Brand mode, offer Item Group.
	const contextSort = isBrandSortActive.value
		? CONTEXT_SORT_OPTIONS.item_group
		: CONTEXT_SORT_OPTIONS.brand

	return [
		BASE_SORT_OPTIONS[0],
		contextSort,
		BASE_SORT_OPTIONS[1],
		BASE_SORT_OPTIONS[2],
		BASE_SORT_OPTIONS[3],
	]
})
const activeFilterValue = computed(() =>
	isBrandSortActive.value ? selectedBrand.value : selectedItemGroup.value,
)
const activeFilterOptions = computed(() =>
	isBrandSortActive.value
		? (brands.value || []).map((b) => ({ value: b.brand, label: b.brand }))
		: (itemGroups.value || []).map((g) => ({
				value: g.item_group,
				label: g.item_group_name || g.item_group,
			})),
)
const selectedFilterLabel = computed(
	() => selectedBrand.value || selectedItemGroup.value || null,
)

const filterTabs = computed(() => [
	{ value: null, label: isBrandSortActive.value ? __("All Brands") : __("All") },
	...activeFilterOptions.value.map((option) => ({
		value: option.value,
		label: __(option.label),
	})),
])

function isActiveTab(option) {
	return (activeFilterValue.value || null) === option.value
}

// The server only counts the open group, so a count shows once its group was opened
const knownCounts = reactive({})
function countKey(value) {
	return `${isBrandSortActive.value ? "brand" : "group"}:${value || ""}`
}
watch(
	[loading, totalServerItems, activeFilterValue],
	([isLoading, total, value]) => {
		if (!isLoading && total > 0) knownCounts[countKey(value)] = total
	},
	{ immediate: true },
)

// Phone: a group is shown by the picture of its first item seen so far
const groupThumbs = reactive({})
const tabOfGroup = computed(() => {
	const map = new Map()
	for (const group of itemGroups.value || []) {
		for (const child of group.child_groups || []) {
			const name = child?.item_group || child?.name || child
			if (!map.has(name)) map.set(name, group.item_group)
		}
	}
	for (const group of itemGroups.value || []) map.set(group.item_group, group.item_group)
	return map
})
watch(
	[filteredItems, isMobile, tabOfGroup],
	([items, mobile, tabs]) => {
		if (!mobile || !items) return
		for (const item of items) {
			const tab = item.image && tabs.get(item.item_group)
			if (tab && !groupThumbs[tab]) groupThumbs[tab] = item.image
		}
	},
	{ immediate: true },
)

// Watch for cart items and pos profile changes (optimized - uses length + hash instead of deep watch)
// Tracks: length, item_code, quantity, and amount to detect all cart changes including array replacements
watch(
	() =>
		`${props.cartItems.length}-${props.cartItems.map((i) => `${i.item_code}:${i.quantity || 0}:${i.amount || 0}`).join("|")}`,
	() => {
		itemStore.setCartItems(props.cartItems)
	},
	{ immediate: true, flush: "sync" }, // Synchronous to ensure immediate stock updates
)

watch(
	() => props.posProfile,
	(newProfile) => {
		if (newProfile) {
			itemStore.setPosProfile(newProfile)
		}
	},
	{ immediate: true },
)

// Reset to page 1 when filtered items meaningfully change (group switch, search, etc.)
// Skip reset when the change is from pagination navigation (fetchPage)
watch(
	filteredItems,
	(newItems) => {
		if (!newItems) {
			focusedItemIndex.value = -1
			return
		}

		// Lightweight signature to detect actual list changes (avoid O(n) join on every update)
		const firstCode = newItems[0]?.item_code || ""
		const lastCode = newItems[newItems.length - 1]?.item_code || ""
		const signature = `${newItems.length}:${firstCode}:${lastCode}`
		const hasListChanged = signature !== lastFilterSignature.value

		if (hasListChanged || skipPageReset.value) {
			focusedItemIndex.value = -1
			renderLimit.value = RENDER_STEP
			catsCollapsed.value = false
			if (itemsScroller.value) itemsScroller.value.scrollTop = 0
		}

		// Skip page reset for pagination-driven changes
		if (skipPageReset.value) {
			skipPageReset.value = false
			lastFilterSignature.value = signature
			return
		}

		if (hasListChanged) {
			currentPage.value = 1
			lastFilterSignature.value = signature
		}
	},
	{ immediate: false },
)

// Draws the next items near the end; on the phone the group pictures fold away while scrolling down
const catsCollapsed = ref(false)
const handleScrollRAF = throttleRAF(() => {
	const el = itemsScroller.value
	if (!el) return
	const hidden = el.scrollHeight - el.clientHeight
	if (hidden - el.scrollTop < 800 && renderLimit.value < displayedItems.value.length) {
		renderLimit.value += RENDER_STEP
	}
	if (!isMobile.value) return
	if (!catsCollapsed.value && el.scrollTop > 72 && hidden > 260) catsCollapsed.value = true
	else if (catsCollapsed.value && el.scrollTop < 8) catsCollapsed.value = false
})

function handleScroll(event) {
	handleScrollRAF(event)
}

const getColumnsCount = () => {
	if (!itemsScroller.value) return 1
	return getComputedStyle(itemsScroller.value).gridTemplateColumns.split(" ").length || 1
}

const scrollFocusedItemIntoView = (() => {
	let rafId = null
	return () => {
		// The item may be further down than what is drawn so far
		if (focusedItemIndex.value >= renderLimit.value) {
			renderLimit.value = focusedItemIndex.value + RENDER_STEP
		}
		nextTick(() => {
			if (rafId) cancelAnimationFrame(rafId)
			rafId = requestAnimationFrame(() => {
				const container = itemsScroller.value
				if (!container) return

				const itemElement = container.querySelector(
					`[data-item-index="${focusedItemIndex.value}"]`,
				)
				if (!itemElement) return

				itemElement.scrollIntoView({ block: "nearest", inline: "nearest" })
			})
		})
	}
})()

function adjustFocusedItemQty(adjustment) {
	adjustItemQty(displayedItems.value[focusedItemIndex.value], adjustment)
}

// − and + on the phone cards
function stepItem(itemCode, adjustment) {
	adjustItemQty(
		displayedItems.value.find((i) => i.item_code === itemCode),
		adjustment,
	)
}

function adjustItemQty(focusedItem, adjustment) {
	if (!focusedItem) return
	if (priceMode.value) {
		selectItem(focusedItem)
		return
	}

	const cartItem = cartItemMap.value.get(focusedItem.item_code)
	if (cartItem) {
		const currentQty = cartItem.qty || cartItem.quantity || 0
		const newQty = Math.max(0, currentQty + adjustment)
		if (newQty === 0) {
			cartStore.removeItem(focusedItem.item_code, cartItem.uom)
		} else {
			try {
				cartStore.updateItemQuantity(
					focusedItem.item_code,
					newQty,
					cartItem.uom,
				)
			} catch (error) {
				showError(error.message || __("Failed to update quantity"))
			}
		}
	} else if (adjustment > 0) {
		selectItem(focusedItem)
	}
}

function navigateItemGroups(direction) {
	const totalOptions = activeFilterOptions.value.length
	let currentIndex = -1 // -1 represents 'All'

	if (activeFilterValue.value) {
		currentIndex = activeFilterOptions.value.findIndex(
			(opt) => opt.value === activeFilterValue.value,
		)
	}

	let nextIndex = currentIndex + direction
	if (nextIndex < -1) {
		nextIndex = totalOptions - 1
	} else if (nextIndex >= totalOptions) {
		nextIndex = -1
	}

	if (nextIndex === -1) {
		handleAllFilterClick()
	} else {
		handleFilterClick(activeFilterOptions.value[nextIndex].value)
	}

	// Reset focus when group changes
	focusedItemIndex.value = -1

	// Scroll active item group button into view smoothly
	nextTick(() => {
		requestAnimationFrame(() => {
			const activeBtn = catsRef.value?.querySelector('[aria-selected="true"]')
			activeBtn?.scrollIntoView({ block: "nearest", inline: "nearest" })
		})
	})
}

function handleInputKeyDown(event) {
	if (event.key === "ArrowDown") {
		event.preventDefault()
		event.stopPropagation()
		if (displayedItems.value.length > 0) {
			focusedItemIndex.value = 0
			scrollFocusedItemIntoView()
			if (searchInputRef.value) {
				searchInputRef.value.blur()
			}
		}
		return
	}

	if (event.key === "Escape") {
		event.preventDefault()
		event.stopPropagation()
		if (priceMode.value && !searchTerm.value) togglePriceMode(false)
		clearSearchAndResetInput()
		focusedItemIndex.value = -1
		return
	}

	handleKeyDown(event)
}

const cartItemMap = computed(() => {
	const map = new Map()
	if (props.cartItems) {
		for (const item of props.cartItems) {
			map.set(item.item_code, item)
		}
	}
	return map
})

function getCartItemQty(itemCode) {
	const item = cartItemMap.value.get(itemCode)
	return item ? item.qty || item.quantity || 0 : 0
}

function removeFocusedItemFromCart() {
	const focusedItem = displayedItems.value[focusedItemIndex.value]
	if (!focusedItem) return

	const cartItem = cartItemMap.value.get(focusedItem.item_code)
	if (!cartItem) return

	cartStore.removeItem(focusedItem.item_code, cartItem.uom)
}

function setFocusedItemQty(qty) {
	const focusedItem = displayedItems.value[focusedItemIndex.value]
	if (!focusedItem) return
	if (priceMode.value) {
		selectItem(focusedItem)
		return
	}

	const cartItem = cartItemMap.value.get(focusedItem.item_code)
	if (cartItem) {
		try {
			cartStore.updateItemQuantity(focusedItem.item_code, qty, cartItem.uom)
		} catch (error) {
			showError(error.message || __("Failed to update quantity"))
		}
	} else {
		// Route through the same flow as mouse click (POSSale.handleItemSelected)
		emit("item-selected", focusedItem, false, qty)
	}
}

function getNavElements(type) {
	return Array.from(document.querySelectorAll(`[data-nav="${type}"]`)).filter(
		(el) => !el.disabled && el.offsetParent !== null,
	)
}

function handleNavigationKeys(event) {
	const activeEl = document.activeElement
	if (!activeEl) return

	const navType = activeEl.getAttribute("data-nav")
	const isRtlLayout = typeof document !== "undefined" && document.documentElement.dir === "rtl"

	// 1. FILTERS ZONE
	if (navType === "filter") {
		const elements = getNavElements("filter")
		const index = elements.indexOf(activeEl)

		if (event.key === "ArrowRight") {
			event.preventDefault()
			const nextEl = isRtlLayout
				? (elements[index - 1] || elements[elements.length - 1])
				: (elements[index + 1] || elements[0])
			nextEl?.focus()
		} else if (event.key === "ArrowLeft") {
			event.preventDefault()
			const prevEl = isRtlLayout
				? (elements[index + 1] || elements[0])
				: (elements[index - 1] || elements[elements.length - 1])
			prevEl?.focus()
		} else if (event.key === "ArrowDown") {
			event.preventDefault()
			// The groups row sits between the search field and the items
			if (displayedItems.value.length > 0) {
				focusedItemIndex.value = 0
				scrollFocusedItemIntoView()
				activeEl.blur()
			}
		} else if (event.key === "ArrowUp") {
			event.preventDefault()
			searchInputRef.value?.focus()
		}
		return
	}

	// 2. SEARCH BAR ZONE
	if (navType === "search-bar") {
		const elements = getNavElements("search-bar")
		const index = elements.indexOf(activeEl)

		if (event.key === "ArrowRight") {
			// If in search input, only move focus if cursor is at the end (or start in RTL)
			if (activeEl.id === "item-search") {
				const isAtEnd = isRtlLayout
					? activeEl.selectionStart === 0
					: activeEl.selectionEnd === activeEl.value.length
				if (!isAtEnd) return
			}
			event.preventDefault()
			const nextEl = isRtlLayout ? elements[index - 1] : elements[index + 1]
			nextEl?.focus()
		} else if (event.key === "ArrowLeft") {
			// If in search input, only move focus if cursor is at the start (or end in RTL)
			if (activeEl.id === "item-search") {
				const isAtStart = isRtlLayout
					? activeEl.selectionEnd === activeEl.value.length
					: activeEl.selectionStart === 0
				if (!isAtStart) return
			}
			event.preventDefault()
			const prevEl = isRtlLayout ? elements[index + 1] : elements[index - 1]
			prevEl?.focus()
		} else if (event.key === "ArrowUp") {
			event.preventDefault()
			// Focus active or first filter tab
			const filters = getNavElements("filter")
			const activeFilter =
				filters.find((el) => el.getAttribute("aria-selected") === "true") || filters[0]
			activeFilter?.focus()
		} else if (event.key === "ArrowDown") {
			event.preventDefault()
			// Move focus to items list if available
			if (displayedItems.value.length > 0) {
				focusedItemIndex.value = 0
				scrollFocusedItemIntoView()
				activeEl.blur()
			}
		}
		return
	}

	// 3. PAGINATION ZONE
	if (navType === "pagination") {
		const elements = getNavElements("pagination")
		const index = elements.indexOf(activeEl)

		if (event.key === "ArrowRight") {
			event.preventDefault()
			const nextEl = isRtlLayout
				? (elements[index - 1] || elements[elements.length - 1])
				: (elements[index + 1] || elements[0])
			nextEl?.focus()
		} else if (event.key === "ArrowLeft") {
			event.preventDefault()
			const prevEl = isRtlLayout
				? (elements[index + 1] || elements[0])
				: (elements[index - 1] || elements[elements.length - 1])
			prevEl?.focus()
		} else if (event.key === "ArrowUp") {
			event.preventDefault()
			// Focus the bottom item in the list
			if (displayedItems.value.length > 0) {
				focusedItemIndex.value = displayedItems.value.length - 1
				scrollFocusedItemIntoView()
				activeEl.blur()
			}
		}
		return
	}
}

function handleCustomerSearchActive() {
	focusedItemIndex.value = -1
}

function handleGlobalKeyDown(event) {
	// Also covers dialogs that do not register in useDialogState and full-area pages
	if (isAnyDialogOpen.value || document.querySelector(".dlg-overlay, .pagex")) return

	// Physical key, so Alt shortcuts also work with an Arabic keyboard layout
	const altKey = event.altKey ? (/^Key([A-Z])$/.exec(event.code)?.[1] || event.key).toLowerCase() : ""

	// Alt + Q or F4: Reset focused items selection when moving to Quick Actions
	if ((altKey === "q") || event.key === "F4") {
		focusedItemIndex.value = -1
	}

	// Alt + G or F7: Reset focused items selection when focusing cart items list
	if ((altKey === "g") || event.key === "F7") {
		focusedItemIndex.value = -1
	}

	if (showSortDropdown.value) {
		const totalOptions = 1 + sortOptions.value.length
		if (event.key === "ArrowDown") {
			event.preventDefault()
			focusedSortIndex.value = (focusedSortIndex.value + 1) % totalOptions
			return
		}
		if (event.key === "ArrowUp") {
			event.preventDefault()
			focusedSortIndex.value =
				(focusedSortIndex.value - 1 + totalOptions) % totalOptions
			return
		}
		if (event.key === "Escape") {
			event.preventDefault()
			showSortDropdown.value = false
			focusSearchInput()
			return
		}
		if (event.key === "Enter") {
			if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
			event.preventDefault()
			const idx = focusedSortIndex.value
			if (idx === 0) {
				handleSortToggle(null)
			} else if (idx > 0 && idx <= sortOptions.value.length) {
				handleSortToggle(sortOptions.value[idx - 1].field)
			}
			return
		}
		if (event.key === "Tab") {
			showSortDropdown.value = false
			return
		}
	}

	const activeEl = document.activeElement
	const isSearchFocused = activeEl && activeEl.id === "item-search"
	const isTyping =
		activeEl &&
		((activeEl.tagName === "INPUT" && !isSearchFocused) ||
			activeEl.tagName === "TEXTAREA" ||
			activeEl.isContentEditable)

	// Alt + S or F2: Focus Search input
	if ((altKey === "s") || event.key === "F2") {
		event.preventDefault()
		focusedItemIndex.value = -1
		focusSearchInput()
		return
	}

	// Alt + I: Focus items (F3 opens the invoices screen, see POSSale)
	if (altKey === "i") {
		event.preventDefault()
		if (displayedItems.value.length > 0) {
			focusedItemIndex.value = 0
			// Blur active quick action if any
			const currentActive = document.activeElement
			if (
				currentActive &&
				currentActive.getAttribute("data-nav") === "quick-action"
			) {
				currentActive.blur()
			}
			scrollFocusedItemIntoView()
			if (isSearchFocused && searchInputRef.value) {
				searchInputRef.value.blur()
			}
		}
		return
	}

	// Alt + B: Toggle barcode scanner
	if (altKey === "b") {
		event.preventDefault()
		toggleBarcodeScanner()
		return
	}

	// Alt + A: Toggle auto-add
	if (altKey === "a") {
		event.preventDefault()
		toggleAutoAdd()
		return
	}

	// Alt + V: Toggle view mode
	if (altKey === "v") {
		event.preventDefault()
		const keys = isMobile.value ? ["list", "medium"] : ["list", "small", "medium"]
		setViewMode(keys[(keys.indexOf(view.value) + 1) % keys.length])
		return
	}

	// Alt + F: Price check mode
	if (altKey === "f") {
		event.preventDefault()
		togglePriceMode()
		return
	}

	// Alt + O: Toggle sort dropdown
	if (altKey === "o") {
		event.preventDefault()
		toggleSortDropdown()
		return
	}

	// Escape: Blur items focus and focus search
	if (event.key === "Escape") {
		if (focusedItemIndex.value >= 0) {
			event.preventDefault()
			focusedItemIndex.value = -1
			focusSearchInput()
		} else if (priceMode.value) {
			event.preventDefault()
			togglePriceMode(false)
		}
		return
	}

	// If typing in another input, do not intercept following keys
	if (isTyping || activeEl?.tagName === "SELECT") {
		dropPendingKeys()
		return
	}

	// No field has focus: the key is either a shortcut or the start of a barcode scan
	if (isSearchFocused) dropPendingKeys()
	else if (catchScan(event)) return

	// Spatial navigation for filter buttons, search bar buttons, and pagination buttons
	if (
		["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key) &&
		activeEl &&
		activeEl.getAttribute("data-nav")
	) {
		handleNavigationKeys(event)
		return
	}

	// Navigation keys when item results are navigated:
	if (focusedItemIndex.value >= 0 && !isSearchFocused) {
		if (
			["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)
		) {
			event.preventDefault()
			const len = displayedItems.value.length
			if (len === 0) return

			if (view.value === "list") {
				if (event.key === "ArrowDown") {
					if (focusedItemIndex.value === len - 1) {
						// Focus pagination if available
						const paginationBtns = getNavElements("pagination")
						if (paginationBtns.length > 0) {
							focusedItemIndex.value = -1
							paginationBtns[0].focus()
						}
					} else {
						focusedItemIndex.value = Math.min(
							len - 1,
							focusedItemIndex.value + 1,
						)
					}
				} else if (event.key === "ArrowUp") {
					if (focusedItemIndex.value === 0) {
						focusedItemIndex.value = -1
						focusSearchInput()
					} else {
						focusedItemIndex.value = Math.max(0, focusedItemIndex.value - 1)
					}
				}
			} else {
				const cols = getColumnsCount()
				const isRtlLayout = typeof document !== "undefined" && document.documentElement.dir === "rtl"
				if (event.key === "ArrowRight") {
					focusedItemIndex.value = isRtlLayout
						? Math.max(0, focusedItemIndex.value - 1)
						: Math.min(len - 1, focusedItemIndex.value + 1)
				} else if (event.key === "ArrowLeft") {
					focusedItemIndex.value = isRtlLayout
						? Math.min(len - 1, focusedItemIndex.value + 1)
						: Math.max(0, focusedItemIndex.value - 1)
				} else if (event.key === "ArrowDown") {
					if (focusedItemIndex.value + cols >= len) {
						// Focus pagination if available
						const paginationBtns = getNavElements("pagination")
						if (paginationBtns.length > 0) {
							focusedItemIndex.value = -1
							paginationBtns[0].focus()
						}
					} else {
						focusedItemIndex.value = Math.min(
							len - 1,
							focusedItemIndex.value + cols,
						)
					}
				} else if (event.key === "ArrowUp") {
					if (focusedItemIndex.value - cols < 0) {
						focusedItemIndex.value = -1
						focusSearchInput()
					} else {
						focusedItemIndex.value = Math.max(0, focusedItemIndex.value - cols)
					}
				}
			}
			scrollFocusedItemIntoView()
			return
		}

		if (event.key === "Enter") {
			if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
			event.preventDefault()
			const item = displayedItems.value[focusedItemIndex.value]
			if (item) {
				selectItem(item)
			}
			return
		}

		if (event.key === "+" || event.key === "=") {
			event.preventDefault()
			adjustFocusedItemQty(1)
			return
		}
		if (event.key === "-") {
			event.preventDefault()
			adjustFocusedItemQty(-1)
			return
		}
	}

	if (event.key === "[" || event.key === "]") {
		event.preventDefault()
		navigateItemGroups(event.key === "]" ? 1 : -1)
	}
}

// ---- Scan with no field focused ----
// A scanner types much faster than a hand. The first character waits a moment: if another
// one follows at once it is a scan and goes to the search field, else it is the shortcut.
const SCAN_GAP_MS = 100
let pendingKey = ""
let pendingTimer = null

function dropPendingKeys() {
	clearTimeout(pendingTimer)
	pendingKey = ""
}

/** Returns true when the key was taken: held back, or sent to the search field. */
function catchScan(event) {
	if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return false
	const isChar = event.key.length === 1

	if (pendingKey) {
		if (event.key === "Shift") return false
		const first = pendingKey
		dropPendingKeys()
		const input = searchInputRef.value
		if ((isChar || event.key === "Enter") && input) {
			event.preventDefault()
			input.focus() // The rest of the scan is typed straight into the field
			input.value = isChar ? first + event.key : first
			input.dispatchEvent(new Event("input", { bubbles: true }))
			if (!isChar) handleKeyDown(event)
			return true
		}
		runCardKey(first)
		return false
	}

	// Held keys, space (presses the focused button) and + - = are never the start of a scan
	if (!isChar || event.repeat || " +-=".includes(event.key)) return false
	// Only a key with a job here is held back; the cart panel may still use the others
	const isShortcut = "[]".includes(event.key) || (focusedItemIndex.value >= 0 && /^[0-9]$/.test(event.key))
	if (isShortcut) event.preventDefault()
	pendingKey = event.key
	pendingTimer = setTimeout(() => {
		const key = pendingKey
		pendingKey = ""
		if (!isAnyDialogOpen.value) runCardKey(key)
	}, SCAN_GAP_MS)
	return isShortcut
}

function runCardKey(key) {
	if (key === "[" || key === "]") {
		navigateItemGroups(key === "]" ? 1 : -1)
	} else if (focusedItemIndex.value >= 0 && /^[0-9]$/.test(key)) {
		if (key === "0") removeFocusedItemFromCart()
		else setFocusedItemQty(Number(key))
	}
}

let catsObserver = null

onMounted(() => {
	// Items are now loaded automatically by setPosProfile() in the watcher
	// This ensures item group filters are loaded BEFORE fetching items

	// Shows the arrows and the fade only on the side that has more groups
	catsObserver = new ResizeObserver(updateCatsEdge)
	catsObserver.observe(catsRef.value)

	// Add click outside listener for sort dropdown
	document.addEventListener("click", handleClickOutside)

	// Add global keydown listener for keyboard shortcuts
	window.addEventListener("keydown", handleGlobalKeyDown)
	window.addEventListener("pos-next:customer-search-active", handleCustomerSearchActive)

	// Reset focused item index when any quick action card gets focus or is clicked
	document.addEventListener("focusin", handleQuickActionFocus)
	document.addEventListener("mousedown", handleQuickActionFocus)

	// Autofocus item search on POS load
	nextTick(() => {
		if (!isAnyDialogOpen.value) focusSearchInput()
	})
})

onUnmounted(() => {
	// Cleanup background sync when component unmounts
	itemStore.cleanup()

	catsObserver?.disconnect()

	// Clear handlers and timers
	cardHandlers.clear()
	clearLongPress()
	cleanupSearchInput()
	dropPendingKeys()

	// Remove click outside listener for sort dropdown
	document.removeEventListener("click", handleClickOutside)

	// Remove global keydown listener
	window.removeEventListener("keydown", handleGlobalKeyDown)
	window.removeEventListener("pos-next:customer-search-active", handleCustomerSearchActive)

	// Remove global quick action listeners
	document.removeEventListener("focusin", handleQuickActionFocus)
	document.removeEventListener("mousedown", handleQuickActionFocus)
})

// One set of handlers per item code: redrawing the cards creates no new functions
const cardHandlers = new Map()

function cardEvents(itemCode) {
	let events = cardHandlers.get(itemCode)
	if (!events) {
		const tap = createOptimizedClickHandler(() => handleItemClick(itemCode), { feedback: true })
		const itemNow = () => displayedItems.value.find((i) => i.item_code === itemCode)
		events = {
			touchstartPassive: tap.touchstart,
			touchmovePassive: tap.touchmove,
			touchend: tap.touchend,
			click: tap.click,
			mousedown: () =>
				focusItemForKeyboard(displayedItems.value.findIndex((i) => i.item_code === itemCode)),
			pointerdown: (event) => {
				itemHandledByLongPress = false
				if (event.button === 0) onLongPressStart(itemNow())
			},
			pointerup: clearLongPress,
			pointercancel: clearLongPress,
			pointerleave: clearLongPress,
			// Right click, or the long press of an Android browser
			contextmenu: (event) => {
				event.preventDefault()
				const item = itemNow()
				if (!itemHandledByLongPress && canLookUpStock(item)) showWarehouseAvailability(item)
			},
		}
		cardHandlers.set(itemCode, events)
	}
	return events
}

function focusItemForKeyboard(index) {
	focusedItemIndex.value = index
	if (searchInputRef.value) searchInputRef.value.blur()
	// Blur active quick action if any
	const currentActive = document.activeElement
	if (
		currentActive &&
		currentActive.getAttribute("data-nav") === "quick-action"
	) {
		currentActive.blur()
	}
	nextTick(() => {
		scrollFocusedItemIntoView()
	})
}

function handleQuickActionFocus(event) {
	const activeEl = event.target
	if (
		activeEl &&
		activeEl.getAttribute &&
		activeEl.getAttribute("data-nav") === "quick-action"
	) {
		focusedItemIndex.value = -1
	}
	// Working in the cart: keys no longer belong to the last item card
	if (event.type === "mousedown" && activeEl?.closest?.(".tk")) {
		focusedItemIndex.value = -1
	}
}

// Short tap = select item (with validation), long press = stock in all warehouses
let longPressTimer = null
let itemHandledByLongPress = false // The tap that ends a long press must not add the item

function canLookUpStock(item) {
	if (!item || !(item.is_stock_item || item.is_bundle)) return false
	return (
		(item.actual_qty ?? item.stock_qty ?? 0) <= 0 ||
		(!item.has_variants && !settingsStore.hideQuantity)
	)
}

function onLongPressStart(item) {
	clearTimeout(longPressTimer)
	if (!canLookUpStock(item)) return
	longPressTimer = setTimeout(() => {
		itemHandledByLongPress = true
		showWarehouseAvailability(item)
	}, 500)
}

function clearLongPress() {
	clearTimeout(longPressTimer)
	longPressTimer = null
}

/**
 * Validates stock and emits item-selected if valid
 * @param {Object} item - Item to select
 * @param {boolean} autoAdd - Auto-add flag for barcode scanning
 * @returns {boolean} - True if item was emitted, false if blocked
 */
function selectItem(item, autoAdd = false) {
	if (!item) return false

	if (priceMode.value) {
		priceItem.value = item
		return true
	}

	// Early out-of-stock guard — full qty validation happens in cartStore.addItem()
	if (
		!item.has_variants &&
		settingsStore.shouldEnforceStockValidation() &&
		shouldValidateItemStock(item)
	) {
		const qty = item.actual_qty ?? item.stock_qty ?? 0
		if (qty <= 0) {
			showError(
				__('"{0}" is out of stock in warehouse "{1}".', [
					item.item_name,
					item.warehouse || "",
				]),
			)

			return false
		}
	}

	emit("item-selected", item, autoAdd)

	return true
}

function handleItemClick(itemCode) {
	// Skip if already handled by long press handler (prevents double-add)
	if (itemHandledByLongPress) {
		itemHandledByLongPress = false
		return
	}
	const item = filteredItems.value.find((i) => i.item_code === itemCode)
	selectItem(item)
}

// ---- Cards ----

const currencySymbol = computed(() => getCurrencySymbol(props.currency))

function formatPrice(amount) {
	const value = Number.parseFloat(amount || 0)
	return formatCurrencyNumber(
		value,
		undefined,
		Number.isInteger(value) ? 0 : settingsStore.decimalPrecision,
	)
}

function uomOf(item) {
	return item.uom || item.stock_uom || __("Nos", null, "UOM")
}

function formatQty(qty) {
	return qty > 0 ? String(Math.round(qty * 1000) / 1000) : ""
}

/** What the card says about stock: "210 bag", "4 left" or "Sold out" */
function stockLabel(item) {
	const qty = Math.floor(getStockQtyToShow(item))
	const free = item.actual_qty ?? item.stock_qty ?? 0
	const soldOut =
		qty <= 0 &&
		!item.has_variants &&
		settingsStore.shouldEnforceStockValidation() &&
		shouldValidateItemStock(item)
	const visible =
		(item.is_stock_item || item.is_bundle) && !item.has_variants && !settingsStore.hideQuantity

	if (soldOut) return { qty, soldOut, tone: "is-out", text: SOLD_OUT }
	if (!visible) return { qty, soldOut, tone: "", text: "" }
	return {
		qty,
		soldOut,
		tone: qty <= 0 ? "is-out" : free <= 10 ? "is-low" : "",
		text: qty > 0 && qty <= 10 ? __("{0} left", [qty]) : `${qty} ${item.stock_uom || uomOf(item)}`,
	}
}

const cardClass = computed(() => (view.value === "small" ? "ism" : "imd"))
const viewKey = computed(() => `${view.value}|${settingsStore.hideImages}|${settingsStore.hideQuantity}|${props.currency}`)
const hasSub = computed(() => settingsStore.displayItemCode || settingsStore.displayBarcode)

// Plain values for the template. `memo` lists everything a card shows, so adding an
// item to the cart redraws that card only (v-memo).
const cards = computed(() =>
	displayedItems.value.slice(0, renderLimit.value).map((item) => {
		const cartItem = cartItemMap.value.get(item.item_code)
		const qty = formatQty(getCartItemQty(item.item_code))
		const { soldOut, tone, text } = stockLabel(item)
		const uom = uomOf(item)
		const card = {
			code: item.item_code,
			name: item.item_name,
			image: item.image,
			sub: [
				item.attributes && Object.values(item.attributes).join(" / "),
				settingsStore.displayItemCode && item.item_code,
				settingsStore.displayBarcode && item.barcode,
			]
				.filter(Boolean)
				.join(" · "),
			price: formatPrice(item.rate || item.price_list_rate),
			// The unit is named beside the price when the stock text does not say it
			per: !text || (item.stock_uom && item.stock_uom !== uom) ? ` / ${uom}` : "",
			stock: text,
			tone,
			soldOut,
			qty,
			// Serial numbers, weighed and price-barcode lines are not counted by one
			step:
				qty !== "" &&
				!item.has_serial_no &&
				!cartItem.is_resolved_barcode &&
				Number.isInteger(Number(qty)),
		}
		card.memo = [
			card.name, card.image, card.sub, card.price, card.per,
			card.stock, card.tone, card.soldOut, card.qty, card.step,
		]
		return card
	}),
)

// Vue does not refresh v-memo cards when their list is removed and shown again (an empty
// moment while searching, another view): they would keep an old count. A new number redraws them.
const listRun = ref(0)
watch([() => cards.value.length === 0, view, isMobile], () => {
	listRun.value++
})

const showFoot = computed(
	() =>
		totalPages.value > 1 ||
		cacheSyncing.value ||
		loadingMore.value ||
		(Boolean(searchTerm.value) && filteredItems.value.length > 0),
)

// ---- Price check mode ----

const priceUnits = computed(() =>
	(priceItem.value?.item_uoms || [])
		.filter((u) => u.uom !== uomOf(priceItem.value))
		.map((u) => ({
			uom: u.uom,
			factor: u.conversion_factor,
			price:
				priceItem.value.uom_prices?.[u.uom] ||
				(priceItem.value.rate || 0) * u.conversion_factor,
		})),
)
const priceStock = computed(() => {
	const item = priceItem.value
	if (!item || settingsStore.hideQuantity || item.has_variants) return null
	return item.is_stock_item || item.is_bundle ? stockLabel(item) : null
})

function togglePriceMode(on = !priceMode.value) {
	priceMode.value = on
	priceItem.value = null
	focusSearchInput()
}

function addPriceItem() {
	const item = priceItem.value
	togglePriceMode(false)
	selectItem(item)
}

function clearSearchByButton() {
	clearSearchAndResetInput()
	focusSearchInput()
}

// ---- Groups row ----

const catsRef = ref(null)
const catsHasNext = ref(false)
const catsHasPrev = ref(false)

function updateCatsEdge() {
	const el = catsRef.value
	if (!el) return
	const at = Math.abs(el.scrollLeft)
	catsHasPrev.value = at > 2
	catsHasNext.value = at + el.clientWidth < el.scrollWidth - 2
}

function scrollCats(direction) {
	const el = catsRef.value
	const sign = document.documentElement.dir === "rtl" ? -1 : 1
	el.scrollBy({ left: direction * sign * el.clientWidth * 0.7, behavior: "smooth" })
}

watch(filterTabs, () => nextTick(updateCatsEdge))

// Show warehouse availability dialog
function showWarehouseAvailability(item) {
	warehouseDialogItem.value = {
		itemCode: item.item_code,
		itemName: item.item_name,
		uom: item.uom || item.stock_uom || "Nos",
		company: settingsStore.company,
	}
	showWarehouseDialog.value = true
}

// Expose methods for parent component
defineExpose({
	loadItems: () => itemStore.loadAllItems(props.posProfile),
	loadItemGroups: () => itemStore.loadItemGroups(),
	loadMoreItems: () => itemStore.loadMoreItems(),
	focusSearchInput,
})

function setViewMode(mode) {
	itemView.value = mode
}

function handleAllFilterClick() {
	if (isBrandSortActive.value) {
		itemStore.setSelectedBrand(null)
		return
	}
	itemStore.setSelectedItemGroup(null)
}

function handleFilterClick(value) {
	if (isBrandSortActive.value) {
		itemStore.setSelectedBrand(value)
		return
	}
	itemStore.setSelectedItemGroup(value)
}

// Pagination functions — each page fetches fresh data from server
function goToPage(page) {
	if (page >= 1 && page <= totalPages.value && page !== currentPage.value) {
		skipPageReset.value = true
		currentPage.value = page
		itemStore.fetchPage(page)
	}
}

function nextPage() {
	if (currentPage.value < totalPages.value) {
		skipPageReset.value = true
		currentPage.value++
		itemStore.fetchPage(currentPage.value)
	}
}

function previousPage() {
	if (currentPage.value > 1) {
		skipPageReset.value = true
		currentPage.value--
		itemStore.fetchPage(currentPage.value)
	}
}

function getPaginationRange() {
	const range = []
	const total = totalPages.value
	const current = currentPage.value
	const delta = 2 // Number of pages to show on each side of current page

	if (total <= 7) {
		// Show all pages if total is small
		for (let i = 1; i <= total; i++) {
			range.push(i)
		}
	} else {
		// Show smart range with ellipsis
		if (current <= 3) {
			for (let i = 1; i <= 5; i++) {
				range.push(i)
			}
		} else if (current >= total - 2) {
			for (let i = total - 4; i <= total; i++) {
				range.push(i)
			}
		} else {
			for (let i = current - delta; i <= current + delta; i++) {
				range.push(i)
			}
		}
	}

	return range
}

// Sort dropdown functions
function toggleSortDropdown() {
	showSortDropdown.value = !showSortDropdown.value
}

watch(showSortDropdown, (isOpen) => {
	if (isOpen) {
		if (!sortBy.value) {
			focusedSortIndex.value = 0
		} else {
			const idx = sortOptions.value.findIndex(
				(opt) => opt.field === sortBy.value,
			)
			focusedSortIndex.value = idx !== -1 ? idx + 1 : 0
		}
	} else {
		focusedSortIndex.value = -1
	}
})

function handleSortToggle(field) {
	if (!field) {
		// Clear sorting
		itemStore.clearSortFilter()
		showSortDropdown.value = false
		return
	}

	// If clicking the same field, toggle between asc/desc
	if (sortBy.value === field) {
		const newOrder = sortOrder.value === "asc" ? "desc" : "asc"
		itemStore.setSortFilter(field, newOrder)
	} else {
		// New field - start with ascending
		itemStore.setSortFilter(field, "asc")
	}
}

watch(sortBy, async (newSortBy, oldSortBy) => {
	if (newSortBy === "brand") {
		await itemStore.loadBrands()
		if (selectedItemGroup.value) {
			await itemStore.setSelectedItemGroup(null)
		}
		return
	}

	if (oldSortBy === "brand" && selectedBrand.value) {
		await itemStore.setSelectedBrand(null)
	}
})

function getSortLabel(sortByValue) {
	return (
		CONTEXT_SORT_OPTIONS[sortByValue]?.label ||
		BASE_SORT_OPTIONS.find((opt) => opt.field === sortByValue)?.label ||
		sortByValue
	)
}

// Close dropdown when clicking outside
function handleClickOutside(event) {
	if (showSortDropdown.value) {
		if (!sortWrapRef.value?.contains(event.target)) {
			showSortDropdown.value = false
		}
	}
}

</script>
