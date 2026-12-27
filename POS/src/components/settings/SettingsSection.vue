<template>
	<section class="panel">
		<button
			v-if="collapsible"
			type="button"
			class="desk-fold"
			:aria-expanded="!isCollapsed"
			@click="isCollapsed = !isCollapsed"
		>
			<WaIcon :name="getIcon(icon)" />
			<b>{{ title }}</b>
			<WaIcon name="caret" size="xs" class="desk-fold__c" />
		</button>
		<header v-else class="st-body__h">
			<span class="st-body__ic"><WaIcon :name="getIcon(icon)" size="md" /></span>
			<div class="st-body__tt"><h2>{{ title }}</h2></div>
		</header>
		<div v-show="!isCollapsed" class="st-form"><slot /></div>
	</section>
</template>

<script setup>
import { ref } from "vue"
import WaIcon from "@/components/common/WaIcon.vue"

const props = defineProps({
	title: {
		type: String,
		required: true,
	},
	icon: {
		type: String,
		default: "settings",
	},
	collapsible: {
		type: Boolean,
		default: false,
	},
	collapsed: {
		type: Boolean,
		default: false,
	},
})

const isCollapsed = ref(props.collapsed)

// Icon names used by callers, mapped to the POS icon set
const icons = {
	settings: "gear",
	eye: "read",
	activity: "chart",
	"dollar-sign": "cash",
	maximize: "monitor",
	users: "users",
	printer: "print",
	truck: "cart",
	sliders: "table",
	"more-horizontal": "more",
	package: "store",
}

function getIcon(iconName) {
	return icons[iconName] || icons["settings"]
}
</script>
