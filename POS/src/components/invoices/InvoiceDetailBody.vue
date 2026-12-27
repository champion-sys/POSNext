<template>
	<dl class="inv-meta">
		<div>
			<dt>{{ __('Customer') }}</dt>
			<dd>{{ invoice.customer_name || invoice.customer || __('Walk-in Customer') }}<small v-if="invoice.contact_mobile" class="num" dir="ltr">{{ invoice.contact_mobile }}</small></dd>
		</div>
		<div>
			<dt>{{ __('Date & Time') }}</dt>
			<dd class="num">{{ formatDate(invoice.posting_date) }} {{ formatTime(invoice.posting_time) }}</dd>
		</div>
		<div v-if="invoice.return_against">
			<dt>{{ __('From invoice') }}</dt>
			<dd><button type="button" class="inv-link num" @click="$emit('open-invoice', invoice.return_against)">{{ invoice.return_against }}</button></dd>
		</div>
	</dl>

	<p v-if="notice" class="docs-note" :class="`docs-note--${notice.tone}`">
		<WaIcon :name="notice.icon" />
		<span><b>{{ notice.title }}</b> {{ notice.text }}</span>
	</p>

	<div v-if="invoice.items?.length" class="inv-table" role="table" :aria-label="__('Items')">
		<div class="inv-tr inv-tr--head" role="row">
			<span role="columnheader">{{ __('Item') }}</span>
			<span role="columnheader">{{ __('Qty') }}</span>
			<span role="columnheader">{{ __('Price') }}</span>
			<span role="columnheader">{{ __('Total') }}</span>
		</div>
		<div class="inv-tbody">
			<div v-for="(item, idx) in invoice.items" :key="idx" class="inv-tr" role="row">
				<span class="inv-td-name" role="cell">
					<span class="inv-pic"><img v-if="item.image" :src="item.image" alt="" loading="lazy" /></span>
					<span>
						<b>{{ item.item_name || item.item_code }}</b>
						<small>
							<span class="num">{{ item.item_code }}</span>
							<template v-if="item.discount_percentage"> · {{ __('Discount') }} <span class="num">{{ formatQuantity(item.discount_percentage) }}%</span></template>
						</small>
					</span>
				</span>
				<span class="num" role="cell"><bdi dir="ltr">{{ formatQuantity(item.quantity ?? item.qty) }}</bdi> <small v-if="item.uom">{{ item.uom }}</small></span>
				<span class="num" role="cell"><bdi dir="ltr">{{ money(item.rate) }}</bdi></span>
				<span class="num inv-td-sum" role="cell"><bdi dir="ltr">{{ money(item.amount ?? (item.quantity ?? item.qty) * item.rate) }}</bdi></span>
			</div>
		</div>
	</div>
	<p v-else class="docs-none">{{ emptyText }}</p>

	<div class="inv-sum">
		<div class="inv-pays">
			<div v-if="showNet" class="inv-pay"><span>{{ __('Net Total') }}</span><b class="num">{{ money(invoice.net_total || invoice.total) }}</b></div>
			<div v-if="invoice.total_taxes_and_charges" class="inv-pay"><span>{{ __('Tax') }}</span><b class="num">{{ money(invoice.total_taxes_and_charges) }}</b></div>
			<div v-if="invoice.discount_amount" class="inv-pay"><span>{{ __('Discount') }}</span><b class="num">{{ money(-Math.abs(invoice.discount_amount)) }}</b></div>
			<div v-for="(payment, idx) in payments" :key="idx" class="inv-pay" :title="payment.account || undefined">
				<span>
					<WaIcon :name="methodIcon(payment.mode_of_payment)" />{{ payment.mode_of_payment || __('N/A') }}
					<small v-if="payment.source || payment.posting_date" class="docs-src">
						<span v-if="payment.posting_date" class="num">{{ formatDate(payment.posting_date) }}</span>
						<span v-if="payment.source">{{ sourceLabel(payment.source) }}</span>
					</small>
				</span>
				<b class="num">{{ money(payment.amount) }}</b>
			</div>
			<div v-if="showPaid" class="inv-pay"><span>{{ __('Paid') }}</span><b class="num docs-ok">{{ money(invoice.paid_amount) }}</b></div>
			<div v-if="invoice.is_return && invoice.outstanding_amount < 0" class="inv-pay">
				<span>{{ __('Customer Credit') }}</span><b class="num">{{ money(Math.abs(invoice.outstanding_amount)) }}</b>
			</div>
			<div v-else-if="invoice.outstanding_amount > 0" class="inv-pay"><span>{{ __('Still to pay') }}</span><b class="num docs-wn">{{ money(invoice.outstanding_amount) }}</b></div>
			<div v-if="paidShare !== null" class="docs-bar" aria-hidden="true"><i :style="{ inlineSize: `${paidShare}%` }"></i></div>
		</div>
		<div class="inv-total"><span>{{ __('Grand Total') }}</span><b class="num">{{ money(invoice.grand_total) }}</b></div>
		<p v-if="invoice.remarks && invoice.remarks !== 'No Remarks'" class="docs-remarks">{{ __('Remarks') }}: {{ invoice.remarks }}</p>
	</div>
