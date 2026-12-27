<template>
	<div class="inv-tools">
		<div class="docs-find">
			<label class="field">
				<WaIcon name="search" />
				<input
					ref="searchInput"
					v-model="store.searchTerm"
					type="search"
					autocomplete="off"
					:placeholder="__('Search by invoice number or customer...')"
					:aria-label="__('Search invoices...')"
				/>
				<button v-if="store.searchTerm" type="button" class="docs-x" :aria-label="__('Clear search')" @click="clearSearch">
					<WaIcon name="x" />
				</button>
				<kbd v-else class="kbd">/</kbd>
			</label>
			<button
				v-if="!searchOnly"
				type="button"
				class="btn"
				:class="{ 'is-on': showAdvanced || hasAdvancedFilters }"
				:aria-expanded="showAdvanced"
				@click="showAdvanced = !showAdvanced"
			>
				<WaIcon name="gear" /><span>{{ __('More') }}</span>
				<span v-if="hasAdvancedFilters" class="sy-dot num">{{ advancedFiltersCount }}</span>
			</button>
		</div>

		<template v-if="!searchOnly">
			<div class="docs-segs">
				<div class="seg inv-seg" role="group" :aria-label="__('Date')">
					<button
						v-for="preset in quickDates"
						:key="preset.value"
						type="button"
						:class="{ 'is-on': isDatePresetActive(preset.value) }"
						:aria-pressed="isDatePresetActive(preset.value)"
						@click="toggleDate(preset)"
					>{{ preset.label }}</button>
				</div>
				<div class="seg inv-seg" role="group" :aria-label="__('Status')">
					<button
						v-for="status in statusOptions"
						:key="status.value"
						type="button"
						:class="{ 'is-on': store.status === status.value }"
						:aria-pressed="store.status === status.value"
						@click="toggleStatus(status.value)"
					>{{ status.label }}</button>
				</div>
			</div>

			<div v-if="showAdvanced" class="docs-adv">
				<div class="docs-adv__f">
					<span class="inv-lbl">{{ __('Customer') }}</span>
					<AutocompleteSelect v-model="store.customer" :options="uniqueCustomers" :placeholder="__('Search customers...')" />
				</div>
				<div class="docs-adv__f">
					<span class="inv-lbl">{{ __('Product') }}</span>
					<AutocompleteSelect v-model="store.product" :options="uniqueProducts" :placeholder="__('Search products...')" />
				</div>
				<label class="docs-adv__f">
					<span class="inv-lbl">{{ __('From Date') }}</span>
					<span class="field"><input v-model="store.dateFrom" type="date" /></span>
				</label>
				<label class="docs-adv__f">
					<span class="inv-lbl">{{ __('To Date') }}</span>
					<span class="field"><input v-model="store.dateTo" type="date" /></span>
				</label>
				<div v-if="store.hasActiveFilters" class="docs-adv__save">
					<span class="field">
						<input
							v-model="saveFilterName"
							type="text"
							:placeholder="__('Save these filters as...')"
							:aria-label="__('Save these filters as...')"
							@keyup.enter="saveFilters"
						/>
					</span>
					<button type="button" class="btn" :disabled="!saveFilterName" @click="saveFilters">
						<WaIcon name="tick" /><span>{{ __('Save') }}</span>
					</button>
				</div>
				<div v-if="store.savedFilters.length > 0" class="docs-adv__saved">
					<span class="inv-lbl">{{ __('Saved Filters') }}</span>
					<span v-for="preset in store.savedFilters" :key="preset.name" class="docs-pill">
						<button type="button" @click="loadSavedFilter(preset.name)">{{ preset.name }}</button>
						<button type="button" :aria-label="`${__('Delete')} ${preset.name}`" @click="deleteSavedFilter(preset.name)">
							<WaIcon name="x" size="xs" />
						</button>
					</span>
				</div>
			</div>

			<div v-if="store.hasActiveFilters" class="docs-active">
				<!-- TranslatedHTML renders once: the key refreshes the numbers -->
				<TranslatedHTML
					:key="`${filterStats?.filtered}/${filterStats?.total}`"
					class="panel__note"
					:inner="__('&lt;strong&gt;{0}&lt;/strong&gt; of &lt;strong&gt;{1}&lt;/strong&gt; invoice(s)', [(filterStats?.filtered || 0), (filterStats?.total || 0)])"
				/>
				<span v-for="filter in store.filterSummary" :key="filter.type" class="docs-pill">
					<button type="button" :aria-label="`${__('Remove')} ${filter.label}`" @click="store.clearFilter(filter.type)">
						{{ filter.type === 'status' ? __(filter.label) : filter.label }}<WaIcon name="x" size="xs" />
					</button>
				</span>
				<button type="button" class="btn btn--ghost btn--sm" @click="store.clearAllFilters()">{{ __('Clear all') }}</button>
			</div>
		</template>
	</div>
