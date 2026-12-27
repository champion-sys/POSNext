<template>
	<div class="inv">
		<section class="panel inv-list" :aria-label="__('Coupons')">
			<div class="inv-tools">
				<div class="docs-find">
					<label class="field">
						<WaIcon name="search" />
						<input v-model="searchQuery" type="search" :placeholder="__('Search coupons...')" :aria-label="__('Search coupons...')" />
					</label>
					<button type="button" class="btn btn--icon" :disabled="loading" :aria-label="__('Refresh')" :title="__('Refresh')" @click="loadCoupons">
						<WaIcon name="sync" :class="{ 'is-spin': loading }" />
					</button>
				</div>
				<div class="docs-find">
					<SelectInput v-model="filterStatus" :options="statusOptions" :aria-label="__('Status')" />
					<SelectInput v-model="filterType" :options="[{ label: __('All Types'), value: 'all' }, ...typeOptions]" :aria-label="__('Coupon Type')" />
				</div>
				<button v-if="permissions.create" type="button" class="btn btn--pri" @click="handleCreateNew">
					<WaIcon name="plus" />{{ __('Create New Coupon') }}
				</button>
			</div>

			<p v-if="loading && coupons.length === 0" class="docs-none" role="status">{{ __('Loading...') }}</p>
			<p v-else-if="filteredCoupons.length === 0" class="docs-none">{{ __('No coupons found') }}</p>
			<div v-else class="inv-rows">
				<button
					v-for="coupon in filteredCoupons"
					:key="coupon.name"
					type="button"
					:class="['pm-row', { 'is-on': selectedCoupon?.name === coupon.name }]"
					:aria-current="selectedCoupon?.name === coupon.name ? 'true' : undefined"
					@click="handleSelectCoupon(coupon)"
				>
					<span class="pm-row__t">
						<b class="num">{{ coupon.coupon_code }}</b>
						<small>{{ coupon.coupon_name }}<template v-if="coupon.coupon_type === 'Gift Card'"> · {{ __('Gift') }}</template></small>
					</span>
					<span class="pm-row__e">
						<span :class="['badge', 'sbg--xs', getStatusTheme(coupon.status)]">{{ __(coupon.status || 'Active') }}</span>
						<small>
							{{ coupon.maximum_use
								? __('Used: {0}/{1}', [coupon.used, coupon.maximum_use])
								: __('Used: {0}', [coupon.used]) }}
							· <span class="num">{{ coupon.valid_upto ? formatDate(coupon.valid_upto) : __('No expiry') }}</span>
						</small>
					</span>
				</button>
			</div>
		</section>

		<section class="panel inv-detail" :aria-label="detailTitle">
			<div v-if="!selectedCoupon && !isCreating" class="inv-empty">
				<WaIcon name="gift" size="lg" />
				<b>{{ __('Select a Coupon') }}</b>
				<p>
					{{ permissions.create
						? __('Choose a coupon from the list to view and edit, or create a new one to get started')
						: __("You don't have permission to create coupons") }}
				</p>
			</div>

			<template v-else>
				<header class="pm-head">
					<button type="button" class="btn btn--ghost btn--icon pm-back" :aria-label="__('Back')" @click="handleCancel">
						<WaIcon name="chevronEnd" class="desk-fwd desk-back" />
					</button>
					<h2>{{ detailTitle }}</h2>
					<template v-if="!isCreating">
						<span v-if="selectedCoupon.coupon_type" class="badge badge--nf">{{ __(selectedCoupon.coupon_type) }}</span>
						<span :class="['badge', getStatusTheme(openStatus)]">{{ __(openStatus) }}</span>
					</template>
				</header>

				<form :id="formId" class="pm-form" @submit.prevent="handleSubmit">
					<fieldset class="pm-sec">
						<legend>{{ __('Basic Information') }}</legend>
						<div class="pm-grid">
							<label class="lf pm-wide">
								<span class="sd-l">{{ __('Coupon Name') }}<b class="py-req" aria-hidden="true">*</b></span>
								<span class="field"><input v-model="form.coupon_name" type="text" :disabled="!isCreating" :placeholder="__('e.g., Summer Sale Coupon 2025')" /></span>
							</label>
							<div class="lf">
								<span class="sd-l">{{ __('Coupon Type') }}<b class="py-req" aria-hidden="true">*</b></span>
								<SelectInput v-model="form.coupon_type" :options="typeOptions" :aria-label="__('Coupon Type')" :disabled="!isCreating" />
							</div>
							<div class="lf">
								<label class="sd-l" for="pos-coupon-code">{{ __('Coupon Code') }}</label>
								<span class="field pm-code">
									<input id="pos-coupon-code" v-model="form.coupon_code" class="num" type="text" :disabled="!isCreating" :placeholder="__('Auto-generated if empty')" />
									<button v-if="isCreating" type="button" @click="generateCouponCode">{{ __('Generate') }}</button>
								</span>
							</div>
							<!-- A gift card belongs to one customer -->
							<div v-if="form.coupon_type === 'Gift Card'" class="lf">
								<span class="sd-l">{{ __('Customer') }}<b v-if="isCreating" class="py-req" aria-hidden="true">*</b></span>
								<AutocompleteSelect
									v-if="isCreating"
									v-model="form.customer"
									:options="customerOptions"
									:loading="customerLoading"
									:placeholder="__('Search customer by name or mobile...')"
									required
									@search="handleCustomerSearch"
								/>
								<span v-else class="pm-ro">
									{{ couponDetails.customer_name || couponDetails.customer }}
									<small v-if="couponDetails.customer_name && couponDetails.customer_name !== couponDetails.customer">{{ couponDetails.customer }}</small>
								</span>
							</div>
							<div v-if="campaigns.length > 0" class="lf">
								<span class="sd-l">{{ __('Campaign') }}</span>
								<SelectInput v-model="form.campaign" :options="campaignOptions" :aria-label="__('Campaign')" :disabled="!isCreating" />
							</div>
							<div class="lf">
								<span class="sd-l">{{ __('Company') }}</span>
								<span class="pm-ro">{{ isCreating ? props.company : couponDetails.company }}</span>
							</div>
							<div v-if="!isCreating && couponDetails.referral_code" class="lf">
								<span class="sd-l">{{ __('Referral Code') }}</span>
								<span class="pm-ro">{{ couponDetails.referral_code }}</span>
							</div>
						</div>
					</fieldset>

					<fieldset class="pm-sec">
						<legend>{{ __('Discount Configuration') }}</legend>
						<div class="pm-grid">
							<div class="lf">
								<span class="sd-l">{{ __('Discount Type') }}<b class="py-req" aria-hidden="true">*</b></span>
								<SelectInput v-model="form.discount_type" :options="discountTypeOptions" :aria-label="__('Discount Type')" />
							</div>
							<label v-if="form.discount_type === 'Percentage'" class="lf">
								<span class="sd-l">{{ __('Discount Percentage (%)') }}<b class="py-req" aria-hidden="true">*</b></span>
								<span class="field"><input v-model="form.discount_percentage" class="num" type="number" inputmode="decimal" min="0" step="any" :placeholder="__('e.g., 20')" max="100" /></span>
							</label>
							<label v-if="form.discount_type === 'Amount'" class="lf">
								<span class="sd-l">{{ __('Discount Amount') }}<b class="py-req" aria-hidden="true">*</b></span>
								<span class="field"><input v-model="form.discount_amount" class="num" type="number" inputmode="decimal" min="0" step="any" :placeholder="__('Amount in {0}', [currency])" /></span>
							</label>
							<div class="lf">
								<span class="sd-l">{{ __('Apply Discount On') }}<b class="py-req" aria-hidden="true">*</b></span>
								<SelectInput v-model="form.apply_on" :options="applyOnOptions" :aria-label="__('Apply Discount On')" />
							</div>
							<label class="lf">
								<span class="sd-l">{{ __('Minimum Cart Amount') }}</span>
								<span class="field"><input v-model="form.min_amount" class="num" type="number" inputmode="decimal" min="0" step="any" :placeholder="__('Optional minimum in {0}', [currency])" /></span>
							</label>
							<label class="lf">
								<span class="sd-l">{{ __('Maximum Discount Amount') }}</span>
								<span class="field"><input v-model="form.max_amount" class="num" type="number" inputmode="decimal" min="0" step="any" :placeholder="__('Optional cap in {0}', [currency])" /></span>
							</label>
						</div>
						<p v-if="!isCreating && couponDetails.discount_type" class="docs-note">
							<WaIcon name="tag" />
							<span>
								<b>{{ __('Current Discount:') }}</b>
								{{ couponDetails.discount_type === 'Percentage'
									? __('{0}% off {1}', [Number(couponDetails.discount_percentage).toFixed(2), __(couponDetails.apply_on)])
									: __('{0} off {1}', [formatCurrency(couponDetails.discount_amount), __(couponDetails.apply_on)]) }}
								<template v-if="couponDetails.min_amount">&nbsp;{{ __('(Min: {0})', [formatCurrency(couponDetails.min_amount)]) }}</template>
								<template v-if="couponDetails.max_amount">&nbsp;{{ __('(Max Discount: {0})', [formatCurrency(couponDetails.max_amount)]) }}</template>
							</span>
						</p>
					</fieldset>

					<fieldset class="pm-sec">
						<legend>{{ __('Validity & Usage') }}</legend>
						<div class="pm-grid">
							<label class="lf">
								<span class="sd-l">{{ __('Valid From') }}</span>
								<span class="field"><input v-model="form.valid_from" type="date" /></span>
							</label>
							<label class="lf">
								<span class="sd-l">{{ __('Valid Until') }}</span>
								<span class="field"><input v-model="form.valid_upto" type="date" /></span>
							</label>
							<label v-if="form.coupon_type === 'Promotional'" class="lf">
								<span class="sd-l">{{ __('Maximum Use') }}</span>
								<span class="field"><input v-model="form.maximum_use" class="num" type="number" inputmode="decimal" min="0" step="any" :placeholder="__('Unlimited')" /></span>
							</label>
							<div v-if="!isCreating" class="lf">
								<span class="sd-l">{{ __('Times Used') }}</span>
								<span class="pm-ro"><b class="num">{{ couponDetails.used || 0 }}</b></span>
							</div>
							<label class="pm-check pm-wide">
								<input :checked="Boolean(form.one_use)" type="checkbox" @change="form.one_use = $event.target.checked" />{{ __('Only One Use Per Customer') }}
							</label>
						</div>
					</fieldset>

					<fieldset v-if="!isCreating" class="pm-sec">
						<legend>{{ __('Coupon Status & Info') }}</legend>
						<div class="pm-grid">
							<div class="lf">
								<span class="sd-l">{{ __('Created On') }}</span>
								<span class="pm-ro"><span class="num">{{ formatDate(couponDetails.creation) }}</span></span>
							</div>
							<div class="lf">
								<span class="sd-l">{{ __('Last Modified') }}</span>
								<span class="pm-ro"><span class="num">{{ formatDate(couponDetails.modified) }}</span></span>
							</div>
							<div v-if="couponDetails.email_id" class="lf">
								<span class="sd-l">{{ __('Email') }}</span>
								<span class="pm-ro">{{ couponDetails.email_id }}</span>
							</div>
							<div v-if="couponDetails.mobile_no" class="lf">
								<span class="sd-l">{{ __('Mobile') }}</span>
								<span class="pm-ro"><span class="num" dir="ltr">{{ couponDetails.mobile_no }}</span></span>
							</div>
						</div>
					</fieldset>
				</form>

				<footer class="inv-acts pm-acts">
					<template v-if="!isCreating">
						<button v-if="permissions.delete && selectedCoupon.used === 0" type="button" class="btn btn--danger" @click="handleDelete">
							<WaIcon name="trash" />{{ __('Delete') }}
						</button>
						<button v-if="permissions.write" type="button" class="btn" :disabled="loading" @click="handleToggle">
							<WaIcon :name="couponDetails.disabled ? 'tick' : 'pause'" />{{ couponDetails.disabled ? __('Enable') : __('Disable') }}
						</button>
					</template>
					<button type="button" class="btn docs-end" @click="handleCancel">{{ __('Cancel') }}</button>
					<button
						v-if="isCreating ? permissions.create : permissions.write"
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

	<WaDialog v-model="showDeleteConfirm" :title="__('Delete Coupon')" class="py-confirm">
		<p>{{ __('Delete "{0}"?', [selectedCoupon?.coupon_code]) }}</p>
		<p class="panel__note">{{ __('This action cannot be undone.') }}</p>
		<template #foot>
			<button type="button" class="btn" data-autofocus @click="showDeleteConfirm = false">{{ __('Cancel') }}</button>
			<button type="button" class="btn btn--danger" :disabled="loading" @click="confirmDelete">
				<WaIcon name="trash" />{{ __('Delete Coupon') }}
			</button>
		</template>
	</WaDialog>
