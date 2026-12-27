<template>
	<div class="ld" :class="{ 'ld--full': fullscreen }" role="status">
		<WaIcon name="sync" size="lg" />
		<p v-if="text">{{ text }}</p>
	</div>
</template>

<script setup>
import WaIcon from "@/components/common/WaIcon.vue"

defineProps({
	text: {
		type: String,
		default: () => __("Loading..."),
	},
	/** Fills the window, used while the POS starts */
	fullscreen: {
		type: Boolean,
		default: false,
	},
})
</script>
