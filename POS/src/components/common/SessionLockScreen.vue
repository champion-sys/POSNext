<template>
	<Teleport to="body">
		<Transition name="lock-fade">
			<div
				v-if="isLocked"
				ref="lockRef"
				class="lock"
				role="dialog"
				aria-modal="true"
				:aria-label="__('Session Locked')"
				@pointerup.self="passwordInputRef?.focus()"
			>
				<form class="lock__card" novalidate @submit.prevent="handleUnlock">
					<img v-if="lockedUser?.image" class="who__av lock__av" :src="lockedUser.image" alt="" />
					<span v-else class="who__av lock__av" aria-hidden="true">{{ lockedUser?.initials || "??" }}</span>
					<b>{{ lockedUser?.name || __("User") }}</b>
					<small>{{ __("Screen locked. The current invoice is saved.") }}</small>

					<span v-if="isOffline" class="lock__off"><WaIcon name="wifioff" />{{ __("Offline") }}</span>

					<div class="field lock__pin lock__pwd" :class="{ 'is-bad': verifyError }">
						<WaIcon name="lock" />
						<input
							ref="passwordInputRef"
							v-model="password"
							:type="showPassword ? 'text' : 'password'"
							:placeholder="__('Enter your password')"
							:aria-label="__('Password')"
							:aria-invalid="Boolean(verifyError)"
							:disabled="isVerifying"
							autocomplete="current-password"
						/>
						<button
							type="button"
							class="pwd-eye"
							:disabled="isVerifying"
							:aria-pressed="showPassword"
							@click="showPassword = !showPassword"
						>
							{{ showPassword ? __("Hide") : __("Show") }}
						</button>
					</div>
					<p class="lock__err" role="alert">{{ verifyError }}</p>

					<button type="submit" class="btn btn--accent btn--lg lock__go" :disabled="!password || isVerifying">
						{{ isVerifying ? __("Verifying...") : __("Unlock") }}
					</button>
					<button type="button" class="btn btn--ghost lock__out" :disabled="isVerifying" @click="handleSignOut">
						<WaIcon name="logout" />{{ __("Sign Out") }}
					</button>
				</form>
			</div>
		</Transition>
	</Teleport>
</template>

<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from "vue"
import WaIcon from "@/components/common/WaIcon.vue"
import { useSessionLock } from "@/composables/useSessionLock"
import { useOfflineStatus } from "@/composables/useOfflineStatus"
import { session } from "@/data/session"
import { cleanupUserSession } from "@/utils/sessionCleanup"

const { isLocked, isVerifying, verifyError, lockedUser, unlock } = useSessionLock()
const { isOffline } = useOfflineStatus()

const password = ref("")
const showPassword = ref(false)
const passwordInputRef = ref(null)
const lockRef = ref(null)

// The page behind the lock screen must not be reachable with Tab
function keepFocus(event) {
	if (lockRef.value && !lockRef.value.contains(event.target)) passwordInputRef.value?.focus()
}

// Auto-focus password input when locked (also when the page opens already locked)
watch(
	isLocked,
	async (locked) => {
		document.removeEventListener("focusin", keepFocus)
		if (!locked) return
		password.value = ""
		showPassword.value = false
		document.addEventListener("focusin", keepFocus)
		await nextTick()
		passwordInputRef.value?.focus()
	},
	{ immediate: true },
)
onBeforeUnmount(() => document.removeEventListener("focusin", keepFocus))

async function handleUnlock() {
	if (!password.value || isVerifying.value) return

	const result = await unlock(password.value)

	if (result.sessionExpired) {
		// Session expired — full logout
		await cleanupUserSession()
		session.logout.submit()
		return
	}

	if (!result.success) {
		// Wrong password — clear and re-focus
		password.value = ""
		await nextTick()
		passwordInputRef.value?.focus()
	}
}

async function handleSignOut() {
	await cleanupUserSession()
	session.logout.submit()
}
</script>