</template>

<script setup>
import AutocompleteSelect from "@/components/common/AutocompleteSelect.vue"
import { useToast } from "@/composables/useToast"
import { useCustomerSearchStore } from "@/stores/customerSearch"
import { usePOSSettingsStore } from "@/stores/posSettings"
import { DEFAULT_CURRENCY, DEFAULT_LOCALE } from "@/utils/currency"
import SelectInput from "@/components/common/SelectInput.vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { createResource } from "frappe-ui"
import { storeToRefs } from "pinia"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"

const { showSuccess, showError, showWarning } = useToast()
const customerStore = useCustomerSearchStore()
const { filteredCustomers, loading: customerLoading } = storeToRefs(customerStore)
const posSettingsStore = usePOSSettingsStore()

const props = defineProps({
	company: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
	permissions: {
		type: Object,
		default: () => ({
			create: true,
			write: true,
			delete: true,
		}),
	},
})

const emit = defineEmits(["coupon-saved", "refresh-requested"])

const loading = ref(false)
const coupons = ref([])
const selectedCoupon = ref(null)
const couponDetails = ref({})
const isCreating = ref(false)
const showDeleteConfirm = ref(false)
const formId = "pos-coupon-form"

// Filters
const searchQuery = ref("")
const filterStatus = ref("all")
const filterType = ref("all")

