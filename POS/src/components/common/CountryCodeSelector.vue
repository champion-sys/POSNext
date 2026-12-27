<template>
	<div class="sel sel--cc" ref="selectorRef">
		<button
			type="button"
			:class="['field', 'sel__btn', { 'is-open': isOpen }]"
			:disabled="disabled"
			aria-haspopup="listbox"
			:aria-expanded="isOpen"
			:aria-label="selectedCountry?.name || __('Search countries...')"
			@click="toggleDropdown"
		>
			<img v-if="selectedCountry" class="cc__flag" :src="selectedCountry.flagUrl" alt="" @error="handleImageError" />
			<span class="sel__t num sd-ltr">{{ selectedCountry?.isd || "+1" }}</span>
			<WaIcon name="caret" />
		</button>

		<div v-if="isOpen" class="pop pop--cc" :style="{ top: dropdownPosition }">
			<label class="field pop__q">
				<WaIcon name="search" />
				<input
					ref="searchInputRef"
					v-model="searchQuery"
					type="text"
					autocomplete="off"
					:placeholder="__('Search countries...')"
					:aria-label="__('Search countries...')"
					@keydown.escape.prevent.stop="closeDropdown"
					@keydown.enter.prevent.stop="selectFirstFiltered"
				/>
			</label>
			<div class="pop__list" role="listbox">
				<p v-if="loading" class="pop__none">{{ __('Searching...') }}</p>
				<p v-else-if="filteredCountries.length === 0" class="pop__none">{{ __('No countries found') }}</p>
				<button
					v-for="country in filteredCountries"
					:key="country.code"
					type="button"
					role="option"
					:class="['pop__i', { 'is-on': selectedCountry?.code === country.code }]"
					:aria-selected="selectedCountry?.code === country.code"
					@click="selectCountry(country)"
				>
					<img class="cc__flag" :src="country.flagUrl" alt="" loading="lazy" @error="handleImageError" />
					<span class="pop__t">{{ country.name }}</span>
					<span class="num sd-ltr">{{ country.isd }}</span>
				</button>
			</div>
		</div>
	</div>
</template>

<script setup>
import { useCountryCodes } from "@/composables/useCountryCodes"
import WaIcon from "@/components/common/WaIcon.vue"
import { computed, onBeforeUnmount, onMounted, ref, watch, nextTick } from "vue"

const props = defineProps({
	modelValue: {
		type: String,
		default: "",
	},
	disabled: {
		type: Boolean,
		default: false,
	},
	defaultCountry: {
		type: String,
		default: "United States", // Default to US
	},
})

const emit = defineEmits(["update:modelValue", "country-change"])

const {
	countries,
	loading,
	loadCountries,
	findCountryByISD,
	findCountryByName,
	findCountryByCode,
} = useCountryCodes()

const isOpen = ref(false)
const searchQuery = ref("")
const selectedCountry = ref(null)
const selectorRef = ref(null)
const searchInputRef = ref(null)
const dropdownPosition = ref("100%")

// Filter countries based on search
const filteredCountries = computed(() => {
	if (!searchQuery.value) return countries.value

	const query = searchQuery.value.toLowerCase()
	return countries.value.filter(
		(country) =>
			country.name.toLowerCase().includes(query) ||
			country.isd.includes(query) ||
			country.code.toLowerCase().includes(query)
	)
})

// Toggle dropdown
function toggleDropdown() {
	if (props.disabled) return
	isOpen.value = !isOpen.value
	if (isOpen.value) {
		nextTick(() => {
			searchInputRef.value?.focus()
		})
	}
}

// Close dropdown
function closeDropdown() {
	isOpen.value = false
	searchQuery.value = ""
}

// Select country
function selectCountry(country) {
	selectedCountry.value = country
	emit("update:modelValue", country.isd)
	emit("country-change", country)
	closeDropdown()
}

// Select first filtered country (when pressing Enter in search)
function selectFirstFiltered() {
	if (filteredCountries.value.length > 0) {
		selectCountry(filteredCountries.value[0])
	}
}

// Handle flag image load error
function handleImageError(event) {
	// Hide the broken image, the code next to it is enough
	event.target.style.display = "none"
}

// Close dropdown when clicking outside
function handleClickOutside(event) {
	if (selectorRef.value && !selectorRef.value.contains(event.target)) {
		closeDropdown()
	}
}

// Watch for external value changes
watch(
	() => props.modelValue,
	(newValue) => {
		if (newValue && newValue !== selectedCountry.value?.isd) {
			const country = findCountryByISD(newValue)
			if (country) {
				selectedCountry.value = country
			}
		}
	}
)

// Initialize
onMounted(async () => {
	await loadCountries()

	// Set initial country
	if (props.modelValue) {
		const country = findCountryByISD(props.modelValue)
		if (country) {
			selectedCountry.value = country
		}
	} else if (props.defaultCountry) {
		// Try to find default country by name or code
		const country =
			findCountryByName(props.defaultCountry) || findCountryByCode(props.defaultCountry)
		if (country) {
			selectedCountry.value = country
			emit("update:modelValue", country.isd)
			emit("country-change", country)
		}
	}

	// Add click outside listener
	document.addEventListener("click", handleClickOutside)
})

// Cleanup
onBeforeUnmount(() => {
	document.removeEventListener("click", handleClickOutside)
})
</script>
