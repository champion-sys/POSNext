<template>
	<WaDialog v-model="show" :title="__('Available Offers')" class="sm-dlg">
		<p v-if="loading" class="pop__none" role="status">{{ __("Loading offers...") }}</p>
		<div v-else-if="eligibleOffers.length === 0" class="pop__none">
			<b>{{ __("No offers available") }}</b><br />{{ __("Add items to your cart to see eligible offers") }}
		</div>
		<ul v-else class="ofr">
			<li v-for="offer in eligibleOffers" :key="offer.name" class="ofr__i" :class="{ 'is-on': isOfferApplied(offer) }">
				<div class="ofr__h">
					<b>{{ offer.title || offer.name }}</b>
					<span class="badge" :class="isOfferApplied(offer) ? 'badge--ok' : ''">{{ isOfferApplied(offer) ? __("Applied") : __("Will apply when eligible") }}</span>
				</div>
				<p v-if="offer.description" class="ofr__d">{{ offer.description }}</p>
				<div class="ofr__v">
					<b>{{ offerValue(offer) }}</b>
					<span v-if="offer.offer === 'Give Product'">{{ __("+ Free Item") }}</span>
				</div>
				<dl class="ofr__m">
					<div v-if="offer.min_amt"><dt>{{ __("Min Purchase") }}</dt><dd class="num">{{ formatCurrency(offer.min_amt) }}</dd></div>
					<div v-if="offer.min_qty"><dt>{{ __("Min Quantity") }}</dt><dd>{{ __("{0} items", [offer.min_qty]) }}</dd></div>
					<div v-if="offer.valid_upto"><dt>{{ __("Valid Until") }}</dt><dd>{{ formatDate(offer.valid_upto) }}</dd></div>
					<div><dt>{{ __("Type") }}</dt><dd>{{ __(offer.offer || "Discount") }} · {{ offer.source === "Pricing Rule" ? __("Pricing rule") : __("Promotion") }}</dd></div>
				</dl>
				<div v-if="offer.min_amt && offersStore.cartSnapshot.subtotal < offer.min_amt" class="ofr__p">
					<progress :value="offersStore.cartSnapshot.subtotal" :max="offer.min_amt" :aria-label="__('Subtotal (before tax)')"></progress>
					<span>{{ __("Add {0} more to unlock", [formatCurrency(offersStore.getUnlockAmount(offer))]) }}</span>
					<small>{{ __("Subtotal (before tax)") }} <span class="num">{{ formatCurrency(offersStore.cartSnapshot.subtotal) }} / {{ formatCurrency(offer.min_amt) }}</span></small>
				</div>
			</li>
		</ul>
		<template #foot>
			<button type="button" class="btn sd-push" data-autofocus @click="show = false">{{ __("Close") }}</button>
		</template>
	</WaDialog>
</template>

<script setup>
import { usePOSOffersStore } from "@/stores/posOffers"
import { DEFAULT_CURRENCY, DEFAULT_LOCALE, formatCurrency as formatCurrencyUtil } from "@/utils/currency"
import WaDialog from "@/components/common/WaDialog.vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { computed, ref, watch } from "vue"

// Use Pinia stores
const offersStore = usePOSOffersStore()

const props = defineProps({
	modelValue: Boolean,
	subtotal: {
		type: Number,
		required: true,
		note: __("Cart subtotal BEFORE tax - used for discount calculations"),
	},
	items: Array,
	posProfile: String,
	customer: String,
	company: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
	appliedOffers: {
		type: Array,
		default: () => [],
	},
})

const emit = defineEmits(["update:modelValue"])

const show = ref(props.modelValue)
const appliedOfferCodes = computed(() => {
	return new Set(
		(props.appliedOffers || []).map((entry) => entry?.code).filter(Boolean),
	)
})

// Use ALL eligible offers from store (includes both auto and manual offers)
const eligibleOffers = computed(() => offersStore.allEligibleOffersSorted)

// Loading state - check if offers are being loaded
const loading = computed(() => {
	return !offersStore.hasFetched && eligibleOffers.value.length === 0
})

watch(
	() => props.modelValue,
	(val) => {
		show.value = val
		// No need to load offers - they're already in the store
	},
)

watch(show, (val) => {
	emit("update:modelValue", val)
})

function isOfferApplied(offer) {
	return appliedOfferCodes.value.has(offer?.name)
}

function formatCurrency(amount) {
	return formatCurrencyUtil(Number.parseFloat(amount || 0), props.currency)
}

function offerValue(offer) {
	if (offer.discount_percentage) return __("{0}% OFF", [Number(Number(offer.discount_percentage).toFixed(2))])
	if (offer.discount_amount) return __("{0} OFF", [formatCurrency(offer.discount_amount)])
	return __("Special Offer")
}

function formatDate(dateStr) {
	if (!dateStr) return ""
	const date = new Date(dateStr)
	return date.toLocaleDateString(DEFAULT_LOCALE, {
		month: "short",
		day: "numeric",
		year: "numeric",
	})
}
</script>
