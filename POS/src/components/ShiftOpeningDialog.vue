<template>
	<WaDialog
		:model-value="open && !showClosingDialog"
		:title="step === 3 ? __('The shift is open') : __('Open Shift')"
		:dismissable="!createShiftResource.loading"
		class="shopen"
		@close="closeDialog('cancelled')"
		@keydown="onKeydown"
	>
		<!-- Existing shift: resume, or close it and open a new one -->
		<div v-if="step === 3" class="shopen__body">
			<p class="shopen__lead">{{ __('You can go on selling, or close it and open a new one.') }}</p>
			<dl v-if="existingShift" class="shift-dl">
				<div>
					<dt>{{ __('POS Profile') }}</dt>
					<dd>{{ existingShift.pos_profile?.name }}</dd>
				</div>
				<div>
					<dt>{{ __('Opened at') }}</dt>
					<dd><bdi class="num">{{ formatDateTime(existingShift.pos_opening_shift?.period_start_date) }}</bdi></dd>
				</div>
			</dl>
		</div>

		<p v-else-if="busy" class="desk-wait" role="status">{{ __('Loading...') }}</p>

		<!-- Step 1: choose the profile (skipped when there is only one) -->
		<div v-else-if="step === 1" class="shopen__body">
			<p v-if="profilesResource.error" class="desk-alert desk-alert--dg" role="alert">
				<WaIcon name="alert" /><span>{{ errorText(profilesResource.error) }}</span>
			</p>
			<p v-if="dialogDataResource.error" class="desk-alert desk-alert--dg" role="alert">
				<WaIcon name="alert" /><span>{{ errorText(dialogDataResource.error) }}</span>
			</p>
			<template v-if="profiles.length">
				<p class="shopen__lead">{{ __('Where will you sell?') }}</p>
				<div class="shopen__list">
					<button
						v-for="(profile, index) in profiles"
						:key="profile.name"
						type="button"
						class="shopen__p"
						:data-autofocus="index === 0 || undefined"
						@click="chooseProfile(profile)"
					>
						<WaIcon name="store" size="md" />
						<span><b>{{ profile.name }}</b><small>{{ profile.company }}</small></span>
						<span class="shopen__cur">{{ profile.currency }}</span>
						<WaIcon name="chevronEnd" class="desk-fwd" />
					</button>
				</div>
			</template>
			<p v-else-if="!profilesResource.error" class="desk-wait">
				{{ __('No POS Profiles available. Please contact your administrator.') }}
			</p>
		</div>

		<!-- Step 2: opening amounts -->
		<div v-else class="shopen__body">
			<div class="shopen__who">
				<WaIcon name="store" size="md" />
				<span><b>{{ selectedProfile?.name }}</b><small>{{ selectedProfile?.company }}</small></span>
				<button v-if="profiles.length > 1" type="button" class="btn btn--sm" :disabled="createShiftResource.loading" @click="step = 1">
					{{ __('Change') }}
				</button>
			</div>

			<template v-if="methodRows.length">
				<p class="shopen__lead">{{ __('How much is in the drawer now? Leave it empty if nothing.') }}</p>
				<div class="shift-mt shift-mt--open" role="group" :aria-label="__('Opening balance')">
					<label v-for="method in methodRows" :key="method.name" class="shift-mt__r">
						<span class="shift-mt__m"><b>{{ method.mode_of_payment }}</b></span>
						<span data-cl>
							<input
								v-model="openingBalances[method.mode_of_payment]"
								class="shift-mt__in num"
								type="number"
								inputmode="decimal"
								min="0"
								step="0.01"
								placeholder="0"
								:disabled="createShiftResource.loading"
								@keydown="onAmountKey"
							/>
						</span>
					</label>
					<div v-if="methodRows.length > 1" class="shift-mt__r shift-mt__t">
						<span>{{ __('Total') }}</span>
						<span class="num">{{ money(openingTotal) }}</span>
					</div>
				</div>
			</template>
			<p v-else class="desk-wait">{{ __('No payment methods configured for this POS Profile') }}</p>

			<p v-if="createShiftResource.error" class="desk-alert desk-alert--dg" role="alert">
				<WaIcon name="alert" /><span>{{ errorText(createShiftResource.error) }}</span>
			</p>
		</div>

		<template #foot>
			<template v-if="step === 3">
				<button type="button" class="btn btn--lg" :disabled="closingExistingShift" @click="closeAndOpenNew">
					{{ __('Close & Open New') }}
				</button>
				<button type="button" class="btn btn--pri btn--lg desk-main" data-autofocus @click="resumeShift">
					<WaIcon name="check" /><span>{{ __('Go on selling') }}</span>
				</button>
			</template>
			<template v-else>
				<button type="button" class="btn btn--lg" :disabled="createShiftResource.loading" @click="closeDialog('cancelled')">
					{{ __('Cancel') }}
				</button>
				<button
					v-if="step === 2 && !busy"
					ref="openButton"
					type="button"
					class="btn btn--pri btn--lg desk-main"
					:disabled="createShiftResource.loading"
					@click="openShift"
				>
					<WaIcon name="check" />
					<span>{{ createShiftResource.loading ? __('Opening...') : __('Open Shift') }}</span>
					<kbd class="kbd kbd--on-dark">Ctrl+Enter</kbd>
				</button>
			</template>
		</template>
	</WaDialog>

	<ShiftClosingDialog
		v-if="existingShift"
		v-model="showClosingDialog"
		:opening-shift="existingShift?.pos_opening_shift?.name"
		@shift-closed="handleExistingShiftClosed"
	/>
