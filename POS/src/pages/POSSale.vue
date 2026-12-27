<template>
	<div class="pos-root">
		<LoadingSpinner v-if="uiStore.isLoading" fullscreen />

		<template v-else>
			<div class="app">
				<POSHeader
					:current-time="shiftStore.currentTime"
					:shift-duration="shiftStore.shiftDuration"
					:has-open-shift="shiftStore.hasOpenShift"
					:profile-name="shiftStore.profileName"
					:user-name="userName"
					:user-image="userImage"
					:screen="currentScreen"
					:menu-open="showMenu"
					:is-offline="offlineStore.isOffline"
					:is-syncing="offlineStore.isSyncing"
					:pending-invoices-count="offlineStore.pendingInvoicesCount"
					:cache-syncing="itemStore.cacheSyncing"
					:cache-stats="itemStore.cacheStats"
					:stock-sync-active="isStockSyncActive"
					:is-refreshing="stockStore.refreshing"
					:silent-print-enabled="posSettingsStore.silentPrint"
					:qz-connected="qzConnected"
					:disable-offline-mode="posSettingsStore.disableOfflineMode"
					@menu-click="showMenu = !showMenu"
					@sync-click="handleSyncClick"
					@printer-click="openHistoryDialog"
					@refresh-click="handleRefresh"
					@clear-cache="handleClearCache"
					@shortcuts-click="showShortcuts = true"
					@lock-click="lockSession()"
				/>

				<!-- PWA install banner: its own row, so it never covers the top bar -->
				<InstallAppBadge class="app__note" />

				<main class="screen" data-screen="sale">
					<div
						v-if="shiftStore.hasOpenShift"
						ref="saleRef"
						class="sale"
						:class="{ 'is-split': isSplitting }"
						:style="uiStore.cartSplit ? { '--split': `${uiStore.cartSplit}%` } : null"
						@click.self="closeCartSheet"
					>
						<InvoiceCart
							:items="cartStore.invoiceItems"
							:customer="cartStore.customer"
							:subtotal="cartStore.subtotal"
							:tax-amount="cartStore.totalTax"
							:discount-amount="cartStore.totalDiscount"
							:grand-total="cartStore.grandTotal"
							:pos-profile="shiftStore.profileName"
							:currency="shiftStore.profileCurrency"
							:applied-offers="cartStore.appliedOffers"
							:warehouses="profileWarehouses"
							:show-pos-order-type="Boolean(shiftStore.currentProfile?.show_pos_order_type)"
							:default-pos-order-type="shiftStore.currentProfile?.pos_default_order_type"
							:show-pos-table-no="Boolean(shiftStore.currentProfile?.show_pos_table_no)"
							@update-quantity="cartStore.updateItemQuantity"
							@remove-item="(itemCode, uom) => cartStore.removeItem(itemCode, uom)"
							@select-customer="handleCustomerSelected"
							@create-customer="handleCreateCustomer"
							@edit-customer="handleEditCustomer"
							@proceed-to-payment="handleProceedToPayment"
							@clear-cart="handleClearCart"
							@save-draft="handleSaveDraft"
							@apply-coupon="uiStore.showCouponDialog = true"
							@show-offers="uiStore.showOffersDialog = true"
							@remove-offer="
								(offer) =>
									cartStore.removeOffer(offer, shiftStore.currentProfile, offersDialogRef)
							"
							@update-uom="cartStore.changeItemUOM"
							@edit-item="handleEditItem"
							@view-shift="uiStore.showOpenShiftDialog = true"
							@show-drafts="openDraftDialog"
							@show-history="openHistoryDialog"
							@show-return="openReturnDialog"
							@close-shift="handleCloseShift"
							@close-cart="closeCartSheet"
						/>

						<div
							ref="splitRef"
							class="split"
							:class="{ 'is-drag': isSplitting }"
							role="separator"
							tabindex="0"
							aria-orientation="vertical"
							aria-valuemin="0"
							aria-valuemax="100"
							:aria-valuenow="splitNow"
							:aria-label="__('Divider between cart and items')"
							:title="__('Drag to resize. Double-click to reset.')"
							@pointerdown="startSplit"
							@pointermove="moveSplit"
							@pointerup="endSplit"
							@pointercancel="endSplit"
							@dblclick="uiStore.setCartSplit(null)"
							@keydown="onSplitKey"
						></div>

						<ItemsSelector
							ref="itemsSelectorRef"
							:pos-profile="shiftStore.profileName"
							:cart-items="cartStore.invoiceItems"
							:currency="shiftStore.profileCurrency"
							@item-selected="handleItemSelected"
						/>
					</div>

					<!-- No open shift -->
					<div v-else class="noshift">
						<section class="noshift__card">
							<span class="noshift__ic"><WaIcon name="cash" size="lg" /></span>
							<h1>{{ __("No open shift") }}</h1>
							<p>{{ __("Please open a shift to start making sales") }}</p>
							<button
								type="button"
								class="btn btn--pri btn--lg"
								@click="uiStore.showOpenShiftDialog = true"
							>
								{{ __("Open Shift") }}
							</button>
						</section>
					</div>
				</main>

				<template v-if="shiftStore.hasOpenShift">
					<button
						type="button"
						class="mcart"
						:hidden="!cartStore.itemCount"
						:aria-label="__('View cart with {0} items', [cartStore.itemCount])"
						@click="openCartSheet"
					>
						<span class="mcart__n num">{{ cartStore.itemCount }}</span>
						<span class="mcart__t">{{ __("View cart") }}</span>
						<span class="mcart__s">
							<b class="num">{{ formatMoney(cartStore.grandTotal, shiftStore.profileCurrency) }}</b>
						</span>
						<WaIcon :name="isRTL ? 'chevronStart' : 'chevronEnd'" size="md" />
					</button>

					<nav class="mnav" :aria-label="__('Main sections')">
						<button
							v-for="tab in mobileTabs"
							:key="tab.key"
							type="button"
							class="mnav__b"
							:class="{ 'is-on': tab.active }"
							:aria-current="tab.active && tab.key !== 'more' ? 'page' : undefined"
							:aria-haspopup="tab.key === 'more' ? 'dialog' : undefined"
							@click="tab.key === 'more' ? (showMenu = !showMenu) : handleMenuAction(tab.key)"
						>
							<span class="mnav__i">
								<WaIcon :name="tab.icon" size="md" />
								<i v-if="tab.badge" class="num" :class="{ 'is-dg': tab.key === 'more' }">{{ tab.badge }}</i>
							</span>
							<span>{{ tab.label }}</span>
						</button>
					</nav>
				</template>

				<POSFooter />
			</div>

			<ManagementSlider
				v-if="shiftStore.hasOpenShift"
				v-model="showMenu"
				:screen="currentScreen"
				:user-name="userName"
				:profile-name="shiftStore.profileName"
				:drafts-count="draftsStore.draftsCount"
				:pending-invoices-count="offlineStore.pendingInvoicesCount"
				:allow-return="canAccessShiftActions && posSettingsStore.allowReturn"
				:can-close-shift="canAccessShiftActions && canCloseShift"
				:can-switch-to-desk="canAccessShiftActions && canSwitchToDesk"
				:show-settings="canAccessPOSSettings"
				:is-offline="offlineStore.isOffline"
				@menu-clicked="handleMenuAction"
			/>

			<KeyboardShortcutsDialog v-model="showShortcuts" />

			<!-- Payment Dialog -->
		<PaymentDialog
			v-model="uiStore.showPaymentDialog"
			:grand-total="cartStore.grandTotal"
			:subtotal="cartStore.subtotal"
			:pos-profile="shiftStore.profileName"
			:currency="shiftStore.profileCurrency"
			:is-offline="offlineStore.isOffline"
			:allow-partial-payment="posSettingsStore.allowPartialPayment"
			:allow-credit-sale="posSettingsStore.allowCreditSale"
			:allow-customer-credit-payment="posSettingsStore.allowCustomerCreditPayment"
			:allow-write-off="posSettingsStore.allowWriteOffChange"
			:write-off-limit="shiftStore.writeOffLimit"
			:customer="cartStore.customer"
			:company="shiftStore.profileCompany"
			:additional-discount="cartStore.additionalDiscount"
			:items="cartStore.invoiceItems"
			:tax-amount="cartStore.totalTax"
			:discount-amount="cartStore.totalDiscount"
			:target-doctype="cartStore.targetDoctype"
			:is-submitting="cartStore.isSubmitting"
			:remarks="cartStore.invoiceRemarks"
			:applied-offer-count="cartStore.appliedOffers.length"
			@payment-completed="handlePaymentCompleted"
			@update-additional-discount="handleAdditionalDiscountUpdate"
			@show-offers="uiStore.showOffersDialog = true"
			@show-coupon="uiStore.showCouponDialog = true"
		/>

			<!-- Customer Selection Dialog -->
			<CustomerDialog
				v-model="uiStore.showCustomerDialog"
				:pos-profile="shiftStore.profileName"
				@customer-selected="handleCustomerSelected"
			/>

			<!-- Shift Opening Dialog -->
			<ShiftOpeningDialog
				v-model="uiStore.showOpenShiftDialog"
				@shift-opened="handleShiftOpened"
			/>

			<!-- Shift Closing Dialog -->
			<ShiftClosingDialog
				v-model="uiStore.showCloseShiftDialog"
				:opening-shift="shiftStore.currentShift?.name || ''"
				@shift-closed="handleShiftClosed"
			/>

			<!-- Draft Invoices Dialog -->
			<DraftInvoicesDialog
				v-model="uiStore.showDraftDialog"
				:currency="shiftStore.profileCurrency"
				:allow-print-draft-invoices="posSettingsStore.allowPrintDraftInvoices"
				@load-draft="handleLoadDraft"
				@drafts-updated="draftsStore.updateDraftsCount"
			/>

			<!-- Return Invoice Dialog -->
			<ReturnInvoiceDialog
				v-model="uiStore.showReturnDialog"
				:pos-profile="shiftStore.profileName"
				:pos-opening-shift="shiftStore.currentShift?.name"
				:currency="shiftStore.profileCurrency"
				@return-created="handleReturnCreated"
			/>

			<!-- Coupon Dialog -->
			<CouponDialog
				v-model="uiStore.showCouponDialog"
				:subtotal="cartStore.subtotal"
				:tax-amount="cartStore.totalTax"
				:grand-total="cartStore.grandTotal"
				:items="cartStore.invoiceItems"
				:pos-profile="shiftStore.profileName"
				:customer="cartStore.customer?.name || cartStore.customer"
				:company="shiftStore.profileCompany"
				:currency="shiftStore.profileCurrency"
				:applied-coupon="cartStore.appliedCoupon"
				@discount-applied="handleDiscountApplied"
				@discount-removed="handleDiscountRemoved"
			/>

			<!-- Offers Dialog -->
			<OffersDialog
				ref="offersDialogRef"
				v-model="uiStore.showOffersDialog"
				:subtotal="cartStore.subtotal"
				:items="cartStore.invoiceItems"
				:pos-profile="shiftStore.profileName"
				:customer="cartStore.customer?.name || cartStore.customer"
				:company="shiftStore.profileCompany"
				:currency="shiftStore.profileCurrency"
				:applied-offers="cartStore.appliedOffers"
				@apply-offer="handleApplyOffer"
				@remove-offer="
					(offer) =>
						cartStore.removeOffer(
							offer,
							shiftStore.currentProfile,
							offersDialogRef
						)
				"
			/>

			<!-- Batch/Serial Dialog -->
			<BatchSerialDialog
				v-model="uiStore.showBatchSerialDialog"
				:item="cartStore.pendingItem"
				:quantity="cartStore.pendingItemQty"
				:warehouse="shiftStore.profileWarehouse"
				:pos-profile="cartStore.posProfile"
				@batch-serial-selected="handleBatchSerialSelected"
			/>

			<!-- Generic Item Selection Dialog -->
			<ItemSelectionDialog
				v-model="uiStore.showItemSelectionDialog"
				:item="cartStore.pendingItem"
				:mode="cartStore.selectionMode"
				:pos-profile="shiftStore.profileName"
				:currency="shiftStore.profileCurrency"
				@option-selected="handleOptionSelected"
			/>

			<!-- Invoice History Dialog -->
			<InvoiceHistoryDialog
				v-model="uiStore.showHistoryDialog"
				:pos-profile="shiftStore.profileName"
				:pos-opening-shift="shiftStore.currentShift?.name"
				:currency="shiftStore.profileCurrency"
				@view-invoice="handleViewInvoice"
				@print-invoice="handlePrintInvoice"
				@return-created="handleReturnCreated"
			/>

			<!-- Offline Invoices Dialog -->
			<OfflineInvoicesDialog
				v-model="uiStore.showOfflineInvoicesDialog"
				:is-offline="offlineStore.isOffline"
				:pending-invoices="offlineStore.pendingInvoicesList"
				:is-syncing="offlineStore.isSyncing"
				:currency="shiftStore.profileCurrency"
				@sync-all="handleSyncAll"
				@delete-invoice="handleDeleteOfflineInvoice"
				@edit-invoice="handleEditOfflineInvoice"
				@print-invoice="handlePrintInvoice"
				@refresh="offlineStore.loadPendingInvoices"
			/>

			<!-- Create/Edit Customer Dialog -->
			<CreateCustomerDialog
				v-model="uiStore.showCreateCustomerDialog"
				:pos-profile="shiftStore.profileName"
				:initial-name="uiStore.initialCustomerName"
				:customer="editCustomer"
				@customer-created="handleCustomerCreated"
				@customer-updated="handleCustomerUpdated"
			/>

			<!-- Change Password Dialog -->
			<ChangePasswordDialog
				v-model="uiStore.showChangePasswordDialog"
			/>

			<!-- Promotion Management -->
			<PromotionManagement
				v-model="showPromotionManagement"
				:pos-profile="shiftStore.profileName"
				:company="shiftStore.profileCompany"
				:currency="shiftStore.profileCurrency"
				@promotion-saved="handlePromotionSaved"
			/>

			<!-- POS Settings -->
			<POSSettings
				v-model="showPOSSettings"
				:pos-profile="shiftStore.profileName"
				:current-warehouse="shiftStore.profileWarehouse"
			/>

			<!-- Stock Lookup Dialog (Products Menu) -->
			<WarehouseAvailabilityDialog
				v-model="showStockLookup"
				mode="search"
				:pos-profile="shiftStore.profileName"
				:company="shiftStore.profileCompany"
			/>

			<!-- Invoice Management -->
			<InvoiceManagement
				v-model="showInvoiceManagement"
				:pos-profile="shiftStore.profileName"
				:pos-opening-shift="shiftStore.currentShift?.name"
				:currency="shiftStore.profileCurrency"
				:history-invoices="invoiceHistoryData"
				:draft-invoices="draftsStore.drafts"
				@view-invoice="handleViewInvoice"
				@print-invoice="handlePrintInvoice"
				@load-draft="handleLoadDraftFromManagement"
				@delete-draft="handleDeleteDraft"
				@refresh-history="loadInvoiceHistoryData"
				@return-created="handleReturnCreated"
			/>

			<!-- Invoice Detail Dialog -->
			<InvoiceDetailDialog
				v-model="showInvoiceDetail"
				:invoice-name="selectedInvoiceForView"
				:pos-profile="shiftStore.profileName"
				:currency="shiftStore.profileCurrency"
				@print-invoice="handlePrintInvoice"
			/>

			<!-- Clear Cart Confirmation Dialog -->
			<WaDialog v-model="uiStore.showClearCartDialog" class="sd-confirm" :title="__('Clear Cart?')">
				<p class="ask__p">{{ __("All items in the cart ({0}) will be removed.", [cartStore.itemCount]) }}</p>
				<template #foot>
					<button type="button" class="btn ask__push" @click="uiStore.showClearCartDialog = false">
						{{ __("Cancel") }}
					</button>
					<button type="button" class="btn btn--danger" data-autofocus @click="confirmClearCart">
						<WaIcon name="trash" />{{ __("Clear All") }}
					</button>
				</template>
			</WaDialog>

			<!-- Logout Confirmation Dialog -->
			<WaDialog
				v-model="uiStore.showLogoutDialog"
				class="sd-confirm"
				:title="shiftStore.hasOpenShift ? __('Your Shift is Still Open!') : __('Sign Out?')"
				:dismissable="!session.logout.loading"
			>
				<p class="ask__p">
					<template v-if="!shiftStore.hasOpenShift">
						{{ __("You will be logged out of POS Next") }}
					</template>
					<template v-else-if="canCloseShift">
						{{ __("Close your shift first to save all transactions properly") }}
					</template>
					<template v-else>
						{{
							__("Your shift is still open. Only users with role '{0}' are allowed to close this shift.", [
								shiftStore.currentProfile?.role_allowed_to_closing_shift,
							])
						}}
					</template>
				</p>
				<template #foot>
					<button
						type="button"
						class="btn ask__push"
						:disabled="session.logout.loading"
						@click="uiStore.showLogoutDialog = false"
					>
						{{ __("Cancel") }}
					</button>
					<button
						type="button"
						class="btn btn--danger"
						:disabled="session.logout.loading"
						@click="confirmLogout"
					>
						<template v-if="session.logout.loading">{{ __("Signing Out...") }}</template>
						<template v-else-if="!shiftStore.hasOpenShift">{{ __("Sign Out") }}</template>
						<template v-else>{{ canCloseShift ? __("Skip & Sign Out") : __("Sign Out Only") }}</template>
					</button>
					<button
						v-if="shiftStore.hasOpenShift && canCloseShift"
						type="button"
						class="btn btn--pri"
						data-autofocus
						:disabled="session.logout.loading"
						@click="logoutWithCloseShift"
					>
						{{ __("Close Shift & Sign Out") }}
					</button>
				</template>
			</WaDialog>

			<!-- Success Dialog -->
			<WaDialog
				v-model="uiStore.showSuccessDialog"
				raw
				class="pd3 pd--done"
				:aria-label="__('Invoice Created Successfully')"
				@close="focusSearch"
			>
				<div class="done">
					<div class="done__l">
						<span class="done__ok"><WaIcon name="tick" size="md" />{{ __("Sale completed") }}</span>
						<template v-if="uiStore.lastChangeAmount > 0">
							<small>{{ __("Change for customer") }}</small>
							<b class="num">{{ formatMoney(uiStore.lastChangeAmount, shiftStore.profileCurrency) }}</b>
						</template>
						<template v-else>
							<small>{{ __("Total") }}</small>
							<b class="num done__total">{{ formatMoney(uiStore.lastInvoiceTotal, shiftStore.profileCurrency) }}</b>
						</template>
					</div>
					<div class="done__r">
						<dl>
							<dt>{{ __("Invoice Number") }}</dt>
							<dd class="num done__no">{{ uiStore.lastInvoiceName }}</dd>
							<template v-if="uiStore.lastChangeAmount > 0">
								<dt>{{ __("Total") }}</dt>
								<dd class="num">{{ formatMoney(uiStore.lastInvoiceTotal, shiftStore.profileCurrency) }}</dd>
							</template>
							<dt>{{ __("Paid Amount") }}</dt>
							<dd class="num">{{ formatMoney(uiStore.lastPaidAmount, shiftStore.profileCurrency) }}</dd>
						</dl>
						<div class="done__acts">
							<button type="button" class="btn done__print" @click="printLastInvoice">
								<WaIcon name="print" />{{ __("Print Invoice") }}
							</button>
							<button type="button" class="btn btn--pri btn--lg" data-autofocus @click="startNewInvoice">
								{{ __("New invoice") }}
							</button>
						</div>
					</div>
				</div>
			</WaDialog>

			<!-- Error Dialog -->
			<WaDialog
				v-model="uiStore.showErrorDialog"
				class="sd-confirm"
				:title="uiStore.errorDialogTitle || __('Error')"
			>
				<p class="ask__p">{{ uiStore.errorDialogMessage || __("An unexpected error occurred.") }}</p>
				<p v-if="uiStore.errorDetails" class="ask__more">{{ uiStore.errorDetails }}</p>
				<template #foot>
					<button
						v-if="
							uiStore.errorRetryAction === 'sync' &&
							uiStore.errorRetryActionData?.failedInvoiceId
						"
						type="button"
						class="btn btn--danger"
						@click="handleDeleteFailedInvoice"
					>
						{{ __("Delete Invoice") }}
					</button>
					<button
						type="button"
						class="btn ask__push"
						:data-autofocus="uiStore.errorRetryAction ? undefined : ''"
						@click="uiStore.clearError()"
					>
						{{ __("Close") }}
					</button>
					<button
						v-if="uiStore.errorRetryAction"
						type="button"
						class="btn btn--pri"
						data-autofocus
						@click="handleErrorRetry"
					>
						{{ __("Try Again") }}
					</button>
				</template>
			</WaDialog>

			<ClearCacheOverlay
				ref="clearCacheOverlayRef"
				:show="showClearCacheDialog"
				@cancel="showClearCacheDialog = false"
				@confirm="confirmClearCache"
			/>
		</template>

		<!-- Session Lock Screen (outside v-if/v-else so it renders even during loading) -->
		<SessionLockScreen />
	</div>
