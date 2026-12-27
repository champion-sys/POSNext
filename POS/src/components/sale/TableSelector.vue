<template>
	<button type="button" class="tk__tbl" :class="{ 'is-on': modelValue }" :disabled="disabled" @click="openPicker">
		<WaIcon name="grid" />
		<span>{{ __("Table No") }}</span>
		<b class="num">{{ modelValue || "—" }}</b>
	</button>

	<WaDialog v-model="showDialog" :title="__('Choose a table')" class="sm-dlg">
		<template #head-end>
			<span class="panel__note tbl__type">{{ __(orderType || "") }}</span>
		</template>
		<div class="tbl__bar">
			<label class="field">
				<WaIcon name="search" />
				<input v-model="searchQuery" type="text" data-autofocus :placeholder="__('Search table number')" :aria-label="__('Search table number')" />
			</label>
			<button
				v-if="modelValue"
				type="button"
				class="btn btn--danger"
				:title="__('Deselect currently selected table')"
				@click="selectTable(null)"
			>{{ __("Clear") }}</button>
		</div>
		<p v-if="isLoading" class="pop__none" role="status">{{ __("Loading tables...") }}</p>
		<p v-else-if="tables.length === 0" class="pop__none">{{ __("No tables found for this order type.") }}</p>
		<p v-else-if="filteredTables.length === 0" class="pop__none">{{ __('No matches found for "{0}"', [searchQuery]) }}</p>
		<div v-else class="tbl">
			<button
				v-for="table in filteredTables"
				:key="table.table_no"
				type="button"
				class="tbl__b"
				:class="{ 'is-on': modelValue === table.table_no }"
				:aria-pressed="modelValue === table.table_no"
				:title="table.warehouse"
				@click="selectTable(table.table_no)"
			>
				<b class="num">{{ table.table_no }}</b>
				<small>{{ formatWarehouse(table.warehouse) }}</small>
			</button>
		</div>
	</WaDialog>
</template>

<script setup>
import { ref, watch, computed } from "vue"
import { call } from "frappe-ui"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"

const props = defineProps({
	modelValue: {
		type: String,
		default: null,
	},
	orderType: {
		type: String,
		required: true,
	},
	disabled: {
		type: Boolean,
		default: false,
	},
})

const emit = defineEmits(["update:modelValue"])

const showDialog = ref(false)
const tables = ref([])
const isLoading = ref(false)
const searchQuery = ref("")

// Compute tables matching the search filter
const filteredTables = computed(() => {
	const query = searchQuery.value.trim().toLowerCase()
	if (!query) return tables.value

	return tables.value.filter(
		(t) =>
			String(t.table_no).toLowerCase().includes(query) ||
			String(t.warehouse || "")
				.toLowerCase()
				.includes(query),
	)
})

// Clean up warehouse string for short display (e.g. remove order type suffix or company suffix)
function formatWarehouse(wh) {
	if (!wh) return ""
	// Remove pos_order_type and company code suffix if present
	const cleaned = wh.split(" - ")[0]
	return cleaned || wh
}

async function fetchTables(orderType) {
	if (!orderType) {
		tables.value = []
		return
	}

	isLoading.value = true
	try {
		const res = await call("frappe.client.get_list", {
			doctype: "POS Table",
			filters: { pos_order_type: orderType },
			fields: ["table_no", "warehouse"],
			limit_page_length: 100,
		})
		tables.value = res?.message || res || []
	} catch (e) {
		console.error("Failed to load POS Tables", e)
		tables.value = []
	} finally {
		isLoading.value = false
	}
}

function openPicker() {
	if (props.disabled) return
	showDialog.value = true
	// Always refresh or load if empty
	if (tables.value.length === 0) {
		fetchTables(props.orderType)
	}
}

function selectTable(tableNo) {
	emit("update:modelValue", tableNo)
	showDialog.value = false
	// Reset search input after selection
	searchQuery.value = ""
}

watch(
	() => props.orderType,
	(newType) => {
		tables.value = []
		if (showDialog.value) {
			fetchTables(newType)
		}
	},
)
</script>