</template>

<script setup>
import { createResource } from "frappe-ui"
import { computed, nextTick, ref, watch } from "vue"
import { useShift } from "../composables/useShift"
import { useFormatters } from "../composables/useFormatters"
import ShiftClosingDialog from "./ShiftClosingDialog.vue"
import WaDialog from "./common/WaDialog.vue"
import WaIcon from "./common/WaIcon.vue"
import { useDisplay } from "../composables/useDisplay"
import { formatCurrencyNumber } from "../utils/currency"

const props = defineProps({
	modelValue: Boolean,
})

const emit = defineEmits(["update:modelValue", "shift-opened", "dialog-closed"])

const open = computed({
	get: () => props.modelValue,
	set: (value) => emit("update:modelValue", value),
})

const { createOpeningShift, getOpeningDialogData, checkOpeningShift } =
	useShift()
const { formatDateTime } = useFormatters()
const { isMobile } = useDisplay()

const step = ref(1)
const selectedProfile = ref(null)
const openingBalances = ref({})
const existingShift = ref(null)
const showClosingDialog = ref(false)
const closingExistingShift = ref(false)
const restartProfileName = ref(null)
const starting = ref(false)
const openButton = ref(null)

// Get POS Profiles
const profilesResource = createResource({
	url: "pos_next.api.pos_profile.get_pos_profiles",
	auto: false,
})

// Get dialog data (payment methods)
const dialogDataResource = createResource({
	url: "pos_next.api.shifts.get_opening_dialog_data",
	auto: false,
})

// Create shift resource
const createShiftResource = createOpeningShift

// Computed payment methods for selected profile
const paymentMethods = computed(() => {
	if (!dialogDataResource.data || !selectedProfile.value) return []

	return (dialogDataResource.data.payments_method || []).filter(
		(method) => method.parent === selectedProfile.value.name,
	)
})

const profiles = computed(() => profilesResource.data || [])
const busy = computed(
	() => starting.value || profilesResource.loading || dialogDataResource.loading,
)
// Shown in the order of the POS Profile; the request keeps the order of paymentMethods
const methodRows = computed(() =>
	[...paymentMethods.value].sort((a, b) => (a.idx || 0) - (b.idx || 0)),
)
const openingTotal = computed(() =>
	paymentMethods.value.reduce(
		(sum, method) =>
			sum + (Number.parseFloat(openingBalances.value[method.mode_of_payment]) || 0),
		0,
	),
)

function money(value) {
	return formatCurrencyNumber(value).replace(/\.0+$/, "")
}

function errorText(error) {
	return error?.messages?.[0] || error?.message || String(error)
}

async function focusFirstAmount() {
	if (isMobile.value) return
	await nextTick()
	document.querySelector(".shopen .shift-mt__in")?.focus()
}