</template>

<script>
// Module-scoped init guard — prevents redundant heavy initialization
// when component remounts due to translationVersion changes.
// Tracks the profile+shift key so a user/shift change correctly re-initializes.
let _initializedKey = null
let _posInitPromise = null
</script>

<script setup>
import ShiftClosingDialog from "@/components/ShiftClosingDialog.vue";
import ShiftOpeningDialog from "@/components/ShiftOpeningDialog.vue";
import ClearCacheOverlay from "@/components/common/ClearCacheOverlay.vue";
import SessionLockScreen from "@/components/common/SessionLockScreen.vue";
import InstallAppBadge from "@/components/common/InstallAppBadge.vue";
import LoadingSpinner from "@/components/common/LoadingSpinner.vue";
import POSFooter from "@/components/common/POSFooter.vue";
import WaDialog from "@/components/common/WaDialog.vue";
import WaIcon from "@/components/common/WaIcon.vue";
import KeyboardShortcutsDialog from "@/components/pos/KeyboardShortcutsDialog.vue";
import ManagementSlider from "@/components/pos/ManagementSlider.vue";
import POSHeader from "@/components/pos/POSHeader.vue";
import ChangePasswordDialog from "@/components/pos/ChangePasswordDialog.vue";
import BatchSerialDialog from "@/components/sale/BatchSerialDialog.vue";
import CouponDialog from "@/components/sale/CouponDialog.vue";
import CreateCustomerDialog from "@/components/sale/CreateCustomerDialog.vue";
import CustomerDialog from "@/components/sale/CustomerDialog.vue";
import DraftInvoicesDialog from "@/components/sale/DraftInvoicesDialog.vue";
import InvoiceCart from "@/components/sale/InvoiceCart.vue";
import InvoiceHistoryDialog from "@/components/sale/InvoiceHistoryDialog.vue";
import ItemSelectionDialog from "@/components/sale/ItemSelectionDialog.vue";
import ItemsSelector from "@/components/sale/ItemsSelector.vue";
import OffersDialog from "@/components/sale/OffersDialog.vue";
import OfflineInvoicesDialog from "@/components/sale/OfflineInvoicesDialog.vue";
import PaymentDialog from "@/components/sale/PaymentDialog.vue";
import PromotionManagement from "@/components/sale/PromotionManagement.vue";
import ReturnInvoiceDialog from "@/components/sale/ReturnInvoiceDialog.vue";
import WarehouseAvailabilityDialog from "@/components/sale/WarehouseAvailabilityDialog.vue";
import POSSettings from "@/components/settings/POSSettings.vue";
import InvoiceManagement from "@/components/invoices/InvoiceManagement.vue";
import InvoiceDetailDialog from "@/components/invoices/InvoiceDetailDialog.vue";
import { useRealtimeStock } from "@/composables/useRealtimeStock";
import { useSessionLock } from "@/composables/useSessionLock";
import { usePOSEvents } from "@/composables/usePOSEvents";
import { useDisplay } from "@/composables/useDisplay";
import { useLocale } from "@/composables/useLocale";
import { session } from "@/data/session";
import { useUserData } from "@/data/user";
import { parseError } from "@/utils/errorHandler";
import { cleanupUserSession } from "@/utils/sessionCleanup";
import { offlineWorker } from "@/utils/offline/workerClient";
import { cacheOfflineReceiptPayload } from "@/utils/offline/offlineReceiptCache";
import { cacheInvoiceHistory, getCachedInvoiceHistory } from "@/utils/offline/sync";
import {
	hydrateLocalOnlyInvoice,
	printInvoice,
	printInvoiceByName,
	printWithSilentFallback,
} from "@/utils/printInvoice";
import { qzConnected, connect as qzConnect, disconnect as qzDisconnect } from "@/utils/qzTray";

