<template>
	<div class="sel" ref="containerRef">
		<button
			type="button"
			ref="triggerRef"
			:class="['field', 'sel__btn', { 'is-open': isOpen, 'is-empty': !selectedLabel }, selectClass]"
			:disabled="disabled"
			aria-haspopup="listbox"
			:aria-expanded="isOpen"
			v-bind="$attrs"
			@click="toggle"
			@keydown.escape="onEscape"
			@keydown.down.prevent="openAndFocusFirst"
		>
			<span class="sel__t">{{ selectedLabel || placeholder }}</span>
			<WaIcon name="caret" />
		</button>

		<!-- In <body>, so a scrolling dialog cannot clip it -->
		<Teleport to="body">
			<div
				v-if="isOpen"
				ref="dropdownRef"
				class="pop pop--fixed"
				:style="dropdownStyle"
			>
				<label v-if="searchable" class="field pop__q">
					<WaIcon name="search" />
					<input
						ref="searchInputRef"
						v-model="searchQuery"
						type="text"
						autocomplete="off"
						:placeholder="searchPlaceholder"
						:aria-label="searchPlaceholder"
						@keydown.escape="onEscape"
						@keydown.down.prevent="focusFirstOption"
					/>
				</label>
				<div class="pop__list" role="listbox">
					<p v-if="filteredOptions.length === 0" class="pop__none">{{ noResultsText }}</p>
					<button
						v-for="(option, index) in filteredOptions"
						:key="option.value"
						:ref="el => optionRefs[index] = el"
						type="button"
						role="option"
						:class="['pop__i', { 'is-on': option.value === modelValue }]"
						:aria-selected="option.value === modelValue"
						@click="selectOption(option)"
						@keydown.escape="onEscape"
						@keydown.tab="close"
						@keydown.down.prevent="focusNext(index)"
						@keydown.up.prevent="focusPrev(index)"
					>
						<span class="pop__t">{{ option.label }}<small v-if="option.subtitle">{{ option.subtitle }}</small></span>
						<WaIcon v-if="option.value === modelValue" name="tick" />
					</button>
				</div>
			</div>
		</Teleport>
	</div>
</template>

<script setup>
import WaIcon from "@/components/common/WaIcon.vue"
import { computed, ref, onMounted, onBeforeUnmount, nextTick, watch } from "vue"

defineOptions({
	inheritAttrs: false,
})

const props = defineProps({
	modelValue: {
		type: [String, Number],
		default: "",
	},
	options: {
		type: Array, // [{ value: '', label: '', subtitle?: '' }]
		default: () => [],
	},
	placeholder: {
		type: String,
		default: "",
	},
	disabled: {
		type: Boolean,
		default: false,
	},
	selectClass: {
		type: String,
		default: "",
	},
	searchable: {
		type: Boolean,
		default: false,
	},
	searchPlaceholder: {
		type: String,
		default: "Search...",
	},
	noResultsText: {
		type: String,
		default: "No results found",
	},
	maxDisplayed: {
		type: Number,
		default: 50, // Limit displayed options for performance
	},
})

const emit = defineEmits(["update:modelValue", "change"])

const isOpen = ref(false)
const containerRef = ref(null)
const triggerRef = ref(null)
const dropdownRef = ref(null)
const searchInputRef = ref(null)
const optionRefs = ref([])
const dropdownPosition = ref({ up: false, top: 0, bottom: 0, left: 0, width: 0, room: 320 })
const searchQuery = ref("")

const selectedLabel = computed(() => {
	const selected = props.options.find(opt => opt.value === props.modelValue)
	return selected?.label || ""
})

const filteredOptions = computed(() => {
	let result = props.options

	// Apply search filter if searchable and query exists
	if (props.searchable && searchQuery.value) {
		const query = searchQuery.value.toLowerCase()
		result = props.options.filter(opt =>
			opt.label?.toLowerCase().includes(query) ||
			opt.value?.toString().toLowerCase().includes(query) ||
			opt.subtitle?.toLowerCase().includes(query)
		)
	}

	// Limit displayed options for performance
	return result.slice(0, props.maxDisplayed)
})

