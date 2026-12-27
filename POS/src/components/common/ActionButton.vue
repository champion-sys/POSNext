<template>
	<button
		type="button"
		class="btn btn--ghost btn--icon abtn"
		:class="[`abtn--${variant}`, `abtn--${size}`, { 'is-busy': animate }]"
		:title="title"
		:aria-label="title || undefined"
		@click="$emit('click', $event)"
	>
		<svg class="abtn__ico" :fill="iconFill" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
			<path
				:stroke-linecap="strokeLinecap"
				:stroke-linejoin="strokeLinejoin"
				:stroke-width="strokeWidth"
				:d="icon"
			/>
		</svg>
		<span v-if="badge" class="abtn__n num">{{ badge }}</span>
	</button>
</template>

<script setup>
defineProps({
	icon: {
		type: String,
		required: true,
	},
	title: {
		type: String,
		default: "",
	},
	variant: {
		type: String,
		default: "gray", // gray, green, orange, red, blue
		validator: (value) =>
			["gray", "green", "orange", "red", "blue"].includes(value),
	},
	size: {
		type: String,
		default: "md", // sm, md, lg
		validator: (value) => ["sm", "md", "lg"].includes(value),
	},
	badge: {
		type: [String, Number],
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
	animate: {
		type: Boolean,
		default: false,
	},
})

defineEmits(["click"])
</script>
