<template>
	<span class="badge sbg" :class="[toneClass, `sbg--${size}`]">
		<svg
			v-if="icon"
			class="sbg__ico"
			:fill="iconFill"
			stroke="currentColor"
			viewBox="0 0 24 24"
			aria-hidden="true"
		>
			<path
				:stroke-linecap="strokeLinecap"
				:stroke-linejoin="strokeLinejoin"
				:stroke-width="strokeWidth"
				:d="icon"
			/>
		</svg>
		<template v-if="label || value">
			<span v-if="label" class="sbg__lbl">{{ label }}</span>
			<b v-if="value" class="num">{{ value }}</b>
		</template>
		<b v-else>{{ text }}</b>
	</span>
</template>

<script setup>
import { computed } from "vue"

const props = defineProps({
	variant: {
		type: String,
		default: "blue", // blue, green, orange, red, gray
		validator: (value) =>
			["blue", "green", "orange", "red", "gray"].includes(value),
	},
	icon: {
		type: String,
		default: null,
	},
	iconFill: {
		type: String,
		default: "none",
	},
	strokeLinecap: {
		type: String,
		default: "round",
	},
	strokeLinejoin: {
		type: String,
		default: "round",
	},
	strokeWidth: {
		type: String,
		default: "2",
	},
	text: {
		type: String,
		default: "",
	},
	label: {
		type: String,
		default: null,
	},
	value: {
		type: String,
		default: null,
	},
	size: {
		type: String,
		default: "sm", // xs, sm, md
		validator: (value) => ["xs", "sm", "md"].includes(value),
	},
})

const TONES = {
	blue: "badge--nf",
	green: "badge--ok",
	orange: "badge--wn",
	red: "badge--dg",
	gray: "sbg--gray",
}
const toneClass = computed(() => TONES[props.variant] || TONES.blue)
</script>