import { createResource } from "frappe-ui";
import { call } from "@/utils/apiWrapper";
import { formatCurrency as formatMoney } from "@/utils/currency";
import { computed, nextTick, onMounted, onUnmounted, ref, toRef, watch } from "vue";
import { useToast } from "@/composables/useToast";

import { useCustomerSearchStore } from "@/stores/customerSearch";
import { useItemSearchStore } from "@/stores/itemSearch";
import { useStockStore } from "@/stores/stock";
// Pinia Stores
import { usePOSCartStore } from "@/stores/posCart";
import { usePOSDraftsStore } from "@/stores/posDrafts";
import { usePOSSettingsStore } from "@/stores/posSettings";
import { usePOSShiftStore } from "@/stores/posShift";
import { usePOSSyncStore } from "@/stores/posSync";
import { usePOSUIStore } from "@/stores/posUI";
import { useBootstrapStore } from "@/stores/bootstrap";
import { logger } from "@/utils/logger";
import { shouldValidateItemStock } from "@/utils/stockValidator";

// Initialize stores
const cartStore = usePOSCartStore();
const shiftStore = usePOSShiftStore();
const uiStore = usePOSUIStore();
const offlineStore = usePOSSyncStore();
const draftsStore = usePOSDraftsStore();
const posSettingsStore = usePOSSettingsStore();
const itemStore = useItemSearchStore();
const stockStore = useStockStore();
const customerSearchStore = useCustomerSearchStore();
const bootstrapStore = useBootstrapStore();
// Note: settingsStore is an alias to posSettingsStore (same Pinia store singleton)
const settingsStore = posSettingsStore;

// Real-time stock updates
const { onStockUpdate } = useRealtimeStock();

// Session lock (inactivity + tab-refocus)
const { isLocked, lock: lockSession, configure: configureSessionLock, startActivityTracking, stopActivityTracking } = useSessionLock();

// POS Events system
const {
	onWarehouseChanged,
	onPricingChanged,
	onStockPolicyChanged,
	onSettingsChanged,
	onSalesOperationsChanged,
} = usePOSEvents();

// Initialize toast
const { showSuccess, showError, showWarning, showInfo } = useToast();

// Initialize logger
const log = logger.create("POSSale");

// User data composable
const { userName, userImage } = useUserData();

// Locale composable for RTL support
const { isRTL } = useLocale();

// Phone layout and touch mode of this device
const { isMobile, isTouch } = useDisplay();

// Component refs
const itemsSelectorRef = ref(null);
const offersDialogRef = ref(null);
const pendingPaymentAfterCustomer = ref(false);
const logoutAfterClose = ref(false);
const editCustomer = ref(null); // Customer being edited (null for create mode)
const showClearCacheDialog = ref(false);
const clearCacheOverlayRef = ref(null);

// Debounce timer for offer reapplication
const offerReapplyTimer = ref(null);

// Performance: Cache previous cart state to avoid unnecessary reapplications
let previousCartHash = "";

// Tracks the in-flight edit of a queued offline invoice. Set by
// handleEditOfflineInvoice, consumed by the offline branch of
// handlePaymentCompleted to supersede the original row, and cleared
// whenever the edit is abandoned (cart cleared without checkout).
let editingOfflineContext = null;

// Helper function to compute cart hash
function computeCartHash() {
	return cartStore.invoiceItems
		.map(
			(i) =>
				`${i.item_code}-${i.quantity}-${i.rate}-${i.discount_percentage || 0}-${
					i.discount_amount || 0
				}-${i.uom || ""}-${i.warehouse || ""}`
		)
		.join("|");
}

// Promotion dialog
const showPromotionManagement = ref(false);

// Settings dialog
const showPOSSettings = ref(false);

// Stock Lookup dialog (Products menu)
const showStockLookup = ref(false);

// Invoice Management dialog
const showInvoiceManagement = ref(false);

// Invoice Detail dialog
const showInvoiceDetail = ref(false);
const selectedInvoiceForView = ref(null);

// Invoice history data (used by InvoiceManagement component)
const invoiceHistoryData = ref([]);

// Stock sync status
const isStockSyncActive = ref(false);

// Warehouses state and resource
const warehousesList = ref([]);

const warehousesResource = createResource({
	url: "pos_next.api.pos_profile.get_warehouses",
	makeParams() {
		return {
			pos_profile: shiftStore.profileName,
		};
	},
	auto: false,
	onSuccess(data) {
		const warehouses = data?.message || data || [];
		warehousesList.value = warehouses;
	},
	onError(error) {
		log.error("Error loading warehouses:", error);
		warehousesList.value = [];
	},
});

// Watch for profile changes to load warehouses
watch(
	() => shiftStore.profileName,
	(newProfile) => {
		if (newProfile) {
			warehousesResource.reload();
		}
	},
	{ immediate: true }
);

// Computed for warehouses - returns all warehouses for the company
const profileWarehouses = computed(() => {
	if (warehousesList.value.length > 0) {
		return warehousesList.value.map((w) => ({
			name: w.name,
			warehouse: w.warehouse_name || w.name,
		}));
	}
	// Fallback to profile warehouse if API hasn't loaded yet
	if (shiftStore.profileWarehouse) {
		return [
			{
				name: shiftStore.profileWarehouse,
				warehouse: shiftStore.profileWarehouse,
			},
		];
	}
	return [];
});

const canAccessShiftActions = computed(() => shiftStore.hasOpenShift);
const canCloseShift = computed(() => {
	if (!shiftStore.hasOpenShift) return false;
	const allowedRole = shiftStore.currentProfile?.role_allowed_to_closing_shift;
	if (!allowedRole) return true;

	const userRoles = bootstrapStore.getPreloadedRoles();
	return userRoles.includes(allowedRole);
});

/** Desk link only for users with the Nexus POS Manager role (from bootstrap API). */
const canSwitchToDesk = computed(() => Boolean(bootstrapStore.data?.can_switch_to_desk));

const canAccessPOSSettings = computed(() => {
	const allowedRole = posSettingsStore.roleAllowedToAccessSettingsInPos;
	if (allowedRole) {
		const userRoles = bootstrapStore.getPreloadedRoles();
		return userRoles.includes(allowedRole) || Boolean(bootstrapStore.data?.is_system_manager);
	}
	return Boolean(bootstrapStore.data?.is_system_manager);
});

onMounted(async () => {
	// Set up real-time stock update listener
	const cleanup = onStockUpdate(async (stockUpdates) => {
		// Filter updates to only include items from our warehouse(s)
		const profileWarehouses = shiftStore.profileWarehouse
			? [shiftStore.profileWarehouse]
			: warehousesList.value.map((w) => w.warehouse_name || w.name);

		const relevantUpdates = stockUpdates.filter((update) =>
			profileWarehouses.includes(update.warehouse)
		);

		if (relevantUpdates.length > 0) {
			// Apply stock updates - Pinia auto-updates UI!
			stockStore.update(relevantUpdates);
			await offlineWorker.updateStockQuantities(relevantUpdates);
		}
	});

	// Set up POS events listeners
	// Listen to warehouse changes from settings
	onWarehouseChanged(async ({ newWarehouse, oldWarehouse }) => {
		log.info(`Event: Warehouse changed from ${oldWarehouse} to ${newWarehouse}`);
		await handleWarehouseChanged(newWarehouse);
	});

	// Listen to pricing changes from settings
	onPricingChanged(async ({ changes }) => {
		log.info("Event: Pricing settings changed", changes);

		// Update tax_inclusive setting if it changed
		if (changes.hasOwnProperty("tax_inclusive")) {
			const newTaxInclusive = changes.tax_inclusive.new;
			log.info(
				`Updating tax_inclusive from ${changes.tax_inclusive.old} to ${newTaxInclusive}`
			);

			// Update the cart store tax inclusive setting
			cartStore.setTaxInclusive(newTaxInclusive);

			// Reload tax rules to ensure they're applied with the new setting
			// This is critical because tax_inclusive affects how taxes are calculated
			try {
				log.info("Reloading tax rules with new tax_inclusive setting...");
				await cartStore.loadTaxRules(shiftStore.currentShift?.pos_profile, {
					tax_inclusive: newTaxInclusive,
				});
				log.info("Tax rules reloaded successfully");
			} catch (error) {
				log.error("Failed to reload tax rules:", error);
			}
		}

		// Recalculate cart items if there are any
		if (cartStore.invoiceItems.length > 0) {
			cartStore.invoiceItems.forEach((item) => {
				cartStore.recalculateItem(item);
			});
			cartStore.rebuildIncrementalCache();

			const message = changes.hasOwnProperty("tax_inclusive")
				? __("Tax mode updated. Cart recalculated with new tax settings.")
				: __("Discount settings changed. Cart recalculated.");

			showSuccess(message);
		} else if (changes.hasOwnProperty("tax_inclusive")) {
			// Show feedback even if cart is empty
			showSuccess(
				changes.tax_inclusive.new
					? __(
							"Prices are now tax-inclusive. This will apply to new items added to cart."
					  )
					: __(
							"Prices are now tax-exclusive. This will apply to new items added to cart."
					  )
			);
		}
	});

	// Listen to stock policy changes
	onStockPolicyChanged(({ changes, requiresReload }) => {
		log.info("Event: Stock policy changed", changes);

		if (changes.allow_negative_stock) {
			const isNowAllowed = changes.allow_negative_stock.new;

			const message = isNowAllowed
				? __("Negative stock sales are now allowed")
				: __("Negative stock sales are now restricted");

			showSuccess(message);
		}
	});

	// Listen to sales operations changes
	onSalesOperationsChanged(({ changes }) => {
		log.info("Event: Sales operations settings changed", changes);

		// Reload settings in the store to get fresh values
		posSettingsStore.reloadSettings();

		// Show notification for specific important changes
		const changeLabels = {
			allow_credit_sale: __("Credit Sale"),
			allow_return: __("Returns"),
			allow_write_off_change: __("Write Off Change"),
			allow_partial_payment: __("Partial Payment"),
			silent_print: __("Silent Print"),
		};

		const changedSettings = Object.keys(changes)
			.map((key) => changeLabels[key])
			.filter(Boolean)
			.join(", ");

		if (changedSettings) {
			showSuccess(__("{0} settings applied immediately", [changedSettings]));
		}
	});

	// Listen to general settings changes (catch-all for any setting change)
	onSettingsChanged(async ({ changes }) => {
		log.info("Event: Settings changed", changes);

		// Reload settings to ensure all computed properties are fresh
		await posSettingsStore.reloadSettings();

		// Reconfigure session lock in case security settings changed
		configureSessionLock({
			enabled: posSettingsStore.enableSessionLock,
			timeoutMinutes: posSettingsStore.sessionLockTimeout,
		});
	});

	// QZ Tray lifecycle — lazy connect when silent print is enabled
	watch(
		() => posSettingsStore.silentPrint,
		async (enabled) => {
			if (enabled) {
				await qzConnect();
			} else {
				await qzDisconnect();
			}
		},
		{ immediate: true }
	);

	// Store cleanup function for unmount
	onUnmounted(() => {
		cleanup();
		stopActivityTracking();
		qzDisconnect();
	});

	try {
		// Start timers for current time and shift duration
		shiftStore.startTimers();

		// Skip heavy initialization if already completed for this profile+shift
		// (e.g., remount from translationVersion change). Pinia stores are
		// singletons — their state survives component remounts.
		// We include the shift name in the key so that a different user's shift
		// (even on the same POS Profile) correctly triggers re-initialization.
		const currentInitKey = `${shiftStore.profileName}::${shiftStore.currentShift?.name}`;
		if (_initializedKey && _initializedKey === currentInitKey) {
			log.debug("Skipping init — already initialized (remount)");
			startActivityTracking();
			return;
		}

		// If another mount is already running init, wait for it instead of duplicating
		if (_posInitPromise) {
			log.debug("Init already in progress, waiting...");
			try {
				await _posInitPromise;
			} catch {
				// Original caller handles errors; this mount just waits
			}
			if (_initializedKey) startActivityTracking();
			return;
		}

		_posInitPromise = initPOS();
		await _posInitPromise;
		_posInitPromise = null;

		// Start session lock tracking only after POS is fully ready
		if (_initializedKey) startActivityTracking();
	} catch (error) {
		_posInitPromise = null;
		log.error("Error checking shift:", error);
	} finally {
		uiStore.setLoading(false);
	}

	async function initPOS() {
		const hasShift = await shiftStore.checkShift();

		if (!hasShift) {
			uiStore.showOpenShiftDialog = true;
			return;
		}

		if (!shiftStore.currentProfile) return;

		cartStore.posProfile = shiftStore.profileName;
		cartStore.posOpeningShift = shiftStore.currentShift?.name;

		cartStore.initializePosOrderType({
			enabled: Boolean(shiftStore.currentProfile?.show_pos_order_type),
			defaultType: shiftStore.currentProfile?.pos_default_order_type || null,
		});

		// Set warehouse context early (synchronous, no API call)
		if (shiftStore.profileWarehouse) {
			stockStore.setWarehouse(shiftStore.profileWarehouse);
		}

		// Fire independent operations in parallel while settings load.
		// Settings must complete before tax rules, but the rest are independent.
		const settingsPromise = posSettingsStore.loadSettings(shiftStore.profileName);

		const backgroundOps = Promise.allSettled([
			cartStore.setDefaultCustomer(),
			offlineStore.isOffline
				? offlineStore.checkOfflineCacheAvailability()
				: offlineStore.preloadDataForOffline(shiftStore.currentProfile),
			draftsStore.updateDraftsCount(),
		]);

		// Wait for settings (required for tax rules) + all background ops
		const [settingsResult] = await Promise.allSettled([settingsPromise, backgroundOps]);

		if (settingsResult.status === "rejected") {
			log.error("Failed to load POS settings:", settingsResult.reason);
			return;
		}

		log.info("POS Settings loaded:", {
			allowPartialPayment: posSettingsStore.allowPartialPayment,
		});

		// Configure session lock from settings
		configureSessionLock({
			enabled: posSettingsStore.enableSessionLock,
			timeoutMinutes: posSettingsStore.sessionLockTimeout,
		});

		// Load tax rules (depends on settings being loaded)
		await cartStore.loadTaxRules(shiftStore.profileName, posSettingsStore.settings);

		_initializedKey = `${shiftStore.profileName}::${shiftStore.currentShift?.name}`;
	}
});