// Data for dropdowns
const campaigns = ref([])

// Form
const form = ref({
	coupon_name: "",
	coupon_type: "Promotional",
	coupon_code: "",
	discount_type: "Percentage",
	discount_percentage: null,
	discount_amount: null,
	min_amount: null,
	max_amount: null,
	apply_on: "Grand Total",
	customer: "",
	campaign: "",
	valid_from: "",
	valid_upto: "",
	maximum_use: null,
	one_use: 0,
	company: props.company,
})

const detailTitle = computed(() =>
	isCreating.value ? __("Create New Coupon") : selectedCoupon.value?.coupon_code || __("Coupon Details"),
)

// The list is reloaded after enable/disable; the open coupon follows it
const openStatus = computed(
	() => coupons.value.find((c) => c.name === selectedCoupon.value?.name)?.status || selectedCoupon.value?.status || "Active",
)

const statusOptions = computed(() => [
	{ label: __("All Status"), value: "all" },
	{ label: __("Active Only"), value: "active" },
	{ label: __("Expired"), value: "expired" },
	{ label: __("Not Started"), value: "not_started" },
	{ label: __("Exhausted"), value: "exhausted" },
	{ label: __("Disabled"), value: "disabled" },
])
const typeOptions = computed(() => [
	{ label: __("Promotional"), value: "Promotional" },
	{ label: __("Gift Card"), value: "Gift Card" },
])
const discountTypeOptions = computed(() => [
	{ label: __("Percentage"), value: "Percentage" },
	{ label: __("Amount"), value: "Amount" },
])
const applyOnOptions = computed(() => [
	{ label: __("Grand Total"), value: "Grand Total" },
	{ label: __("Net Total"), value: "Net Total" },
])

