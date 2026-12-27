<template>
	<div
		v-if="show"
		ref="page"
		class="pagex deskx docs pm"
		role="dialog"
		:aria-label="__('Promotion & Coupon Management')"
		tabindex="-1"
	>
		<header class="deskx__bar">
			<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Back')" @click="goBack">
				<WaIcon name="chevronEnd" class="desk-fwd desk-back" />
			</button>
			<div class="deskx__t">
				<h1>{{ __('Promotion & Coupon Management') }}</h1>
			</div>
		</header>

		<nav class="sy-tabs docs-tabs pm-tabs" role="tablist" :aria-label="__('Tabs')">
			<button type="button" role="tab" :aria-selected="activeTab === 'promotions'" @click="activeTab = 'promotions'">
				<WaIcon name="tag" />{{ __('Promotional Schemes') }}
			</button>
			<button type="button" role="tab" :aria-selected="activeTab === 'coupons'" @click="activeTab = 'coupons'">
				<WaIcon name="gift" />{{ __('Coupons') }}
			</button>
		</nav>

		<div v-if="activeTab === 'promotions'" class="inv">
			<section class="panel inv-list" :aria-label="__('Promotional Schemes')">
				<div class="inv-tools">
					<div class="docs-find">
						<label class="field">
							<WaIcon name="search" />
							<input v-model="searchQuery" type="search" :placeholder="__('Search promotions...')" :aria-label="__('Search promotions...')" />
						</label>
						<button type="button" class="btn btn--icon" :disabled="loading" :aria-label="__('Refresh')" :title="__('Refresh')" @click="loadPromotions">
							<WaIcon name="sync" :class="{ 'is-spin': loading }" />
						</button>
					</div>
					<SelectInput v-model="filterStatus" :options="statusOptions" :aria-label="__('Status')" />
					<button v-if="permissions.create" type="button" class="btn btn--pri" @click="handleCreateNew">
						<WaIcon name="plus" />{{ __('Create New Promotion') }}
					</button>
					<p v-else class="docs-note docs-note--wn"><WaIcon name="warn" />{{ __('Create permission required') }}</p>
				</div>

				<p v-if="loading && promotions.length === 0" class="docs-none" role="status">{{ __('Loading...') }}</p>
				<p v-else-if="filteredPromotions.length === 0" class="docs-none">{{ __('No promotions found') }}</p>
				<div v-else class="inv-rows">
					<button
						v-for="promotion in filteredPromotions"
						:key="promotion.name"
						type="button"
						:class="['pm-row', { 'is-on': selectedPromotion?.name === promotion.name }]"
						:aria-current="selectedPromotion?.name === promotion.name ? 'true' : undefined"
						@click="handleSelectPromotion(promotion)"
					>
						<span class="pm-row__t">
							<b>{{ promotion.name }}</b>
							<small>{{ translateApplyOn(promotion.apply_on) }} · {{ __('{0} items', [promotion.items_count || 0]) }}</small>
						</span>
						<span class="pm-row__e">
							<span :class="['badge', 'sbg--xs', getStatusTheme(promotion.status)]">{{ __(promotion.status || 'Active') }}</span>
							<small>
								<template v-if="promotion.source">{{ promotion.source === 'Pricing Rule' ? __('Rule') : __('Scheme') }} · </template>
								<span class="num">{{ promotion.valid_upto ? formatDate(promotion.valid_upto) : __('No expiry') }}</span>
							</small>
						</span>
					</button>
				</div>
			</section>

			<section class="panel inv-detail" :aria-label="detailTitle">
				<div v-if="!selectedPromotion && !isCreating" class="inv-empty">
					<WaIcon name="tag" size="lg" />
					<b>{{ __('Select a Promotion') }}</b>
					<p>
						{{ permissions.create
							? __('Choose a promotion from the list to view and edit, or create a new one to get started')
							: __("You don't have permission to create promotions") }}
					</p>
				</div>

				<template v-else>
					<header class="pm-head">
						<button type="button" class="btn btn--ghost btn--icon pm-back" :aria-label="__('Back')" @click="handleCancel">
							<WaIcon name="chevronEnd" class="desk-fwd desk-back" />
						</button>
						<h2>{{ detailTitle }}</h2>
						<span v-if="!isCreating && selectedPromotion?.source" class="badge badge--nf">
							{{ isPricingRule ? __('Pricing Rule') : __('Promotional Scheme') }}
						</span>
					</header>

					<form :id="formId" class="pm-form" @submit.prevent="handleSubmit">
						<p v-if="isPricingRule" class="docs-note docs-note--nf">
							<WaIcon name="info" />{{ __('Read-only: Edit in Back Office') }}
						</p>

						<fieldset class="pm-sec">
							<legend>{{ __('Basic Information') }}</legend>
							<div class="pm-grid">
								<label class="lf pm-wide">
									<span class="sd-l">{{ __('Promotion Name') }}<b class="py-req" aria-hidden="true">*</b></span>
									<span class="field"><input v-model="form.name" type="text" :disabled="!isCreating" :placeholder="__('e.g., Summer Sale 2025')" /></span>
								</label>
								<label class="lf">
									<span class="sd-l">{{ __('Valid From') }}</span>
									<span class="field"><input v-model="form.valid_from" type="date" :disabled="isPricingRule" /></span>
								</label>
								<label class="lf">
									<span class="sd-l">{{ __('Valid Until') }}</span>
									<span class="field"><input v-model="form.valid_upto" type="date" :disabled="isPricingRule" /></span>
								</label>
								<div class="lf">
									<span class="sd-l">{{ __('Apply On') }}<b class="py-req" aria-hidden="true">*</b></span>
									<SelectInput
										v-model="form.apply_on"
										:disabled="!isCreating || isPricingRule"
										:options="applyOnOptions"
										:placeholder="__('Select option')"
										:aria-label="__('Apply On')"
									/>
								</div>
							</div>
						</fieldset>

						<fieldset v-if="form.apply_on !== 'Transaction'" class="pm-sec">
							<legend>{{ __('Select {0}', [translateApplyOn(form.apply_on)]) }}<b class="py-req" aria-hidden="true">*</b></legend>
							<template v-if="isCreating">
								<SelectInput
									v-if="form.apply_on === 'Item Code'"
									v-model="selectedItemCode"
									:options="itemCodeOptions"
									:placeholder="__('Select Item')"
									:aria-label="__('Select Item')"
									:searchable="true"
									:search-placeholder="__('Search by name or code...')"
									:no-results-text="__('No items found')"
									:max-displayed="30"
									@change="addItemByCode"
								/>
								<SelectInput
									v-else-if="form.apply_on === 'Item Group'"
									v-model="selectedItemGroup"
									:options="itemGroupOptions"
									:placeholder="__('Select Item Group')"
									:aria-label="__('Select Item Group')"
									@change="addItemGroup"
								/>
								<SelectInput
									v-else-if="form.apply_on === 'Brand'"
									v-model="selectedBrand"
									:options="brandOptions"
									:placeholder="__('Select Brand')"
									:aria-label="__('Select Brand')"
									@change="addBrand"
								/>
							</template>
							<div v-if="form.items.length > 0" class="pm-chips">
								<span v-for="(item, index) in form.items" :key="index" class="py-chip">
									{{ item.item_name || item.item_code || item.item_group || item.brand }}
									<button v-if="isCreating" type="button" :aria-label="__('Remove')" @click="removeItem(index)"><WaIcon name="x" size="xs" /></button>
								</span>
								<button v-if="form.items.length > 1 && isCreating" type="button" class="btn btn--ghost btn--sm" @click="clearAllItems">
									{{ __('Clear All') }}
								</button>
							</div>
						</fieldset>

						<fieldset class="pm-sec">
							<legend>{{ __('Discount Details') }}<b class="py-req" aria-hidden="true">*</b></legend>
							<div class="seg pm-seg" role="group" :aria-label="__('Discount Type')">
								<button
									v-for="type in discountTypes"
									:key="type.value"
									type="button"
									:class="{ 'is-on': form.discount_type === type.value }"
									:aria-pressed="form.discount_type === type.value"
									:disabled="!isCreating"
									@click="form.discount_type = type.value"
								>
									{{ type.label }}
								</button>
							</div>
							<div class="pm-grid">
								<label v-if="form.discount_type !== 'free_item'" class="lf">
									<span class="sd-l">{{ form.discount_type === 'percentage' ? __('Discount (%)') : __('discount ({0})', [currency]) }}<b class="py-req" aria-hidden="true">*</b></span>
									<span class="field"><input v-model="form.discount_value" class="num" type="number" inputmode="decimal" min="0" step="any" placeholder="0" :disabled="isPricingRule" /></span>
								</label>
								<template v-else>
									<div class="lf pm-free">
										<span class="sd-l">{{ __('Free Item') }}<b class="py-req" aria-hidden="true">*</b></span>
										<span v-if="form.free_item" class="pm-chips">
											<span class="py-chip">
												{{ form.free_item }}
												<button v-if="!isPricingRule" type="button" :aria-label="__('Remove')" @click="form.free_item = ''"><WaIcon name="x" size="xs" /></button>
											</span>
										</span>
										<template v-else>
											<span class="field">
												<WaIcon name="search" />
												<input
													v-model="freeItemSearch"
													type="text"
													autocomplete="off"
													:disabled="isPricingRule"
													:placeholder="__('Search item... (min 2 characters)')"
													:aria-label="__('Free Item')"
													@keydown.enter.prevent
												/>
											</span>
											<div v-if="freeItemSearchResults.length > 0" class="pm-hits">
												<button v-for="item in freeItemSearchResults" :key="item.item_code" type="button" class="py-sp__opt" @click="selectFreeItem(item)">
													<span>{{ item.item_name }}</span><small class="num">{{ item.item_code }}</small>
												</button>
											</div>
										</template>
									</div>
									<label class="lf">
										<span class="sd-l">{{ __('Free Quantity') }}<b class="py-req" aria-hidden="true">*</b></span>
										<span class="field"><input v-model="form.free_qty" class="num" type="number" inputmode="decimal" min="0" step="any" placeholder="1" :disabled="isPricingRule" /></span>
									</label>
								</template>
								<label class="lf">
									<span class="sd-l">{{ __('Minimum Quantity') }}</span>
									<span class="field"><input v-model="form.min_qty" class="num" type="number" inputmode="decimal" min="0" step="any" placeholder="0" :disabled="isPricingRule" /></span>
								</label>
								<label class="lf">
									<span class="sd-l">{{ __('Maximum Quantity') }}</span>
									<span class="field"><input v-model="form.max_qty" class="num" type="number" inputmode="decimal" min="0" step="any" placeholder="0" :disabled="isPricingRule" /></span>
								</label>
								<label class="lf">
									<span class="sd-l">{{ __('Minimum Amount ({0})', [currency]) }}</span>
									<span class="field"><input v-model="form.min_amt" class="num" type="number" inputmode="decimal" min="0" step="any" placeholder="0" :disabled="isPricingRule" /></span>
								</label>
								<label class="lf">
									<span class="sd-l">{{ __('Maximum Amount ({0})', [currency]) }}</span>
									<span class="field"><input v-model="form.max_amt" class="num" type="number" inputmode="decimal" min="0" step="any" placeholder="0" :disabled="isPricingRule" /></span>
								</label>
							</div>
						</fieldset>
					</form>

					<footer class="inv-acts pm-acts">
						<template v-if="!isCreating && !isPricingRule">
							<button v-if="permissions.delete" type="button" class="btn btn--danger" @click="handleDelete(selectedPromotion)">
								<WaIcon name="trash" />{{ __('Delete') }}
							</button>
							<button v-if="permissions.write" type="button" class="btn" @click="handleToggle(selectedPromotion)">
								<WaIcon :name="isDisabled ? 'tick' : 'pause'" />{{ isDisabled ? __('Enable') : __('Disable') }}
							</button>
						</template>
						<button type="button" class="btn docs-end" @click="handleCancel">{{ isPricingRule ? __('Close') : __('Cancel') }}</button>
						<button
							v-if="!isPricingRule && (isCreating ? permissions.create : permissions.write)"
							type="submit"
							:form="formId"
							class="btn btn--pri"
							:disabled="loading"
						>
							<WaIcon name="check" />{{ isCreating ? __('Create') : __('Update') }}
						</button>
					</footer>
				</template>
			</section>
		</div>

		<CouponManagement
			v-if="activeTab === 'coupons'"
			ref="couponsRef"
			:company="company"
			:currency="currency"
			:permissions="permissions"
			@coupon-saved="handleCouponSaved"
		/>
	</div>

	<WaDialog v-model="showDeleteConfirm" :title="__('Delete Promotion')" class="py-confirm">
		<p>{{ __('Delete "{0}"?', [promotionToDelete?.name]) }}</p>
		<p class="panel__note">{{ __('This will also delete all associated pricing rules. This action cannot be undone.') }}</p>
		<template #foot>
			<button type="button" class="btn" data-autofocus @click="cancelDelete">{{ __('Cancel') }}</button>
			<button type="button" class="btn btn--danger" :disabled="loading" @click="confirmDelete">
				<WaIcon name="trash" />{{ __('Delete Promotion') }}
			</button>
		</template>
	</WaDialog>
