<template>
	<span :class="['wa-ico', `wa-ico--${size}`]" aria-hidden="true" v-html="svg"></span>
</template>

<script setup>
import { computed } from "vue"
import { POS_ICONS } from "@/utils/posIcons"

const props = defineProps({
	name: { type: String, required: true },
	/** xs | sm | md | lg */
	size: { type: String, default: "sm" },
})

// Static strings from posIcons.js only — never user data
const svg = computed(() => POS_ICONS[props.name] || "")
</script>
