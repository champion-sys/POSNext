<template>
	<WaDialog v-model="show" :title="isEditMode ? __('Edit Customer') : __('Create New Customer')" class="sm-dlg newc-dlg">
		<form id="customer-form" class="sd-grid" @submit.prevent="submitForm">
			<label class="lf newc--wide">
				<span class="sd-l"><span>{{ __("Customer Name") }}<i class="req">*</i></span></span>
				<span class="field"><input v-model="customerData.customer_name" type="text" data-autofocus required autocomplete="off" :placeholder="__('Enter customer name')" /></span>
			</label>

			<div class="lf newc--wide">
				<span class="sd-l">{{ __("Mobile Number") }}</span>
				<div class="tel">
					<div ref="dropdownRef" class="sel sel--cc">
						<button type="button" class="field sel__btn" :aria-label="__('Country code')" aria-haspopup="listbox" :aria-expanded="showCountryDropdown" @click="showCountryDropdown = !showCountryDropdown">
							<img :key="currentCountryCode" class="cc__flag" :src="`https://flagcdn.com/h24/${currentCountryCode}.png`" alt="" @error="handleFlagError" />
							<span class="sel__t num">{{ selectedCountryCode || "+20" }}</span>
							<WaIcon name="caret" size="xs" />
						</button>
						<div v-if="showCountryDropdown" class="pop pop--fixed pop--cc" :style="dropdownStyle" @keydown.escape.stop.prevent="showCountryDropdown = false">
							<label class="field pop__q">
								<WaIcon name="search" />
								<input ref="countrySearchRef" v-model="countrySearchQuery" type="text" :placeholder="__('Search country or code...')" :aria-label="__('Search country or code...')" @keydown.enter.prevent="filteredCountries[0] && selectCountry(filteredCountries[0])" />
							</label>
							<div class="pop__list">
								<button
									v-for="country in filteredCountries"
									:key="country.code"
									type="button"
									class="pop__i"
									:class="{ 'is-on': selectedCountryCode === country.isd }"
									@click="selectCountry(country)"
								>
									<img class="cc__flag" loading="lazy" :src="`https://flagcdn.com/h24/${country.code.toLowerCase()}.png`" alt="" @error="handleFlagError" />
									<span class="pop__t">{{ country.name }}</span>
									<span class="num">{{ country.isd }}</span>
								</button>
								<p v-if="filteredCountries.length === 0" class="pop__none">{{ __("No countries found") }}</p>
							</div>
						</div>
					</div>
					<label class="field"><input v-model="phoneNumber" class="num" type="tel" autocomplete="off" :placeholder="__('Enter phone number')" :aria-label="__('Mobile Number')" @input="updateMobileNumber" /></label>
				</div>
			</div>

			<label class="lf newc--wide">
				<span class="sd-l">{{ __("Email") }}</span>
				<span class="field"><input v-model="customerData.email_id" type="email" autocomplete="off" :placeholder="__('Enter email address')" /></span>
			</label>
			<label class="lf">
				<span class="sd-l">{{ __("Customer Group") }}</span>
				<span class="field newc__sel">
					<select v-model="customerData.customer_group">
						<option value="">{{ __("Select Customer Group") }}</option>
						<option v-for="group in customerGroups" :key="group" :value="group">{{ __(group) }}</option>
					</select>
					<WaIcon name="caret" size="xs" />
				</span>
			</label>
			<label class="lf">
				<span class="sd-l">{{ __("Territory") }}</span>
				<span class="field newc__sel">
					<select v-model="customerData.territory">
						<option value="">{{ __("Select Territory") }}</option>
						<option v-for="territory in territories" :key="territory" :value="territory">{{ __(territory) }}</option>
					</select>
					<WaIcon name="caret" size="xs" />
				</span>
			</label>

			<p v-if="!hasPermission" class="newc__warn newc--wide" role="alert">
				<WaIcon name="warn" />
				<span><b>{{ __("Permission Required") }}</b> {{ __("You don't have permission to create customers. Contact your administrator.") }}</span>
			</p>
		</form>

		<template #foot>
			<button type="button" class="btn" @click="show = false">{{ __("Cancel") }}</button>
			<button type="submit" form="customer-form" class="btn btn--pri" :disabled="!canSubmit">
				<WaIcon name="tick" />{{ isEditMode ? __("Save Changes") : __("Create Customer") }}
			</button>
		</template>
	</WaDialog>
