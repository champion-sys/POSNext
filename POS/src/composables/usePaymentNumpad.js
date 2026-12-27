/**
 * Payment Numpad Composable
 * Text of the amount being typed, from the on-screen keys or the keyboard
 */

import { ref, computed, onMounted, onUnmounted } from "vue"

export function usePaymentNumpad(options = {}) {
	const { isEnabled = ref(true), onEnter = null, onChange = null, precision = ref(2) } = options

	const numpadDisplay = ref("")
	// The shown amount was filled in for the user: the next key starts over
	const replaceNext = ref(false)

	const numpadValue = computed(() => {
		const val = Number.parseFloat(numpadDisplay.value)
		return Number.isNaN(val) ? 0 : val
	})

	/**
	 * Clean typed text into a plain decimal number string
	 * Accepts Arabic digits; a comma counts as the decimal point unless it groups thousands
	 */
	function cleanAmount(text) {
		const plain = String(text)
			.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660)
			.replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0)
			.replace(/,(?=\d{3}(\D|$))/g, "")
			.replace(/[,٫]/g, ".")
			.replace(/[^\d.]/g, "")
		const [whole, ...rest] = plain.split(".")
		if (!rest.length || !precision.value) return whole
		return `${whole}.${rest.join("").slice(0, precision.value)}`
	}

	function typed(text) {
		numpadDisplay.value = cleanAmount(text)
		replaceNext.value = false
		onChange?.(numpadValue.value)
	}

	/**
	 * Add a character to the numpad display
	 * @param {string} char - Character to add ('0'-'9', '.', '000')
	 */
	function numpadInput(char) {
		const current = replaceNext.value ? "" : numpadDisplay.value
		if (char === "." && current.includes(".")) return
		if (current.length + char.length > 12) return
		typed(current + char)
	}

	/** Remove the last character from numpad display */
	function numpadBackspace() {
		typed(numpadDisplay.value.slice(0, -1))
	}

	/** Clear the numpad display */
	function numpadClear() {
		typed("")
	}

	/**
	 * Show a value that was not typed by the user
	 * @param {number} value - Value to display
	 */
	function setNumpadValue(value) {
		numpadDisplay.value = value ? String(value) : ""
		replaceNext.value = true
	}

	/**
	 * Physical keyboard while no field has the focus
	 * @param {KeyboardEvent} event
	 */
	function handleKeyboardInput(event) {
		if (!isEnabled.value || event.defaultPrevented) return
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return

		const active = document.activeElement
		if (active && (/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) || active.isContentEditable)) return

		const { key } = event
		if (/^[0-9٠-٩]$/.test(key)) numpadInput(key)
		else if (key === "." || key === ",") numpadInput(".")
		else if (key === "Backspace") numpadBackspace()
		else if (key === "Delete") numpadClear()
		// Enter on a focused button presses that button
		else if (key === "Enter" && active?.tagName !== "BUTTON") onEnter?.()
		else return
		event.preventDefault()
	}

	onMounted(() => window.addEventListener("keydown", handleKeyboardInput))
	onUnmounted(() => window.removeEventListener("keydown", handleKeyboardInput))

	return {
		numpadDisplay,
		numpadValue,
		replaceNext,
		typed,
		numpadInput,
		numpadBackspace,
		numpadClear,
		setNumpadValue,
	}
}