const dropdownStyle = computed(() => ({
	top: dropdownPosition.value.up ? "auto" : `${dropdownPosition.value.top}px`,
	bottom: dropdownPosition.value.up ? `${dropdownPosition.value.bottom}px` : "auto",
	left: `${dropdownPosition.value.left}px`,
	width: `${dropdownPosition.value.width}px`,
	maxHeight: `${dropdownPosition.value.room}px`,
}))

// Below the field, or above it when there is more room there
function updateDropdownPosition() {
	if (triggerRef.value) {
		const rect = triggerRef.value.getBoundingClientRect()
		const below = window.innerHeight - rect.bottom - 12
		const above = rect.top - 12
		const up = below < 200 && above > below
		dropdownPosition.value = {
			up,
			top: rect.bottom + 4,
			bottom: window.innerHeight - rect.top + 4,
			left: rect.left,
			width: rect.width,
			room: Math.min(320, up ? above : below),
		}
	}
}

function toggle() {
	if (props.disabled) return
	if (!isOpen.value) {
		updateDropdownPosition()
		isOpen.value = true
		// Focus search input when opening if searchable
		if (props.searchable) {
			nextTick(() => {
				searchInputRef.value?.focus()
			})
		}
	} else {
		close()
	}
}

function close() {
	isOpen.value = false
	searchQuery.value = "" // Clear search on close
}

// Closes the list only, not the dialog the field sits in
function onEscape(event) {
	if (!isOpen.value) return
	event.preventDefault()
	event.stopPropagation()
	close()
	triggerRef.value?.focus()
}

function openAndFocusFirst() {
	if (!isOpen.value) {
		updateDropdownPosition()
		isOpen.value = true
		nextTick(() => {
			if (optionRefs.value[0]) {
				optionRefs.value[0].focus()
			}
		})
	}
}

function selectOption(option) {
	emit("update:modelValue", option.value)
	emit("change", option.value)
	close()
	triggerRef.value?.focus()
}

function focusFirstOption() {
	nextTick(() => {
		if (optionRefs.value[0]) {
			optionRefs.value[0].focus()
		}
	})
}

function focusNext(currentIndex) {
	const nextIndex = currentIndex + 1
	if (nextIndex < filteredOptions.value.length && optionRefs.value[nextIndex]) {
		optionRefs.value[nextIndex].focus()
	}
}

function focusPrev(currentIndex) {
	const prevIndex = currentIndex - 1
	if (prevIndex >= 0 && optionRefs.value[prevIndex]) {
		optionRefs.value[prevIndex].focus()
	} else if (props.searchable && prevIndex < 0) {
		// Focus back to search input when going up from first option
		searchInputRef.value?.focus()
	}
}

// Close on click outside (check both container and teleported dropdown)
function handleClickOutside(event) {
	const clickedInContainer = containerRef.value && containerRef.value.contains(event.target)
	const clickedInDropdown = dropdownRef.value && dropdownRef.value.contains(event.target)

	if (!clickedInContainer && !clickedInDropdown) {
		close()
	}
}

// Close dropdown on scroll to prevent it from appearing detached
// But ignore scroll events from within the dropdown itself
function handleScroll(event) {
	if (isOpen.value) {
		// Don't close if scrolling inside the dropdown
		if (dropdownRef.value && dropdownRef.value.contains(event.target)) {
			return
		}
		close()
	}
}

// Add scroll listeners to all scrollable ancestors
function addScrollListeners() {
	let element = containerRef.value
	while (element) {
		element.addEventListener("scroll", handleScroll, true)
		element = element.parentElement
	}
	window.addEventListener("scroll", handleScroll, true)
}

function removeScrollListeners() {
	let element = containerRef.value
	while (element) {
		element.removeEventListener("scroll", handleScroll, true)
		element = element.parentElement
	}
	window.removeEventListener("scroll", handleScroll, true)
}

// Watch for dropdown open/close to manage scroll listeners
watch(isOpen, (newVal) => {
	if (newVal) {
		nextTick(() => {
			updateDropdownPosition()
			addScrollListeners()
		})
	} else {
		removeScrollListeners()
	}
})

onMounted(() => {
	document.addEventListener("click", handleClickOutside)
})

onBeforeUnmount(() => {
	document.removeEventListener("click", handleClickOutside)
	removeScrollListeners()
})
</script>