</template>

<script setup>
import AutocompleteSelect from "@/components/common/AutocompleteSelect.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { useInvoiceFiltersStore } from "@/stores/invoiceFilters"
import { computed, ref } from "vue"
import TranslatedHTML from "../common/TranslatedHTML.vue"

defineProps({
	uniqueCustomers: {
		type: Array,
		default: () => [],
	},
	uniqueProducts: {
		type: Array,
		default: () => [],
	},
	filterStats: {
		type: Object,
		default: null,
	},
	/** Only the search field (lists without the other filters) */
	searchOnly: {
		type: Boolean,
		default: false,
	},
})

const store = useInvoiceFiltersStore()
const showAdvanced = ref(false)
const saveFilterName = ref("")
const searchInput = ref(null)

// Quick date presets (simplified)
const quickDates = [
	{ label: __("Today"), value: "today", action: () => store.setToday() },
	{
		label: __("Yesterday"),
		value: "yesterday",
		action: () => store.setYesterday(),
	},
	{ label: __("This Week"), value: "week", action: () => store.setThisWeek() },
	{ label: __("This Month"), value: "month", action: () => store.setThisMonth() },
]

// Status options (only show meaningful ones)
const statusOptions = [
	{ label: __("Paid"), value: "Paid" },
	{ label: __("Unpaid"), value: "Unpaid" },
	{ label: __("Partial"), value: "Partly Paid" },
	{ label: __("Overdue"), value: "Overdue" },
]

// Advanced filters (customer, product, custom date)
const hasAdvancedFilters = computed(() => {
	return !!(store.customer || store.product || (store.dateFrom && store.dateTo))
})

const advancedFiltersCount = computed(() => {
	let count = 0
	if (store.customer) count++
	if (store.product) count++
	if (store.dateFrom && store.dateTo) count++
	return count
})

function clearSearch() {
	store.searchTerm = ""
	searchInput.value?.focus()
}

function toggleDate(preset) {
	if (isDatePresetActive(preset.value)) store.clearFilter("date")
	else preset.action()
}

function toggleStatus(status) {
	if (store.status === status) {
		store.status = ""
	} else {
		store.status = status
	}
}

function isDatePresetActive(preset) {
	const today = new Date()
	today.setHours(0, 0, 0, 0)

	let fromDate, toDate

	switch (preset) {
		case "today":
			fromDate = toDate = formatDateForInput(today)
			break
		case "yesterday":
			const yesterday = new Date(today)
			yesterday.setDate(yesterday.getDate() - 1)
			fromDate = toDate = formatDateForInput(yesterday)
			break
		case "week":
			const weekStart = new Date(today)
			weekStart.setDate(today.getDate() - today.getDay())
			fromDate = formatDateForInput(weekStart)
			toDate = formatDateForInput(today)
			break
		case "month":
			const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
			fromDate = formatDateForInput(monthStart)
			toDate = formatDateForInput(today)
			break
		default:
			return false
	}

	return store.dateFrom === fromDate && store.dateTo === toDate
}

function formatDateForInput(date) {
	const year = date.getFullYear()
	const month = String(date.getMonth() + 1).padStart(2, "0")
	const day = String(date.getDate()).padStart(2, "0")
	return `${year}-${month}-${day}`
}

function saveFilters() {
	if (saveFilterName.value && store.hasActiveFilters) {
		store.saveCurrentFilters(saveFilterName.value)
		saveFilterName.value = ""
		showAdvanced.value = false
	}
}

function loadSavedFilter(name) {
	store.loadFilterPreset(name)
	showAdvanced.value = false
}

function deleteSavedFilter(name) {
	store.deleteFilterPreset(name)
}

defineExpose({ focus: () => searchInput.value?.focus({ preventScroll: true }) })
</script>
