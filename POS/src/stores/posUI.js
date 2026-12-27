import { useDialog, useDialogState } from "@/composables/useDialogState"
import { defineStore } from "pinia"
import { ref } from "vue"

/** Cart width in % of the sale screen, chosen with the splitter on this device */
const CART_SPLIT_KEY = "pos.split"

function readCartSplit() {
	try {
		const value = Number.parseFloat(localStorage.getItem(CART_SPLIT_KEY))
		return value > 0 && value < 100 ? value : null
	} catch {
		return null
	}
}

export const usePOSUIStore = defineStore("posUI", () => {
	// Loading state
	const isLoading = ref(true)

	// Dialog states using the dialog composable
	const { isOpen: showPaymentDialog } = useDialog("payment")
	const { isOpen: showCustomerDialog } = useDialog("customer")
	const { isOpen: showSuccessDialog } = useDialog("success")
	const { isOpen: showOpenShiftDialog } = useDialog("openShift")
	const { isOpen: showCloseShiftDialog } = useDialog("closeShift")
	const { isOpen: showDraftDialog } = useDialog("draft")
	const { isOpen: showReturnDialog } = useDialog("return")
	const { isOpen: showCouponDialog } = useDialog("coupon")
	const { isOpen: showOffersDialog } = useDialog("offers")
	const { isOpen: showBatchSerialDialog } = useDialog("batchSerial")
	const { isOpen: showHistoryDialog } = useDialog("history")
	const { isOpen: showOfflineInvoicesDialog } = useDialog("offlineInvoices")
	const { isOpen: showCreateCustomerDialog } = useDialog("createCustomer")
	const { isOpen: showClearCartDialog } = useDialog("clearCart")
	const { isOpen: showLogoutDialog } = useDialog("logout")
	const { isOpen: showItemSelectionDialog } = useDialog("itemSelection")
	const { isOpen: showErrorDialog } = useDialog("invoiceError")
	const { isOpen: showChangePasswordDialog } = useDialog("changePassword")


	// Global dialog state
	const { isAnyDialogOpen } = useDialogState()

	// Error dialog state
	const errorDialogTitle = ref("")
	const errorDialogMessage = ref("")
	const errorDetails = ref("")
	const errorType = ref("error") // 'error', 'warning', 'validation'
	const errorRetryAction = ref(null)
	const errorRetryActionData = ref(null)

	// Success dialog state
	const lastInvoiceName = ref("")
	const lastInvoiceTotal = ref(0)
	const lastPaidAmount = ref(0)
	const lastChangeAmount = ref(0)
	/** Full receipt payload for invoices not yet on the server (offline queue) */
	const lastOfflinePrintDoc = ref(null)

	// Customer dialog state
	const initialCustomerName = ref("")

	// null = the default width in pos-sale.css (about 30%)
	const cartSplit = ref(readCartSplit())

	// Actions
	function setLoading(loading) {
		isLoading.value = loading
	}

	function showError(
		title,
		message,
		details = "",
		retryAction = null,
		retryData = null,
	) {
		errorDialogTitle.value = title
		errorDialogMessage.value = message
		errorDetails.value = details
		errorRetryAction.value = retryAction
		errorRetryActionData.value = retryData
		showErrorDialog.value = true
	}

	function clearError() {
		errorDialogTitle.value = ""
		errorDialogMessage.value = ""
		errorDetails.value = ""
		errorRetryAction.value = null
		errorRetryActionData.value = null
		showErrorDialog.value = false
	}

	function showSuccess(invoiceName, total, paidAmount = null, changeAmount = 0) {
		lastInvoiceName.value = invoiceName
		lastInvoiceTotal.value = total
		lastPaidAmount.value = paidAmount !== null ? paidAmount : total
		lastChangeAmount.value = changeAmount || 0
		showSuccessDialog.value = true
	}

	function setLastOfflinePrintDoc(doc) {
		lastOfflinePrintDoc.value = doc
	}

	function clearLastOfflinePrintDoc() {
		lastOfflinePrintDoc.value = null
	}

	function setInitialCustomerName(name) {
		initialCustomerName.value = name
	}

	/** @param {number|null} percent null returns to the default; save=false while dragging */
	function setCartSplit(percent, save = true) {
		cartSplit.value = percent === null ? null : Math.min(100, Math.max(0, Number(percent.toFixed(2))))
		if (!save) return
		try {
			if (cartSplit.value === null) localStorage.removeItem(CART_SPLIT_KEY)
			else localStorage.setItem(CART_SPLIT_KEY, String(cartSplit.value))
		} catch {
			// Private mode: the width lasts until the page closes
		}
	}

	function resetAllDialogs() {
		// Close all dialogs on logout to prevent stale state
		showPaymentDialog.value = false
		showCustomerDialog.value = false
		showSuccessDialog.value = false
		showOpenShiftDialog.value = false
		showCloseShiftDialog.value = false
		showDraftDialog.value = false
		showReturnDialog.value = false
		showCouponDialog.value = false
		showOffersDialog.value = false
		showBatchSerialDialog.value = false
		showHistoryDialog.value = false
		showOfflineInvoicesDialog.value = false
		showCreateCustomerDialog.value = false
		showClearCartDialog.value = false
		showLogoutDialog.value = false
		showItemSelectionDialog.value = false
		showErrorDialog.value = false
		showChangePasswordDialog.value = false
		clearError()
		lastOfflinePrintDoc.value = null
	}

	return {
		// State
		isLoading,
		showPaymentDialog,
		showCustomerDialog,
		showSuccessDialog,
		showOpenShiftDialog,
		showCloseShiftDialog,
		showDraftDialog,
		showReturnDialog,
		showCouponDialog,
		showOffersDialog,
		showBatchSerialDialog,
		showHistoryDialog,
		showOfflineInvoicesDialog,
		showCreateCustomerDialog,
		showClearCartDialog,
		showLogoutDialog,
		showItemSelectionDialog,
		showErrorDialog,
		showChangePasswordDialog,
		isAnyDialogOpen,

		errorDialogTitle,
		errorDialogMessage,
		errorDetails,
		errorType,
		errorRetryAction,
		errorRetryActionData,
		lastInvoiceName,
		lastInvoiceTotal,
		lastPaidAmount,
		lastChangeAmount,
		lastOfflinePrintDoc,
		initialCustomerName,
		cartSplit,

		// Actions
		setLoading,
		showError,
		clearError,
		showSuccess,
		setLastOfflinePrintDoc,
		clearLastOfflinePrintDoc,
		setInitialCustomerName,
		setCartSplit,
		resetAllDialogs,
	}
})