</template>

<script setup>
import { usePOSPermissions } from "@/composables/usePermissions"
import { useToast } from "@/composables/useToast"
import { useItemSearchStore } from "@/stores/itemSearch"
import { DEFAULT_CURRENCY, DEFAULT_LOCALE } from "@/utils/currency"
import { __ } from "@/utils/translation"
import CouponManagement from "./CouponManagement.vue"
import SelectInput from "../common/SelectInput.vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { usePageLayer } from "@/components/invoices/docs"
import { createResource } from "frappe-ui"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"

// Use shared toast
const { showSuccess, showError, showWarning } = useToast()

// Permission checks
const { canCreatePromotion, canEditPromotion, canDeletePromotion } =
	usePOSPermissions()
const permissions = ref({
	create: true,
	write: true,
	delete: true,
})

const props = defineProps({
	modelValue: Boolean,
	posProfile: String,
	company: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
})

const emit = defineEmits(["update:modelValue", "promotion-saved"])

// Access cached items from the store
const itemSearchStore = useItemSearchStore()

const show = ref(props.modelValue)
const loading = ref(false)
const isCreating = ref(false)
const selectedPromotion = ref(null)
const showDeleteConfirm = ref(false)
const promotionToDelete = ref(null)
const activeTab = ref("promotions") // Tab state: 'promotions' or 'coupons'
const page = ref(null)
const couponsRef = ref(null)
const formId = "pos-promotion-form"

