<template>
	<div v-if="normalizedOptions.length" class="vsw vsw--dark ot" role="group" :aria-label="label">
		<button
			v-for="opt in normalizedOptions"
			:key="opt.value"
			type="button"
			:class="{ 'is-on': opt.value === modelValue }"
			:aria-pressed="opt.value === modelValue"
			@click="selectOption(opt.value)"
		>{{ __(opt.label) }}</button>
	</div>
</template>

<script setup>
import { computed, watch } from "vue"
import { usePOSOrderTypesStore } from "@/stores/posOrderTypes"

const props = defineProps({
	modelValue: {
		type: String,
		default: null,
	},
	options: {
		type: Array,
		default: () => [
			{ label: "Dine In", value: "Dine In" },
			{ label: "Takeaway", value: "Takeaway" },
		],
	},
	label: {
		type: String,
		default: "Order Type",
	},
	posProfile: {
		type: String,
		default: null,
	},
})

const emit = defineEmits(["update:modelValue"])
const orderTypesStore = usePOSOrderTypesStore()

// Update both v-model and the store when an option is clicked manually
const selectOption = (value) => {
	orderTypesStore.setSelectedOrderType(value)
	emit("update:modelValue", value)
}

// Fetch order types when posProfile is available.
watch(
	() => props.posProfile,
	(profile) => {
		if (profile) {
			orderTypesStore.loadOrderTypes(profile)
		}
	},
	{ immediate: true },
)

const selectedOrderTypeValue = computed(
	() => orderTypesStore.selectedOrderType ?? null,
)
const orderTypeOptions = computed(() => orderTypesStore.orderTypeOptions ?? [])

// Sync Parent -> Store
watch(
	() => props.modelValue,
	(newVal) => {
		if (newVal && newVal !== selectedOrderTypeValue.value) {
			orderTypesStore.setSelectedOrderType(newVal)
		}
	},
	{ immediate: true },
)

// Sync Store -> Parent (push explicit default from profile)
watch(selectedOrderTypeValue, (storeSel) => {
	if (storeSel && storeSel !== props.modelValue) {
		emit("update:modelValue", storeSel)
	}
})

const normalizedOptions = computed(() => {
	const source =
		Array.isArray(orderTypeOptions.value) && orderTypeOptions.value.length > 0
			? orderTypeOptions.value
			: props.options || []

	return source
		.filter((o) => o && (o.value || o.value === "") && o.label)
		.map((o) => ({
			label: String(o.label),
			value: String(o.value),
			default: Number(o.default || 0),
			has_tables: Boolean(o.has_tables || 0),
		}))
})
</script>
