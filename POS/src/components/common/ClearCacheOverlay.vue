<template>
	<WaDialog
		:model-value="show"
		class="sd-confirm"
		:title="isClearing ? __('Clearing Cache...') : __('Clear Cache?')"
		:dismissable="!isClearing"
		@update:model-value="$emit('cancel')"
	>
		<p v-if="isClearing" class="ask__p ask__wait" role="status">
			<WaIcon name="sync" />{{ __("Please wait while we clear your cached data") }}
		</p>
		<p v-else class="ask__p">
			{{ __("This will clear all cached items, customers, and stock data. Invoices and drafts will be preserved.") }}
		</p>
		<template v-if="!isClearing" #foot>
			<button type="button" class="btn ask__push" data-autofocus @click="$emit('cancel')">{{ __("Cancel") }}</button>
			<button type="button" class="btn btn--danger" @click="handleConfirm">
				<WaIcon name="trash" />{{ __("Clear Cache") }}
			</button>
		</template>
	</WaDialog>
</template>

<script setup>
import { ref } from 'vue'
import WaDialog from '@/components/common/WaDialog.vue'
import WaIcon from '@/components/common/WaIcon.vue'

defineProps({
	show: {
		type: Boolean,
		default: false
	}
})

const emit = defineEmits(['cancel', 'confirm'])

const isClearing = ref(false)

function handleConfirm() {
	isClearing.value = true
	emit('confirm')
}

// Reset state when overlay is closed
function reset() {
	isClearing.value = false
}

// Expose reset method to parent
defineExpose({ reset })
</script>
