<template>
	<WaDialog v-model="show" raw class="pick" :aria-label="dialogTitle">
			<header class="ln2-head">
				<span class="ln2-pic">
					<img v-if="item?.image" :src="item.image" alt="" />
					<WaIcon v-else name="image" size="lg" />
				</span>
				<span class="ln2-t">
					<h2 class="dlg__title">{{ item?.item_name }}</h2>
					<span>{{ dialogTitle }}</span>
				</span>
				<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Close')" @click="show = false">
					<WaIcon name="x" />
				</button>
			</header>

			<div class="dlg__body">
				<!-- Batches: one tap chooses and adds -->
				<template v-if="item?.has_batch_no">
					<div v-if="batchesResource.loading" class="pick__none" role="status">
						<WaIcon name="sync" size="lg" class="is-spin" /><span>{{ __('Loading batches...') }}</span>
					</div>
					<div v-else-if="availableBatches.length === 0" class="pick__none">
						<WaIcon name="warn" size="lg" /><b>{{ __('No batches in stock') }}</b>
					</div>
					<div v-else class="pick__rows">
						<button
							v-for="batch in availableBatches"
							:key="batch.batch_no"
							type="button"
							class="pick__row"
							:class="{ 'is-on': selectedBatch?.batch_no === batch.batch_no }"
							:aria-pressed="selectedBatch?.batch_no === batch.batch_no"
							@click="selectBatch(batch)"
						>
							<span class="pick__t">
								<b class="num">{{ batch.batch_no }}</b>
								<small v-if="batch.expiry_date">{{ __('Exp: {0}', [formatDate(batch.expiry_date)]) }}</small>
							</span>
							<span class="pick__e"><small>{{ __('Qty: {0}', [batch.qty]) }}</small></span>
						</button>
					</div>
				</template>

				<!-- Serial numbers: as many as sold -->
				<template v-if="item?.has_serial_no">
					<label class="field">
						<WaIcon name="search" />
						<input v-model="serialSearchQuery" type="text" autocomplete="off" :placeholder="__('Search serial numbers...')" />
					</label>
					<div class="pick__l">
						<span>{{ __('{0} selected', [totalSelectedSerials]) }}</span>
						<span>
							<button v-if="selectedSerials.length > 0" type="button" class="pick__link" @click="clearAllSerials">{{ __('Clear All') }}</button>
							<button
								v-if="filteredSerials.length > 0 && selectedSerials.length < filteredSerials.length"
								type="button"
								class="pick__link"
								@click="selectAllSerials"
							>{{ __('Select All') }}</button>
						</span>
					</div>
					<div v-if="isLoadingSerials" class="pick__none" role="status">
						<WaIcon name="sync" size="lg" class="is-spin" /><span>{{ __('Loading serial numbers...') }}</span>
					</div>
					<div v-else-if="availableSerials.length === 0" class="pick__none">
						<WaIcon name="warn" size="lg" /><b>{{ __('No serial numbers available') }}</b>
					</div>
					<div v-else-if="filteredSerials.length === 0" class="pick__none">
						<WaIcon name="search" size="lg" /><b>{{ __('No serial numbers match your search') }}</b>
					</div>
					<div v-else class="pick__rows">
						<button
							v-for="serial in filteredSerials"
							:key="serial.serial_no"
							type="button"
							class="pick__row"
							:class="{ 'is-on': isSerialSelected(serial.serial_no) }"
							:aria-pressed="isSerialSelected(serial.serial_no)"
							@click="toggleSerial(serial)"
						>
							<span class="pick__box num">{{ isSerialSelected(serial.serial_no) ? getSelectionOrder(serial.serial_no) : '' }}</span>
							<span class="pick__t">
								<b class="num">{{ serial.serial_no }}</b>
								<small v-if="serial.warehouse">{{ serial.warehouse }}</small>
							</span>
						</button>
					</div>
				</template>
			</div>

			<footer class="dlg__foot">
				<button type="button" class="btn" @click="show = false">{{ __('Cancel') }}</button>
				<button v-if="item?.has_serial_no" type="button" class="btn btn--pri" :disabled="!isValid" @click="handleConfirm">
					{{ __('Add') }}<span v-if="totalSelectedSerials" class="num">{{ totalSelectedSerials }}</span>
				</button>
			</footer>
	</WaDialog>
</template>

<script setup>
import { createResource } from "frappe-ui"
import { computed, ref, watch } from "vue"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { useSerialNumberStore } from "@/stores/serialNumber"
import { usePOSCartStore } from "@/stores/posCart"
import { getCachedBatchData, getCachedSerialData } from "@/utils/offline/items"
import { isOffline } from "@/utils/offline"

const props = defineProps({
	modelValue: Boolean,
	item: Object,
	quantity: {
		type: Number,
		default: 1,
	},
	warehouse: String,
	posProfile: String,
})

const emit = defineEmits(["update:modelValue", "batch-serial-selected"])

// Serial Number Store for caching
const serialStore = useSerialNumberStore()

// Cart store to check quantities already in cart
const cartStore = usePOSCartStore()

const show = ref(props.modelValue)
const dialogTitle = computed(() =>
	props.item?.has_batch_no ? __("Choose the batch to add it") : __("Select Serial Numbers"),
)
const warehouseBatches = ref([]) // Raw batches from warehouse
const availableSerials = ref([])
const selectedBatch = ref(null)
const selectedSerials = ref([])
const serialSearchQuery = ref("")