</template>

<script setup>
/**
 * CreateCustomerDialog - Quick customer creation from POS
 *
 * Features:
 * - Country code selector with flag icons and search
 * - Auto-sets territory based on selected country
 * - Permission checking before allowing creation
 * - Lazy loads countries data when dialog opens (not on app startup)
 */

import { usePOSPermissions } from "@/composables/usePermissions"
import { useToast } from "@/composables/useToast"
import { useCountriesStore } from "@/stores/countries"
import { logger } from "@/utils/logger"
import { createResource } from "frappe-ui"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"

const log = logger.create("CreateCustomerDialog")

// =============================================================================
// Composables & Stores
// =============================================================================

const countriesStore = useCountriesStore()
const { canCreateCustomer } = usePOSPermissions()
const { showSuccess, showError } = useToast()

// =============================================================================
// Props & Emits
// =============================================================================

const props = defineProps({
	modelValue: Boolean,
	posProfile: String,
	initialName: String,
	customer: Object, // Customer object for edit mode
})

const emit = defineEmits(["update:modelValue", "customer-created", "customer-updated"])

// =============================================================================
// State
// =============================================================================

const hasPermission = ref(true)
const checkingPermission = ref(false)
const selectedCountryCode = ref("")
const phoneNumber = ref("")
const showCountryDropdown = ref(false)
const countrySearchQuery = ref("")
const dropdownRef = ref(null)
const countrySearchRef = ref(null)
const dropdownStyle = ref({})

const customerGroups = ref(["Commercial", "Individual", "Non Profit", "Government"])
const territories = ref(["All Territories"])

const customerData = ref({
	customer_name: "",
	mobile_no: "",
	email_id: "",
	customer_group: "Individual",
	territory: "All Territories",
})

// =============================================================================
// Computed
// =============================================================================

const show = computed({
	get: () => props.modelValue,
	set: (val) => emit("update:modelValue", val),
})

const isEditMode = computed(() => !!props.customer?.name)

const currentCountryCode = computed(() => {
	const country = countriesStore.countries.find((c) => c.isd === selectedCountryCode.value)
	return country?.code.toLowerCase() || "eg"
})

const filteredCountries = computed(() => {
	if (!countrySearchQuery.value) return countriesStore.countries

	const query = countrySearchQuery.value.toLowerCase()
	return countriesStore.countries.filter(
		(c) => c.name.toLowerCase().includes(query) || c.isd.includes(query) || c.code.toLowerCase().includes(query)
	)
})

// =============================================================================
// Country & Territory Methods
// =============================================================================

const handleFlagError = (e) => (e.target.style.display = "none")

const selectCountry = (country) => {
	selectedCountryCode.value = country.isd
	showCountryDropdown.value = false
	countrySearchQuery.value = ""
	updateMobileNumber()
}

const updateMobileNumber = () => {
	customerData.value.mobile_no = phoneNumber.value ? `${selectedCountryCode.value}-${phoneNumber.value}` : ""
}

const handleClickOutside = (event) => {
	if (dropdownRef.value && !dropdownRef.value.contains(event.target)) {
		showCountryDropdown.value = false
		countrySearchQuery.value = ""
	}
}

const setCountryFromName = (countryName) => {
	if (!countryName) {
		selectedCountryCode.value = "+20"
		return
	}

	const isd = countriesStore.countryNameToISDMap[countryName]
	if (isd) {
		selectedCountryCode.value = isd
		log.info(`Set country code to ${isd} for ${countryName}`)
	} else {
		log.warn(`Country "${countryName}" not found`)
		selectedCountryCode.value = "+20"
	}
}

