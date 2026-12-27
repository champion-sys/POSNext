<template>
	<div v-if="show" ref="page" class="pagex" role="dialog" aria-modal="true" :aria-label="__('Draft Invoices')" tabindex="-1">
		<div class="held">
			<section class="panel held-list">
				<div class="panel__head">
					<div class="held-head">
						<button type="button" class="btn btn--ghost btn--icon" :aria-label="__('Back')" :title="`${__('Back')} (Esc)`" @click="show = false"><WaIcon name="back" /></button>
						<div>
							<h2 class="panel__title held-title">{{ __("Drafts") }}</h2>
							<span class="panel__note">{{ drafts.length ? __("Saved: {0}", [drafts.length]) : __("No draft invoices") }}</span>
						</div>
					</div>
					<button v-if="drafts.length > 0" type="button" class="btn btn--danger" @click="showClearAllDialog = true">{{ __("Clear All") }}</button>
				</div>

				<div v-if="drafts.length > 0" class="held-search">
					<label class="field">
						<WaIcon name="search" />
						<input ref="searchInput" v-model="query" type="search" autocomplete="off" :placeholder="__('Search by customer, item or draft number')" :aria-label="__('Search drafts')" />
						<button v-if="query" type="button" class="sel__x" :aria-label="__('Clear search')" @click="query = ''"><WaIcon name="x" /></button>
					</label>
				</div>

				<div class="held-rows">
					<div v-if="drafts.length === 0" class="held-empty">
						<WaIcon name="pause" size="lg" />
						<b>{{ __("No draft invoices") }}</b>
						<p>{{ __("Save invoices as drafts to continue later") }}</p>
					</div>
					<div v-else-if="visibleDrafts.length === 0" class="held-empty">
						<WaIcon name="search" size="lg" />
						<p>{{ __('No results for "{0}"', [query]) }}</p>
					</div>
					<div
						v-for="(draft, index) in visibleDrafts"
						:key="draft.draft_id"
						class="held-row"
						:class="{ 'is-on': index === selected }"
						:title="draft.draft_id"
						@click="$emit('load-draft', draft)"
						@pointermove="selected = index"
					>
						<div class="held-row__id">
							<b class="num"><bdi>{{ formatTime(draft.created_at) }}</bdi></b>
							<small><bdi>{{ formatDay(draft.created_at) }}</bdi></small>
						</div>
						<div class="held-row__who">
							<b :class="{ 'held-muted': !customerOf(draft) }"><bdi>{{ customerOf(draft) || __("No customer") }}</bdi></b>
							<small>{{ itemsPreview(draft) }}</small>
						</div>
						<div class="held-row__lines">{{ __("Items: {0}", [draft.items?.length || 0]) }}</div>
						<div class="held-row__total"><b class="num">{{ formatAmount(calculateTotal(draft.items)) }} <small class="held-cur">{{ currencySymbol }}</small></b></div>
						<div class="held-row__acts">
							<button type="button" class="btn btn--pri" @click.stop="$emit('load-draft', draft)">{{ __("Continue") }}</button>
							<button
								v-if="allowPrintDraftInvoices"
								type="button"
								class="btn btn--ghost btn--icon"
								:aria-label="__('Print draft')"
								:title="__('Print draft')"
								@click.stop="handlePrintDraft(draft)"
							><WaIcon name="print" /></button>
							<button
								type="button"
								class="btn btn--ghost btn--icon"
								:aria-label="__('Delete draft')"
								:title="__('Delete draft')"
								@click.stop="handleDeleteDraft(draft.draft_id)"
							><WaIcon name="trash" /></button>
						</div>
					</div>
				</div>

				<div v-if="visibleDrafts.length > 0" class="held-foot">
					<span><kbd class="kbd">↑↓</kbd>{{ __("Navigate list") }}</span>
					<span><kbd class="kbd">Enter</kbd>{{ __("Continue") }}</span>
					<span><kbd class="kbd">Delete</kbd>{{ __("Delete") }}</span>
					<span><kbd class="kbd">Esc</kbd>{{ __("Back") }}</span>
				</div>
			</section>
		</div>
	</div>

	<WaDialog v-model="showDeleteDialog" :title="__('Delete Draft?')" class="held-dlg">
		<div class="held-dlg__body"><p>{{ __("Permanently delete this draft invoice?") }}</p></div>
		<template #foot>
			<button type="button" class="btn" data-autofocus @click="showDeleteDialog = false">{{ __("Cancel") }}</button>
			<button type="button" class="btn btn--danger" @click="confirmDeleteDraft">{{ __("Delete") }}</button>
		</template>
	</WaDialog>

	<WaDialog v-model="showClearAllDialog" :title="__('Clear All Drafts?')" class="held-dlg">
		<div class="held-dlg__body"><p>{{ __("Permanently delete all {0} draft invoices?", [drafts.length]) }}</p></div>
		<template #foot>
			<button type="button" class="btn" data-autofocus @click="showClearAllDialog = false">{{ __("Cancel") }}</button>
			<button type="button" class="btn btn--danger" @click="confirmClearAll">{{ __("Clear All") }}</button>
		</template>
	</WaDialog>
