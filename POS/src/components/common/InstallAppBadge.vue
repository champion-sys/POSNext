<template>
	<!-- In the page flow, under the top bar. Hidden on wide screens (pos-x-app.css) -->
	<section v-if="showBadge" class="pwa" aria-labelledby="install-banner-title">
		<span class="top__mark"><WaIcon name="device" size="md" /></span>
		<div class="pwa__t">
			<b id="install-banner-title">{{ __("Install POSNext") }}</b>
			<small>{{ __("Faster access and offline support") }}</small>
			<button type="button" class="pwa__later" @click="handleSnooze">{{ __("Snooze for 7 days") }}</button>
		</div>
		<button type="button" class="btn btn--sm btn--pri" @click="handleInstall">{{ __("Install") }}</button>
		<button
			type="button"
			class="btn btn--sm btn--ghost btn--icon"
			:aria-label="__('Close')"
			:title="__('Close (shows again next session)')"
			@click="handleDismiss"
		>
			<WaIcon name="x" />
		</button>
	</section>
</template>

<script setup>
import WaIcon from "@/components/common/WaIcon.vue"
import { usePWAInstall } from "@/composables/usePWAInstall"
import { computed } from "vue"

const { showInstallBadge, promptInstall, dismissBadge, snoozeBadge } =
	usePWAInstall()

const showBadge = computed(() => showInstallBadge.value)

const handleInstall = async () => {
	await promptInstall()
}

const handleDismiss = () => {
	dismissBadge()
}

const handleSnooze = () => {
	snoozeBadge()
}
</script>