</template>

<script setup>
import { computed } from "vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { methodIcon } from "@/components/invoices/docs"
import { useFormatters } from "@/composables/useFormatters"
import { DEFAULT_CURRENCY, formatCurrency } from "@/utils/currency"

const props = defineProps({
	invoice: { type: Object, required: true },
	currency: { type: String, default: DEFAULT_CURRENCY },
	/** Payments and outstanding are known (the list rows do not carry payments) */
	complete: { type: Boolean, default: true },
	emptyText: { type: String, default: "" },
})
defineEmits(["open-invoice"])

const { formatDate, formatTime, formatQuantity } = useFormatters()

function money(amount) {
	return formatCurrency(Number.parseFloat(amount || 0), props.currency)
}

const payments = computed(() => props.invoice.payments || [])
const totalPaid = computed(() => payments.value.reduce((sum, p) => sum + Math.abs(p.amount || 0), 0))

const showNet = computed(() =>
	Boolean(props.invoice.total_taxes_and_charges || props.invoice.discount_amount),
)
// One payment that covers the invoice already says it all
const showPaid = computed(() =>
	Boolean(props.invoice.paid_amount) &&
	(payments.value.length !== 1 || Math.abs(totalPaid.value - Math.abs(props.invoice.paid_amount)) > 0.01),
)
const paidShare = computed(() => {
	const { is_return, outstanding_amount, paid_amount, grand_total } = props.invoice
	if (is_return || !(outstanding_amount > 0) || !(paid_amount > 0) || !grand_total) return null
	return Math.min(100, (paid_amount / grand_total) * 100)
})

const notice = computed(() => {
	const invoice = props.invoice
	if (!props.complete) return null
	const noPayments = payments.value.length === 0
	const outstanding = invoice.outstanding_amount || 0
	if (invoice.is_return) {
		if ((noPayments || totalPaid.value < 0.01) && outstanding < 0) {
			return {
				tone: "nf",
				icon: "user",
				title: __("Added to Customer Credit"),
				text: __("The return amount was added to the customer credit balance. No cash refund was given."),
			}
		}
		if (totalPaid.value >= 0.01) {
			return { tone: "ok", icon: "cash", title: __("Cash Refund"), text: __("The customer received a cash refund for this return.") }
		}
		return null
	}
	const nothingPaid =
		totalPaid.value < 0.01 && Math.abs(Math.abs(outstanding) - Math.abs(invoice.grand_total || 0)) < 0.01
	if (noPayments || nothingPaid) {
		return {
			tone: "wn",
			icon: "clock",
			title: __("Pay on Account"),
			text: __("This invoice was sold on credit. The customer owes the full amount."),
		}
	}
	return null
})

function sourceLabel(source) {
	if (source === "POS" || source === "POS Payment Entry") return __("POS")
	if (source === "Payment Entry") return __("Back Office")
	return source
}
</script>