watch(
	() => shiftStore.hasOpenShift,
	(value) => {
		if (value) return;

		uiStore.showDraftDialog = false;
		uiStore.showHistoryDialog = false;
		uiStore.showReturnDialog = false;
	}
);

// Watch for cart changes to re-apply offers
// Comprehensive watcher that detects all cart changes including:
// - Items added/removed (length changes)
// - Quantity changes
// - Rate/price changes
// - Discount changes
// - Item properties that affect offers
watch(
	() => computeCartHash(),
	(newHash) => {
		// Only proceed if there are applied offers
		if (cartStore.appliedOffers.length === 0) {
			return;
		}

		// Skip if cart content hasn't actually changed
		if (newHash === previousCartHash) {
			return;
		}

		previousCartHash = newHash;

		// Clear existing timer to prevent multiple API calls
		if (offerReapplyTimer.value) {
			clearTimeout(offerReapplyTimer.value);
		}

		// Set new timer - reapply offers after 500ms of no changes
		offerReapplyTimer.value = setTimeout(async () => {
			await cartStore.reapplyOffer(shiftStore.currentProfile);
		}, 500);
	}
);

// Watch for customer changes - customer affects which offers are applicable
watch(
	() => cartStore.customer,
	(newCustomer, oldCustomer) => {
		const newCustomerName = newCustomer?.name || newCustomer;
		const oldCustomerName = oldCustomer?.name || oldCustomer;

		// Only reapply if customer actually changed
		if (newCustomerName !== oldCustomerName) {
			// Clear existing timer
			if (offerReapplyTimer.value) {
				clearTimeout(offerReapplyTimer.value);
			}

			// Reapply offers immediately when customer changes
			// This will discover newly eligible offers even if cart has no current offers
			offerReapplyTimer.value = setTimeout(async () => {
				await cartStore.reapplyOffer(shiftStore.currentProfile);
			}, 300);
		}
	},
	{ deep: true }
);

// Watch for applied offers changes - handle when offers are added/removed
watch(
	() => cartStore.appliedOffers.length,
	() => {
		// When offers are added or removed, update the cart hash to reflect new state
		if (cartStore.invoiceItems.length > 0) {
			previousCartHash = computeCartHash();
		}
	}
);

// ============================================================================
// PERIODIC STOCK SYNC - Setup when items are loaded
// ============================================================================

// Track if periodic sync has been initialized
let periodicSyncConfigured = false;
let lastSyncWarehouse = null;
let lastSyncItemSignature = "";

// Watch for items to be loaded or changed, then configure periodic stock sync
watch(
	() => {
		const items = itemStore.allItems;
		const warehouse = shiftStore.profileWarehouse;
		const count = items.length;

		// Create signature from item codes to detect catalog changes even with same count
		const signature =
			count > 0
				? `${items[0]?.item_code || ""}-${items[Math.floor(count / 2)]?.item_code || ""}-${
						items[count - 1]?.item_code || ""
				  }`
				: "";

		return { count, warehouse, signature };
	},
	async ({ count, warehouse, signature }, oldValue) => {
		// Only proceed if we have a warehouse and items are loaded
		if (!warehouse || count === 0) return;

		const warehouseChanged = warehouse !== lastSyncWarehouse;
		const itemsChanged = signature !== lastSyncItemSignature;

		// Initial configuration when items first load
		if (!periodicSyncConfigured && count > 0) {
			log.info(`Items loaded (${count}), configuring periodic stock sync`);
			await setupPeriodicStockSync(warehouse);
			periodicSyncConfigured = true;
			lastSyncWarehouse = warehouse;
			lastSyncItemSignature = signature;
		}
		// Update configuration when warehouse changes or items change (including replacements)
		else if (periodicSyncConfigured && (warehouseChanged || itemsChanged)) {
			if (warehouseChanged) {
				log.info(
					`Warehouse changed (${lastSyncWarehouse} → ${warehouse}), updating periodic stock sync`
				);
			} else {
				log.info(
					`Items changed (catalog replacement or new items), updating periodic stock sync`
				);
			}
			await updatePeriodicStockSyncItems(warehouse);
			lastSyncWarehouse = warehouse;
			lastSyncItemSignature = signature;
		}
	}
);

onUnmounted(() => {
	// Stop periodic stock sync on unmount
	offlineWorker.stopStockSync().catch(() => {});
});

// ============================================================================
// PERIODIC STOCK SYNC
// ============================================================================

/**
 * Setup and start periodic stock sync from worker (called when items first load)
 */
async function setupPeriodicStockSync(warehouse) {
	try {
		// Check if user has enabled stock sync in settings
		let syncEnabled = false;
		let syncIntervalMs = 60000; // Default 60 seconds

		try {
			const savedSettings = localStorage.getItem("pos_stock_sync_settings");
			if (savedSettings) {
				const parsed = JSON.parse(savedSettings);
				syncEnabled = parsed.enabled ?? false;
				syncIntervalMs = (parsed.intervalSeconds ?? 60) * 1000;
			}
		} catch (error) {
			log.error("Failed to load stock sync settings:", error);
		}

		// Get all currently loaded item codes from the item store
		const itemCodes = itemStore.allItems.map((item) => item.item_code);

		// Configure stock sync with warehouse and items
		const config = await offlineWorker.configureStockSync({
			warehouse,
			itemCodes,
			intervalMs: syncIntervalMs,
		});

		log.info("Periodic stock sync configured:", config);

		// Only start sync if user has enabled it
		if (syncEnabled) {
			const result = await offlineWorker.startStockSync();
			log.success("Periodic stock sync started:", result.status);
			isStockSyncActive.value = true;
		} else {
			log.info("Stock sync is disabled in settings (not starting)");
			isStockSyncActive.value = false;
		}

		// Listen for stock sync completion events (regardless of enabled state)
		window.addEventListener("stockSyncComplete", handleStockSyncComplete);
		window.addEventListener("stockSyncError", handleStockSyncError);

		// Poll stock sync status every 10 seconds to update the indicator
		const statusPollInterval = setInterval(async () => {
			try {
				const status = await offlineWorker.getStockSyncStatus();
				isStockSyncActive.value = status.enabled;
			} catch (error) {
				// Ignore errors
			}
		}, 10000);

		// Cleanup on unmount
		onUnmounted(() => {
			clearInterval(statusPollInterval);
		});
	} catch (error) {
		log.error("Failed to setup periodic stock sync:", error);
	}
}

/**
 * Handle stock sync completion from worker
 */
async function handleStockSyncComplete(event) {
	const { updated, total, duration } = event.detail;

	log.success(`Background stock sync: ${updated}/${total} items updated in ${duration}ms`);

	// The worker has already updated IndexedDB
	// Now we need to refresh the Pinia stock store from IndexedDB or server
	if (updated > 0) {
		// Trigger a refresh of displayed stock
		// Note: refresh() now preserves reservations internally
		try {
			await stockStore.refresh(null, shiftStore.profileWarehouse);
		} catch (err) {
			log.error("Failed to refresh stock after background sync:", err);
		}

		// Refresh cache stats to update the "Last Sync" timestamp in the tooltip
		try {
			const stats = await offlineWorker.getCacheStats();
			itemStore.cacheStats = stats;
		} catch (error) {
			log.error("Failed to refresh cache stats:", error);
		}
	}
}

/**
 * Handle stock sync errors from worker
 */
function handleStockSyncError(event) {
	const { message } = event.detail;
	log.warn("Background stock sync error:", message);
}

/**
 * Update periodic stock sync with newly loaded items
 * Called when more items are loaded dynamically (pagination, background cache)
 */
async function updatePeriodicStockSyncItems(warehouse) {
	try {
		// Get all currently loaded item codes
		const itemCodes = itemStore.allItems.map((item) => item.item_code);

		// Reconfigure worker with updated item list
		await offlineWorker.configureStockSync({
			warehouse,
			itemCodes,
			// Keep existing interval setting
		});

		log.info(`Updated periodic stock sync with ${itemCodes.length} items`);
	} catch (error) {
		log.error("Failed to update periodic stock sync items:", error);
	}
}

// Cleanup event listeners on unmount
onUnmounted(() => {
	window.removeEventListener("stockSyncComplete", handleStockSyncComplete);
	window.removeEventListener("stockSyncError", handleStockSyncError);
});

