// الإعدادات — مطابقة لحقول ERPNext (POS Profile) و POS Next (POS Settings) بأسمائها الحقيقية.
// لا يوجد هنا أي خيار ليس له حقل في أحد الـ doctypes. تُحفظ محلياً في النموذج (pos.settings).
(function () {
	const KEY = "pos.settings";
	const DEF = {
		// ===== POS Profile (ERPNext) — يُعدَّل من ERPNext، يُعرض هنا للقراءة =====
		company: "YOLO", warehouse: "Stores - Y", selling_price_list: "تجزئة صنعاء - ريال يمني", currency: "YER",
		payments: [
			{ mode_of_payment: "نقد", type: "Cash", default: 1 },
			{ mode_of_payment: "بطاقة", type: "Bank", default: 0 },
			{ mode_of_payment: "جيب", type: "Bank", default: 0 },
			{ mode_of_payment: "الكريمي", type: "Bank", default: 0 },
			{ mode_of_payment: "فلوسك", type: "Bank", default: 0 },
		],
		print_receipt_on_order_complete: 1, disable_rounded_total: 0, allow_partial_payment: 0,
		hide_unavailable_items: 0, validate_stock_on_save: 0,
		// ===== POS Settings (POS Next) =====
		allow_user_to_edit_rate: 0, allow_user_to_edit_item_discount: 1, allow_user_to_edit_additional_discount: 1,
		use_percentage_discount: 1, max_discount_allowed: 10,
		allow_credit_sale: 1, allow_customer_credit_payment: 1, use_exact_amount: 1, allow_negative_stock: 0,
		allow_return: 1, allow_return_without_invoice: 1, return_validity_days: 7,
		default_card_view: 1, display_item_code: 0, show_customer_balance: 1, hide_expected_amount: 1,
		display_discount_percentage: 1, display_discount_amount: 0,
		silent_print: 0, allow_print_last_invoice: 1, allow_print_draft_invoices: 0,
		barcode_rules: [{ barcode_rule: "20XXXXXWWWWWC", disable: 0 }], scale_barcode_mode: "weighted",
		enable_session_lock: 1, session_lock_timeout: 10, allow_delete_offline_invoice: 0, allow_submissions_in_background_job: 1,
		enable_loyalty_program: 1, default_loyalty_program: "نقاط غلة", wallet_account: "", auto_create_wallet: 0, loyalty_to_wallet: 0,
		role_allowed_to_access_settings_in_pos: "مدير نقطة البيع",
		// ===== على هذا الجهاز فقط (ليست في ERPNext) =====
		density: "compact",
	};
	let cur = {};
	try { cur = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { cur = {}; }
	POS.settings = {
		get: (k) => (k in cur ? cur[k] : DEF[k]),
		all: () => Object.assign({}, DEF, cur),
		set(k, v) {
			cur[k] = v;
			try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e) { /* */ }
			document.dispatchEvent(new CustomEvent("pos:settings", { detail: { key: k, value: v } }));
		},
		reset() { cur = {}; localStorage.removeItem(KEY); document.dispatchEvent(new CustomEvent("pos:settings", { detail: {} })); },
		defaults: DEF,
	};

	const { ico, esc } = POS;
	const get = POS.settings.get;
	// كل صف يعرض اسم الحقل الحقيقي حتى يطابقه المشرف في ERPNext
	const fn = (k) => `<code class="st-fn" dir="ltr">${k}</code>`;
	const chk = (k, label, hint) => `<div class="st-row"><div class="st-row__t"><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}${fn(k)}</div>
		<button class="st-sw" role="switch" aria-checked="${!!get(k)}" data-sw="${k}"><i></i></button></div>`;
	const num = (k, label, hint, unit) => `<div class="st-row"><div class="st-row__t"><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}${fn(k)}</div>
		<label class="st-in"><input class="num" inputmode="numeric" data-num="${k}" value="${get(k)}">${unit ? `<span>${unit}</span>` : ""}</label></div>`;
	const seg = (k, label, opts, hint) => `<div class="st-row"><div class="st-row__t"><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}${fn(k)}</div>
		<div class="st-seg" role="radiogroup">${opts.map(([v, t]) => `<button role="radio" aria-checked="${String(get(k)) === String(v)}" data-seg="${k}" data-v="${v}">${t}</button>`).join("")}</div></div>`;
	const ro = (k, label, val) => `<div class="st-row"><div class="st-row__t"><b>${label}</b>${fn(k)}</div><span class="st-ro">${val}</span></div>`;

	const SECTIONS = [
		{ key: "profile", title: "ملف نقطة البيع", icon: "store", src: "POS Profile", body: () => `
			<p class="st-note">${ico("info", "sm")}هذه الحقول من ملف نقطة البيع في ERPNext وتُعدَّل هناك (المبيعات ← ملف نقطة البيع). تظهر هنا للاطلاع.</p>
			${ro("company", "الشركة", esc(get("company")))}
			${ro("warehouse", "المخزن", esc(get("warehouse")))}
			${ro("selling_price_list", "قائمة الأسعار", esc(get("selling_price_list")))}
			${ro("currency", "العملة", esc(get("currency")))}
			<div class="st-row st-row--top"><div class="st-row__t"><b>طرق الدفع</b><small>بالترتيب الذي تظهر به في شاشة الدفع</small>${fn("payments")}</div>
				<ol class="st-order">${get("payments").map((p, i) => `<li><span class="num">${i + 1}</span><b>${esc(p.mode_of_payment)}</b><span class="st-tag">${p.type === "Cash" ? "نقد" : "بنك"}</span>${p.default ? `<span class="st-tag st-tag--pri">افتراضي</span>` : "<span></span>"}</li>`).join("")}</ol></div>
			${ro("print_receipt_on_order_complete", "طباعة الإيصال عند إتمام البيع", get("print_receipt_on_order_complete") ? "نعم" : "لا")}
			${ro("disable_rounded_total", "تعطيل تقريب الإجمالي", get("disable_rounded_total") ? "نعم" : "لا")}
			${ro("allow_partial_payment", "السماح بالدفع الجزئي", get("allow_partial_payment") ? "نعم" : "لا")}` },
		{ key: "sale", title: "البيع والخصم", icon: "tag", src: "POS Settings", body: () => `
			${chk("allow_user_to_edit_rate", "السماح بتعديل السعر")}
			${chk("allow_user_to_edit_item_discount", "السماح بخصم على الصنف")}
			${chk("allow_user_to_edit_additional_discount", "السماح بخصم على الفاتورة")}
			${chk("use_percentage_discount", "الخصم بالنسبة المئوية")}
			${num("max_discount_allowed", "أقصى خصم مسموح", "لا يمكن تجاوزه من نقطة البيع", "٪")}
			${chk("allow_negative_stock", "السماح بالبيع بدون رصيد")}
			${chk("use_exact_amount", "المبلغ الكامل لغير النقد", "البطاقة والمحافظ تُملأ بالمتبقي تلقائياً")}` },
		{ key: "credit", title: "الآجل ورصيد العميل", icon: "users", src: "POS Settings", body: () => `
			${chk("allow_credit_sale", "السماح بالبيع الآجل", "يبقى المتبقي ديناً على العميل؛ حد الائتمان من بطاقة العميل في ERPNext")}
			${chk("allow_customer_credit_payment", "الدفع من رصيد العميل", "رصيد المرتجعات والدفعات المقدمة")}
			${chk("show_customer_balance", "إظهار رصيد العميل")}` },
		{ key: "returns", title: "المرتجع", icon: "back", src: "POS Settings", body: () => `
			${chk("allow_return", "السماح بالمرتجع")}
			${chk("allow_return_without_invoice", "السماح بالمرتجع بدون فاتورة")}
			${num("return_validity_days", "مدة الإرجاع", "بعدها لا يُقبل المرتجع", "يوم")}` },
		{ key: "view", title: "العرض", icon: "monitor", src: "POS Settings", body: () => `
			${chk("default_card_view", "عرض الأصناف كبطاقات افتراضياً")}
			${chk("display_item_code", "إظهار رمز الصنف")}
			${chk("display_discount_percentage", "إظهار نسبة الخصم")}
			${chk("display_discount_amount", "إظهار مبلغ الخصم")}
			${chk("hide_expected_amount", "إخفاء المبلغ المتوقع عند الإغلاق", "العد الأعمى")}
			<div class="st-row st-row--size"><div class="st-row__t"><b>حجم الواجهة</b><small>على هذا الجهاز فقط</small></div>
			<div class="st-seg" role="radiogroup">${[["compact", "عادي"], ["comfortable", "لمس"]].map(([v, t]) => `<button role="radio" aria-checked="${(POS.state.density || get("density")) === v}" data-seg="density" data-v="${v}">${t}</button>`).join("")}</div></div>
			<div class="st-row"><div class="st-row__t"><b>الهوامش</b><small>على هذا الجهاز فقط</small></div>
			<div class="st-seg" role="radiogroup">${[["dense", "مضغوط"], ["cozy", "مريح"]].map(([v, t]) => `<button role="radio" aria-checked="${POS.state.spacing === v}" data-seg="spacing" data-v="${v}">${t}</button>`).join("")}</div></div>` },
		{ key: "print", title: "الطباعة", icon: "print", src: "POS Settings", body: () => `
			${chk("silent_print", "طباعة صامتة", "بدون نافذة الطباعة")}
			${chk("allow_print_last_invoice", "إعادة طباعة آخر فاتورة")}
			${chk("allow_print_draft_invoices", "طباعة المسودات")}
			<div class="st-actions"><button class="btn btn--sm" data-act="testPrint">${ico("print")}طباعة تجريبية</button></div>` },
		{ key: "barcode", title: "الباركود", icon: "scan", src: "POS Settings", body: () => `
			<div class="st-row st-row--top"><div class="st-row__t"><b>قواعد الباركود</b><small>باركود الميزان يُقرأ بتطبيق barcode_resolver: X رمز الصنف، W الوزن أو السعر، C رقم التحقق</small>${fn("barcode_rules")}</div>
				<div class="st-list"><ol class="st-order st-rules">${get("barcode_rules").map((r, i) => `<li class="${r.disable ? "is-off" : ""}"><span class="num">${i + 1}</span><input class="num" dir="ltr" data-rule="${i}" value="${esc(r.barcode_rule)}" aria-label="القاعدة"><button class="st-sw" role="switch" aria-checked="${!r.disable}" data-ruleon="${i}"><i></i></button><button class="btn btn--ghost btn--icon btn--sm" data-ruledel="${i}" aria-label="حذف">${ico("trash")}</button></li>`).join("")}</ol>
				<button class="btn btn--sm" data-act="addRule">${ico("plus")}أضف قاعدة</button></div></div>
			${seg("scale_barcode_mode", "الملصق يحمل", [["weighted", "الوزن (Weighted)"], ["priced", "السعر (Priced)"]], "barcode_type في barcode_resolver")}` },
		{ key: "session", title: "الجلسة وبدون نت", icon: "lock", src: "POS Settings", body: () => `
			${chk("enable_session_lock", "قفل الجلسة عند الخمول")}
			${num("session_lock_timeout", "مدة الخمول قبل القفل", "", "دقيقة")}
			${chk("allow_delete_offline_invoice", "حذف فاتورة محفوظة بدون نت قبل إرسالها")}
			${chk("allow_submissions_in_background_job", "اعتماد الفواتير في الخلفية")}
			<div class="st-actions"><button class="btn btn--sm" data-act="goSync">${ico("sync")}افتح مركز المزامنة</button></div>` },
		{ key: "loyalty", title: "الولاء والمحفظة", icon: "gift", src: "POS Settings", body: () => `
			${chk("enable_loyalty_program", "برنامج الولاء")}
			${ro("default_loyalty_program", "برنامج الولاء الافتراضي", esc(get("default_loyalty_program")))}
			${chk("auto_create_wallet", "إنشاء محفظة للعميل تلقائياً", "محفظة رصيد داخل المحل، ليست محفظة جوال")}
			${chk("loyalty_to_wallet", "تحويل نقاط الولاء إلى المحفظة")}` },
	];

	let el = null, sec = "profile";
	const userRole = () => (window.POS_DATA.cashier.roles || ["مدير نقطة البيع"]);
	function render() {
		const role = get("role_allowed_to_access_settings_in_pos");
		if (!userRole().includes(role)) {
			el.innerHTML = `<div class="st-lock panel"><span class="st-lock__i">${ico("lock", "md")}</span><h2>لا تملك صلاحية الإعدادات</h2>
				<p>الإعدادات متاحة لدور «${esc(role)}» فقط ${fn("role_allowed_to_access_settings_in_pos")}</p>
				<div class="st-lock__acts"><button class="btn" data-act="back">رجوع ${POS.kbd("Esc")}</button></div></div>`;
			return;
		}
		const s = SECTIONS.find((x) => x.key === sec) || SECTIONS[0];
		el.innerHTML = `<div class="st">
			<nav class="st-nav" aria-label="أقسام الإعدادات">
				<h1 class="st-h">الإعدادات</h1>
				${SECTIONS.map((x, i) => `<button class="st-nav__b${x.key === sec ? " is-on" : ""}" data-sec="${x.key}">${ico(x.icon)}<span>${x.title}</span><kbd class="kbd">${i + 1}</kbd></button>`).join("")}
				<p class="st-role">${ico("shield", "xs")}متاحة لدور «${esc(role)}»</p>
			</nav>
			<section class="st-body panel">
				<header class="st-body__h"><span class="st-body__ic">${ico(s.icon, "md")}</span><div class="st-body__tt"><h2>${s.title}</h2><small class="st-src" dir="ltr">${s.src}</small></div>${s.src === "POS Profile" ? `<span class="st-saved st-saved--ro" id="stSaved">${ico("lock", "xs")}للقراءة فقط</span>` : `<span class="st-saved" id="stSaved">${ico("tick", "xs")}تُحفظ تلقائياً</span>`}</header>
				<div class="st-form">${s.body()}</div>
			</section>
		</div>`;
	}
	function saved() { const b = el.querySelector("#stSaved"); if (!b) return; b.classList.remove("is-flash"); void b.offsetWidth; b.classList.add("is-flash"); }
	const rules = () => get("barcode_rules").map((r) => Object.assign({}, r));

	function onClick(e) {
		const t = e.target.closest("button"); if (!t) return;
		if (t.dataset.act === "back") return POS.go("sale");
		if (t.dataset.sec) { sec = t.dataset.sec; render(); return; }
		if (t.dataset.sw) { const k = t.dataset.sw, v = get(k) ? 0 : 1; POS.settings.set(k, v); t.setAttribute("aria-checked", !!v); saved(); return; }
		if (t.dataset.seg) {
			const k = t.dataset.seg, v = t.dataset.v;
			if (k === "spacing") { POS.setSpacing(v, true); saved(); return; }
			POS.settings.set(k, v);
			t.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", b === t));
			if (k === "density") POS.setDensity(v);
			saved(); return;
		}
		if (t.dataset.ruleon) { const r = rules(); r[+t.dataset.ruleon].disable = r[+t.dataset.ruleon].disable ? 0 : 1; POS.settings.set("barcode_rules", r); render(); saved(); return; }
		if (t.dataset.ruledel) { const r = rules(); r.splice(+t.dataset.ruledel, 1); POS.settings.set("barcode_rules", r); render(); saved(); return; }
		const a = t.dataset.act;
		if (a === "addRule") { const r = rules(); r.push({ barcode_rule: "20XXXXXPPPPPC", disable: 0 }); POS.settings.set("barcode_rules", r); render(); saved(); }
		if (a === "testPrint") POS.toast("أُرسلت صفحة تجريبية للطابعة", "print");
		if (a === "goSync") POS.go("sync");
	}
	function onInput(e) {
		const t = e.target;
		if (t.dataset.num) { const v = Math.max(0, parseFloat(String(t.value).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))) || 0); POS.settings.set(t.dataset.num, v); saved(); }
		if (t.dataset.rule) { const r = rules(); r[+t.dataset.rule].barcode_rule = t.value.trim().toUpperCase(); POS.settings.set("barcode_rules", r); saved(); }
	}

	POS.register("settings", {
		title: "الإعدادات", icon: "gear", tab: false,
		mount(root) { el = root; render(); root.addEventListener("click", onClick); root.addEventListener("change", onInput); },
		unmount() { el = null; },
		onKey(e) {
			if (e.target.matches("input, textarea")) return false;
			const n = parseInt(e.key, 10);
			if (n >= 1 && n <= SECTIONS.length) { sec = SECTIONS[n - 1].key; render(); return true; }
			if (e.key === "Escape") { POS.go("sale"); return true; }
			return false;
		},
	});
})();