// Computed
const filteredCoupons = computed(() => {
	let filtered = coupons.value

	// Filter by search query
	if (searchQuery.value) {
		const term = searchQuery.value.toLowerCase()
		filtered = filtered.filter((c) =>
			c.coupon_code?.toLowerCase().includes(term) ||
			c.coupon_name?.toLowerCase().includes(term) ||
			c.customer_name?.toLowerCase().includes(term)
		)
	}

	// Filter by status
	if (filterStatus.value !== "all") {
		filtered = filtered.filter((c) => {
			const status = c.status.toLowerCase().replace(" ", "_")
			return status === filterStatus.value
		})
	}

	// Filter by type
	if (filterType.value !== "all") {
		filtered = filtered.filter((c) => c.coupon_type === filterType.value)
	}

	return filtered
})

const campaignOptions = computed(() => {
	return [
		{ label: __("-- No Campaign --"), value: "" },
		...campaigns.value.map(c => ({ label: c.name, value: c.name }))
	]
})

const customerOptions = computed(() => {
	return filteredCustomers.value.map((c) => ({
		label: c.customer_name,
		value: c.name,
		subtitle: c.mobile_no || c.email_id,
	}))
})

// Resources
const couponsResource = createResource({
	url: "pos_next.api.promotions.get_coupons",
	makeParams() {
		return {
			company: props.company,
			include_disabled: true,
		}
	},
	auto: false,
	onSuccess(data) {
		coupons.value = data || []
		loading.value = false
	},
	onError(error) {
		loading.value = false
		handleError(error, __('Failed to load coupons'))
	},
})