// List view state
const promotions = ref([])
const searchQuery = ref("")
const filterStatus = ref("all")

// Form state
const form = ref({
	name: "",
	company: props.company,
	apply_on: "Item Group",
	discount_type: "percentage",
	discount_value: 0,
	free_item: "",
	free_qty: 1,
	items: [],
	min_qty: 0,
	max_qty: 0,
	min_amt: 0,
	max_amt: 0,
	valid_from: "",
	valid_upto: "",
})

// Dropdown data
const itemGroups = ref([])
const brands = ref([])
const itemSearch = ref("")
const freeItemSearch = ref("")
const selectedItemGroup = ref("")
const selectedBrand = ref("")

// Discount types
const discountTypes = [
	{ value: "percentage", label: __("Percentage") },
	{ value: "amount", label: __("Fixed Amount") },
	{ value: "free_item", label: __("Free Item") },
]

const statusOptions = computed(() => [
	{ label: __("All Status"), value: "all" },
	{ label: __("Active Only"), value: "active" },
	{ label: __("Expired Only"), value: "expired" },
	{ label: __("Not Started"), value: "not_started" },
	{ label: __("Disabled Only"), value: "disabled" },
])

// Computed
const isPricingRule = computed(() => {
	return !isCreating.value && selectedPromotion.value?.source === "Pricing Rule"
})

