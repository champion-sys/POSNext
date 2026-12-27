<template>
	<WaDialog v-model="show" raw class="keys" :title="__('Keyboard Shortcuts')">
		<div class="dlg__body keys__grid">
			<section v-for="group in groups" :key="group.title" class="keys__g">
				<h3>{{ group.title }}</h3>
				<div v-for="[keys, label] in group.rows" :key="keys + label" class="keys__row">
					<span>{{ label }}</span>
					<kbd class="kbd kbd--keep" dir="ltr">{{ keys }}</kbd>
				</div>
			</section>
		</div>
	</WaDialog>
</template>

<script setup>
import { computed } from "vue"
import WaDialog from "@/components/common/WaDialog.vue"
import { usePOSSettingsStore } from "@/stores/posSettings"

const props = defineProps({
	modelValue: {
		type: Boolean,
		default: false,
	},
})

const emit = defineEmits(["update:modelValue"])

const settingsStore = usePOSSettingsStore()

const show = computed({
	get: () => props.modelValue,
	set: (val) => emit("update:modelValue", val),
})

// Only keys that have a handler. Handlers: POSSale (general), ItemsSelector, InvoiceCart,
// PaymentDialog, InvoiceManagement, DraftInvoicesDialog, ReturnInvoiceDialog, shift pages.
const groups = computed(() => [
	{
		title: __("Items"),
		rows: [
			["F2", __("Search / barcode")],
			["Alt+I", __("Focus items list")],
			["↑ ↓ ← →", __("Navigate items")],
			["Enter", __("Add focused item")],
			["1 – 9", __("Set quantity")],
			["+ / −", __("Increase/decrease quantity")],
			["0", __("Remove item")],
			["Esc", __("Back to search")],
			["[ / ]", __("Previous/next item group")],
			["Alt+F", __("Check a price without adding")],
			["Alt+V", __("Change the items view")],
			["Alt+O", __("Sort items")],
			["Alt+B", __("Toggle barcode scanner")],
			["Alt+A", __("Toggle auto-add")],
		],
	},
	{
		title: __("Shopping Cart"),
		rows: [
			["F8 / Alt+Enter", __("Checkout / Pay")],
			["F9 / Alt+X", __("Hold order")],
			["F6 / Alt+C", __("Choose the customer")],
			["Alt+G", __("Focus cart items list")],
			["↑ ↓", __("Navigate cart items")],
			["+ / −", __("Increase/decrease cart item quantity")],
			["Delete", __("Remove highlighted item")],
			["Enter / Alt+E", __("Edit the selected line")],
			["U", __("Change the unit")],
			["Alt+Backspace", __("Clear cart")],
		],
	},
	{
		title: __("Taking payment"),
		rows: [
			["Alt+1 – 9", __("Add a payment method by its order")],
			["↑ ↓", __("Move between payment methods")],
			["F5", __("Fill in the remaining amount")],
			["Alt+Backspace", __("Remove the payment method")],
			...(settingsStore.allowCreditSale ? [["Alt+A", __("Sell on credit")]] : []),
			["Enter", __("Complete the sale")],
		],
	},
	{
		title: __("General"),
		rows: [
			["F1", __("Sales screen")],
			["F3", __("Invoices")],
			["F7", __("Shift")],
			["F10", __("Draft Invoices")],
			["Ctrl+M", __("Main menu")],
			["Ctrl+L", __("Lock Screen")],
			["Esc", __("Close the open window")],
			["?", __("This list")],
		],
	},
	{
		title: __("When the cart is empty"),
		rows: [
			["F4 / Alt+Q", __("Focus Quick Actions")],
			["Alt+W", __("View Shift")],
			["Alt+D", __("Draft Invoices")],
			["Alt+H", __("Invoice History")],
			...(settingsStore.allowReturn ? [["Alt+R", __("Return Invoice")]] : []),
		],
	},
	{
		title: __("Invoices and shift"),
		rows: [
			["/", __("Search the invoices")],
			["↑ ↓", __("Move between invoices")],
			["P", __("Print the selected invoice")],
			["Enter", __("Open the selected draft")],
			["Delete", __("Delete the selected draft")],
			["Ctrl+A", __("Return: select all items")],
			["Ctrl+Enter", __("Return: create it / Shift: open it")],
			["Alt+Z", __("Close the shift")],
		],
	},
])
</script>