// Handlers
async function handleShiftOpened() {
	uiStore.showOpenShiftDialog = false;
	if (!shiftStore.currentProfile) return;

	cartStore.posProfile = shiftStore.profileName;
	cartStore.posOpeningShift = shiftStore.currentShift?.name;

	cartStore.initializePosOrderType({
		enabled: Boolean(shiftStore.currentProfile?.show_pos_order_type),
		defaultType: shiftStore.currentProfile?.pos_default_order_type || null,
	});

	// Set warehouse context early (synchronous, no API call)
	if (shiftStore.profileWarehouse) {
		stockStore.setWarehouse(shiftStore.profileWarehouse);
	}

	// Mirror initPOS: fire independent operations in parallel while settings load
	const settingsPromise = posSettingsStore.loadSettings(shiftStore.profileName);

	const backgroundOps = Promise.allSettled([
		cartStore.setDefaultCustomer(),
		offlineStore.isOffline
			? offlineStore.checkOfflineCacheAvailability()
			: offlineStore.preloadDataForOffline(shiftStore.currentProfile),
		draftsStore.updateDraftsCount(),
	]);

	// Wait for settings (required for tax rules) + all background ops
	const [settingsResult] = await Promise.allSettled([settingsPromise, backgroundOps]);

	if (settingsResult.status === "rejected") {
		log.error("Failed to load POS settings:", settingsResult.reason);
		return;
	}

	// Configure session lock from settings
	configureSessionLock({
		enabled: posSettingsStore.enableSessionLock,
		timeoutMinutes: posSettingsStore.sessionLockTimeout,
	});

	// Load tax rules (depends on settings being loaded)
	await cartStore.loadTaxRules(shiftStore.profileName, posSettingsStore.settings);

	_initializedKey = `${shiftStore.profileName}::${shiftStore.currentShift?.name}`;

	// Start session lock tracking now that a shift is open and POS is ready
	startActivityTracking();
	showSuccess(__("You can now start making sales"));
}

async function handleShiftClosed() {
	uiStore.showCloseShiftDialog = false;
	showSuccess(__("Shift closed successfully"));

	// Check if logout should happen after closing shift
	if (logoutAfterClose.value) {
		logoutAfterClose.value = false;
		_initializedKey = null;
		await cleanupUserSession();
		session.logout.submit();
	} else {
		setTimeout(() => {
			uiStore.showOpenShiftDialog = true;
		}, 500);
	}
}

function handleItemSelected(item, autoAdd = false, qtyOverride = null) {
	const baseQty = qtyOverride != null ? Number.parseFloat(qtyOverride) || 1 : 1

	// Auto-add mode
	if (autoAdd) {
		try {
			// Check if item has resolved barcode data (weighted/priced)
			if (item.resolved_qty && item.resolved_barcode_type) {
				// Get the unit price for the resolved UOM from uom_prices, or fall back to item rate
				const resolvedUom = item.resolved_uom || item.uom;
				const unitRate = item.uom_prices?.[resolvedUom] || item.rate;

				const resolvedItem = {
					...item,
					uom: resolvedUom,
					rate: unitRate,
					price_list_rate: unitRate,
					is_resolved_barcode: true, // Mark as readonly
				};
				cartStore.addItem(resolvedItem, qtyOverride != null ? baseQty : item.resolved_qty, true, shiftStore.currentProfile);
			} else {
				cartStore.addItem(item, baseQty, true, shiftStore.currentProfile);
			}
		} catch (error) {
			uiStore.showError(
				__("Insufficient Stock"),
				error.message,
				__("Item: {0}", [item.item_code])
			);
		}
		return;
	}

	// Early out-of-stock guard — prevent opening dialogs for zero-stock items
	// Full qty validation happens in cartStore.addItem()
	if (!item.has_variants && settingsStore.shouldEnforceStockValidation() && shouldValidateItemStock(item)) {
		const actualQty = item.original_stock ?? item.actual_qty ?? item.stock_qty ?? 0;
		if (actualQty <= 0) {
			uiStore.showError(
				__("Insufficient Stock"),
				__('"{0}" is out of stock in warehouse "{1}".', [
					item.item_name,
					item.warehouse || shiftStore.profileWarehouse,
				]),
				__("Item: {0}", [item.item_code])
			);
			return;
		}
	}

	// Check for variants
	if (item.has_variants) {
		cartStore.setPendingItem(item, baseQty, "variant");
		uiStore.showItemSelectionDialog = true;
		return;
	}

	// Check for UOMs
	if (item.item_uoms && item.item_uoms.length > 0) {
		cartStore.setPendingItem(item, baseQty, "uom");
		uiStore.showItemSelectionDialog = true;
		return;
	}

	// Check for batch/serial
	if (item.has_batch_no || item.has_serial_no) {
		cartStore.setPendingItem(item, baseQty);
		uiStore.showBatchSerialDialog = true;
		return;
	}

	// Add to cart
	try {
		cartStore.addItem(item, baseQty, false, shiftStore.currentProfile);
	} catch (error) {
		uiStore.showError(
			__("Insufficient Stock"),
			error.message,
			__("Item: {0}", [item.item_code])
		);
	}
}

async function handleEditItem(updatedItem) {
	await cartStore.updateItemDetails(updatedItem.item_code, updatedItem);
}

function handleAdditionalDiscountUpdate(discountAmount) {
	// Update the additional discount value in the cart store
	cartStore.additionalDiscount = discountAmount;

	// Rebuild the cache to recalculate totals
	cartStore.rebuildIncrementalCache();
}

function handleCustomerSelected(selectedCustomer) {
	if (selectedCustomer) {
		cartStore.setCustomer(selectedCustomer);
		uiStore.showCustomerDialog = false;
		showSuccess(__("{0} selected", [selectedCustomer.customer_name]));

		if (pendingPaymentAfterCustomer.value) {
			pendingPaymentAfterCustomer.value = false;
			uiStore.showPaymentDialog = true;
		}
	} else {
		cartStore.setCustomer(null);
	}
}

function handleCreateCustomer(searchValue) {
	editCustomer.value = null; // Clear edit mode
	uiStore.setInitialCustomerName(searchValue || "");
	uiStore.showCreateCustomerDialog = true;
}

function handleEditCustomer(customer) {
	editCustomer.value = customer; // Set customer for edit mode
	uiStore.setInitialCustomerName("");
	uiStore.showCreateCustomerDialog = true;
}

function handleProceedToPayment() {
	if (cartStore.isEmpty) {
		showWarning(__("Please add items to cart before proceeding to payment"));
		return;
	}

	const customerValue = cartStore.customer?.name || cartStore.customer;
	if (!customerValue && !shiftStore.profileCustomer) {
		showWarning(__("Please select a customer before proceeding"));
		uiStore.showCustomerDialog = true;
		pendingPaymentAfterCustomer.value = true;
		return;
	}

	uiStore.showPaymentDialog = true;
}

async function handleDeleteFailedInvoice() {
	if (!uiStore.errorRetryActionData?.failedInvoiceId) return;

	const invoiceId = uiStore.errorRetryActionData.failedInvoiceId;
	uiStore.clearError();

	try {
		await offlineStore.deleteOfflineInvoice(invoiceId);
	} catch (error) {
		// Error is handled in the store
	}
}

async function handleErrorRetry() {
	// Read the action first: clearError() resets it
	const action = uiStore.errorRetryAction;
	uiStore.clearError();
	if (action === "payment") {
		setTimeout(() => {
			uiStore.showPaymentDialog = true;
		}, 300);
	} else if (action === "sync") {
		await offlineStore.loadPendingInvoices();
		setTimeout(() => {
			handleSyncClick();
		}, 300);
	}
}

async function handlePaymentCompleted(paymentData) {
	try {
		const customerValue = cartStore.customer?.name || cartStore.customer;
		if (!customerValue && !shiftStore.profileCustomer) {
			showWarning(__("Please select a customer before proceeding"));
			uiStore.showPaymentDialog = false;
			uiStore.showCustomerDialog = true;
			return;
		}

		cartStore.payments = [];
		if (paymentData.payments && Array.isArray(paymentData.payments)) {
			paymentData.payments.forEach((p) => {
				cartStore.payments.push({
					...p,
					mode_of_payment: p.mode_of_payment,
					amount: p.amount,
					type: p.type,
				});
			});
		}

		// Store sales team data if provided
		if (paymentData.sales_team && Array.isArray(paymentData.sales_team)) {
			cartStore.salesTeam = paymentData.sales_team;
		} else {
			cartStore.salesTeam = [];
		}

		cartStore.setInvoiceRemarks(paymentData.remarks || "");

		// Set delivery date for Sales Orders
		if (paymentData.delivery_date) {
			cartStore.setDeliveryDate(paymentData.delivery_date);
		}

		// Set write-off amount if provided
		if (paymentData.write_off_amount && paymentData.write_off_amount > 0) {
			cartStore.setWriteOffAmount(paymentData.write_off_amount);
		}

		// Delete draft if it exists (since we're submitting/saving invoice)
		const draftIdToDelete = cartStore.currentDraftId;

		if (offlineStore.isOffline) {
			// Use the same item transformation as online flow for consistency
			// This ensures rate, discount_percentage, discount_amount, and pricing_rules
			// are all correctly formatted for ERPNext
			const preparedItems = cartStore.formatItemsForSubmission(cartStore.invoiceItems);

			const invoiceData = {
				pos_profile: cartStore.posProfile,
				posa_pos_opening_shift: cartStore.posOpeningShift,
				company: shiftStore.profileCompany,
				customer: customerValue || shiftStore.profileCustomer,
				items: preparedItems,
				payments: JSON.parse(JSON.stringify(cartStore.payments)),
				sales_team: JSON.parse(JSON.stringify(cartStore.salesTeam || [])),
				grand_total: cartStore.grandTotal,
				total_tax: cartStore.totalTax,
				total_discount: cartStore.totalDiscount,
				write_off_amount: paymentData.write_off_amount || 0,
				change_amount: paymentData.change_amount || 0,
				remarks: paymentData.remarks || "",
				edited_from: editingOfflineContext?.originalOfflineId || null,
			};

			// Save to the offline queue first so we can use the worker's
			// canonical pos_offline_<uuid> id as the cache key — keeping
			// IndexedDB and sessionStorage aligned on a single identifier.
			const saveResult = await offlineStore.saveInvoiceOffline(invoiceData);
			const offlineReceiptName =
				saveResult?.offline_id || invoiceData.offline_id || `pos_offline_${Date.now()}`;

			// If this checkout was an edit of a previously-queued invoice, mark
			// the original row as superseded (keeps audit trail, excludes from sync).
			if (editingOfflineContext?.originalQueueId) {
				try {
					await offlineWorker.supersedeOfflineInvoice(
						editingOfflineContext.originalQueueId,
						offlineReceiptName,
					);
				} catch (err) {
					log.error("Failed to supersede original offline invoice:", err);
				}
				editingOfflineContext = null;
			}

			const paidAmount = paymentData.paid_amount ?? cartStore.grandTotal ?? 0;
			const grandTotal = cartStore.grandTotal || 0;
			const customerLabel =
				cartStore.customer?.customer_name ||
				cartStore.customer?.name ||
				customerValue ||
				shiftStore.profileCustomer;

			const offlinePrintDoc = {
				name: offlineReceiptName,
				doctype: "Sales Invoice",
				is_offline: true,
				pos_profile: cartStore.posProfile,
				posting_date: new Date().toISOString().slice(0, 10),
				company: shiftStore.profileCompany || undefined,
				customer_name: customerLabel,
				items: preparedItems.map((item) => ({
					...item,
					quantity: item.qty ?? item.quantity,
				})),
				grand_total: grandTotal,
				total_taxes_and_charges: cartStore.totalTax,
				payments: invoiceData.payments,
				paid_amount: paidAmount,
				change_amount: paymentData.change_amount || 0,
				outstanding_amount: Math.max(0, grandTotal - paidAmount),
				status: Math.max(0, grandTotal - paidAmount) < 0.01 ? "Paid" : "Unpaid",
				remarks: invoiceData.remarks,
				docstatus: 0,
			};
			uiStore.setLastOfflinePrintDoc(offlinePrintDoc);
			cacheOfflineReceiptPayload(offlineReceiptName, offlinePrintDoc);
			uiStore.lastInvoiceName = offlineReceiptName;
			uiStore.showPaymentDialog = false;
			cartStore.clearCart();
			// Reset cart hash after successful payment
			previousCartHash = "";

			// Delete draft after successful save
			if (draftIdToDelete) {
				draftsStore.deleteDraft(draftIdToDelete);
			}

			if (shiftStore.autoPrintEnabled || posSettingsStore.silentPrint) {
				try {
					await handlePrintInvoice({ name: offlineReceiptName }, true);
					showSuccess(
						__("Invoice {0} saved offline and sent to printer — will sync when online", [
							offlineReceiptName,
						]),
					);
				} catch (error) {
					log.error("Offline auto-print error:", error);
					uiStore.showSuccess(offlineReceiptName, grandTotal, paymentData.paid_amount, paymentData.change_amount);
					showWarning(
						__("Invoice {0} saved offline but print failed — open Print from the success dialog", [
							offlineReceiptName,
						]),
					);
				}
			} else {
				uiStore.showSuccess(offlineReceiptName, grandTotal, paymentData.paid_amount, paymentData.change_amount);
				showSuccess(__("Invoice saved offline. Will sync when online"));
			}
		} else {
			// Get item codes from cart before clearing
			const soldItemCodes = cartStore.invoiceItems.map((item) => item.item_code);

			const result = await cartStore.submitInvoice();

			if (result) {
				uiStore.clearLastOfflinePrintDoc();

				// If this online checkout originated from editing a still-queued
				// offline invoice, mark the original row as superseded so the
				// background sync doesn't push it as a duplicate. We pass the
				// server invoice name as replaced_by for audit trail.
				if (editingOfflineContext?.originalQueueId) {
					const serverName = result.name || result.message?.name || null;
					try {
						await offlineWorker.supersedeOfflineInvoice(
							editingOfflineContext.originalQueueId,
							serverName,
						);
					} catch (err) {
						log.error("Failed to supersede edited offline invoice after online submit:", err);
					}
					editingOfflineContext = null;
					// Refresh pending count so the OfflineInvoicesDialog badge updates.
					await offlineStore.updatePendingCount();
				}

				const invoiceName = result.name || result.message?.name || __("Unknown");
				const invoiceTotal = result.grand_total || result.total || 0;
				const paidAmount = paymentData.paid_amount || invoiceTotal;

				uiStore.showPaymentDialog = false;
				cartStore.clearCart();
				// Reset cart hash after successful payment
				previousCartHash = "";

				// Delete draft after successful submission
				if (draftIdToDelete) {
					draftsStore.deleteDraft(draftIdToDelete);
				}

				// Refresh stock - Direct API (50-200ms), no Socket.IO lag!
				await stockStore.refresh(soldItemCodes, shiftStore.profileWarehouse);

				// Refresh invoice history cache in background (non-blocking)
				loadInvoiceHistoryData().catch((err) =>
					log.debug("Background invoice cache refresh failed:", err)
				);

				uiStore.lastInvoiceName = invoiceName;

			if (shiftStore.autoPrintEnabled || posSettingsStore.silentPrint) {
					try {
						await handlePrintInvoice({ name: invoiceName }, true);
						showSuccess(__("Invoice {0} created and sent to printer", [invoiceName]));
					} catch (error) {
						log.error("Auto-print error:", error);
						showWarning(__("Invoice {0} created but print failed", [invoiceName]));
					}
				} else {
					uiStore.showSuccess(invoiceName, invoiceTotal, paidAmount, paymentData.change_amount);
					showSuccess(__("Invoice {0} created successfully", [invoiceName]));
				}
			}
		}
	} catch (error) {
		log.error("Error submitting invoice:", error);
		uiStore.showPaymentDialog = false;

		// Checkout failed mid-edit — clear the edit context so the NEXT
		// checkout doesn't supersede the wrong row on a fresh, unrelated sale.
		editingOfflineContext = null;

		const errorContext = parseError(error);
		uiStore.showError(
			errorContext.title || __("Error"),
			errorContext.message || __("An unexpected error occurred"),
			errorContext.technicalDetails || null,
			errorContext.retryable ? "payment" : null
		);

		if (errorContext.type === "error") {
			showError(errorContext.message);
		} else if (errorContext.type === "warning") {
			showWarning(errorContext.message);
		} else {
			showWarning(errorContext.message);
		}
	}
}