const detailTitle = computed(() =>
	isCreating.value ? __("Create New Promotion") : selectedPromotion.value?.name || __("Edit Promotion"),
)

// The list is reloaded after enable/disable; the open promotion follows it
const isDisabled = computed(() =>
	Boolean((promotions.value.find((p) => p.name === selectedPromotion.value?.name) || selectedPromotion.value)?.disable),
)

const filteredPromotions = computed(() => {
	let filtered = promotions.value

	// Filter by search query
	if (searchQuery.value) {
		filtered = filtered.filter((p) =>
			p.name.toLowerCase().includes(searchQuery.value.toLowerCase()),
		)
	}

	// Filter by status
	if (filterStatus.value === "active") {
		filtered = filtered.filter((p) => p.status === "Active")
	} else if (filterStatus.value === "expired") {
		filtered = filtered.filter((p) => p.status === "Expired")
	} else if (filterStatus.value === "not_started") {
		filtered = filtered.filter((p) => p.status === "Not Started")
	} else if (filterStatus.value === "disabled") {
		filtered = filtered.filter((p) => p.status === "Disabled")
	}

	return filtered
})

// Computed: Filter cached items based on search term
const searchResults = computed(() => {
	if (!itemSearch.value || itemSearch.value.length < 2) {
		return []
	}

	const term = itemSearch.value.toLowerCase()
	const allItems = itemSearchStore.allItems || []

	// Filter items by search term
	const filtered = allItems.filter(
		(item) =>
			item.item_code?.toLowerCase().includes(term) ||
			item.item_name?.toLowerCase().includes(term) ||
			item.barcode?.toLowerCase().includes(term),
	)

	// Limit to 20 results for performance
	return filtered.slice(0, 20)
})