</template>

<script setup>
import {
	DEFAULT_CURRENCY,
	DEFAULT_LOCALE,
	formatCurrencyNumber,
	getCurrencySymbol,
	roundCurrency,
} from "@/utils/currency"
import { clearAllDrafts, deleteDraft, getAllDrafts } from "@/utils/draftManager"
import { printInvoiceCustom } from "@/utils/printInvoice"
import { useToast } from "@/composables/useToast"
import { usePOSShiftStore } from "@/stores/posShift"
import { useDisplay } from "@/composables/useDisplay"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"

const { showSuccess, showError } = useToast()
const shiftStore = usePOSShiftStore()
const { isMobile, isTouch } = useDisplay()

const props = defineProps({
	modelValue: Boolean,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
	allowPrintDraftInvoices: {
		type: Boolean,
		default: false,
	},
})

const emit = defineEmits(["update:modelValue", "load-draft", "drafts-updated"])

const show = ref(props.modelValue)
const drafts = ref([])
const showDeleteDialog = ref(false)
const showClearAllDialog = ref(false)
const draftToDelete = ref(null)

watch(
	() => props.modelValue,
	(val) => {
		show.value = val
		if (val) {
			loadDrafts().then(focusSearch)
		}
	},
)

watch(show, (val) => {
	emit("update:modelValue", val)
})

onMounted(() => {
	loadDrafts()
})

async function loadDrafts() {
	try {
		drafts.value = await getAllDrafts()
	} catch (error) {
		console.error("Error loading drafts:", error)
		showError(__("Failed to load draft invoices"))
	}
}

function handlePrintDraft(draft) {
	if (!props.allowPrintDraftInvoices) {
		return
	}

	try {
		const invoiceData = {
			name: draft.draft_id,
			company: shiftStore.profileCompany,
			items: draft.items,
			payments: [],
			grand_total: calculateTotal(draft.items),
			posting_date: draft.created_at,
			customer_name:
				draft.customer?.customer_name || draft.customer?.name || draft.customer,
			status: "Draft",
			header: "Draft",
			footer:
				"الفاتورة لم يتم تسجيلها في حسابات الجهة، وبالتالي لا يُعتد بها، ولا تتحمل الجهة أي مسؤولية عن أي أضرار قد تنتج عنها.",
		}
		printInvoiceCustom(invoiceData)
	} catch (error) {
		console.error("Error printing draft:", error)
		showError(__("Failed to print draft"))
	}
}

function handleDeleteDraft(draftId) {
	draftToDelete.value = draftId
	showDeleteDialog.value = true
}

async function confirmDeleteDraft() {
	try {
		await deleteDraft(draftToDelete.value)
		await loadDrafts()
		showDeleteDialog.value = false
		draftToDelete.value = null

		// Notify parent to update count
		emit("drafts-updated")

		showSuccess(__("Draft invoice deleted"))
	} catch (error) {
		console.error("Error deleting draft:", error)
		showError(__("Failed to delete draft"))
	}
}

