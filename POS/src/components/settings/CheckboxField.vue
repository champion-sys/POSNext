<template>
	<div class="st-row desk-row">
		<label class="st-row__t" :for="fieldId">
			<b>{{ label }}</b>
			<small v-if="description" :id="`${fieldId}-d`">{{ description }}</small>
		</label>
		<button
			:id="fieldId"
			type="button"
			class="st-sw"
			role="switch"
			:aria-checked="Boolean(modelValue)"
			:aria-label="label"
			:aria-describedby="description ? `${fieldId}-d` : undefined"
			@click="$emit('update:modelValue', modelValue ? 0 : 1)"
		>
			<i></i>
		</button>
	</div>
</template>

<script setup>
import { computed } from "vue"

const props = defineProps({
	modelValue: {
		type: [Number, Boolean],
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
})

defineEmits(["update:modelValue"])

const fieldId = computed(
	() => `checkbox-${Math.random().toString(36).substr(2, 9)}`,
)
</script>
