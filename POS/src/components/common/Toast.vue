<template>
	<Teleport to="body">
		<div class="toast-wrap" role="status" aria-live="polite">
			<div v-for="toast in toasts" :key="toast.id" class="toast" :class="`is-${toast.type}`">
				<WaIcon :name="ICONS[toast.type] || ICONS.info" />
				<span class="toast__m">{{ toast.message || toast.title }}</span>
				<button type="button" class="toast__x" tabindex="-1" :aria-label="__('Dismiss')" @click="hideToast(toast.id)">
					<WaIcon name="x" />
				</button>
			</div>
		</div>
	</Teleport>
</template>

<script setup>
import WaIcon from "@/components/common/WaIcon.vue"
import { useToast } from "@/composables/useToast"

const { toasts, hideToast } = useToast()

const ICONS = { success: "tick", error: "error", warning: "warn", info: "info" }
</script>
