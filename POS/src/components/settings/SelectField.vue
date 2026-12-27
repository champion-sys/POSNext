<template>
	<div class="st-row desk-row">
		<label class="st-row__t" :for="fieldId">
			<b>{{ label }}</b>
			<small v-if="description" :id="`${fieldId}-d`">{{ description }}</small>
		</label>
		<span class="st-in desk-sel">
			<select
				:id="fieldId"
				:value="modelValue"
				:aria-describedby="description ? `${fieldId}-d` : undefined"
				@change="$emit('update:modelValue', $event.target.value)"
			>
				<option value="">{{ __('-- Select --') }}</option>
				<option v-for="option in options" :key="option.value" :value="option.value">
					{{ option.label }}
				</option>
			</select>
			<WaIcon name="caret" size="xs" />
		</span>
	</div>
</template>

<script setup>
import { computed } from "vue"
import WaIcon from "@/components/common/WaIcon.vue"

const props = defineProps({
	modelValue: {
		type: [String, Number],
		default: "",
	},
	label: {
		type: String,
		required: true,
	},
	description: {
		type: String,
		default: "",
	},
	options: {
		type: Array,
		default: () => [],
	},
})

defineEmits(["update:modelValue"])

const fieldId = computed(
	() => `select-${Math.random().toString(36).substr(2, 9)}`,
)
</script>