// Enter and the arrows walk through the amounts, then reach the open button
function onAmountKey(event) {
	if (event.ctrlKey || !["Enter", "ArrowDown", "ArrowUp"].includes(event.key)) return
	event.preventDefault()
	const inputs = [...document.querySelectorAll(".shopen .shift-mt__in")]
	const next = inputs.indexOf(event.target) + (event.key === "ArrowUp" ? -1 : 1)
	if (inputs[next]) {
		inputs[next].focus()
		inputs[next].select()
	} else if (event.key === "Enter") {
		openButton.value?.focus()
	}
}

function onKeydown(event) {
	if (event.key === "Enter" && event.ctrlKey && step.value === 2 && !createShiftResource.loading) {
		event.preventDefault()
		openShift()
	}
}

// Watch dialog open state
// Use { immediate: true } to ensure initDialog runs even when
// the component mounts with open already true (e.g., after logout with dialog open)
watch(
	open,
	(isOpen) => {
		if (isOpen) {
			initDialog()
		} else {
			resetDialog()
		}
	},
	{ immediate: true },
)

watch(showClosingDialog, (isOpen) => {
	closingExistingShift.value = isOpen
	if (!isOpen && existingShift.value) {
		restartProfileName.value = null
	}
})

async function initDialog() {
	step.value = 1
	selectedProfile.value = null
	existingShift.value = null
	openingBalances.value = {}
	dialogDataResource.reset()
	starting.value = true

	try {
		// Await profile fetch to ensure data is loaded before proceeding
		await profilesResource.fetch()

		// Check if user already has an open shift
		const checkResult = await checkOpeningShift.fetch()
		if (checkResult) {
			existingShift.value = checkResult
			step.value = 3
		} else if (open.value && profiles.value.length === 1) {
			// Only one place to sell: nothing to choose
			await chooseProfile(profiles.value[0])
		}
	} catch (error) {
		console.error("Error initializing shift dialog:", error)
		// Error will be displayed via profilesResource.error in the UI
	} finally {
		starting.value = false
	}
	if (step.value === 2) return focusFirstAmount()
	await nextTick()
	document.querySelector(".shopen [data-autofocus]")?.focus({ preventScroll: true })
}

function resetDialog() {
	step.value = 1
	selectedProfile.value = null
	openingBalances.value = {}
	existingShift.value = null
	profilesResource.reset()
	dialogDataResource.reset()
	createShiftResource.reset()
}

function selectPosProfile(profile) {
	selectedProfile.value = profile
}

async function chooseProfile(profile) {
	selectPosProfile(profile)
	try {
		await nextStep()
		focusFirstAmount()
	} catch (error) {
		// Shown from dialogDataResource.error
		console.error("Error loading payment methods:", error)
	}
}

async function nextStep() {
	if (step.value === 1 && selectedProfile.value) {
		await dialogDataResource.fetch()
		step.value = 2
	}
}

async function openShift() {
	if (!selectedProfile.value) return

	// Prepare balance details
	const balance_details = paymentMethods.value.map((method) => ({
		mode_of_payment: method.mode_of_payment,
		opening_amount: Number.parseFloat(
			openingBalances.value[method.mode_of_payment] || 0,
		),
	}))

	try {
		await createShiftResource.submit({
			pos_profile: selectedProfile.value.name,
			company: selectedProfile.value.company,
			balance_details,
		})

		emit("shift-opened")
		closeDialog("shift-opened")
	} catch (error) {
		console.error("Error opening shift:", error)
	}
}

function resumeShift() {
	emit("shift-opened")
	closeDialog("resumed")
}

function closeAndOpenNew() {
	if (!existingShift.value?.pos_opening_shift?.name) {
		return
	}

	restartProfileName.value = existingShift.value.pos_profile?.name || null
	showClosingDialog.value = true
}

function closeDialog(reason) {
	open.value = false
	emit("dialog-closed", { reason })
}

async function handleExistingShiftClosed() {
	showClosingDialog.value = false
	const profileToRestore = restartProfileName.value
	restartProfileName.value = null
	existingShift.value = null
	step.value = 1
	openingBalances.value = {}

	await checkOpeningShift.fetch()

	if (!profilesResource.data || profilesResource.data.length === 0) {
		await profilesResource.fetch()
	}

	if (profileToRestore) {
		const matchedProfile = profilesResource.data?.find(
			(profile) => profile.name === profileToRestore,
		)

		if (matchedProfile) {
			selectedProfile.value = matchedProfile
			await dialogDataResource.fetch()
			step.value = 2
			focusFirstAmount()
		}
	}
}
</script>