async function confirmClearAll() {
	try {
		await clearAllDrafts()
		await loadDrafts()
		showClearAllDialog.value = false

		// Notify parent to update count
		emit("drafts-updated")

		showSuccess(__("All draft invoices deleted"))
	} catch (error) {
		console.error("Error clearing drafts:", error)
		showError(__("Failed to clear drafts"))
	}
}

function formatDateTime(dateStr, options) {
	const date = new Date(dateStr)
	return Number.isNaN(date.getTime()) ? "" : date.toLocaleString(DEFAULT_LOCALE, options)
}
const formatTime = (value) => formatDateTime(value, { hour: "2-digit", minute: "2-digit" })
const formatDay = (value) => formatDateTime(value, { month: "short", day: "numeric" })

function formatAmount(amount) {
	return formatCurrencyNumber(Number.parseFloat(amount || 0))
}

function calculateTotal(items) {
	if (!items || items.length === 0) return 0
	return roundCurrency(
		items.reduce((sum, item) => {
			// Same total as the cart: after discount, with tax
			if (item.amount != null) return sum + Number(item.amount) + Number(item.tax_amount || 0)
			const qty = item.quantity || item.qty || 1
			const rate = item.rate || 0
			return sum + roundCurrency(qty * roundCurrency(rate))
		}, 0),
	)
}

// ── Page: search, selection and keys ──
const page = ref(null)
const searchInput = ref(null)
const query = ref("")
const selected = ref(0)
const currencySymbol = computed(() => getCurrencySymbol(props.currency))

const customerOf = (draft) =>
	draft.customer?.customer_name || draft.customer?.name || draft.customer || ""

const itemsPreview = (draft) => {
	const items = draft.items || []
	const names = items.slice(0, 3).map((item) => `${item.item_name} (${item.quantity || item.qty})`)
	if (items.length > 3) names.push(__("+{0} more", [items.length - 3]))
	return names.join(" · ")
}

const visibleDrafts = computed(() => {
	const text = query.value.trim().toLowerCase()
	if (!text) return drafts.value
	return drafts.value.filter((draft) =>
		[draft.draft_id, customerOf(draft), draft.customer?.mobile_no, ...(draft.items || []).map((item) => item.item_name)]
			.some((value) => String(value || "").toLowerCase().includes(text)),
	)
})
watch(visibleDrafts, (list) => {
	selected.value = Math.min(selected.value, Math.max(list.length - 1, 0))
})

let opener = null
watch(
	show,
	async (isOpen) => {
		window.removeEventListener("keydown", handleKeys)
		if (!isOpen) {
			if (opener?.isConnected) opener.focus({ preventScroll: true })
			opener = null
			return
		}
		opener = document.activeElement
		query.value = ""
		selected.value = 0
		window.addEventListener("keydown", handleKeys)
		await nextTick()
		page.value?.focus({ preventScroll: true })
	},
	{ immediate: true },
)
// The list arrives after the page opens. On touch the keyboard would cover it.
async function focusSearch() {
	await nextTick()
	if (!isMobile.value && !isTouch.value) searchInput.value?.focus({ preventScroll: true })
}

onBeforeUnmount(() => window.removeEventListener("keydown", handleKeys))

function handleKeys(event) {
	if (event.defaultPrevented || document.querySelector(".dlg-overlay")) return
	if (event.key === "Escape") {
		event.preventDefault()
		if (query.value) query.value = ""
		else show.value = false
		return
	}
	const draft = visibleDrafts.value[selected.value]
	if (!draft || event.altKey || event.ctrlKey || event.metaKey) return
	if (event.key === "ArrowDown" || event.key === "ArrowUp") {
		event.preventDefault()
		const step = event.key === "ArrowDown" ? 1 : -1
		selected.value = Math.max(0, Math.min(visibleDrafts.value.length - 1, selected.value + step))
		nextTick(() => page.value?.querySelector(".held-row.is-on")?.scrollIntoView({ block: "nearest" }))
	} else if (event.key === "Enter" && event.target.tagName !== "BUTTON") {
		event.preventDefault()
		emit("load-draft", draft)
	} else if (event.key === "Delete" && !query.value) {
		event.preventDefault()
		handleDeleteDraft(draft.draft_id)
	}
}
</script>
