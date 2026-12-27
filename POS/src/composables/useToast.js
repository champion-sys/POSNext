import { ref } from "vue"

// Problems stay longer: they need reading
const DURATION = { success: 2600, info: 2600, warning: 5000, error: 6000 }
const MAX_VISIBLE = 3

// Global toast state, newest last
const toasts = ref([])
const timers = new Map()
let nextId = 1

function hideToast(id) {
	clearTimeout(timers.get(id))
	timers.delete(id)
	toasts.value = toasts.value.filter((toast) => toast.id !== id)
}

function showToastNotification(title, message, type = "success") {
	// The same message again restarts its time instead of stacking up
	const same = toasts.value.find((toast) => toast.type === type && toast.message === message)
	if (same) hideToast(same.id)

	const id = nextId++
	toasts.value = [...toasts.value, { id, title, message, type }]
	timers.set(
		id,
		setTimeout(() => hideToast(id), DURATION[type] || DURATION.info),
	)

	if (toasts.value.length > MAX_VISIBLE) {
		// Make room with an older notice before dropping a problem
		const calm = toasts.value.find((toast) => toast.id !== id && ["success", "info"].includes(toast.type))
		hideToast((calm || toasts.value[0]).id)
	}
}

export function useToast() {
	return {
		toasts,
		hideToast,
		showSuccess: (message) => showToastNotification(__("Success"), message, "success"),
		showError: (message) => showToastNotification(__("Error"), message, "error"),
		showWarning: (message) => showToastNotification(__("Validation Error"), message, "warning"),
		showInfo: (message) => showToastNotification(__("Info"), message, "info"),
	}
}