// Computed: Filter cached items for free item selection
const freeItemSearchResults = computed(() => {
	if (!freeItemSearch.value || freeItemSearch.value.length < 2) {
		return []
	}

	const term = freeItemSearch.value.toLowerCase()
	const allItems = itemSearchStore.allItems || []

	// Filter items by search term
	const filtered = allItems.filter(
		(item) =>
			item.item_code?.toLowerCase().includes(term) ||
			item.item_name?.toLowerCase().includes(term) ||
			item.barcode?.toLowerCase().includes(term),
	)

	// Limit to 20 results for performance
	return filtered.slice(0, 20)
})

// Single source of truth for apply_on configuration
// Used by both applyOnOptions dropdown and translateApplyOn function
const APPLY_ON_CONFIG = {
	'Item Code': { label: () => __('Specific Items') },
	'Item Group': { label: () => __('Item Groups') },
	'Brand': { label: () => __('Brands') },
	'Transaction': { label: () => __('Entire Transaction') }
}

// Computed: Options for Apply On dropdown
const applyOnOptions = computed(() =>
	Object.entries(APPLY_ON_CONFIG).map(([value, config]) => ({
		label: config.label(),
		value
	}))
)

// Computed: Options for Item Group dropdown
const itemGroupOptions = computed(() =>
	itemGroups.value.map(g => ({ label: g.name, value: g.name }))
)

// Computed: Options for Brand dropdown
const brandOptions = computed(() =>
	brands.value.map(b => ({ label: b.name, value: b.name }))
)

// Item Code selection
const selectedItemCode = ref("")

// Computed: Options for Item Code dropdown (searchable)
const itemCodeOptions = computed(() => {
	const allItems = itemSearchStore.allItems || []
	return allItems.map(item => ({
		label: item.item_name,
		value: item.item_code,
		subtitle: item.item_code
	}))
})

// Resources
const promotionsResource = createResource({
	url: "pos_next.api.promotions.get_promotions",
	makeParams() {
		return {
			pos_profile: props.posProfile,
			company: props.company,
			include_disabled: true,
		}
	},
	auto: false,
	onSuccess(data) {
		promotions.value = data || []
		loading.value = false
	},
})

const itemGroupsResource = createResource({
	url: "pos_next.api.promotions.get_item_groups",
	makeParams() {
		return { company: props.company }
	},
	auto: false,
	onSuccess(data) {
		itemGroups.value = data || []
	},
	onError(error) {
		console.error("Error loading item groups:", error)
		handleError(error, __("Failed to load item groups"))
	},
})

const brandsResource = createResource({
	url: "pos_next.api.promotions.get_brands",
	auto: false,
	onSuccess(data) {
		brands.value = data || []
	},
	onError(error) {
		console.error("Error loading brands:", error)
		handleError(error, __("Failed to load brands"))
	},
})

