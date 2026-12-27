<template>
	<div class="st-row desk-row">
		<label class="st-row__t" :for="fieldId">
			<b>{{ label }}</b>
			<small v-if="description" :id="`${fieldId}-d`">{{ description }}</small>
		</label>
		<span class="st-in">
			<input
				:id="fieldId"
				class="num"
				type="number"
				inputmode="decimal"
				:value="modelValue"
				:min="min"
				:max="max"
				:step="step"
				:aria-describedby="description ? `${fieldId}-d` : undefined"
				@input="$emit('update:modelValue', parseFloat($event.target.value) || 0)"
			/>
			<span v-if="unit">{{ unit }}</span>
		</span>
	</div>
</template>

<script setup>
import { computed } from "vue"

const props = defineProps({
	modelValue: {
		type: Number,
		default: 0,
	},
	label: {
		type: String,
		required: true,
	},
	description: {
		type: String,
		default: "",
	},
	/** Short unit shown inside the field */
	unit: {
		type: String,
		default: "",
	},
	min: {
		type: Number,
		default: undefined,
	},
	max: {
		type: Number,
		default: undefined,
	},
	step: {
		type: Number,
		default: 1,
	},
})

defineEmits(["update:modelValue"])

const fieldId = computed(
	() => `number-${Math.random().toString(36).substr(2, 9)}`,
)
</script>
