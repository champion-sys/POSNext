<template>
	<div ref="dropdownRef" class="top-pop-w">
		<button
			type="button"
			class="btn btn--ghost btn--sm top__b"
			:disabled="isChanging"
			:title="__('Language')"
			:aria-label="`${__('Language')}: ${localeConfig.nativeName}`"
			aria-haspopup="menu"
			:aria-expanded="isOpen"
			@click="toggleDropdown"
			@keydown.esc.stop="isOpen = false"
		>
			<span class="top-lang" lang="en">{{ locale.slice(0, 2).toUpperCase() }}</span>
			<WaIcon name="caret" size="xs" />
		</button>
		<div v-if="isOpen" class="top-pop top-pop--menu" role="menu" @keydown.esc.stop="isOpen = false">
			<button
				v-for="(config, code) in supportedLocales"
				:key="code"
				type="button"
				class="top-pop__i"
				role="menuitemradio"
				:aria-checked="locale === code"
				:lang="code"
				@click="selectLanguage(code)"
			>
				<span>{{ config.nativeName }}</span>
				<WaIcon v-if="locale === code" name="tick" />
			</button>
		</div>
	</div>
</template>

<script setup>
/** Language menu of the top bar. The list comes from POS Settings (allowed locales). */
import { onMounted, onUnmounted, ref } from "vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { useLocale } from "@/composables/useLocale"

const { locale, localeConfig, supportedLocales, changeLocale } = useLocale()

const isOpen = ref(false)
const isChanging = ref(false)
const dropdownRef = ref(null)

/** Toggles dropdown (disabled while changing language) */
const toggleDropdown = () => !isChanging.value && (isOpen.value = !isOpen.value)

async function selectLanguage(code) {
	isOpen.value = false
	if (code === locale.value || isChanging.value) return

	isChanging.value = true
	try {
		await changeLocale(code)
	} finally {
		isChanging.value = false
	}
}

const handleClickOutside = (e) => dropdownRef.value?.contains(e.target) || (isOpen.value = false)

onMounted(() => document.addEventListener("click", handleClickOutside))
onUnmounted(() => document.removeEventListener("click", handleClickOutside))
</script>