// Computed: Available batches with cart quantities subtracted
const availableBatches = computed(() => {
	return warehouseBatches.value.map((batch) => {
		// Find quantity of this batch already in cart
		const cartQtyForBatch = cartStore.invoiceItems
			.filter((item) =>
				item.item_code === props.item?.item_code &&
				item.batch_no === batch.batch_no
			)
			.reduce((sum, item) => sum + (item.quantity || 0), 0)

		return {
			...batch,
			qty: Math.max(0, batch.qty - cartQtyForBatch), // Available = warehouse - cart
		}
	}).filter((batch) => batch.qty > 0) // Only show batches with available qty
})

// Resource for loading batches with actual stock quantities
const batchesResource = createResource({
	url: "pos_next.api.items.get_item_details",
	makeParams() {
		return {
			item_code: props.item?.item_code,
			pos_profile: props.posProfile,
		}
	},
	auto: false,
	async onSuccess(data) {
		if (data && data.batch_no_data && Array.isArray(data.batch_no_data)) {
			// Store raw warehouse batch data
			warehouseBatches.value = data.batch_no_data.map((batch) => ({
				batch_no: batch.batch_no,
				qty: batch.batch_qty,
				expiry_date: batch.expiry_date,
				manufacturing_date: batch.manufacturing_date,
			}))
		}
	},
	onError(error) {
		console.error("Error loading batches:", error)
	},
})

watch(
	() => props.modelValue,
	(val) => {
		show.value = val
		if (val && props.item) {
			loadBatchesOrSerials()
		}
	},
)

watch(show, (val) => {
	emit("update:modelValue", val)
	if (!val) {
		resetSelection()
	}
})

const totalSelectedSerials = computed(() => {
	return selectedSerials.value.length
})

const filteredSerials = computed(() => {
	if (!serialSearchQuery.value.trim()) {
		return availableSerials.value
	}
	const query = serialSearchQuery.value.toLowerCase().trim()
	return availableSerials.value.filter((serial) =>
		serial.serial_no.toLowerCase().includes(query)
	)
})

const isValid = computed(() => {
	if (props.item?.has_batch_no) {
		return selectedBatch.value !== null
	}
	if (props.item?.has_serial_no) {
		// Valid if at least one serial is selected
		return totalSelectedSerials.value >= 1
	}
	return true
})

// Use store loading state for serials
const isLoadingSerials = computed(() => serialStore.loading)

async function loadBatchesOrSerials() {
	if (props.item?.has_batch_no) {
		// Try cached data first when offline
		if (isOffline()) {
			const cachedBatches = await getCachedBatchData(props.item.item_code)
			if (cachedBatches && cachedBatches.length > 0) {
				warehouseBatches.value = cachedBatches.map((batch) => ({
					batch_no: batch.batch_no,
					qty: batch.batch_qty,
					expiry_date: batch.expiry_date,
					manufacturing_date: batch.manufacturing_date,
				}))
				return
			}
		}
		// Fetch from server when online
		batchesResource.reload()
	} else if (props.item?.has_serial_no) {
		// Try cached data first when offline
		if (isOffline()) {
			const cachedSerials = await getCachedSerialData(props.item.item_code)
			if (cachedSerials && cachedSerials.length > 0) {
				availableSerials.value = cachedSerials
				return
			}
		}
		// Set warehouse in store
		serialStore.setWarehouse(props.warehouse)
		// Fetch from store (uses cache if valid)
		const serials = await serialStore.fetchSerials(props.item.item_code)
		availableSerials.value = serials
	}
}

function selectBatch(batch) {
	selectedBatch.value = batch
	// Nothing else to choose: add at once
	if (!props.item?.has_serial_no) handleConfirm()
}

function toggleSerial(serial) {
	const index = selectedSerials.value.findIndex(
		(s) => s.serial_no === serial.serial_no,
	)
	if (index > -1) {
		selectedSerials.value.splice(index, 1)
	} else {
		// Allow selecting multiple serial numbers without limit
		selectedSerials.value.push(serial)
	}
}

function isSerialSelected(serialNo) {
	return selectedSerials.value.some((s) => s.serial_no === serialNo)
}

function getSelectionOrder(serialNo) {
	return selectedSerials.value.findIndex((s) => s.serial_no === serialNo) + 1
}

function selectAllSerials() {
	// Add all filtered serials that aren't already selected
	filteredSerials.value.forEach((serial) => {
		if (!isSerialSelected(serial.serial_no)) {
			selectedSerials.value.push(serial)
		}
	})
}

function clearAllSerials() {
	selectedSerials.value = []
}

function handleConfirm() {
	const result = {}

	if (props.item?.has_batch_no && selectedBatch.value) {
		result.batch_no = selectedBatch.value.batch_no
	}

	if (props.item?.has_serial_no) {
		const selectedList = selectedSerials.value.map((s) => s.serial_no)
		result.serial_no = selectedList.join("\n")
		result.quantity = selectedList.length

		// Remove selected serials from cache (they're now in cart)
		serialStore.consumeSerials(props.item.item_code, selectedList)
	}

	emit("batch-serial-selected", result)
	show.value = false
}

function resetSelection() {
	selectedBatch.value = null
	selectedSerials.value = []
	serialSearchQuery.value = ""
	warehouseBatches.value = []
	// Don't clear availableSerials - it's managed by the store cache
}

function formatDate(dateStr) {
	if (!dateStr) return ""
	return new Date(dateStr).toLocaleDateString()
}
</script>