function handleClearCart() {
	if (cartStore.isEmpty) return;
	uiStore.showClearCartDialog = true;
}

function confirmClearCart() {
	cartStore.clearCart();
	// Reset cart hash when cart is cleared
	previousCartHash = "";
	editingOfflineContext = null;
	uiStore.showClearCartDialog = false;
	showSuccess(__("All items removed from cart"));
}

async function handleOptionSelected(option) {
	if (!cartStore.pendingItem) return;

	try {
		if (option.type === "variant") {
			const variant = option.data;

			// Early out-of-stock guard for variants
			// Full qty validation happens in cartStore.addItem()
			if (settingsStore.shouldEnforceStockValidation() && shouldValidateItemStock(variant)) {
				const actualQty = variant.actual_qty ?? 0;
				if (actualQty <= 0) {
					uiStore.showError(
						__("Insufficient Stock"),
						__('"{0}" is out of stock in warehouse "{1}".', [
							variant.item_name,
							variant.warehouse || shiftStore.profileWarehouse,
						]),
						__("Item: {0}", [variant.item_code])
					);
					return;
				}
			}

			if (variant.item_uoms && variant.item_uoms.length > 0) {
				cartStore.setPendingItem(variant, cartStore.pendingItemQty, "uom");
				return;
			}

			if (variant.has_batch_no || variant.has_serial_no) {
				cartStore.setPendingItem(variant, cartStore.pendingItemQty);
				uiStore.showItemSelectionDialog = false;
				uiStore.showBatchSerialDialog = true;
			} else {
				try {
					cartStore.addItem(
						variant,
						cartStore.pendingItemQty,
						false,
						shiftStore.currentProfile
					);
					uiStore.showItemSelectionDialog = false;
					cartStore.clearPendingItem();
					showSuccess(__("{0} added to cart", [variant.item_name]));
				} catch (error) {
					showError(error.message);
				}
			}
		} else if (option.type === "uom") {
			const qty = option.quantity || cartStore.pendingItemQty;
			const pricing = await cartStore.resolveUomPricing(
				cartStore.pendingItem, option.uom, option.conversion_factor, qty
			);

			const itemToAdd = {
				...cartStore.pendingItem,
				uom: option.uom,
				conversion_factor: option.conversion_factor,
				rate: pricing.rate,
				price_list_rate: pricing.price_list_rate,
			};

			if (itemToAdd.has_batch_no || itemToAdd.has_serial_no) {
				cartStore.setPendingItem(itemToAdd, qty);
				uiStore.showItemSelectionDialog = false;
				uiStore.showBatchSerialDialog = true;
			} else {
				try {
					cartStore.addItem(itemToAdd, qty, false, shiftStore.currentProfile);
					uiStore.showItemSelectionDialog = false;
					cartStore.clearPendingItem();
					showSuccess(__("{0} ({1}) added to cart", [itemToAdd.item_name, option.uom]));
				} catch (error) {
					showError(error.message);
				}
			}
		}
	} catch (error) {
		log.error("Error handling option selection:", error);
		showError(__("Failed to process selection. Please try again."));
	}
}

function handleCloseShift() {
	if (!canAccessShiftActions.value) {
		return;
	}
	if (!canCloseShift.value) {
		showError(__("You do not have the required role to close this shift."));
		return;
	}

	uiStore.showCloseShiftDialog = true;
}

function openDraftDialog() {
	if (!canAccessShiftActions.value) {
		return;
	}

	uiStore.showDraftDialog = true;
}

function openHistoryDialog() {
	if (!canAccessShiftActions.value) {
		return;
	}

	uiStore.showHistoryDialog = true;
}

function openReturnDialog() {
	if (!canAccessShiftActions.value || !posSettingsStore.allowReturn) {
		return;
	}

	uiStore.showReturnDialog = true;
}

function switchToDesk() {
	if (!canAccessShiftActions.value || !canSwitchToDesk.value || typeof window === "undefined") {
		return;
	}

	window.location.assign("/app");
}

async function confirmLogout() {
	logoutAfterClose.value = false;
	_initializedKey = null;
	await cleanupUserSession();
	session.logout.submit();
}

function logoutWithCloseShift() {
	// Open close shift dialog and remember to logout after closing
	logoutAfterClose.value = true;
	uiStore.showLogoutDialog = false;
	uiStore.showCloseShiftDialog = true;
}

async function handleSaveDraft() {
	const savedDraft = await draftsStore.saveDraftInvoice(
		cartStore.invoiceItems,
		cartStore.customer,
		cartStore.posProfile,
		cartStore.appliedOffers,
		cartStore.currentDraftId
	);
	if (savedDraft) {
		cartStore.clearCart();
		// Reset cart hash when cart is saved as draft and cleared
		previousCartHash = "";
	}
}

async function handleLoadDraft(draft) {
	try {
		// If current cart has items, save it as draft before loading new one
		if (!cartStore.isEmpty) {
			const saved = await draftsStore.saveDraftInvoice(
				cartStore.invoiceItems,
				cartStore.customer,
				cartStore.posProfile,
				cartStore.appliedOffers,
				cartStore.currentDraftId
			);

			if (!saved) {
				showError(
					__(
						"Failed to save current cart. Draft loading cancelled to prevent data loss."
					)
				);
				return;
			}
			// No need to clear here as we're about to overwrite cart contents
		}

		const draftData = await draftsStore.loadDraft(draft);
		cartStore.invoiceItems = draftData.items;
		cartStore.setCustomer(draftData.customer);
		cartStore.currentDraftId = draft.draft_id; // Set current draft ID

		// Rebuild incremental cache to recalculate totals
		cartStore.rebuildIncrementalCache();

		// Restore applied offers if they were saved
		if (draftData.applied_offers && draftData.applied_offers.length > 0) {
			cartStore.appliedOffers = draftData.applied_offers;
			// Trigger offer reapplication to ensure they apply to all items
			await cartStore.reapplyOffer(shiftStore.currentProfile);
		}

		// Initialize cart hash for the loaded cart so watchers work correctly
		previousCartHash = computeCartHash();

		uiStore.showDraftDialog = false;
	} catch (error) {
		log.error("Error loading draft:", error);
	}
}

function handleReturnCreated(returnInvoice) {
	// Success message is already shown by ReturnInvoiceDialog
	log.debug("Return invoice created:", returnInvoice.name)
}

function handleDiscountApplied(discount) {
	cartStore.applyDiscountToCart(discount);
	uiStore.showCouponDialog = false;
}

function handleDiscountRemoved() {
	cartStore.removeDiscountFromCart();
}

async function handleApplyOffer(offer) {
	const success = await cartStore.applyOffer(
		offer,
		shiftStore.currentProfile,
		offersDialogRef.value
	);
	if (success) {
		uiStore.showOffersDialog = false;
	}
}

function handleBatchSerialSelected(batchSerial) {
	if (cartStore.pendingItem) {
		// Use quantity from batchSerial if provided (for multiple serial numbers), otherwise use pendingItemQty
		const qty = batchSerial.quantity || cartStore.pendingItemQty;
		const itemToAdd = {
			...cartStore.pendingItem,
			quantity: qty,
			...batchSerial,
		};
		try {
			cartStore.addItem(itemToAdd, qty, false, shiftStore.currentProfile);
			cartStore.clearPendingItem();
		} catch (error) {
			showError(error.message);
		}
	}
}

async function handleCustomerCreated(newCustomer) {
	cartStore.setCustomer(newCustomer);
	uiStore.showCreateCustomerDialog = false;
	editCustomer.value = null; // Clear edit mode

	// Add new customer to IndexedDB cache for instant search availability
	await customerSearchStore.addCustomerToCache(newCustomer);

	showSuccess(__("{0} created and selected", [newCustomer.customer_name]));
}