/** Auto-set territory based on selected country (exact or fuzzy match) */
const updateTerritoryFromCountry = () => {
	if (!territories.value.length) return

	const country = countriesStore.countries.find((c) => c.isd === selectedCountryCode.value)
	if (!country) return

	// Try exact match first
	if (territories.value.includes(country.name)) {
		customerData.value.territory = country.name
		log.info(`Territory set to: ${country.name}`)
		return
	}

	// Try fuzzy match
	const fuzzyMatch = territories.value.find(
		(t) => t.toLowerCase().includes(country.name.toLowerCase()) || country.name.toLowerCase().includes(t.toLowerCase())
	)

	if (fuzzyMatch) {
		customerData.value.territory = fuzzyMatch
		log.info(`Territory set to fuzzy match: ${fuzzyMatch}`)
	}
}

// =============================================================================
// API Resources
// =============================================================================

const createCustomerResource = createResource({
	url: "pos_next.api.customers.create_customer",
	makeParams: () => ({
		customer_name: customerData.value.customer_name,
		mobile_no: customerData.value.mobile_no || "",
		email_id: customerData.value.email_id || "",
		customer_group: customerData.value.customer_group || __("Individual"),
		territory: customerData.value.territory || __("All Territories"),
		pos_profile: props.posProfile,
	}),
	onSuccess: (data) => {
		showSuccess(__("Customer {0} created successfully", [data.customer_name]))
		emit("customer-created", data)
		show.value = false
	},
	onError: (error) => {
		log.error("Error creating customer", error)
		showError(error.message || __("Failed to create customer"))
	},
})

const updateCustomerResource = createResource({
	url: "frappe.client.set_value",
	makeParams: () => ({
		doctype: "Customer",
		name: props.customer?.name,
		fieldname: {
			customer_name: customerData.value.customer_name,
			customer_group: customerData.value.customer_group || __("Individual"),
			territory: customerData.value.territory || __("All Territories"),
			mobile_no: customerData.value.mobile_no || "",
			email_id: customerData.value.email_id || "",
		},
	}),
	onSuccess: (data) => {
		showSuccess(__("Customer {0} updated successfully", [data.customer_name]))
		emit("customer-updated", data)
		show.value = false
	},
	onError: (error) => {
		log.error("Error updating customer", error)
		showError(error.message || __("Failed to update customer"))
	},
})

/** Helper to create list fetch resources */
const createListResource = (doctype, onSuccess) =>
	createResource({
		url: "frappe.client.get_list",
		makeParams: () => ({
			doctype,
			fields: ["name"],
			filters: doctype === "Customer Group" ? { is_group: 0 } : {},
			limit_page_length: 500,
		}),
		auto: false,
		onSuccess: (data) => data?.length && onSuccess(data.map((d) => d.name)),
		onError: (err) => log.error(`Error loading ${doctype}`, err),
	})

const customerGroupsResource = createListResource("Customer Group", (names) => (customerGroups.value = names))
const territoriesResource = createListResource("Territory", (names) => (territories.value = names))

const posProfileResource = createResource({
	url: "frappe.client.get_value",
	makeParams: () => ({
		doctype: "POS Profile",
		filters: { name: props.posProfile },
		fieldname: ["country"],
	}),
	auto: false,
	onSuccess: (data) => setCountryFromName(data?.country || "Egypt"),
	onError: (err) => {
		log.error("Error loading POS Profile", err)
		selectedCountryCode.value = "+20"
	},
})

// =============================================================================
// Dialog Lifecycle
// =============================================================================

const loadDialogData = async () => {
	// Lazy load countries (non-blocking)
	countriesStore.loadCountries()

	// Load form options
	await territoriesResource.reload()
	customerGroupsResource.reload()
	checkPermissions()

	// Set country from POS Profile
	if (props.posProfile) {
		await posProfileResource.reload()
	} else {
		selectedCountryCode.value = "+20"
	}
}

