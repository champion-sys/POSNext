<template>
	<div class="sel" ref="containerRef">
		<div :class="['field', 'sel__box', { 'is-open': showDropdown }]">
			<svg v-if="icon" class="wa-ico" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" :d="icon" />
			</svg>
			<input
				ref="inputRef"
				v-model="searchQuery"
				type="text"
				role="combobox"
				autocomplete="off"
				:aria-expanded="showDropdown"
				:aria-label="placeholder"
				:placeholder="placeholder"
				@focus="handleFocus"
				@input="handleInput"
				@keydown="handleKeydown"
			/>
			<button v-if="modelValue" type="button" class="sel__x" :aria-label="__('Clear selection')" @click="clearSelection">
				<WaIcon name="x" />
			</button>
			<button type="button" class="sel__x" tabindex="-1" :aria-label="placeholder" @click="toggleDropdown">
				<WaIcon name="caret" />
			</button>
		</div>

		<div v-if="showDropdown" class="pop">
			<p v-if="loading" class="pop__none">{{ __('Searching...') }}</p>
			<p v-else-if="filteredOptions.length === 0" class="pop__none">
				{{ searchQuery ? __('No results found') : __('No options available') }}
			</p>
			<div v-else class="pop__list" role="listbox">
				<button v-if="!required && modelValue" type="button" class="pop__i pop__i--clear" @click="clearSelection">
					<WaIcon name="x" />
					<span class="pop__t">{{ __('Clear selection') }}</span>
				</button>
				<button
					v-for="(option, index) in paginatedOptions"
					:key="option.value"
					type="button"
					role="option"
					data-option
					:class="['pop__i', { 'is-on': option.value === modelValue, 'is-hl': index === highlightedIndex }]"
					:aria-selected="option.value === modelValue"
					@click="selectOption(option)"
				>
					<span class="pop__t">
						<span><template v-for="(part, n) in matchParts(option.label)" :key="n"><mark v-if="part.hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></span>
						<small v-if="option.subtitle">{{ option.subtitle }}</small>
					</span>
					<WaIcon v-if="option.value === modelValue" name="tick" />
				</button>
				<button v-if="hasMore" type="button" class="pop__i pop__i--more" @click="loadMore">
					{{ __('Load more ({0} remaining)', [(filteredOptions.length - displayLimit)]) }}
				</button>
			</div>
		</div>
	</div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import WaIcon from "@/components/common/WaIcon.vue"

const props = defineProps({
	modelValue: {
		type: [String, Number],
		default: "",
	},
	options: {
		type: Array,
		default: () => [],
	},
	placeholder: {
		type: String,
		default: __("Search..."),
	},
	icon: {
		type: String,
		default: "",
	},
	required: {
		type: Boolean,
		default: false,
	},
	loading: {
		type: Boolean,
		default: false,
	},
	// For async search
	searchable: {
		type: Boolean,
		default: true,
	},
	minSearchLength: {
		type: Number,
		default: 0,
	},
})

const emit = defineEmits(["update:modelValue", "search"])

const containerRef = ref(null)
const inputRef = ref(null)
const searchQuery = ref("")
const showDropdown = ref(false)
const highlightedIndex = ref(-1)
const displayLimit = ref(50)

// Find selected option label
const selectedOption = computed(() => {
	return props.options.find((opt) => opt.value === props.modelValue)
})

// Update search query when selection changes
watch(
	() => props.modelValue,
	(newValue) => {
		if (newValue && selectedOption.value) {
			searchQuery.value = selectedOption.value.label
		} else if (!newValue) {
			searchQuery.value = ""
		}
	},
	{ immediate: true },
)

// Filter options based on search
const filteredOptions = computed(() => {
	if (!searchQuery.value || searchQuery.value === selectedOption.value?.label) {
		return props.options
	}

	const query = searchQuery.value.toLowerCase()
	return props.options.filter((option) => {
		const label = option.label.toLowerCase()
		const subtitle = option.subtitle?.toLowerCase() || ""
		return label.includes(query) || subtitle.includes(query)
	})
})

// Paginated options for performance
const paginatedOptions = computed(() => {
	return filteredOptions.value.slice(0, displayLimit.value)
})

const hasMore = computed(() => {
	return filteredOptions.value.length > displayLimit.value
})

function handleFocus() {
	showDropdown.value = true
	highlightedIndex.value = -1
	// Select all text for easy replacement
	if (searchQuery.value) {
		inputRef.value?.select()
	}
}

function handleInput() {
	showDropdown.value = true
	highlightedIndex.value = -1
	displayLimit.value = 50 // Reset pagination

	// Emit search event for async searching
	if (props.searchable && searchQuery.value.length >= props.minSearchLength) {
		emit("search", searchQuery.value)
	}
}

function handleKeydown(e) {
	if (!showDropdown.value) {
		if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			showDropdown.value = true
			e.preventDefault()
			return
		}
	}

	switch (e.key) {
		case "ArrowDown":
			e.preventDefault()
			highlightedIndex.value = Math.min(
				highlightedIndex.value + 1,
				paginatedOptions.value.length - 1,
			)
			scrollToHighlighted()
			break
		case "ArrowUp":
			e.preventDefault()
			highlightedIndex.value = Math.max(highlightedIndex.value - 1, -1)
			scrollToHighlighted()
			break
		case "Enter":
			e.preventDefault()
			if (highlightedIndex.value >= 0) {
				selectOption(paginatedOptions.value[highlightedIndex.value])
			}
			break
		case "Escape":
			// First Escape closes the list, the next one reaches the dialog
			if (!showDropdown.value) return
			e.preventDefault()
			e.stopPropagation()
			closeDropdown()
			break
		case "Tab":
			closeDropdown()
			break
	}
}

function toggleDropdown() {
	showDropdown.value = !showDropdown.value
	if (showDropdown.value) {
		inputRef.value?.focus()
	}
}

function selectOption(option) {
	emit("update:modelValue", option.value)
	searchQuery.value = option.label
	closeDropdown()
	inputRef.value?.blur()
}

function clearSelection() {
	emit("update:modelValue", "")
	searchQuery.value = ""
	showDropdown.value = false
	inputRef.value?.focus()
}

function closeDropdown() {
	showDropdown.value = false
	highlightedIndex.value = -1
	// Restore selected option label if exists
	if (selectedOption.value) {
		searchQuery.value = selectedOption.value.label
	}
}

function loadMore() {
	displayLimit.value += 50
}

function scrollToHighlighted() {
	// Scroll highlighted item into view
	const items = containerRef.value?.querySelectorAll("[data-option]")
	if (items && highlightedIndex.value >= 0) {
		items[highlightedIndex.value]?.scrollIntoView({
			block: "nearest",
			behavior: "smooth",
		})
	}
}

// Label split around the typed text, so the match can be marked without v-html
function matchParts(text) {
	const label = String(text ?? "")
	const query = searchQuery.value.toLowerCase()
	const at = query && searchQuery.value !== selectedOption.value?.label ? label.toLowerCase().indexOf(query) : -1
	if (at === -1) return [{ text: label, hit: false }]
	return [
		{ text: label.slice(0, at), hit: false },
		{ text: label.slice(at, at + query.length), hit: true },
		{ text: label.slice(at + query.length), hit: false },
	].filter((part) => part.text)
}

// Click outside to close
function handleClickOutside(event) {
	if (containerRef.value && !containerRef.value.contains(event.target)) {
		closeDropdown()
	}
}

onMounted(() => {
	document.addEventListener("click", handleClickOutside)
})

onUnmounted(() => {
	document.removeEventListener("click", handleClickOutside)
})
</script>
