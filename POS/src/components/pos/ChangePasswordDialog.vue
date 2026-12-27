<template>
	<WaDialog v-model="show" raw as="form" class="sd-confirm" :title="__('Change Password')" novalidate @submit.prevent="submitPasswordChange">
		<div class="dlg__body fld-list">
			<label class="fld" for="old-password">
				<span>{{ __("Current Password") }}</span>
				<span class="field">
					<input id="old-password" v-model="oldPassword" type="password" required autocomplete="current-password" data-autofocus :placeholder="__('Enter current password')" />
				</span>
			</label>
			<label class="fld" for="new-password">
				<span>{{ __("New Password") }}</span>
				<span class="field">
					<input id="new-password" v-model="newPassword" type="password" required autocomplete="new-password" :placeholder="__('Enter new password (min. 6 chars)')" />
				</span>
			</label>
			<label class="fld" for="confirm-password">
				<span>{{ __("Confirm New Password") }}</span>
				<span class="field">
					<input id="confirm-password" v-model="confirmPassword" type="password" required autocomplete="new-password" :placeholder="__('Confirm new password')" />
				</span>
			</label>
			<p v-if="errorMsg" class="fld-err" role="alert">{{ errorMsg }}</p>
		</div>
		<footer class="dlg__foot">
			<button type="button" class="btn ask__push" :disabled="loading" @click="show = false">{{ __("Cancel") }}</button>
			<button type="submit" class="btn btn--pri" :disabled="loading">
				{{ loading ? __("Saving...") : __("Change Password") }}
			</button>
		</footer>
	</WaDialog>
</template>

<script setup>
import { createResource } from "frappe-ui"
import { computed, ref, watch } from "vue"
import WaDialog from "@/components/common/WaDialog.vue"
import { useToast } from "@/composables/useToast"
import { parseError } from "@/utils/errorHandler"

const props = defineProps({
	modelValue: Boolean,
})

const emit = defineEmits(["update:modelValue"])

const show = computed({
	get: () => props.modelValue,
	set: (val) => emit("update:modelValue", val),
})

const { showSuccess, showWarning } = useToast()

const oldPassword = ref("")
const newPassword = ref("")
const confirmPassword = ref("")
const errorMsg = ref("")
const loading = ref(false)

// Reset form fields when dialog opens/closes
watch(show, (newVal) => {
	if (!newVal) {
		oldPassword.value = ""
		newPassword.value = ""
		confirmPassword.value = ""
		errorMsg.value = ""
	}
})

const updatePasswordResource = createResource({
	url: "frappe.core.doctype.user.user.update_password",
	auto: false,
})

async function submitPasswordChange() {
	errorMsg.value = ""

	if (!oldPassword.value || !newPassword.value || !confirmPassword.value) {
		showWarning(__("Please fill in all fields"))
		return
	}

	if (newPassword.value.length < 6) {
		showWarning(__("New password must be at least 6 characters long"))
		return
	}

	if (newPassword.value !== confirmPassword.value) {
		showWarning(__("Confirm password does not match new password"))
		return
	}

	loading.value = true
	try {
		await updatePasswordResource.submit({
			old_password: oldPassword.value,
			new_password: newPassword.value,
			logout_all_sessions: 0,
		})
		showSuccess(__("Password updated successfully"))
		show.value = false
	} catch (err) {
		console.error("Error changing password:", err)
		const parsedError = parseError(err)
		errorMsg.value = parsedError.message || __("Failed to change password. Please verify current password.")
	} finally {
		loading.value = false
	}
}
</script>
