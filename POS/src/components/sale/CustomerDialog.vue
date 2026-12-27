<template>
	<WaDialog v-model="show" :title="__('Select Customer')" class="sm-dlg cust-dlg">
		<label class="field">
			<WaIcon name="search" />
			<input
				id="customer-search"
				name="customer-search"
				data-autofocus
				type="text"
				:value="searchTerm"
				:placeholder="__('Name, mobile or email')"
				autocomplete="off"
				:aria-label="__('Search customers')"
				@input="handleSearchInput"
				@keydown="handleKeydown"
			/>
			<button v-if="searchTerm" type="button" class="sel__x" :aria-label="__('Clear search')" @click="customerStore.clearSearch()"><WaIcon name="x" /></button>
		</label>

		<p v-if="!loading && allCustomers.length > 0" class="cl__note">
			<span>{{ showingRecent ? __("Recent & Frequent") : __("{0} of {1} customers", [customers.length, allCustomers.length]) }}</span>
			<span v-for="rec in recommendations" :key="rec.type">{{ rec.text }}</span>
		</p>

		<p v-if="loading" class="pop__none" role="status">{{ __("Loading customers...") }}</p>
		<div v-else-if="allCustomers.length === 0" class="pop__none">
			<b>{{ __("No customers available") }}</b><br />{{ __("Create your first customer to get started") }}
		</div>
		<div v-else-if="customers.length === 0 && searchTerm.trim()" class="pop__none">
			<b>{{ __('No results for "{0}"', [searchTerm]) }}</b><br />{{ __("Try a different search term or create a new customer") }}
		</div>
		<div v-else ref="list" class="cl">
			<button
				v-for="(customer, index) in customers"
				:key="customer.name"
				v-memo="[customer.name, index === selectedIndex]"
				type="button"
				class="cl__row"
				:class="{ 'is-hl': index === selectedIndex }"
				@click="selectCustomer(customer)"
			>
				<span class="who__av" aria-hidden="true">{{ (customer.customer_name || customer.name || "").trim().charAt(0) }}</span>
				<div>
					<b><bdi>{{ customer.customer_name }}</bdi></b>
					<small v-if="customerMeta(customer).length"><bdi v-for="part in customerMeta(customer)" :key="part">{{ part }}</bdi></small>
				</div>
			</button>
		</div>

		<template #foot>
			<span class="panel__note cl__hint"><kbd class="kbd">↑↓</kbd> <kbd class="kbd">Enter</kbd></span>
			<button type="button" class="btn" @click="show = false">{{ __("Cancel") }}</button>
			<button type="button" class="btn btn--pri" @click="createNewCustomer"><WaIcon name="plus" />{{ __("New Customer") }}<kbd class="kbd kbd--on-dark">Alt+N</kbd></button>
		</template>
	</WaDialog>

	<CreateCustomerDialog
		v-model="showCreateDialog"
		:pos-profile="posProfile"
		:initial-name="searchTerm.trim()"
		@customer-created="handleCustomerCreated"
	/>
</template>

<script setup>
import { useCustomerSearchStore } from "@/stores/customerSearch"
import { storeToRefs } from "pinia"
import { computed, nextTick, onMounted, ref, watch } from "vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import CreateCustomerDialog from "./CreateCustomerDialog.vue"

const props = defineProps({
	modelValue: Boolean,
	posProfile: String,
})

const emit = defineEmits(["update:modelValue", "customer-selected"])

// Use Pinia store
const customerStore = useCustomerSearchStore()
const {
	filteredCustomers,
	loading,
	selectedIndex,
	searchTerm,
	allCustomers,
	recommendations,
} = storeToRefs(customerStore)

// Local state
const showCreateDialog = ref(false)

const show = computed({
	get: () => props.modelValue,
	set: (val) => emit("update:modelValue", val),
})

// Alias for template compatibility
const customers = computed(() => filteredCustomers.value)

// Show recent customers label
const showingRecent = computed(
	() => !searchTerm.value && customers.value.length > 0,
)

// Load customers when dialog opens
watch(show, (newVal) => {
	if (newVal) {
		customerStore.clearSearch()
		// loadAllCustomers will skip if already loaded (unless forceReload=true)
		customerStore.loadAllCustomers(props.posProfile)
	}
})

// Handle search input with instant reactivity
function handleSearchInput(event) {
	const value = event.target.value
	customerStore.setSearchTerm(value)
}

const list = ref(null)
watch(selectedIndex, async (index) => {
	if (index < 0) return
	await nextTick()
	list.value?.children[index]?.scrollIntoView({ block: "nearest" })
})

const customerMeta = (customer) => [customer.mobile_no, customer.email_id, customer.customer_group].filter(Boolean)

// Keyboard navigation
function handleKeydown(event) {
	if (event.altKey && event.code === "KeyN") {
		event.preventDefault()
		createNewCustomer()
		return
	}
	if (customers.value.length === 0) return

	if (event.key === "ArrowDown") {
		event.preventDefault()
		customerStore.setSelectedIndex(
			Math.min(selectedIndex.value + 1, customers.value.length - 1),
		)
	} else if (event.key === "ArrowUp") {
		event.preventDefault()
		customerStore.setSelectedIndex(Math.max(selectedIndex.value - 1, -1))
	} else if (event.key === "Enter") {
		event.preventDefault()
		if (
			selectedIndex.value >= 0 &&
			selectedIndex.value < customers.value.length
		) {
			selectCustomer(customers.value[selectedIndex.value])
		} else if (customers.value.length === 1) {
			selectCustomer(customers.value[0])
		}
	}
}

onMounted(() => {
	if (props.posProfile) {
		customerStore.loadAllCustomers(props.posProfile)
		customerStore.loadCustomerHistory()
	}
})

function selectCustomer(customer) {
	// Track selection for recommendations
	customerStore.trackCustomerSelection(customer.name)

	emit("customer-selected", customer)
	show.value = false
}

function createNewCustomer() {
	showCreateDialog.value = true
}

async function handleCustomerCreated(customer) {
	if (props.posProfile) {
		await customerStore.addCustomerToCache(customer)
	}

	// Track new customer selection
	customerStore.trackCustomerSelection(customer.name)

	emit("customer-selected", customer)
	show.value = false
}
</script>