const savePromotionResource = createResource({
	url: "pos_next.api.promotions.create_promotion",
	makeParams() {
		return { data: JSON.stringify(form.value) }
	},
	auto: false,
	onSuccess(data) {
		loading.value = false
		const responseData = data?.message || data
		const successMessage =
			responseData?.message || __("Promotion created successfully")

		showSuccess(successMessage)
		emit("promotion-saved", responseData)
		loadPromotions()
		returnToList()
	},
	onError(error) {
		loading.value = false
		handleError(error, __('Failed to create promotion'))
	},
})

const updatePromotionResource = createResource({
	url: "pos_next.api.promotions.update_promotion",
	makeParams() {
		return {
			scheme_name: form.value.name,
			data: JSON.stringify({
				valid_from: form.value.valid_from,
				valid_upto: form.value.valid_upto,
				min_qty: form.value.min_qty,
				max_qty: form.value.max_qty,
				min_amt: form.value.min_amt,
				max_amt: form.value.max_amt,
				discount_value: form.value.discount_value,
				free_item: form.value.free_item,
				free_qty: form.value.free_qty,
			}),
		}
	},
	auto: false,
	onSuccess(data) {
		loading.value = false
		const responseData = data?.message || data
		const successMessage =
			responseData?.message || __("Promotion updated successfully")

		showSuccess(successMessage)
		loadPromotions()
		returnToList()
	},
	onError(error) {
		loading.value = false
		handleError(error, __("Failed to update promotion"))
	},
})

const toggleResource = createResource({
	url: "pos_next.api.promotions.toggle_promotion",
	auto: false,
	onSuccess() {
		showSuccess(__("Promotion status updated successfully"))
		loadPromotions()
	},
	onError(error) {
		handleError(error, __("Failed to update promotion status"))
	},
})

const deleteResource = createResource({
	url: "pos_next.api.promotions.delete_promotion",
	auto: false,
	onSuccess(data) {
		const responseData = data?.message || data
		const successMessage =
			responseData?.message || __("Promotion deleted successfully")

		showSuccess(successMessage)

		// Close delete confirmation dialog
		showDeleteConfirm.value = false
		promotionToDelete.value = null

		// Reload and return to list
		loadPromotions()
		returnToList()
	},
	onError(error) {
		loading.value = false
		showDeleteConfirm.value = false
		promotionToDelete.value = null
		handleError(error, __("Failed to delete promotion"))
	},
})

const promotionDetailsResource = createResource({
	url: "pos_next.api.promotions.get_promotion_details",
	makeParams() {
		return {
			scheme_name: selectedPromotion.value?.name,
		}
	},
	auto: false,
	onSuccess(data) {
		loading.value = false
		populateFormFromPromotion(data)
	},
	onError(error) {
		loading.value = false
		handleError(error, __("Failed to load promotion details"))
	},
})

watch(
	() => props.modelValue,
	(val) => {
		show.value = val
		if (val) {
			loadPromotions()
			loadData()
			checkPermissions()
		}
	},
)

watch(show, (val) => {
	emit("update:modelValue", val)
	if (!val) {
		resetForm()
		selectedPromotion.value = null
		isCreating.value = false
	}
})

// Clear items when apply_on type changes (only when creating new promotion)
watch(
	() => form.value.apply_on,
	(newVal, oldVal) => {
		if (isCreating.value && oldVal && newVal !== oldVal) {
			form.value.items = []
		}
	}
)

onMounted(() => {
	checkPermissions()
})

// Check user permissions
async function checkPermissions() {
	try {
		const [create, write, del] = await Promise.all([
			canCreatePromotion(),
			canEditPromotion(),
			canDeletePromotion(),
		])
		permissions.value = {
			create,
			write,
			delete: del,
		}
	} catch (error) {
		console.error("Error checking promotion permissions:", error)
		permissions.value = {
			create: false,
			write: false,
			delete: false,
		}
	}
}

// Utility: Parse error messages from server response
function parseErrorMessage(error) {
	try {
		// Check if there's a _server_messages field
		if (error._server_messages) {
			const messages = JSON.parse(error._server_messages)
			if (Array.isArray(messages) && messages.length > 0) {
				const firstMessage =
					typeof messages[0] === "string"
						? JSON.parse(messages[0])
						: messages[0]
				return firstMessage.message || error.message || __("An error occurred")
			}
		}
		// Fallback to error.message
		return error.message || __("An error occurred")
	} catch (e) {
		return error.message || __("An error occurred")
	}
}

