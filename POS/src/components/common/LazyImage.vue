<template>
	<!-- Spans, so it can sit inside a button (item cards) -->
	<span ref="targetRef" :class="containerClasses">
		<!-- Quiet placeholder until the picture arrives -->
		<span v-if="!isLoaded" :class="['absolute inset-0 block', placeholderClass]"><slot name="placeholder" /></span>

		<!-- Actual image (only loads when visible) -->
		<img
			v-if="isVisible && !error"
			:src="src"
			:alt="alt"
			:class="['transition-opacity duration-300', isLoaded ? '' : 'opacity-0', imgClass]"
			:loading="nativeLazy ? 'lazy' : 'eager'"
			decoding="async"
			draggable="false"
			@load="handleLoad"
			@error="handleError"
		/>

		<!-- Error state -->
		<span v-if="error" :class="['absolute inset-0 grid place-items-center', errorClass]">
			<slot name="error"><WaIcon name="image" size="lg" /></slot>
		</span>
	</span>
</template>

<script setup>
import { computed, watch } from "vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { useLazyLoad } from "@/composables/useLazyLoad"

const props = defineProps({
	src: {
		type: String,
		required: true,
	},
	alt: {
		type: String,
		default: "",
	},
	containerClass: {
		type: String,
		default: "",
	},
	imgClass: {
		type: String,
		default: "w-full h-full object-cover",
	},
	placeholderClass: {
		type: String,
		default: "",
	},
	errorClass: {
		type: String,
		default: "",
	},
	rootMargin: {
		type: String,
		default: "50px",
	},
	threshold: {
		type: Number,
		default: 0.01,
	},
	// Use native loading="lazy" as fallback for browsers without Intersection Observer
	nativeLazy: {
		type: Boolean,
		default: true,
	},
})

const emit = defineEmits(["load", "error"])

const baseContainerClass = "relative block overflow-hidden"
const containerClasses = computed(() => {
	const userClasses = props.containerClass?.trim()
	return userClasses
		? `${baseContainerClass} ${userClasses}`
		: baseContainerClass
})

const { targetRef, isVisible, isLoaded, error } = useLazyLoad({
	rootMargin: props.rootMargin,
	threshold: props.threshold,
})

// A new picture for the same item gets a fresh try
watch(
	() => props.src,
	() => {
		error.value = null
		isLoaded.value = false
	},
)

function handleLoad(event) {
	error.value = null
	isLoaded.value = true
	emit("load", event)
}

function handleError(event) {
	error.value = event
	isLoaded.value = true
	emit("error", event)
}
</script>
