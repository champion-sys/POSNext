<template>
	<div class="login">
		<main class="login__card">
			<header class="login__h">
				<span class="top__mark"><WaIcon name="store" size="md" /></span>
				<div>
					<h1>{{ __("Sign in to POS Next") }}</h1>
					<p>{{ __("Access your point of sale system") }}</p>
				</div>
			</header>

			<form class="fld-list" @submit.prevent="submit">
				<div v-if="session.login.error" class="fld-err" role="alert">
					<b>{{ __("Login Failed") }}</b>
					<span>{{ session.login.error.messages?.join("\n") }}</span>
				</div>

				<label class="fld">
					<span>{{ __("User ID / Email") }}</span>
					<span class="field">
						<WaIcon name="user" />
						<input
							v-model="loginForm.email"
							required
							name="email"
							type="text"
							autocomplete="username"
							autocapitalize="none"
							:placeholder="__('Enter your username or email')"
							:disabled="session.login.loading"
						/>
					</span>
				</label>

				<div class="fld">
					<label for="login-password">{{ __("Password") }}</label>
					<span class="field">
						<WaIcon name="lock" />
						<input
							id="login-password"
							v-model="loginForm.password"
							required
							name="password"
							autocomplete="current-password"
							:type="showPassword ? 'text' : 'password'"
							:placeholder="__('Enter your password')"
							:disabled="session.login.loading"
						/>
						<button
							type="button"
							class="pwd-eye"
							:disabled="session.login.loading"
							:aria-pressed="showPassword"
							@click="showPassword = !showPassword"
						>
							{{ showPassword ? __("Hide") : __("Show") }}
						</button>
					</span>
				</div>

				<button type="submit" class="btn btn--pri btn--lg" :disabled="session.login.loading">
					{{ session.login.loading ? __("Signing in...") : __("Sign in") }}
				</button>
			</form>
		</main>

		<!-- Shift Opening Dialog -->
		<ShiftOpeningDialog
			v-model="showShiftDialog"
			@shift-opened="handleShiftOpened"
			@dialog-closed="handleDialogClosed"
		/>
	</div>
</template>

<script setup>
import { onMounted, reactive, ref, watch } from "vue"
import { useRouter } from "vue-router"
import WaIcon from "@/components/common/WaIcon.vue"
import ShiftOpeningDialog from "../components/ShiftOpeningDialog.vue"
import { session } from "../data/session"
import { useSessionLock } from "../composables/useSessionLock"
import { cleanupUserSession } from "../utils/sessionCleanup"
import { ensureCSRFToken } from "../utils/csrf"
import { offlineWorker } from "../utils/offline/workerClient"
import { logger } from "@/utils/logger"

const log = logger.create("Login")

const router = useRouter()
const { cachePasswordHashFromLogin } = useSessionLock()

const loginForm = reactive({
	email: "",
	password: "",
})

const showShiftDialog = ref(false)
const showPassword = ref(false)

// useLocale asks the server for the user's language, which a guest cannot do.
// Until sign-in, follow the language kept on this device.
const pageRoot = document.documentElement
if (!pageRoot.dir) {
	const language = localStorage.getItem("pos_next_language") || navigator.language.split("-")[0].toLowerCase()
	if (language === "ar") {
		pageRoot.dir = "rtl"
		pageRoot.lang = "ar"
		pageRoot.classList.add("rtl")
	}
}

// Reset state when login page mounts
onMounted(async () => {
	// Clear login form
	loginForm.email = ""
	loginForm.password = ""
	showPassword.value = false

	// Clear any login errors
	if (session.login.error) {
		session.login.reset()
	}

	// Only clear state if user is NOT logged in
	// If user is already logged in (e.g., after successful login), don't clear their session
	if (!session.isLoggedIn) {
		showShiftDialog.value = false
		await cleanupUserSession()
	}
})

function submit() {
	if (!loginForm.email || !loginForm.password) {
		return
	}

	session.login.submit({
		email: loginForm.email.trim(),
		password: loginForm.password,
	})
}

// Watch for successful login
watch(
	() => session.isLoggedIn,
	async (isLoggedIn) => {
		if (isLoggedIn) {
			// Initialize CSRF token after successful login
			try {
				log.info("User logged in, initializing CSRF token...")
				await ensureCSRFToken()

				// Sync CSRF token to worker for background API calls
				if (window.csrf_token) {
					await offlineWorker.setCSRFToken(window.csrf_token)
				}
			} catch (error) {
				log.error("Failed to initialize CSRF token after login:", error)
			}

			// Cache password hash for offline session unlock
			await cachePasswordHashFromLogin(loginForm.password)

			// Show shift opening dialog after successful login
			showShiftDialog.value = true
		}
	},
)

// Watch for dialog being closed via X button (v-model update)
// When user closes dialog without action, navigate to POSSale
watch(showShiftDialog, (isOpen, wasOpen) => {
	// Only navigate if dialog was open and is now closed, and user is logged in
	if (wasOpen === true && isOpen === false && session.isLoggedIn) {
		router.push({ name: "POSSale" })
	}
})

function handleShiftOpened() {
	// Navigate to POS sale after shift is opened
	router.push({ name: "POSSale" })
}

function handleDialogClosed({ reason }) {
	// Navigate to /pos when dialog is cancelled or resumed
	// "cancelled" means user closed dialog without action
	// "resumed" means user chose to resume existing shift
	// In both cases, navigate to POSSale (existing shift will be active)
	if (reason === "cancelled" || reason === "resumed") {
		router.push({ name: "POSSale" })
	}
}

// Clear error when user starts typing
watch([() => loginForm.email, () => loginForm.password], () => {
	if (session.login.error) {
		session.login.reset()
	}
})
</script>