async function handleCustomerUpdated(updatedCustomer) {
	cartStore.setCustomer(updatedCustomer);
	uiStore.showCreateCustomerDialog = false;
	editCustomer.value = null; // Clear edit mode

	// Update customer in IndexedDB cache for instant search availability
	await customerSearchStore.addCustomerToCache(updatedCustomer);

	showSuccess(__("{0} updated", [updatedCustomer.customer_name]));
}

async function handleRefresh() {
	try {
		log.info("Manual refresh initiated (items, customers, stock)");

		// Refresh items, customers, and stock in parallel
		await Promise.all([
			// Refresh items from server (force server fetch)
			itemStore.loadAllItems(shiftStore.profileName, true),
			// Refresh customers from server (force reload)
			customerSearchStore.loadAllCustomers(shiftStore.profileName, true),
			// Refresh stock from server (preserves reservations internally)
			stockStore.refresh(null, shiftStore.profileWarehouse),
		]);

		// Refresh cache stats to update "Last Updated" timestamp
		const stats = await offlineWorker.getCacheStats();
		itemStore.cacheStats = stats;

		log.success("Manual refresh completed (items, customers, stock)");
	} catch (error) {
		log.error("Manual refresh failed:", error);
	}
}

function handleClearCache() {
	showClearCacheDialog.value = true;
}

async function confirmClearCache() {
	try {
		// Keep overlay open to show clearing animation
		log.info("Clearing cached data...");

		// Import the clear functions from db.js
		const { clearCachedData, clearBrowserCache } = await import("@/utils/offline/db.js");

		// Clear IndexedDB cache (preserves invoices, drafts, and settings by default)
		const dbResult = await clearCachedData({
			preserveInvoices: true,
			preserveDrafts: true,
			preserveSettings: true,
		});

		// Clear browser localStorage and sessionStorage
		const browserResult = clearBrowserCache();

		if (dbResult.success && browserResult.success) {
			log.success("Cache cleared successfully", {
				db: dbResult.cleared,
				browser: browserResult.cleared,
			});

			// Invalidate item store cache
			itemStore.invalidateCache();

			// Reload items to fetch fresh data
			if (itemsSelectorRef.value) {
				await itemsSelectorRef.value.loadItems();
			}

			// Refresh stock
			await stockStore.refresh(null, shiftStore.profileWarehouse);

			// Update cache stats
			const stats = await offlineWorker.getCacheStats();
			itemStore.cacheStats = stats;

			// Close overlay and reset state
			showClearCacheDialog.value = false;
			if (clearCacheOverlayRef.value) {
				clearCacheOverlayRef.value.reset();
			}

			showSuccess(__("All cached data has been cleared successfully"));
		} else {
			throw new Error("Failed to clear cache completely");
		}
	} catch (error) {
		log.error("Error clearing cache:", error);

		// Close overlay on error
		showClearCacheDialog.value = false;
		if (clearCacheOverlayRef.value) {
			clearCacheOverlayRef.value.reset();
		}

		showError(__("Failed to clear cache. Please try again."));
	}
}

async function handleEditOfflineInvoice(invoice) {
	try {
		if (offlineStore.isSyncing) {
			showWarning(__("Cannot edit while syncing — please wait for sync to finish."));
			return;
		}

		if (invoice.data?.was_printed) {
			uiStore.showError(
				__("Cannot edit printed invoice"),
				__(
					"A receipt for this invoice was already printed — the customer may have a physical copy. Use Return Invoice to issue a credit note instead.",
				),
			);
			return;
		}

		cartStore.clearCart();

		const invoiceData = invoice.data;

		if (invoiceData.customer) {
			cartStore.setCustomer(invoiceData.customer);
		}

		if (invoiceData.items && invoiceData.items.length > 0) {
			for (const item of invoiceData.items) {
				// Use autoAdd=true to skip stock validation when loading saved invoices
				// Check both quantity and qty fields since items are stored with 'quantity'
				cartStore.addItem(
					item,
					item.quantity || item.qty || 1,
					true,
					shiftStore.currentProfile
				);
			}
		}

		// Initialize cart hash for the loaded cart so watchers work correctly
		previousCartHash = computeCartHash();

		// Record the edit source so the next checkout can supersede the
		// original queue row (preserving audit trail instead of deleting it).
		editingOfflineContext = {
			originalQueueId: invoice.id,
			originalOfflineId: invoice.offline_id,
		};

		showSuccess(__("Invoice loaded to cart for editing"));
	} catch (error) {
		log.error("Error editing offline invoice:", error);
	}
}

async function handleDeleteOfflineInvoice(invoiceId) {
	try {
		if (!posSettingsStore.allowDeleteOfflineInvoice) {
			showWarning(__("Deletion of offline invoices is disabled in POS Settings"));
			return;
		}
		if (offlineStore.isSyncing) {
			showWarning(__("Cannot delete while syncing — please wait for sync to finish."));
			return;
		}
		await offlineStore.deleteOfflineInvoice(invoiceId);
	} catch (error) {
		log.error("Error deleting offline invoice:", error);
	}
}

async function handleSyncClick() {
	if (offlineStore.hasPendingInvoices) {
		await offlineStore.loadPendingInvoices();
		uiStore.showOfflineInvoicesDialog = true;
		return;
	}

	showSuccess(__("No pending invoices to sync"));
}

async function handleSyncAll() {
	if (offlineStore.isOffline) {
		showWarning(__("Cannot sync while offline"));
		return;
	}

	try {
		const result = await offlineStore.syncAllPending();

		// Refresh stock after successful sync (when online)
		if (result.success > 0 && itemsSelectorRef.value) {
			await itemsSelectorRef.value.loadItems();
		}

		if (result.failed > 0 && result.errors && result.errors.length > 0) {
			const firstError = result.errors[0];
			const errorContext = parseError(firstError.error);

			uiStore.showError(
				errorContext.title,
				__(
					"Failed to sync invoice for {0}\n\n${1}\n\nYou can delete this invoice from the offline queue if you don't need it.",
					[firstError.customer, errorContext.message]
				),
				errorContext.technicalDetails || __("Invoice ID: {0}", [firstError.invoiceId]),
				"sync",
				{ failedInvoiceId: firstError.invoiceId }
			);
		} else if (result.failed > 0) {
			showWarning(__("{0} invoice(s) failed to sync", [result.failed]));
		}
	} catch (error) {
		log.error("Sync error:", error);
		const errorContext = parseError(error);
		uiStore.showError(
			errorContext.title,
			errorContext.message,
			errorContext.technicalDetails,
			"sync"
		);
	}
}

// Management and Promotion handlers
function handleManagementMenuClick(menuItem) {
	if (menuItem === "promotions") {
		showPromotionManagement.value = true;
	} else if (menuItem === "settings") {
		if (!canAccessPOSSettings.value) return;
		showPOSSettings.value = true;
	} else if (menuItem === "invoices") {
		// Load invoice history data before showing
		loadInvoiceHistoryData();
		// Load drafts data
		draftsStore.loadDrafts();
		showInvoiceManagement.value = true;
	} else if (menuItem === "products") {
		// Open Stock Lookup dialog in search mode
		showStockLookup.value = true;
	}
}

// Load invoice history data
async function loadInvoiceHistoryData() {
	log.info("Loading invoice history data for profile:", shiftStore.profileName);

	// Also reload drafts
	await draftsStore.loadDrafts();

	// Check if offline - use cached data
	if (offlineStore.isOffline) {
		log.info("Offline mode - loading invoice history from cache");
		try {
			const cachedInvoices = await getCachedInvoiceHistory(shiftStore.profileName, {
				limit: 100,
			});
			invoiceHistoryData.value = cachedInvoices || [];
			log.info("Loaded", invoiceHistoryData.value.length, "invoices from offline cache");
		} catch (error) {
			log.error("Error loading cached invoice history:", error);
			invoiceHistoryData.value = [];
		}
		return;
	}

	try {
		// Use custom API from pos_next.api.invoices
		const result = await call("pos_next.api.invoices.get_invoices", {
			pos_profile: shiftStore.profileName,
			pos_opening_shift: shiftStore.currentShift?.name,
			limit: 100,
		});

		invoiceHistoryData.value = result || [];
		log.info("Loaded invoice history:", invoiceHistoryData.value.length, "invoices");

		// Cache invoices for offline use
		if (result && result.length > 0) {
			cacheInvoiceHistory(result, shiftStore.profileName);
		}
	} catch (error) {
		log.error("Error loading invoice history:", error);

		// Fallback to cached data on error
		try {
			const cachedInvoices = await getCachedInvoiceHistory(shiftStore.profileName, {
				limit: 100,
			});
			if (cachedInvoices && cachedInvoices.length > 0) {
				invoiceHistoryData.value = cachedInvoices;
				log.info("Loaded", cachedInvoices.length, "invoices from cache (fallback)");
				return;
			}
		} catch (cacheError) {
			log.error("Error loading fallback cache:", cacheError);
		}

		invoiceHistoryData.value = [];
	}
}

// Handle invoice actions from InvoiceManagement
function handleViewInvoice(invoice) {
	selectedInvoiceForView.value = invoice.name || invoice;
	showInvoiceDetail.value = true;
}

// Centralized print handler - uses printInvoice.js utilities
// isCheckout=true bypasses history print restrictions (allowPrintLastInvoice /
// allowPrintPreviousInvoices) — those settings only apply to history dialogs.
async function handlePrintInvoice(invoiceData, isCheckout = false) {
	try {
		invoiceData = await hydrateLocalOnlyInvoice(invoiceData || {});
		const offlineSnapshot = uiStore.lastOfflinePrintDoc;
		if (
			invoiceData?.name &&
			offlineSnapshot?.name === invoiceData.name &&
			offlineSnapshot.items?.length > 0
		) {
			invoiceData = offlineSnapshot;
		}

			const invoiceName = invoiceData?.name;
			const lastInvoiceName = uiStore.lastInvoiceName;
			const isLastInvoice = Boolean(
				invoiceName && lastInvoiceName && invoiceName === lastInvoiceName,
			);

			// History-dialog restrictions — skipped entirely during checkout
			if (!isCheckout) {
				if (isLastInvoice && !posSettingsStore.allowPrintLastInvoice) {
					showWarning(__("Printing the last invoice is disabled in POS Settings"));
					return;
				}
				if (!isLastInvoice && !posSettingsStore.allowPrintPreviousInvoices) {
					showWarning(__("Printing previous invoices is disabled in POS Settings"));
					return;
				}
			}

		// Silent print path — send directly to thermal printer via QZ Tray
		if (posSettingsStore.silentPrint) {
			const result = await printWithSilentFallback(invoiceData);
			if (result.method === "browser") {
				log.info("Used browser print fallback");
			}
			return;
		}

		// Standard browser print path
		if (invoiceData.items && Array.isArray(invoiceData.items)) {
			await printInvoice(invoiceData);
		} else {
			// If it's just an invoice object with name, fetch and print
			// printInvoiceByName will automatically fetch the print format from the invoice's POS Profile
			await printInvoiceByName(invoiceData.name);
		}
	} catch (error) {
		log.error("Error printing invoice:", error);
		window.frappe?.msgprint({
			title: "Error",
			message: "Failed to print invoice",
			indicator: "red",
		});
	}
}

// Note: handleLoadDraft already exists above, will delegate to it
function handleLoadDraftFromManagement(draft) {
	handleLoadDraft(draft);
	showInvoiceManagement.value = false;
}

function handleDeleteDraft(draftId) {
	draftsStore.deleteDraft(draftId);
}