const couponDetailsResource = createResource({
	url: "pos_next.api.promotions.get_coupon_details",
	makeParams() {
		return { coupon_name: selectedCoupon.value?.name }
	},
	auto: false,
	onSuccess(data) {
		couponDetails.value = data || {}
		populateFormFromCoupon(data)
		loading.value = false
	},
	onError(error) {
		loading.value = false
		handleError(error, __('Failed to load coupon details'))
	},
})

const campaignsResource = createResource({
	url: "frappe.client.get_list",
	makeParams() {
		return {
			doctype: "Campaign",
			fields: ["name"],
			filters: { disabled: 0 },
			limit_page_length: 999,
		}
	},
	auto: false,
	onSuccess(data) {
		campaigns.value = data || []
	},
})

const createCouponResource = createResource({
	url: "pos_next.api.promotions.create_coupon",
	makeParams() {
		return { data: JSON.stringify(form.value) }
	},
	auto: false,
	onSuccess(data) {
		loading.value = false
		const responseData = data?.message || data
		showSuccess(responseData?.message || __("Coupon created successfully"))
		loadCoupons()
		handleCancel()
		emit("coupon-saved", responseData)
	},
	onError(error) {
		loading.value = false
		handleError(error, __("Failed to create coupon"))
	},
})

const updateCouponResource = createResource({
	url: "pos_next.api.promotions.update_coupon",
	makeParams() {
		return {
			coupon_name: selectedCoupon.value?.name,
			data: JSON.stringify({
				discount_type: form.value.discount_type,
				discount_percentage: form.value.discount_percentage,
				discount_amount: form.value.discount_amount,
				min_amount: form.value.min_amount,
				max_amount: form.value.max_amount,
				apply_on: form.value.apply_on,
				valid_from: form.value.valid_from,
				valid_upto: form.value.valid_upto,
				maximum_use: form.value.maximum_use,
				one_use: form.value.one_use,
			}),
		}
	},
	auto: false,
	onSuccess(data) {
		loading.value = false
		const responseData = data?.message || data
		showSuccess(responseData?.message || __("Coupon updated successfully"))
		loadCoupons()
		// Reload details to show updated info
		couponDetailsResource.reload()
	},
	onError(error) {
		loading.value = false
		handleError(error, __("Failed to update coupon"))
	},
})

const toggleCouponResource = createResource({
	url: "pos_next.api.promotions.toggle_coupon",
	makeParams() {
		return { coupon_name: selectedCoupon.value?.name }
	},
	auto: false,
	onSuccess(data) {
		loading.value = false
		const responseData = data?.message || data
		showSuccess(responseData?.message || __("Coupon status updated successfully"))
		loadCoupons()
		// Reload details to get updated disabled status
		if (selectedCoupon.value) {
			couponDetailsResource.reload()
		}
	},
	onError(error) {
		loading.value = false
		handleError(error, __("Failed to toggle coupon status"))
	},
})

const deleteCouponResource = createResource({
	url: "pos_next.api.promotions.delete_coupon",
	makeParams() {
		return { coupon_name: selectedCoupon.value?.name }
	},
	auto: false,
	onSuccess(data) {
		loading.value = false
		showDeleteConfirm.value = false
		const responseData = data?.message || data
		showSuccess(responseData?.message || __("Coupon deleted successfully"))
		loadCoupons()
		handleCancel()
	},
	onError(error) {
		loading.value = false
		showDeleteConfirm.value = false
		handleError(error, __("Failed to delete coupon"))
	},
})

// Watchers
watch(() => selectedCoupon.value, (val) => {
	if (val && !isCreating.value) {
		loading.value = true
		couponDetailsResource.reload()
	}
})

onMounted(() => {
	loadCoupons()
	loadCampaigns()
	if (posSettingsStore.settings.pos_profile) {
		customerStore.loadAllCustomers(posSettingsStore.settings.pos_profile)
	}
})

// Methods
function handleCustomerSearch(query) {
	customerStore.setSearchTerm(query)
}

function loadCoupons() {
	loading.value = true
	couponsResource.reload()
}

function loadCampaigns() {
	campaignsResource.reload()
}

function handleCreateNew() {
	resetForm()
	isCreating.value = true
	selectedCoupon.value = null
}

function handleSelectCoupon(coupon) {
	if (isCreating.value) return
	selectedCoupon.value = coupon
}

function handleCancel() {
	isCreating.value = false
	selectedCoupon.value = null
	resetForm()
}