const checkPermissions = async () => {
	checkingPermission.value = true
	try {
		hasPermission.value = await canCreateCustomer()
	} catch (err) {
		log.error("Permission check failed", err)
		hasPermission.value = false
	} finally {
		checkingPermission.value = false
	}
}

const handleCreate = async () => {
	if (!customerData.value.customer_name) {
		return showError(__("Customer Name is required"))
	}
	if (isEditMode.value) {
		await updateCustomerResource.submit()
	} else {
		await createCustomerResource.submit()
	}
}

const isSaving = computed(
	() => createCustomerResource.loading || updateCustomerResource.loading || checkingPermission.value
)
const canSubmit = computed(() => !!customerData.value.customer_name && hasPermission.value && !isSaving.value)

const submitForm = () => {
	if (canSubmit.value) handleCreate()
}

const resetForm = () => {
	Object.assign(customerData.value, {
		customer_name: "",
		mobile_no: "",
		email_id: "",
		customer_group: "Individual",
		territory: "All Territories",
	})
	selectedCountryCode.value = ""
	phoneNumber.value = ""
}

// =============================================================================
// Watchers
// =============================================================================

const looksLikePhone = (text) => /^\+?[\d\s]{6,}$/.test(text)

const fillFromSearch = (text) => {
	if (!text || isEditMode.value) return
	if (looksLikePhone(text)) phoneNumber.value = text.replace(/\s/g, "")
	else customerData.value.customer_name = text
}

// Pre-fill the form in edit mode
const fillFromCustomer = (customer) => {
	if (customer?.name) {
		customerData.value.customer_name = customer.customer_name || ""
		customerData.value.email_id = customer.email_id || ""
		customerData.value.customer_group = customer.customer_group || "Individual"
		customerData.value.territory = customer.territory || "All Territories"
		// Handle mobile_no with country code
		if (customer.mobile_no) {
			customerData.value.mobile_no = customer.mobile_no
			if (customer.mobile_no.includes("-")) {
				const [code, ...rest] = customer.mobile_no.split("-")
				selectedCountryCode.value = code
				phoneNumber.value = rest.join("-")
			} else {
				phoneNumber.value = customer.mobile_no
			}
		}
	}
}

watch(() => props.customer, fillFromCustomer, { immediate: true })

watch(
	() => customerData.value.mobile_no,
	(value) => {
		if (value?.includes("-")) {
			const [code, ...rest] = value.split("-")
			selectedCountryCode.value = code
			phoneNumber.value = rest.join("-")
		}
	}
)

watch(selectedCountryCode, async () => {
	await nextTick()
	updateTerritoryFromCountry()
})

watch(showCountryDropdown, async (isOpen) => {
	if (isOpen) {
		// Fixed, so the dialog does not clip the list; it opens on the side with more room
		const rect = dropdownRef.value.getBoundingClientRect()
		const below = window.innerHeight - rect.bottom - 12
		const up = below < 240 && rect.top > below
		dropdownStyle.value = {
			left: `${Math.max(8, Math.min(rect.left, window.innerWidth - 336))}px`,
			maxHeight: `${Math.min(320, up ? rect.top - 12 : below)}px`,
			...(up ? { bottom: `${window.innerHeight - rect.top + 4}px` } : { top: `${rect.bottom + 4}px` }),
		}
		await nextTick()
		countrySearchRef.value?.focus()
	}
})

watch(
	() => props.modelValue,
	async (isOpen) => {
		show.value = isOpen
		if (!isOpen) return resetForm()
		// The form is emptied on close, so fill it on every opening
		fillFromCustomer(props.customer)
		fillFromSearch(props.initialName)
		await loadDialogData()
		// The country code arrives with the POS Profile
		if (!isEditMode.value && phoneNumber.value) updateMobileNumber()
	}
)

watch(show, (val) => emit("update:modelValue", val))

// =============================================================================
// Lifecycle Hooks
// =============================================================================

onMounted(() => {
	loadDialogData()
	document.addEventListener("click", handleClickOutside)
})

onBeforeUnmount(() => {
	document.removeEventListener("click", handleClickOutside)
})
</script>