async function handleWarehouseChanged(newWarehouse) {
	log.info("Warehouse changed to:", newWarehouse);

	try {
		// Update the shift store with new warehouse
		if (shiftStore.currentProfile) {
			shiftStore.currentProfile.warehouse = newWarehouse;
		}

		// Clear item search cache to force reload from new warehouse
		itemStore.invalidateCache();

		// Reload items with new warehouse stock quantities
		if (itemsSelectorRef.value) {
			await itemsSelectorRef.value.loadItems();
		}

		showSuccess(__("Switched to {0}. Stock quantities refreshed.", [newWarehouse]));
	} catch (error) {
		log.error("Error handling warehouse change:", error);
		showWarning(__("Warehouse updated but failed to reload stock. Please refresh manually."));
	}
}

function handlePromotionSaved(data) {
	showSuccess(data.message || __("Promotion saved successfully"));
}

// ============================================================================
// SHELL: current screen, menu, shortcuts, splitter, phone cart sheet
// ============================================================================
const showMenu = ref(false);
const showShortcuts = ref(false);
const cartOpen = ref(false);
const root = document.documentElement;

/** Full-page layer on top of the sale screen, or "sale" */
const currentScreen = computed(() => {
	if (uiStore.showDraftDialog) return "drafts";
	if (showInvoiceManagement.value) return "invoices";
	if (uiStore.showHistoryDialog) return "history";
	if (uiStore.showReturnDialog) return "return";
	if (uiStore.showOfflineInvoicesDialog) return "offline";
	if (uiStore.showCloseShiftDialog) return "close-shift";
	if (uiStore.showOpenShiftDialog) return "shift";
	if (showPromotionManagement.value) return "promotions";
	if (showStockLookup.value) return "products";
	if (showPOSSettings.value) return "settings";
	return "sale";
});

const mobileTabs = computed(() => {
	const screen = currentScreen.value;
	const tabs = [
		{ key: "sale", icon: "store", label: __("Sales screen") },
		{ key: "drafts", icon: "pause", label: __("Drafts"), badge: draftsStore.draftsCount },
		{ key: "invoices", icon: "receipt", label: __("Invoices") },
		{ key: "shift", icon: "cash", label: __("Shift") },
	];
	const inTabs = tabs.some((tab) => tab.key === screen);
	return [
		...tabs.map((tab) => ({ ...tab, active: !showMenu.value && tab.key === screen })),
		{
			key: "more",
			icon: "menu",
			label: __("More"),
			badge: offlineStore.pendingInvoicesCount,
			active: showMenu.value || !inTabs,
		},
	];
});

function closeScreens() {
	uiStore.showDraftDialog = false;
	uiStore.showHistoryDialog = false;
	uiStore.showReturnDialog = false;
	uiStore.showOfflineInvoicesDialog = false;
	uiStore.showCloseShiftDialog = false;
	uiStore.showOpenShiftDialog = false;
	showInvoiceManagement.value = false;
	showPromotionManagement.value = false;
	showStockLookup.value = false;
	showPOSSettings.value = false;
}

// Full pages share one place: the one that opens closes the others, whoever opened it
const fullPages = [
	toRef(uiStore, "showDraftDialog"),
	toRef(uiStore, "showOfflineInvoicesDialog"),
	toRef(uiStore, "showCloseShiftDialog"),
	showInvoiceManagement,
	showPromotionManagement,
	showPOSSettings,
];
watch(fullPages, (now, before) => {
	const opened = now.findIndex((open, index) => open && !before[index]);
	if (opened === -1) return;
	fullPages.forEach((page, index) => {
		if (index !== opened) page.value = false;
	});
});

const MENU_ACTIONS = {
	sale: () => {},
	drafts: openDraftDialog,
	history: openHistoryDialog,
	return: openReturnDialog,
	offline: async () => {
		await offlineStore.loadPendingInvoices();
		uiStore.showOfflineInvoicesDialog = true;
	},
	shift: () => (uiStore.showOpenShiftDialog = true),
	"close-shift": handleCloseShift,
	desk: switchToDesk,
	password: () => (uiStore.showChangePasswordDialog = true),
	lock: () => lockSession(),
	logout: () => (uiStore.showLogoutDialog = true),
	"clear-cache": handleClearCache,
	refresh: () => {
		showInfo(__("Refreshing..."));
		handleRefresh();
	},
};
const KEEP_SCREEN = ["desk", "password", "lock", "logout", "clear-cache", "refresh"];

function handleMenuAction(key) {
	showMenu.value = false;
	if (!KEEP_SCREEN.includes(key)) {
		if (key !== "sale" && key === currentScreen.value) return;
		closeCartSheet();
		closeScreens();
	}
	const action = MENU_ACTIONS[key];
	if (action) action();
	else handleManagementMenuClick(key);
	if (key === "sale") focusSearch();
}

/** Ready for the next scan. Not on touch: it would pop up the on-screen keyboard. */
function focusSearch() {
	if (isMobile.value || isTouch.value) return;
	nextTick(() => itemsSelectorRef.value?.focusSearchInput?.());
}

function startNewInvoice() {
	uiStore.showSuccessDialog = false;
	focusSearch();
}

function printLastInvoice() {
	handlePrintInvoice({ name: uiStore.lastInvoiceName }, true);
	startNewInvoice();
}

// --- Phone cart sheet -------------------------------------------------------
function openCartSheet() {
	cartOpen.value = true;
	document.activeElement?.blur?.();
}

function closeCartSheet() {
	cartOpen.value = false;
}

watch(cartOpen, (open) => {
	if (open) root.dataset.cart = "open";
	else delete root.dataset.cart;
});
watch(
	() => [cartStore.itemCount, shiftStore.hasOpenShift],
	([count, hasShift]) => {
		root.toggleAttribute("data-hascart", Boolean(count && hasShift));
		if (!count || !hasShift) closeCartSheet();
	},
	{ immediate: true }
);
watch(isMobile, closeCartSheet);
watch(
	() => shiftStore.hasOpenShift,
	(open) => {
		if (!open) showMenu.value = false;
	}
);

// --- Global shortcuts -------------------------------------------------------
const SCREEN_KEYS = { F1: "sale", F3: "invoices", F7: "shift", F10: "drafts" };

/** A dialog that must be answered first (full-page screens and the menu do not count) */
function hasBlockingDialog() {
	return Boolean(document.querySelector('[role="dialog"]:not(.pagex):not(.mn)'));
}

function isTypingTarget(el) {
	if (!el) return false;
	if (el.isContentEditable || el.tagName === "TEXTAREA") return true;
	return (
		el.tagName === "INPUT" &&
		!["checkbox", "radio", "button", "submit"].includes((el.getAttribute("type") || "").toLowerCase())
	);
}

// Capture phase: F3 and F7 open screens here, before the item and cart panels see them
// (Alt+I and Alt+G still move the focus to those panels).
function handleShellKeydown(event) {
	if (isLocked.value) {
		event.stopPropagation(); // Nothing behind the lock screen may react
		if (/^F\d+$/.test(event.key)) event.preventDefault();
		return;
	}
	if (!shiftStore.hasOpenShift || uiStore.isLoading) return;

	const plain = !event.ctrlKey && !event.altKey && !event.metaKey;
	const ctrl = event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey;
	let run = null;
	if (plain && !event.shiftKey && SCREEN_KEYS[event.key]) {
		run = () => handleMenuAction(SCREEN_KEYS[event.key]);
	} else if (plain && (event.key === "?" || event.key === "؟") && !isTypingTarget(document.activeElement)) {
		run = () => (showShortcuts.value = true);
	} else if (ctrl && event.code === "KeyM") {
		run = () => (showMenu.value = !showMenu.value);
	} else if (ctrl && event.code === "KeyL") {
		run = () => lockSession();
	}
	if (!run) return;

	event.preventDefault();
	event.stopPropagation();
	if (event.repeat) return;
	if (hasBlockingDialog() && event.code !== "KeyL") return;
	run();
}

// --- Phone back button: closes the top layer instead of leaving the POS -----
// One extra history entry is kept while the page is in use; "back" consumes it.
function armBack() {
	if (!isMobile.value || history.state?.posLayer) return;
	history.pushState({ ...history.state, posLayer: true }, "");
}

function handlePopState() {
	if (!isMobile.value || history.state?.posLayer) return;
	if (isLocked.value) return armBack();
	if (showMenu.value) {
		showMenu.value = false;
	} else if (hasBlockingDialog() || document.querySelector(".pagex")) {
		// Every dialog and page closes on Escape, topmost first
		(document.activeElement || document.body).dispatchEvent(
			new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
		);
	} else if (cartOpen.value) {
		closeCartSheet();
	} else {
		history.back();
		return;
	}
	armBack();
}

// --- Splitter: cart width as a percentage of the sale screen ----------------
const saleRef = ref(null);
const splitRef = ref(null);
const isSplitting = ref(false);
const splitNow = ref(30);
let splitOffset = 0;
let splitMoved = false;
let itemsObserver = null;

function saleBox() {
	const rect = saleRef.value.getBoundingClientRect();
	const pad = Number.parseFloat(getComputedStyle(saleRef.value).paddingInlineStart) || 0;
	return { left: rect.left + pad, right: rect.right - pad, width: rect.width - 2 * pad };
}

/** The real percentage, after the minimum widths in pos-sale.css */
function measuredSplit() {
	const cart = saleRef.value.querySelector(":scope > .tk");
	return cart ? (cart.getBoundingClientRect().width / saleBox().width) * 100 : splitNow.value;
}

function startSplit(event) {
	if (event.button) return;
	event.preventDefault();
	const handle = splitRef.value.getBoundingClientRect();
	splitOffset = event.clientX - (isRTL.value ? handle.right : handle.left);
	splitMoved = false;
	isSplitting.value = true;
	splitRef.value.setPointerCapture(event.pointerId);
	splitRef.value.focus({ preventScroll: true });
}

function moveSplit(event) {
	if (!isSplitting.value) return;
	splitMoved = true;
	const box = saleBox();
	const edge = event.clientX - splitOffset;
	const width = isRTL.value ? box.right - edge : edge - box.left;
	uiStore.setCartSplit((width / box.width) * 100, false);
}

async function endSplit() {
	if (!isSplitting.value) return;
	isSplitting.value = false;
	if (!splitMoved) return;
	await nextTick();
	uiStore.setCartSplit(measuredSplit());
	focusSearch();
}

async function onSplitKey(event) {
	if (event.key === "Home") {
		uiStore.setCartSplit(null);
	} else {
		const towardEnd = isRTL.value ? "ArrowLeft" : "ArrowRight";
		const step = { ArrowLeft: -2, ArrowRight: -2, [towardEnd]: 2 }[event.key];
		if (!step) return;
		uiStore.setCartSplit(measuredSplit() + step, false);
		await nextTick();
		if (saleRef.value) uiStore.setCartSplit(measuredSplit());
	}
	event.preventDefault();
	event.stopPropagation();
}

// The toast sits over the items area, so it never covers the pay button
watch(
	saleRef,
	(sale) => {
		itemsObserver?.disconnect();
		itemsObserver = null;
		const items = sale?.querySelector(":scope > .cat") || sale?.lastElementChild;
		if (!items) return;
		itemsObserver = new ResizeObserver(() => {
			if (!saleRef.value) return;
			const rect = items.getBoundingClientRect();
			if (!rect.width) return;
			splitNow.value = Math.round(measuredSplit());
			root.style.setProperty("--cat-x", `${rect.left + rect.width / 2}px`);
			root.style.setProperty("--cat-w", `${rect.width}px`);
		});
		itemsObserver.observe(items);
	},
	{ flush: "post" }
);

onMounted(() => {
	root.dataset.screen = "sale";
	window.addEventListener("keydown", handleShellKeydown, true);
	window.addEventListener("popstate", handlePopState);
	document.addEventListener("click", armBack, true);
});

onUnmounted(() => {
	window.removeEventListener("keydown", handleShellKeydown, true);
	window.removeEventListener("popstate", handlePopState);
	document.removeEventListener("click", armBack, true);
	itemsObserver?.disconnect();
	closeCartSheet();
	delete root.dataset.cart;
	delete root.dataset.screen;
	root.removeAttribute("data-hascart");
	root.style.removeProperty("--cat-x");
	root.style.removeProperty("--cat-w");
});
</script>