function handleSubmit() {
	// Validate
	if (!form.value.coupon_name) {
		showWarning(__("Please enter a coupon name"))
		return
	}
	if (!form.value.discount_type) {
		showWarning(__("Please select a discount type"))
		return
	}
	if (form.value.discount_type === "Percentage") {
		if (!form.value.discount_percentage || form.value.discount_percentage <= 0 || form.value.discount_percentage > 100) {
			showWarning(__("Please enter a valid discount percentage (1-100)"))
			return
		}
	} else if (form.value.discount_type === "Amount") {
		if (!form.value.discount_amount || form.value.discount_amount <= 0) {
			showWarning(__("Please enter a valid discount amount"))
			return
		}
	}
	if (form.value.coupon_type === "Gift Card" && !form.value.customer) {
		showWarning(__("Please select a customer for gift card"))
		return
	}

	loading.value = true

	if (isCreating.value) {
		createCouponResource.reload()
	} else {
		updateCouponResource.reload()
	}
}

function handleToggle() {
	loading.value = true
	toggleCouponResource.reload()
}

function handleDelete() {
	if (selectedCoupon.value.used > 0) {
		showWarning(__('Cannot delete coupon as it has been used {0} times', [selectedCoupon.value.used]))
		return
	}
	showDeleteConfirm.value = true
}

function confirmDelete() {
	loading.value = true
	deleteCouponResource.reload()
}

function generateCouponCode() {
	const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	let code = ""
	for (let i = 0; i < 8; i++) {
		code += chars.charAt(Math.floor(Math.random() * chars.length))
	}
	form.value.coupon_code = code
}

function resetForm() {
	form.value = {
		coupon_name: "",
		coupon_type: "Promotional",
		coupon_code: "",
		discount_type: "Percentage",
		discount_percentage: null,
		discount_amount: null,
		min_amount: null,
		max_amount: null,
		apply_on: "Grand Total",
		customer: "",
		campaign: "",
		valid_from: "",
		valid_upto: "",
		maximum_use: null,
		one_use: 0,
		company: props.company,
	}
}

function populateFormFromCoupon(coupon) {
	form.value = {
		coupon_name: coupon.coupon_name || "",
		coupon_type: coupon.coupon_type || __('Promotional'),
		coupon_code: coupon.coupon_code || "",
		discount_type: coupon.discount_type || __('Percentage'),
		discount_percentage: coupon.discount_percentage || null,
		discount_amount: coupon.discount_amount || null,
		min_amount: coupon.min_amount || null,
		max_amount: coupon.max_amount || null,
		apply_on: coupon.apply_on || __('Grand Total'),
		customer: coupon.customer || "",
		campaign: coupon.campaign || "",
		valid_from: coupon.valid_from || "",
		valid_upto: coupon.valid_upto || "",
		maximum_use: coupon.maximum_use || null,
		one_use: coupon.one_use || 0,
		company: coupon.company || props.company,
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

function formatCurrency(amount) {
	return new Intl.NumberFormat(DEFAULT_LOCALE, {
		style: "currency",
		currency: props.currency,
	}).format(amount || 0)
}

function getStatusTheme(status) {
	switch (status) {
		case "Active":
			return "badge--ok"
		case "Expired":
			return "badge--dg"
		case "Not Started":
			return "badge--wn"
		case "Exhausted":
			return "sbg--gray"
		case "Disabled":
			return "badge--dg"
		default:
			return "sbg--gray"
	}
}

function parseErrorMessage(error) {
	try {
		if (error._server_messages) {
			const messages = JSON.parse(error._server_messages)
			if (Array.isArray(messages) && messages.length > 0) {
				const firstMessage = typeof messages[0] === "string" ? JSON.parse(messages[0]) : messages[0]
				return firstMessage.message || error.message || __("An error occurred")
			}
		}
		return error.message || __("An error occurred")
	} catch (e) {
		return error.message || __("An error occurred")
	}
}

function handleError(error, defaultMessage = __("An error occurred")) {
	const errorMessage = parseErrorMessage(error)
	showError(errorMessage || defaultMessage)
}

/** From the form back to the list. False when the list is already showing. */
function goBack() {
	if (!isCreating.value && !selectedCoupon.value) return false
	handleCancel()
	return true
}

// Phone: the form is a page of its own over the list (see pos-mobile.css)
watch(
	() => isCreating.value || Boolean(selectedCoupon.value),
	(open) => {
		if (open) document.documentElement.dataset.page = "open"
		else delete document.documentElement.dataset.page
	},
)
onBeforeUnmount(() => delete document.documentElement.dataset.page)

// Expose methods for parent component
defineExpose({
	loadCoupons,
	goBack,
})
</script>