// Utility: Show error with proper parsing
function handleError(error, defaultMessage = __("An error occurred")) {
	const errorMessage = parseErrorMessage(error)
	showError(errorMessage || defaultMessage)
}

// Utility: Reset form and return to list view (keep dialog open)
function returnToList() {
	resetForm()
	selectedPromotion.value = null
	isCreating.value = false
}

function loadPromotions() {
	loading.value = true
	promotionsResource.reload()
}

function loadData() {
	itemGroupsResource.reload()
	brandsResource.reload()
}

function handleClose() {
	show.value = false
}

/** Back and Escape: from the form to the list, then out of the screen */
function goBack() {
	if (couponsRef.value?.goBack()) return
	if (isCreating.value || selectedPromotion.value) handleCancel()
	else handleClose()
}

usePageLayer(
	() => show.value,
	page,
	(event) => {
		if (event.key !== "Escape") return
		event.preventDefault()
		goBack()
	},
)

// Phone: the form is a page of its own over the list (see pos-mobile.css)
watch(
	() => show.value && activeTab.value === "promotions" && (isCreating.value || Boolean(selectedPromotion.value)),
	(open) => {
		if (open) document.documentElement.dataset.page = "open"
		else delete document.documentElement.dataset.page
	},
)
onBeforeUnmount(() => delete document.documentElement.dataset.page)

function handleCreateNew() {
	resetForm()
	isCreating.value = true
	selectedPromotion.value = null
}

function handleSelectPromotion(promotion) {
	isCreating.value = false
	selectedPromotion.value = promotion
	loading.value = true
	promotionDetailsResource.reload()
}

function handleCancel() {
	resetForm()
	selectedPromotion.value = null
	isCreating.value = false
}

function handleToggle(promotion) {
	toggleResource.submit({ scheme_name: promotion.name })
}

function handleDelete(promotion) {
	promotionToDelete.value = promotion
	showDeleteConfirm.value = true
}

function confirmDelete() {
	if (promotionToDelete.value) {
		loading.value = true
		deleteResource.submit({ scheme_name: promotionToDelete.value.name })
	}
}

function cancelDelete() {
	showDeleteConfirm.value = false
	promotionToDelete.value = null
}

function handleSubmit() {
	// Validate
	if (!form.value.name) {
		showWarning(__("Please enter a promotion name"))
		return
	}

	// Check for duplicate name when creating
	if (isCreating.value) {
		const duplicate = promotions.value.find(
			(p) => p.name.toLowerCase() === form.value.name.toLowerCase(),
		)
		if (duplicate) {
			showWarning(
				__('Promotion "{0}" already exists. Please use a different name.', [form.value.name])
			)
			return
		}
	}

	if (form.value.apply_on !== "Transaction" && form.value.items.length === 0) {
		showWarning(__('Please select at least one {0}', [translateApplyOn(form.value.apply_on)]))
		return
	}

	loading.value = true

	if (isCreating.value) {
		savePromotionResource.reload()
	} else {
		updatePromotionResource.reload()
	}
}

function addItem(item) {
	if (!form.value.items.some((i) => i.item_code === item.item_code)) {
		form.value.items.push({ item_code: item.item_code })
	}
	// Clear search term (searchResults will automatically update via computed)
	itemSearch.value = ""
}

function addItemByCode() {
	if (
		selectedItemCode.value &&
		!form.value.items.some((i) => i.item_code === selectedItemCode.value)
	) {
		// Find the item name from allItems
		const allItems = itemSearchStore.allItems || []
		const selectedItem = allItems.find(item => item.item_code === selectedItemCode.value)
		const itemName = selectedItem?.item_name || selectedItemCode.value
		form.value.items.push({ item_code: selectedItemCode.value, item_name: itemName })
	}
	selectedItemCode.value = ""
}

function addItemGroup() {
	if (
		selectedItemGroup.value &&
		!form.value.items.some((i) => i.item_group === selectedItemGroup.value)
	) {
		form.value.items.push({ item_group: selectedItemGroup.value })
	}
	selectedItemGroup.value = ""
}

