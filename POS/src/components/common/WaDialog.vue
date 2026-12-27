<template>
	<Teleport to="body">
		<Transition name="wa-dlg" @after-leave="$emit('after-leave')">
			<div
				v-if="modelValue"
				class="dlg-overlay"
				@pointerdown.self="pressedOutside = true"
				@click.self="onOutside"
				@keydown="onKeydown"
			>
				<component
					:is="as"
					ref="panel"
					v-bind="$attrs"
					class="dlg"
					role="dialog"
					aria-modal="true"
					:aria-label="ariaLabel || title || undefined"
					tabindex="-1"
				>
					<slot name="head">
						<header v-if="title" class="dlg__head">
							<h2 class="dlg__title">{{ title }}</h2>
							<slot name="head-end" />
							<button
								v-if="dismissable"
								type="button"
								class="btn btn--ghost btn--sm btn--icon"
								:aria-label="__('Close')"
								@click="close"
							>
								<WaIcon name="x" />
							</button>
						</header>
					</slot>
					<!-- raw: the caller lays out head/body/foot itself -->
					<slot v-if="raw" :close="close" />
					<div v-else class="dlg__body"><slot :close="close" /></div>
					<footer v-if="$slots.foot" class="dlg__foot"><slot name="foot" :close="close" /></footer>
				</component>
			</div>
		</Transition>
	</Teleport>
</template>

<script>
// Open dialogs, newest last: only the top one reacts to Escape
const stack = []
</script>

<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from "vue"
import WaIcon from "@/components/common/WaIcon.vue"

defineOptions({ inheritAttrs: false })

const props = defineProps({
	modelValue: { type: Boolean, default: false },
	title: { type: String, default: "" },
	ariaLabel: { type: String, default: "" },
	/** Escape, outside click and the X button close the dialog */
	dismissable: { type: Boolean, default: true },
	closeOnOutside: { type: Boolean, default: true },
	raw: { type: Boolean, default: false },
	as: { type: String, default: "section" },
})
const emit = defineEmits(["update:modelValue", "close", "after-leave"])

const panel = ref(null)
const pressedOutside = ref(false)
const id = Symbol("dlg")
let opener = null

const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function close() {
	emit("update:modelValue", false)
	emit("close")
}

// Closing needs press AND release outside, so dragging a text selection out does not close it
function onOutside() {
	const outside = pressedOutside.value
	pressedOutside.value = false
	if (outside && props.dismissable && props.closeOnOutside) close()
}

function trapTab(event) {
	const items = [...panel.value.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null)
	if (!items.length) return event.preventDefault()
	const first = items[0]
	const last = items[items.length - 1]
	const at = document.activeElement
	if (event.shiftKey && (at === first || at === panel.value)) {
		event.preventDefault()
		last.focus()
	} else if (!event.shiftKey && at === last) {
		event.preventDefault()
		first.focus()
	}
}

function onKeydown(event) {
	if (event.key === "Tab" && panel.value) trapTab(event)
}

function onEscape(event) {
	if (event.key !== "Escape" || event.defaultPrevented || stack[stack.length - 1] !== id) return
	if (!props.dismissable) return
	event.preventDefault()
	event.stopPropagation()
	close()
}

function release() {
	const at = stack.indexOf(id)
	if (at === -1) return
	stack.splice(at, 1)
	window.removeEventListener("keydown", onEscape)
	if (opener?.isConnected) opener.focus({ preventScroll: true })
	opener = null
}

watch(
	() => props.modelValue,
	async (isOpen) => {
		if (!isOpen) return release()
		if (stack.includes(id)) return
		opener = document.activeElement
		stack.push(id)
		window.addEventListener("keydown", onEscape)
		await nextTick()
		// Respect a field the content focused itself, or one marked data-autofocus
		if (!panel.value || panel.value.contains(document.activeElement)) return
		const target = panel.value.querySelector("[data-autofocus]") || panel.value
		target.focus({ preventScroll: true })
	},
	{ immediate: true },
)

onBeforeUnmount(release)

defineExpose({ close, panel })
</script>