function addBrand() {
	if (
		selectedBrand.value &&
		!form.value.items.some((i) => i.brand === selectedBrand.value)
	) {
		form.value.items.push({ brand: selectedBrand.value })
	}
	selectedBrand.value = ""
}

function removeItem(index) {
	form.value.items.splice(index, 1)
}

function clearAllItems() {
	form.value.items = []
}

function selectFreeItem(item) {
	form.value.free_item = item.item_code
	freeItemSearch.value = ""
}

function resetForm() {
	form.value = {
		name: "",
		company: props.company,
		apply_on: "Item Group",
		discount_type: "percentage",
		discount_value: 0,
		free_item: "",
		free_qty: 1,
		items: [],
		min_qty: 0,
		max_qty: 0,
		min_amt: 0,
		max_amt: 0,
		valid_from: "",
		valid_upto: "",
	}
	itemSearch.value = ""
	freeItemSearch.value = ""
	selectedItemGroup.value = ""
	selectedBrand.value = ""
}

function populateFormFromPromotion(promotion) {
	// Reset form first
	resetForm()

	// Basic fields
	form.value.name = promotion.name
	form.value.company = promotion.company
	form.value.apply_on = promotion.apply_on
	form.value.valid_from = promotion.valid_from || ""
	form.value.valid_upto = promotion.valid_upto || ""

	// Populate items/item_groups/brands based on apply_on
	if (promotion.apply_on === "Item Code" && promotion.items) {
		form.value.items = promotion.items.map((item) => ({
			item_code: item.item_code,
			uom: item.uom,
		}))
	} else if (promotion.apply_on === "Item Group" && promotion.item_groups) {
		form.value.items = promotion.item_groups.map((group) => ({
			item_group: group.item_group,
			uom: group.uom,
		}))
	} else if (promotion.apply_on === "Brand" && promotion.brands) {
		form.value.items = promotion.brands.map((brand) => ({
			brand: brand.brand,
			uom: brand.uom,
		}))
	}

	// Populate discount details from slabs
	if (
		promotion.price_discount_slabs &&
		promotion.price_discount_slabs.length > 0
	) {
		const slab = promotion.price_discount_slabs[0]
		form.value.min_qty = slab.min_qty || 0
		form.value.max_qty = slab.max_qty || 0
		form.value.min_amt = slab.min_amount || 0
		form.value.max_amt = slab.max_amount || 0

		if (slab.rate_or_discount === "Discount Percentage") {
			form.value.discount_type = "percentage"
			form.value.discount_value = slab.discount_percentage || 0
		} else if (slab.rate_or_discount === "Discount Amount") {
			form.value.discount_type = "amount"
			form.value.discount_value = slab.discount_amount || 0
		}
	} else if (
		promotion.product_discount_slabs &&
		promotion.product_discount_slabs.length > 0
	) {
		const slab = promotion.product_discount_slabs[0]
		form.value.discount_type = "free_item"
		form.value.free_item = slab.free_item || ""
		form.value.free_qty = slab.free_qty || 1
		form.value.min_qty = slab.min_qty || 0
		form.value.max_qty = slab.max_qty || 0
		form.value.min_amt = slab.min_amount || 0
		form.value.max_amt = slab.max_amount || 0
	}
}

function formatDate(dateStr) {
	if (!dateStr) return ""
	const date = new Date(dateStr)
	return date.toLocaleDateString(DEFAULT_LOCALE, {
		month: "short",
		day: "numeric",
		year: "numeric",
	})
}

function getStatusTheme(status) {
	switch (status) {
		case "Active":
			return "badge--ok"
		case "Expired":
			return "badge--dg"
		case "Not Started":
			return "badge--wn"
		case "Disabled":
			return "sbg--gray"
		default:
			return "sbg--gray"
	}
}

// Translate apply_on values for display (uses APPLY_ON_CONFIG for consistency)
function translateApplyOn(value) {
	return APPLY_ON_CONFIG[value]?.label() || value
}

function handleCouponSaved(data) {
	// Emit event to parent if needed
	emit("promotion-saved", data)
}
</script>
