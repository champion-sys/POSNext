// شاشة البيع والدفع
(function () {
	const D = POS_DATA;
	const S = POS.state;
	const ico = POS.ico, fmt = POS.fmt, kbd = POS.kbd, esc = POS.esc;
	const PEN = '<svg class="wa-ico" width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 4.5l3 3L7 16H4v-3l8.5-8.5Z"/></svg>';

	// حالة الفاتورة الحالية تبقى عند التنقل بين الشاشات
	let saved = null;
	try { saved = JSON.parse(localStorage.getItem("pos.cart") || "null"); } catch (e) { saved = null; }
	const cart = (S.cart = S.cart || saved || { lines: [], sel: -1, customer: D.customers[0], disc: null, no: null });
	// فاتورة محفوظة من هذه الوردية تُبقي رقمها، وغيرها (وردية أخرى أو شكل قديم) تأخذ رقماً جديداً
	if (cart.no && saved && saved.no) {
		const m = /^INV-\d{4}-\d{2}-(\d+)-(\d{5,})$/.exec(saved.no);
		if (m && +m[1] === parseInt(D.shift.name.split("-").pop(), 10)) S.next_no = Math.max(S.next_no, +m[2] + 1);
		else cart.no = null;
	}
	const persist = () => { try { localStorage.setItem("pos.cart", JSON.stringify(cart)); } catch (e) { /* */ } };
	if (!cart.no) cart.no = POS.invoice_no();
	S.held_extra = S.held_extra || [];
	S.debt_payments = S.debt_payments || [];
	const LS = window.localStorage;
	// الإعدادات من POS.settings بأسماء حقول POS Settings / POS Profile نفسها (تُحمَّل بعد هذا الملف، فتُقرأ عند الحاجة)
	const cfg = (k, def) => { let v; try { v = POS.settings ? POS.settings.get(k) : undefined; } catch (e) { v = undefined; } return v === undefined || v === null || v === "" ? def : v; };
	const on = (k, def) => { const v = cfg(k, def); return v === true || v === 1 || v === "1"; };
	const custOf = (c) => (c && D.customers.find((x) => x.id === c.id)) || c || D.customers[0];
	cart.customer = custOf(cart.customer);
	// حد الائتمان من جدول credit_limits في العميل (٠ = بدون حد، كما في ERPNext)
	const limitOf = (c) => +(c.credit_limit || c.limit || 0);
	const isNamed = (c) => !!c && c.id !== "walkin";
	// الحد الأقصى للخصم (٪) — ٠ يعني غير محدد
	const MAX_DISC = () => +cfg("max_discount_allowed", 10) || 0;
	const discMsg = () => `الحد الأقصى للخصم ${MAX_DISC()}٪ حسب إعدادات نقطة البيع`;
	const RATE_EDIT = () => on("allow_user_to_edit_rate", false);
	const ITEM_DISC = () => on("allow_user_to_edit_item_discount", true);
	const BILL_DISC = () => on("allow_user_to_edit_additional_discount", true);
	const NEG_STOCK = () => on("allow_negative_stock", false);
	const autoPrint = () => on("print_receipt_on_order_complete", true);
	const rounded = (n) => (on("disable_rounded_total", false) ? n : Math.round(n)); // الريال اليمني بلا كسور: التقريب لأقرب ريال
	// رصيد العميل الدائن: مرتجعات ودفعات مقدمة (get_available_credit) + مرتجع الآن من شاشة الفواتير
	function creditSources(c) {
		const src = (c.credit_sources || []).filter((x) => x.amount > 0).map((x) => ({ ref: x.ref, amount: x.amount, rec: x }));
		const xc = S.exchange_credit;
		if (xc && xc.amount > 0) src.unshift({ ref: xc.from, amount: xc.amount, xc: true });
		return src;
	}
	const creditOf = (c) => creditSources(c).reduce((s, x) => s + x.amount, 0);
	const now2 = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
	// طرق الدفع: صفوف payments في ملف نقطة البيع (Mode of Payment)
	function payModes() {
		const all = D.pay_methods || [];
		const prof = cfg("payments", null);
		if (!Array.isArray(prof) || !prof.length) return all.slice();
		return prof.map((p) => {
			const m = all.find((x) => x.mode_of_payment === p.mode_of_payment || x.label === p.mode_of_payment || x.key === p.mode_of_payment);
			const type = p.type || (m && m.type) || "Bank";
			return Object.assign({}, m || { key: "mop-" + p.mode_of_payment, label: p.mode_of_payment, mode_of_payment: p.mode_of_payment, icon: type === "Cash" ? "cash" : "card" }, { type, default: !!+p.default || p.default === true });
		});
	}
	const DENOMS = (D.denominations && D.denominations.length ? D.denominations : [1000, 500, 250, 200, 100, 50]).slice().sort((a, b) => b - a);
	const ITEM_VIEWS = [
		{ key: "list", icon: "vlist", label: "قائمة" },
		{ key: "small", icon: "vsmall", label: "صغيرة" },
		{ key: "medium", icon: "vmedium", label: "كبيرة" },
	];
	const CART_VIEWS = [
		{ key: "table", icon: "table", label: "جدول" },
		{ key: "detail", icon: "doc", label: "مفصّل" },
	];
	const pickView = (list, v, d) => (list.some((x) => x.key === v) ? v : d);
	S.view_items = pickView(ITEM_VIEWS, S.view_items || LS.getItem("pos.view_items"), on("default_card_view", true) ? "medium" : "list");
	S.view_cart = pickView(CART_VIEWS, S.view_cart || LS.getItem("pos.view_cart"), "table");
	function setView(kind, v) {
		if (kind === "items") { S.view_items = v; LS.setItem("pos.view_items", v); renderViews(); renderGrid(); }
		else { S.view_cart = v; LS.setItem("pos.view_cart", v); renderViews(); renderTicket(); }
	}
	// الجوال: بطاقات متجر أو قائمة، والسلة دائماً بالصور
	const itemView = () => (POS.mobile && S.view_items === "small" ? "medium" : S.view_items);
	const cartView = () => (POS.mobile ? "detail" : S.view_cart);
	function cycle(kind) {
		const list = kind === "items" ? ITEM_VIEWS : CART_VIEWS;
		const cur = kind === "items" ? S.view_items : S.view_cart;
		const i = list.findIndex((x) => x.key === cur);
		const next = list[(i + 1) % list.length];
		setView(kind, next.key);
		POS.toast(`عرض ${kind === "items" ? "الأصناف" : "السلة"}: ${next.label}`, next.icon);
	}
	function renderViews() {
		if (!root) return;
		root.querySelector("#vItems").innerHTML = ITEM_VIEWS.map((v) => `<button class="${itemView() === v.key ? "is-on" : ""}" data-v="${v.key}" title="${v.label} (Alt+V)" aria-label="${v.label}" aria-pressed="${itemView() === v.key}">${ico(v.icon)}<span>${v.label}</span></button>`).join("");
		root.querySelector("#vCart").innerHTML = CART_VIEWS.map((v) => `<button class="${S.view_cart === v.key ? "is-on" : ""}" data-v="${v.key}" title="عرض ${v.label} (Alt+C)" aria-pressed="${S.view_cart === v.key}">${ico(v.icon)}</button>`).join("");
	}

	let root, q = "", cat = "all", hl = 0, results = [], lastAdded = null, bump = null;
	let priceMode = false, lastDone = null;

	// ===== قارئ الباركود: أرقام متتالية سريعة تنتهي بـ Enter =====
	// 8 أرقام أو أكثر، ومتوسط الفاصل (الوسيط) ≤ 80ms = مسح باركود، وليس كتابة يدوية.
	// السلسلة تنقطع بأي مفتاح غير رقمي أو توقف > 300ms، فلا يختلط رقم كُتب قبلها بالباركود.
	const BURST_GAP = 80, BURST_MIN = 8, BURST_BREAK = 300;
	const kb = { buf: "", ts: [], pre: null };
	let scanHit = null; // {code, pre, ev} — يُضبط عند Enter الذي ينهي مسحاً
	document.addEventListener("keydown", (e) => {
		const t = performance.now();
		const last = kb.ts[kb.ts.length - 1] || 0;
		const dg = e.key.length === 1 && /[0-9٠-٩]/.test(e.key) && !e.altKey && !e.ctrlKey;
		if (dg) {
			if (!kb.buf || t - last > BURST_BREAK) {
				const a = document.activeElement;
				kb.buf = ""; kb.ts = [];
				kb.pre = a && a.matches && a.matches("input") ? { el: a, value: a.value } : null;
			}
			kb.buf += norm(e.key); kb.ts.push(t); return;
		}
		if (e.key === "Enter") {
			let hit = null;
			if (kb.buf.length >= BURST_MIN && t - last <= BURST_BREAK) {
				const gaps = kb.ts.slice(1).map((x, k) => x - kb.ts[k]).sort((x, y) => x - y);
				if (gaps[Math.floor(gaps.length / 2)] <= BURST_GAP) hit = { code: kb.buf, pre: kb.pre, ev: e };
			}
			scanHit = hit; kb.buf = ""; kb.ts = []; return;
		}
		if (e.key !== "Shift") { kb.buf = ""; kb.ts = []; }
	}, true);
	const isScan = (e) => !!(scanHit && scanHit.ev === e);
	// يمسح أرقام الباركود التي دخلت حقلاً في نافذة مفتوحة
	function undoBurst() {
		const p = scanHit && scanHit.pre;
		if (p && p.el && p.el.isConnected) { p.el.value = p.value; p.el.dispatchEvent(new Event("input", { bubbles: true })); }
	}

	const AR = "٠١٢٣٤٥٦٧٨٩";
	const norm = (s) => String(s).replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[×xX]/g, "*").trim();
	const byCode = (c) => D.items.find((i) => (i.barcode && i.barcode === c) || i.code === c);
	const pic = (it, alt) => (it.image ? `<img class="pic" src="${it.image}" alt="${alt ? esc(it.name) : ""}" loading="lazy" decoding="async">` : POS.art(it));

	// صوت قارئ الباركود: نغمة قصيرة للنجاح، ونغمتان منخفضتان للخطأ
	let actx;
	function beep(ok = true) {
		if (!cfg("beep", true)) return;
		try {
			actx = actx || new (window.AudioContext || window.webkitAudioContext)();
			const tones = ok ? [[1320, 0, 0.07]] : [[320, 0, 0.12], [260, 0.15, 0.14]];
			tones.forEach(([f, t, d]) => {
				const o = actx.createOscillator(), g = actx.createGain();
				o.frequency.value = f; o.type = "square"; g.gain.value = 0.04;
				o.connect(g); g.connect(actx.destination);
				o.start(actx.currentTime + t); o.stop(actx.currentTime + t + d);
			});
		} catch (e) { /* بدون صوت */ }
	}
	function flash(bad) {
		const t = root && root.querySelector(".tk");
		if (!t) return;
		t.classList.remove("is-flash", "is-flash-bad"); void t.offsetWidth;
		t.classList.add(bad ? "is-flash-bad" : "is-flash");
	}
	// يرسل حالة الفاتورة لشاشة العميل (نافذة ثانية)
	function broadcast(extra) {
		// بعد البيع تبقى شاشة العميل على «الباقي لك» حتى أول صنف في الفاتورة التالية
		if (!extra && lastDone && !cart.lines.length) extra = lastDone;
		if (cart.lines.length && !(extra && extra.done)) lastDone = null;
		try {
			localStorage.setItem("pos.display", JSON.stringify(Object.assign({
				store: D.store, no: cart.no, customer: cart.customer.name,
				lines: cart.lines.map((l) => ({ name: l.name, qty: +Number(l.qty).toFixed(3), uom: l.uom, price: l.price, total: lt(l), image: (byCode(l.code) || {}).image })),
				sub: sub(), disc: discAmt(), total: total(), t: Date.now(),
			}, extra || {})));
		} catch (e) { /* */ }
	}

	// ===== الحساب =====
	const lt = (l) => Math.round(l.price * l.qty * (1 - (l.disc || 0) / 100));
	const sub = () => cart.lines.reduce((s, l) => s + lt(l), 0);
	const qfmt = (q) => (Number.isInteger(q) ? String(q) : q.toFixed(3).replace(/0+$/, ""));
	const discAmt = () => {
		if (!cart.disc) return 0;
		return cart.disc.type === "pct" ? Math.round((sub() * cart.disc.value) / 100) : Math.min(cart.disc.value, sub());
	};
	const total = () => rounded(sub() - discAmt());
	const count = () => cart.lines.reduce((s, l) => s + (l.weighed ? 1 : l.qty), 0);
	const debtLine = (c) => `عليه ${fmt(c.balance || 0)} · حد الائتمان ${limitOf(c) ? fmt(limitOf(c)) : "بدون حد"}`;
	// الكمية بوحدة المخزون (UOM Conversion) لكل صنف في الفاتورة
	const factorOf = (it, uom) => ((it.uoms || []).find((u) => u.uom === uom) || { factor: 1 }).factor;
	const stockUsed = (code, skip) => cart.lines.reduce((s, l, k) => s + (l.code === code && k !== skip ? l.qty * factorOf(byCode(code) || {}, l.uom) : 0), 0);
	// allow_negative_stock مطفأ: لا يُباع أكثر من الرصيد
	function stockOk(it, extra, skip) {
		if (NEG_STOCK() || !it) return true;
		if (stockUsed(it.code, skip) + extra <= it.stock + 1e-9) return true;
		beep(false); flash(true);
		POS.toast(`الرصيد غير كافٍ — «${esc(it.short || it.name)}» المتوفر <b class="num">${qfmt(+it.stock)}</b> ${esc(it.uom)}`, "warn");
		return false;
	}

	// ===== أفعال السلة =====
	function add(item, qty = 1, opt = {}) {
		if (!item) return;
		if (item.weighed && !opt.weight) { openWeigh(item); return; }
		if (opt.weight) qty = opt.weight;
		const u = opt.uom || (item.uoms ? item.uoms[0] : null);
		const uom = u ? u.uom : item.uom;
		const price = u ? u.price : item.price;
		if (!stockOk(item, qty * (u ? u.factor : 1))) return;
		let i = item.weighed ? -1 : cart.lines.findIndex((l) => l.code === item.code && l.uom === uom);
		if (i >= 0) {
			// مسح متكرر: السطر ينزل لآخر الفاتورة ويُختار ويومض — آخر صنف ممسوح هو الظاهر دائماً
			const l = cart.lines.splice(i, 1)[0];
			l.qty += qty;
			cart.lines.push(l); i = cart.lines.length - 1;
		} else { cart.lines.push({ code: item.code, name: item.name, price, base: price, qty, uom, weighed: !!item.weighed }); i = cart.lines.length - 1; }
		beep(true); flash(false);
		cart.sel = i;
		lastAdded = item.code; bump = item.code;
		renderTicket();
		renderGrid();
	}
	function setQty(i, qty) {
		if (i < 0 || !cart.lines[i]) return;
		if (qty <= 0) return remove(i);
		const l = cart.lines[i], it = byCode(l.code);
		if (qty > l.qty && !stockOk(it, qty * factorOf(it || {}, l.uom), i)) return;
		l.qty = qty;
		renderTicket();
		renderGrid();
	}
	function remove(i) {
		const l = cart.lines[i];
		if (!l) return;
		cart.lines.splice(i, 1);
		cart.sel = Math.min(i, cart.lines.length - 1);
		const no = cart.no;
		renderTicket();
		renderGrid();
		POS.toast(`حُذف «${esc(l.name)}»`, "trash", { label: "تراجع", fn: () => { if (cart.no !== no) return; cart.lines.splice(i, 0, l); cart.sel = i; renderTicket(); renderGrid(); focus(); } });
	}
	function newInvoice() {
		cart.lines = []; cart.sel = -1; cart.customer = D.customers[0]; cart.disc = null; cart.no = POS.invoice_no();
		renderTicket(); renderGrid(); focus();
	}
	function hold() {
		if (!cart.lines.length) return;
		const now = new Date();
		S.held_extra.unshift({
			id: `H-${String(9 + S.held_extra.length).padStart(2, "0")}`,
			at: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
			customer: cart.customer.name, lines: cart.lines.length, total: total(), note: "",
			_cart: JSON.parse(JSON.stringify({ lines: cart.lines, customer: cart.customer, disc: cart.disc })),
		});
		POS.toast("حُفظت مسودة — تجدها في «المسودات» F10", "pause");
		cart.lines = []; cart.sel = -1; cart.customer = D.customers[0]; cart.disc = null;
		renderTicket(); renderGrid(); focus();
	}
	// تستدعيها شاشة المعلّقة
	POS.resumeHeld = function (id) {
		const ix = S.held_extra.findIndex((h) => h.id === id);
		let restored;
		if (ix >= 0) { restored = S.held_extra[ix]._cart; S.held_extra.splice(ix, 1); }
		else {
			const h = D.held.find((x) => x.id === id);
			if (!h) return;
			D.held.splice(D.held.indexOf(h), 1);
			const pick = D.items.filter((i) => i.stock > 0 && !i.weighed).slice(0, h.lines > 6 ? 6 : h.lines);
			restored = { lines: pick.filter((i) => !i.weighed).map((i, k) => ({ code: i.code, name: i.name, price: i.price, base: i.price, qty: k === 0 ? 2 : 1, uom: i.uom })), customer: D.customers.find((c) => c.name === h.customer) || D.customers[0], disc: null };
		}
		if (cart.lines.length) { hold(); S.parked_notice = true; }
		cart.lines = restored.lines; cart.customer = custOf(restored.customer); cart.disc = restored.disc; cart.sel = cart.lines.length - 1;
		POS.toast(`فُتحت المسودة ${id}`, "back");
	};

	// ===== البحث =====
	function filtered() {
		const n = norm(q);
		const term = n.includes("*") ? n.split("*").slice(1).join("*").trim() : n;
		if (term) return window.POS_SEARCH ? POS_SEARCH.search(term, D.items) : D.items.filter((i) => i.name.includes(term) || i.code.startsWith(term) || (i.barcode || "").startsWith(term));
		if (cat === "quick") return (D.quick_codes || []).map((c) => D.items.find((i) => i.code === c)).filter(Boolean);
		return D.items.filter((i) => cat === "all" || i.cat === cat);
	}
	function parseQty() {
		const n = norm(q);
		if (!n.includes("*")) return 1;
		const v = parseFloat(n.split("*")[0]);
		return v > 0 ? v : 1;
	}
	function submitSearch() {
		const n = norm(q);
		const term = n.includes("*") ? n.split("*").slice(1).join("*").trim() : n;
		const qty = parseQty();
		if (!term && !n) return;
		// «=1200» ثم Enter: سعر السطر المختار — فقط إن سمحت الإعدادات بتعديل السعر (allow_user_to_edit_rate)
		const pm = n.match(/^=\s*(\d+(?:\.\d+)?)$/);
		if (pm) { clearSearch(); if (RATE_EDIT()) setLinePrice(Math.round(+pm[1])); else { beep(false); POS.toast("تعديل السعر غير مسموح في إعدادات نقطة البيع", "warn"); } return; }
		// باركود الميزان حسب قواعد الباركود (barcode_rules) مثل 20XXXXXWWWWWC
		const sb = !byCode(term) && scaleParse(term);
		if (sb) {
			clearSearch();
			if (priceMode) { showPrice(sb.it); return; }
			add(sb.it, 1, { weight: sb.qty });
			return;
		}
		const exact = byCode(term);
		const item = exact || results[hl];
		if (!item) { notFound(term); return; }
		clearSearch();
		if (priceMode) { showPrice(item); return; }
		add(item, qty);
	}
	// قاعدة الباركود: أرقام ثابتة (البادئة) + X رمز الصنف + W الوزن أو السعر + C رقم التحقق
	// scale_barcode_mode: weighted = W بالغرام · priced = W السعر بالريال (والكمية = السعر ÷ سعر الكيلو)
	function scaleParse(code) {
		if (!/^\d+$/.test(code)) return null;
		let rules = cfg("barcode_rules", null);
		if (!Array.isArray(rules) || !rules.length) rules = [{ barcode_rule: "20XXXXXWWWWWC" }];
		for (const r of rules) {
			const pat = String(r.barcode_rule || "").toUpperCase();
			if (r.disable && +r.disable || pat.length !== code.length) continue;
			let ok = true, x = "", w = "";
			for (let k = 0; k < pat.length && ok; k++) {
				const c = pat[k];
				if (/\d/.test(c)) ok = c === code[k];
				else if (c === "X") x += code[k];
				else if (c === "W" || c === "P") w += code[k];
			}
			if (!ok || !x || !w) continue;
			const it = D.items.find((i) => i.weighed && (i.code === x || i.code === String(+x)));
			if (!it) continue;
			const priced = pat.includes("P") || cfg("scale_barcode_mode", "weighted") === "priced";
			const qty = priced ? Math.round((+w / it.price) * 1000) / 1000 : +w / 1000;
			if (qty > 0) return { it, qty };
		}
		return null;
	}
	// يمرّر رمزاً ممسوحاً (من نافذة مفتوحة) إلى البحث كأنه مُسح في الشاشة
	function scanCode(code) {
		if (!root) return;
		q = code; hl = 0;
		root.querySelector("#q").value = code;
		renderGrid();
		submitSearch();
	}
	function notFound(term) {
		beep(false); flash(true);
		const qi = root.querySelector("#q");
		if (/^\d+$/.test(term)) { clearSearch(); POS.toast(`باركود غير معرّف <b class="num">${esc(term)}</b>`, "warn"); return; }
		POS.toast(`لم نجد «${esc(term)}» — جرّب اسماً آخر`, "search");
		qi.select(); // المسح التالي يحل محل النص ولا يلتصق به
	}
	function setLinePrice(price) {
		const l = cart.lines[cart.sel];
		if (!l) { beep(false); POS.toast("اختر سطراً أولاً ثم اكتب =السعر", "warn"); return; }
		if (!(price > 0)) return;
		if (!rateOk(l.base, price)) { beep(false); POS.toast(discMsg(), "warn"); return; }
		l.price = price; lastAdded = l.code; renderTicket(); POS.toast(`السعر الجديد ${fmt(price)} ريال`, "tag");
	}
	// تخفيض السعر لا يتجاوز max_discount_allowed (كما في api/invoices.py)
	const rateOk = (base, price) => !MAX_DISC() || !(base > 0) || price >= base * (1 - MAX_DISC() / 100) - 1e-9;
	function clearSearch() {
		if (!root) return;
		const had = !!q;
		q = ""; hl = 0;
		if (had) setTimeout(renderCats);
		root.querySelector("#q").value = "";
		renderGrid();
		renderQtyChip();
	}
	function renderQtyChip() {
		const c = root.querySelector("#qtyChip");
		const n = norm(q);
		const on = n.includes("*") && parseQty() !== 1;
		c.classList.toggle("is-on", on);
		c.textContent = on ? `× ${parseQty()}` : "";
	}

	// ===== الرسم =====
	function mount(el) {
		root = el;
		el.innerHTML = `<div class="sale">
			<section class="tk" aria-label="الفاتورة الحالية">
				<div class="tk__head">
					<div class="tk__no"><small>فاتورة</small><b class="num" id="tkNo"></b></div>
					<button class="tk__cust" id="custBtn"></button>
					<button class="tk__menu" id="tkMenu" aria-label="المزيد" title="المزيد">${ico("more")}</button>
					<button class="tk__close" data-mclose aria-label="إغلاق السلة">${ico("caret", "md")}</button>
					<div class="vsw vsw--dark" id="vCart" role="group" aria-label="عرض السلة"></div>
				</div>
				<div class="tk__lines" id="lines" role="listbox" aria-label="سطور الفاتورة"></div>
				<div class="tk__selbar" id="selbar"></div>
				<div class="tk__foot" id="foot"></div>
			</section>
			<div class="split" id="split" role="separator" tabindex="0" aria-label="الفاصل بين السلة والأصناف" title="اسحب لتغيير المقاس — نقرتان للرجوع إلى الافتراضي"></div>
			<section class="cat" aria-label="الأصناف">
				<div class="cmd">
					<label class="field">${ico("scan", "md")}
						<input id="q" autocomplete="off" placeholder="${POS.mobile ? "ابحث أو امسح الباركود" : "امسح الباركود أو اكتب اسم الصنف"}" aria-label="بحث أو باركود">
						<span class="cmd__qty num" id="qtyChip"></span>
						${kbd("F2")}
					</label>
					<button class="pcheck" id="pcBtn" aria-pressed="false" title="فحص سعر بدون إضافة (Alt+F)">${ico("tag")}<span>فحص سعر</span></button>
					<div class="vsw" id="vItems" role="group" aria-label="عرض الأصناف"></div>
				</div>
				<div class="pcp" id="pcp" hidden></div>
				<div class="cats-w"><button class="cats__nav cats__nav--prev" data-nav="-1" tabindex="-1" aria-label="أقسام سابقة">${ico("chevronEnd")}</button><div class="cats" id="cats" role="tablist"></div><button class="cats__nav cats__nav--next" data-nav="1" tabindex="-1" aria-label="أقسام أخرى">${ico("chevronStart")}</button></div>
				<div class="grid" id="grid"></div>
			</section>
		</div>`;

		initSplit(el);
		const qi = el.querySelector("#q");
		qi.addEventListener("input", () => { const had = !!q; q = qi.value; hl = 0; renderGrid(); renderQtyChip(); if (had !== !!q) renderCats(); });
		qi.addEventListener("pointerdown", () => { qi.inputMode = "text"; });
		qi.addEventListener("blur", () => { if (matchMedia("(pointer: coarse)").matches) qi.inputMode = "none"; });
		qi.addEventListener("keydown", onSearchKey);
		el.querySelector("#cats").addEventListener("click", (e) => {
			const b = e.target.closest("[data-cat]");
			if (!b) return;
			cat = b.dataset.cat; q = ""; qi.value = ""; hl = 0;
			renderCats(); renderGrid(); focus();
		});
		el.querySelector("#grid").addEventListener("contextmenu", (e) => { const b = e.target.closest("[data-code]"); if (b) { e.preventDefault(); openInfo(byCode(b.dataset.code)); } });
		el.querySelector("#grid").addEventListener("click", (e) => {
			const b = e.target.closest("[data-code]");
			if (b && e.target.closest("[data-mdec]")) { const i = cart.lines.findIndex((l) => l.code === b.dataset.code); if (i >= 0) setQty(i, cart.lines[i].qty - 1); return; }
			if (b && b.getAttribute("aria-disabled") === "true") { add(byCode(b.dataset.code)); return; }
			if (b) { add(byCode(b.dataset.code), parseQty()); if (q) { q = ""; qi.value = ""; renderGrid(); renderQtyChip(); } focus(); }
		});
		el.querySelector("#lines").addEventListener("mousedown", (e) => { const r = e.target.closest("[data-i]"); wasSel = r && +r.dataset.i === cart.sel && e.detail < 2 ? cart.sel : (e.detail >= 2 ? wasSel : -1); });
		el.querySelector("#lines").addEventListener("click", (e) => {
			const row = e.target.closest("[data-i]");
			if (!row) return;
			const i = +row.dataset.i;
			const act = e.target.closest("[data-act]");
			const a = act && act.dataset.act;
			if (a === "opts") { cart.sel = i; renderTicket(); openLine(i); return; }
			if (a === "weigh") { cart.sel = i; openWeigh(byCode(cart.lines[i].code), i); return; }
			if (act) setQty(i, cart.lines[i].qty + (a === "inc" ? 1 : -1));
			else if (wasSel === i && e.detail >= 2) openLine(i);
			else selectLine(i);
			focus();
		});
		el.querySelector("#selbar").addEventListener("click", (e) => { if (e.target.closest("[data-opt]") && cart.lines[cart.sel]) openLine(cart.sel); });
		el.querySelector("#pcBtn").addEventListener("click", () => togglePrice());
		el.querySelector("#pcBtn").addEventListener("mousedown", (e) => e.preventDefault());
		el.querySelector("#cats").addEventListener("scroll", catsEdge, { passive: true });
		// أسهم الأقسام: تمرير صفحة نحو النهاية أو البداية (في RTL النهاية يساراً)
		el.querySelectorAll(".cats__nav").forEach((b) => {
			b.addEventListener("mousedown", (e) => e.preventDefault());
			b.addEventListener("click", () => { const c = el.querySelector("#cats"); c.scrollBy({ left: -(+b.dataset.nav) * c.clientWidth * 0.7, behavior: "smooth" }); focus(); });
		});
		// المسح يبقى في خانة البحث مهما نُقر في الفاتورة
		el.querySelector("#lines").addEventListener("click", (e) => { if (!e.target.closest("[data-i]")) focus(); });
		el.querySelector("#custBtn").addEventListener("click", openCustomer);
		el.querySelector("#tkMenu").addEventListener("click", openMore);
		el.querySelector("#vItems").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { setView("items", b.dataset.v); focus(); } });
		el.querySelector("#vCart").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { setView("cart", b.dataset.v); focus(); } });
		el.querySelector("#foot").addEventListener("click", (e) => {
			const b = e.target.closest("[data-do]");
			if (!b) return;
			({ pay: () => openPay(), exact: () => openPay(true), hold, disc: openDisc, clear: confirmClear })[b.dataset.do]();
		});
		renderViews(); renderCats(); renderTicket(); renderGrid();
		if (priceMode) { priceMode = false; togglePrice(true); }
		if (S.exchange_credit && S.exchange_credit.amount > 0) setTimeout(() => POS.toast(`رصيد العميل ${fmt(S.exchange_credit.amount)} ريال من المرتجع ${esc(S.exchange_credit.from)} — يظهر في الدفع`, "back"), 0);
		if (S.parked_notice) { S.parked_notice = false; setTimeout(() => POS.toast("حُفظت الفاتورة الحالية كمسودة", "pause"), 0); }
		focus();
	}
	// ===== الفاصل بين السلة والأصناف: يُحفظ كنسبة على هذا الجهاز، والحدود الدنيا في sale.css =====
	function initSplit(el) {
		const sale = el.querySelector(".sale"), h = el.querySelector("#split"), tk = el.querySelector(".tk");
		if (POS.mobile) return;
		const narrow = { matches: false }; // الجوال بلا فاصل
		const key = () => (narrow.matches ? ["--split-v", "pos.split_v"] : ["--split", "pos.split"]);
		const box = () => { const r = sale.getBoundingClientRect(), p = parseFloat(getComputedStyle(sale).paddingTop) || 0; return { right: r.right - p, bottom: r.bottom - p, w: r.width - 2 * p, h: r.height - 2 * p }; };
		// النسبة الفعلية بعد تطبيق الحدود
		const real = () => { const b = box(), t = tk.getBoundingClientRect(); return narrow.matches ? (t.height / b.h) * 100 : (t.width / b.w) * 100; };
		const aria = () => { h.setAttribute("aria-orientation", narrow.matches ? "horizontal" : "vertical"); h.setAttribute("aria-valuemin", 0); h.setAttribute("aria-valuemax", 100); h.setAttribute("aria-valuenow", Math.round(real())); };
		const set = (pct) => { sale.style.setProperty(key()[0], pct.toFixed(2) + "%"); aria(); };
		const save = () => { const k = key()[1], pct = real(); set(pct); try { LS.setItem(k, pct.toFixed(2)); } catch (e) { /* */ } };
		const reset = () => { const [v, k] = key(); sale.style.removeProperty(v); try { LS.removeItem(k); } catch (e) { /* */ } aria(); };
		[["--split", "pos.split"], ["--split-v", "pos.split_v"]].forEach(([v, k]) => { const n = parseFloat(LS.getItem(k)); if (n > 0 && n < 100) sale.style.setProperty(v, n + "%"); });

		let off = null, moved = false;
		h.addEventListener("pointerdown", (e) => {
			if (e.button) return;
			e.preventDefault();
			const t = tk.getBoundingClientRect();
			off = narrow.matches ? e.clientY - t.top : e.clientX - t.left; // فلا يقفز الفاصل عند أول لمسة
			moved = false;
			h.setPointerCapture(e.pointerId);
			h.classList.add("is-drag"); sale.classList.add("is-split");
		});
		h.addEventListener("pointermove", (e) => {
			if (off === null) return;
			moved = true;
			const b = box();
			set(Math.min(100, Math.max(0, narrow.matches ? ((b.bottom - (e.clientY - off)) / b.h) * 100 : ((b.right - (e.clientX - off)) / b.w) * 100)));
		});
		const end = () => {
			if (off === null) return;
			off = null;
			h.classList.remove("is-drag"); sale.classList.remove("is-split");
			if (moved) save();
			focus();
		};
		h.addEventListener("pointerup", end);
		h.addEventListener("pointercancel", end);
		h.addEventListener("dblclick", () => { reset(); focus(); });
		h.addEventListener("keydown", (e) => {
			const d = { ArrowLeft: 2, ArrowUp: 2, ArrowRight: -2, ArrowDown: -2 }[e.key];
			if (d) { e.preventDefault(); e.stopPropagation(); set(real() + d); save(); }
			else if (e.key === "Home") { e.preventDefault(); e.stopPropagation(); reset(); }
			else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); focus(); }
		});
		new ResizeObserver(() => {
			if (!sale.isConnected) return; // خرجنا من شاشة البيع
			catsEdge(); aria();
			// الإشعار يظهر فوق الأصناف، فلا يغطي أزرار الدفع
			const r = el.querySelector(".cat").getBoundingClientRect(), d = document.documentElement.style;
			if (r.width) { d.setProperty("--cat-w", r.width + "px"); d.setProperty("--cat-b", innerHeight - r.bottom + "px"); }
		}).observe(el.querySelector(".cat"));
	}
	// تلميح التمرير في الأقسام: القناع يختفي عند الوصول للنهاية أو إن لم يوجد تمرير
	function catsEdge() {
		const c = root && root.querySelector("#cats");
		if (!c) return;
		const end = Math.abs(c.scrollLeft) + c.clientWidth >= c.scrollWidth - 2;
		const start = Math.abs(c.scrollLeft) <= 2;
		c.classList.toggle("is-end", end);
		c.classList.toggle("is-start", start);
		const w = c.parentElement;
		if (w) { w.classList.toggle("has-next", !end); w.classList.toggle("has-prev", !start); }
	}

	// ===== فحص السعر: المسح يعرض السعر ولا يضيف شيئاً =====
	function togglePrice(on) {
		priceMode = on == null ? !priceMode : on;
		if (!root) return;
		const b = root.querySelector("#pcBtn"), f = root.querySelector(".cmd .field"), qi = root.querySelector("#q"), p = root.querySelector("#pcp");
		b.setAttribute("aria-pressed", priceMode); b.classList.toggle("is-on", priceMode);
		f.classList.toggle("is-check", priceMode);
		qi.placeholder = priceMode ? (POS.mobile ? "صنف لفحص سعره" : "امسح الصنف لفحص سعره") : POS.mobile ? "ابحث أو امسح الباركود" : "امسح الباركود أو اكتب اسم الصنف";
		if (!priceMode) { p.hidden = true; p.innerHTML = ""; }
		else { p.hidden = false; p.innerHTML = `<div class="pcp__idle">${ico("tag", "md")}<span><b>وضع فحص السعر</b><small>امسح الصنف لعرض سعره. لا يُضاف شيء للفاتورة.</small></span></div>`; }
		focus();
	}
	function showPrice(it) {
		const p = root.querySelector("#pcp");
		p.hidden = false;
		const units = it.uoms ? it.uoms.map((u) => `<span><b class="num">${fmt(u.price)}</b> ${esc(u.uom)}${u.factor > 1 ? ` <small class="num">× ${u.factor}</small>` : ""}</span>`).join("") : "";
		p.innerHTML = `<span class="pcp__pic">${pic(it, true)}</span>
			<div class="pcp__d"><b class="pcp__n">${esc(it.name)}</b>
				<div class="pcp__price"><b class="num">${fmt(it.price)}</b><span>ريال / ${esc(it.weighed ? "كغ" : it.uom)}</span></div>
				${units ? `<div class="pcp__u">${units}</div>` : ""}
				<span class="pcp__s ${it.stock <= 0 ? "t-dg" : it.stock <= 10 ? "t-wn" : ""}">الرصيد <b class="num">${it.stock}</b> ${esc(it.uom)}</span></div>
			<button class="btn" data-pcadd>${ico("plus2")}أضف للفاتورة</button>`;
		p.querySelector("[data-pcadd]").onclick = () => { togglePrice(false); add(it); focus(); };
		beep(true);
	}

	function renderCats() {
		if (POS.mobile) {
			const thumb = (c) => c.key === "all" ? ico("grid", "lg") : c.key === "quick" ? ico("bolt", "lg") : pic(D.items.find((i) => i.cat === c.key && i.image) || D.items.find((i) => i.cat === c.key) || D.items[0]).replace('loading="lazy" decoding="async"', 'decoding="sync"');
			root.querySelector("#cats").innerHTML = D.categories.map((c) => {
				const on = (q ? "all" : cat) === c.key;
				return `<button class="mcat${on ? " is-on" : ""}" data-cat="${c.key}" role="tab" aria-selected="${on}"><span class="mcat__pic">${thumb(c)}</span><span class="mcat__t">${c.label}</span></button>`;
			}).join("");
			catsEdge();
			return;
		}
		root.querySelector("#cats").innerHTML = D.categories
			.map((c) => {
				const n = c.key === "all" ? D.items.length : c.key === "quick" ? (D.quick_codes || []).length : D.items.filter((i) => i.cat === c.key).length;
				const on = (q ? "all" : cat) === c.key;
				return `<button class="chip${on ? " is-on" : ""}" data-cat="${c.key}" role="tab" aria-selected="${(q ? "all" : cat) === c.key}">${c.label}<small>${n}</small></button>`;
			})
			.join("");
		catsEdge();
	}

	function renderGrid() {
		if (!root) return;
		results = filtered();
		const g = root.querySelector("#grid");
		if (!results.length) {
			g.className = "lst lst--empty";
			g.innerHTML = `<div class="grid__empty">${ico("search", "lg")}<b>لا يوجد صنف بهذا الاسم</b><span>جرّب كلمة أقصر، أو امسح الباركود</span></div>`;
			return;
		}
		const inCart = {};
		cart.lines.forEach((l) => (inCart[l.code] = l.qty));
		const v = itemView();
		g.className = v === "list" ? "lst" : v === "small" ? "ims" : "imm";
		const neg = NEG_STOCK();
		const blocked = (it) => !neg && it.stock <= 0;
		const stockOf = (it) => {
			const out = blocked(it), low = !out && it.stock > 0 && it.stock <= 10;
			return out ? `<span class="it__stock is-out">نفد</span>` : low ? `<span class="it__stock is-low">باقي ${it.stock}</span>` : `<span class="it__stock">${it.stock} ${it.uom}</span>`;
		};
		const qBadge = (it) => (inCart[it.code] ? `<span class="it__inq num${it.code === bump ? " is-bump" : ""}">${qfmt(inCart[it.code])}</span>` : "");
		const isHl = (k) => q && k === hl;
		if (POS.mobile) {
			// بطاقة متجر: لمسة تضيف، وبعدها يظهر − العدد + في مكان زر الإضافة
			g.className = v === "list" ? "mgrid mgrid--list" : "mgrid";
			// زيادة العدد تغيّر البطاقة نفسها فقط، فلا تومض الصور ولا يتحرك التمرير
			const ctlOf = (it) => {
				const n = inCart[it.code];
				if (blocked(it)) return "";
				return n && !it.weighed
					? `<span class="mc__ctl mc__step"><button data-mdec aria-label="أنقص">${ico(n === 1 ? "trash" : "minus")}</button><b class="num${it.code === bump ? " is-bump" : ""}">${qfmt(n)}</b><button data-minc aria-label="زد">${ico("plus2")}</button></span>`
					: `<button class="mc__ctl mc__add" data-minc aria-label="أضف ${esc(it.name)}">${n ? `<b class="num">${qfmt(n)}</b>` : ico(it.weighed ? "scale" : "plus2", "md")}</button>`;
			};
			const sig = v + results.map((it) => it.code + (blocked(it) ? "x" : "")).join();
			if (g._sig === sig && g.querySelector(".mc")) {
				results.forEach((it, k) => {
					const c = g.children[k], n = String(inCart[it.code] || "");
					if (c.dataset.n === n) return;
					c.dataset.n = n; c.classList.toggle("is-in", !!n);
					const x = c.querySelector(".mc__ctl"); if (x) x.outerHTML = ctlOf(it);
				});
			} else {
				g._sig = sig;
				g.innerHTML = results.map((it) => {
					const n = inCart[it.code], off = blocked(it);
					return `<article class="mc${n ? " is-in" : ""}" data-code="${it.code}" data-n="${n || ""}" ${off ? 'aria-disabled="true"' : ""}>
						<span class="mc__img">${pic(it)}${off ? `<span class="mc__out">نفد</span>` : ""}</span>
						<span class="mc__name">${esc(it.name)}</span>
						<span class="mc__info"><span class="mc__price num">${fmt(it.price)}<small>ريال${it.weighed ? "/كغ" : ""}</small></span>${off ? "" : stockOf(it)}</span>
						${ctlOf(it)}</article>`;
				}).join("");
				g.scrollTop = 0;
			}
			bump = null;
			return;
		}
		if (v === "list") {
			g.innerHTML = `<div class="lst__head"><span>الصنف</span><span class="ta-e">المخزون</span><span class="ta-e">السعر</span><span class="ta-e">بالسلة</span></div>
				<div class="lst__body">${results.map((it, k) => `<button class="lr${isHl(k) ? " is-hl" : ""}" data-code="${it.code}" ${blocked(it) ? 'aria-disabled="true"' : ""}>
					<span class="lr__name"><span class="lr__pic">${pic(it)}</span><span class="lr__txt"><b>${esc(it.name)}</b><small class="num">${it.barcode || "رمز " + it.code}${it.weighed ? " · بالوزن" : ""}</small></span></span>${stockOf(it)}
					<span class="lr__price num">${fmt(it.price)}</span><span class="lr__q">${qBadge(it)}</span></button>`).join("")}</div>`;
		} else if (v === "small") {
			g.innerHTML = results.map((it, k) => `<button class="ism${isHl(k) ? " is-hl" : ""}" data-code="${it.code}" ${blocked(it) ? 'aria-disabled="true"' : ""} title="${esc(it.name)}${it.barcode ? " — " + it.barcode : ""}">
				<span class="ism__img">${pic(it)}</span>
				<span class="ism__txt"><span class="ism__name">${esc(it.name)}</span>
				<span class="it__row"><span class="it__price num">${fmt(it.price)}${it.weighed ? "<small>/كغ</small>" : ""}</span>${stockOf(it)}</span></span>${qBadge(it)}</button>`).join("");
		} else {
			g.innerHTML = results.map((it, k) => `<button class="imd${isHl(k) ? " is-hl" : ""}" data-code="${it.code}" ${blocked(it) ? 'aria-disabled="true"' : ""} title="${esc(it.name)}${it.barcode ? " — " + it.barcode : ""}">
				<span class="imd__img">${pic(it)}${qBadge(it)}${it.weighed ? `<span class="wbadge">بالوزن</span>` : ""}</span>
				<span class="imd__txt"><span class="imd__name">${esc(it.name)}</span>
				<span class="it__row"><span class="it__price num">${fmt(it.price)}${it.weighed ? "<small>/كغ</small>" : ""}</span>${stockOf(it)}</span></span></button>`).join("");
		}
		bump = null;
		const h = g.querySelector(".is-hl");
		if (h) h.scrollIntoView({ block: "nearest" });
	}

	function renderTicket() {
		if (!root) return;
		root.querySelector("#tkNo").textContent = cart.no;
		const c = cart.customer;
		const bal = on("show_customer_balance", true) && isNamed(c) && (c.balance > 0 || limitOf(c) || creditOf(c) > 0);
		const balTxt = c.balance > 0 || limitOf(c) ? debtLine(c) : `رصيد له ${fmt(creditOf(c))}`;
		root.querySelector("#custBtn").innerHTML = `${ico("user")}<span class="tk__cust-t"><span>${esc(c.name)}</span>${bal ? `<small class="num">${balTxt}</small>` : ""}</span>${kbd("F6", "kbd--on-dark")}`;
		root.querySelector("#custBtn").classList.toggle("has-debt", bal);
		const L = root.querySelector("#lines");
		if (!cart.lines.length) {
			L.innerHTML = `<div class="tk__empty">${ico("scan", "lg")}<b>الفاتورة فارغة</b><p>امسح الباركود الآن، أو اضغط على صنف من القائمة.</p>
				<button class="tk__go" data-go>${ico("search")}<span>خانة البحث جاهزة للمسح</span>${kbd("F2")}</button>
				<small>اكتب «3*حليب» لإضافة 3 حبات مرة واحدة</small></div>`;
		} else {
			const tags = (l) => `${l.disc ? `<span class="ln__disc">خصم ${l.disc}٪</span>` : ""}${l.price !== l.base ? `<span class="ln__disc">سعر معدّل</span>` : ""}${l.note ? `<span class="ln__note">${ico("note", "xs")}${esc(l.note)}</span>` : ""}`;
			const qtyCtl = (l) => l.weighed
				? `<span class="step"><button data-act="weigh" aria-label="وزن جديد" title="وزن جديد">${ico("scale")}</button><b class="num step__w">${qfmt(l.qty)}</b></span>`
				: `<span class="step"><button data-act="dec" ${l.qty === 1 ? 'class="is-del" aria-label="احذف السطر"' : 'aria-label="أنقص"'}>${ico(l.qty === 1 ? "trash" : "minus")}</button><b class="num">${qfmt(l.qty)}</b><button data-act="inc" aria-label="زد">${ico("plus2")}</button></span>`;
			if (cartView() === "table") {
				L.innerHTML = `<div class="tk__cols"><span>الصنف</span><span class="ta-c">الكمية</span><span class="ta-e">المجموع</span></div>` + cart.lines
					.map((l, i) => `<div class="lc${i === cart.sel ? " is-sel" : ""}${l.code === lastAdded && i === cart.sel ? " is-new" : ""}" data-i="${i}" role="option" aria-selected="${i === cart.sel}">
						<span class="lc__n" title="${esc(l.name)}"><b>${esc(l.name)}</b><small><span class="lc__m"><span class="num">${fmt(l.price)}</span> × ${qfmt(l.qty)} ${esc(l.uom)}</span>${tags(l)}</small></span>
						${qtyCtl(l)}<span class="lc__t num">${fmt(lt(l))}</span></div>`)
					.join("");
			} else {
				L.innerHTML = cart.lines
					.map((l, i) => { const it = byCode(l.code) || { code: "0", short: l.name }; return `<div class="ln${i === cart.sel ? " is-sel" : ""}${l.code === lastAdded && i === cart.sel ? " is-new" : ""}" data-i="${i}" role="option" aria-selected="${i === cart.sel}">
						<span class="ln__pic">${pic(it).replace('loading="lazy" decoding="async"', 'decoding="sync"')}</span>
						<span class="ln__name">${esc(l.name)}</span>
						<span class="ln__total num">${fmt(lt(l))}</span>
						<span class="ln__meta"><span class="lc__m"><span class="num">${fmt(l.price)}</span> × ${qfmt(l.qty)} ${esc(l.uom)}</span>${tags(l)}</span>
						<span class="ln__ctl">${qtyCtl(l)}</span>
					</div>`; })
					.join("");
			}
			const s = L.querySelector(".is-sel");
			if (s) s.scrollIntoView({ block: "nearest" });
		}
		lastAdded = null;
		document.dispatchEvent(new CustomEvent("pos:cart", { detail: { count: count(), lines: cart.lines.length, total: total() } }));
		renderSelbar();
		broadcast();
		persist();
		const empty = !cart.lines.length, d = discAmt();
		root.querySelector("#foot").innerHTML = `
			<div class="tk__sums"><span class="num">${count()} ${count() === 1 ? "قطعة" : "قطع"} · ${cart.lines.length} ${cart.lines.length === 1 ? "صنف" : "أصناف"}</span><span class="tk__sum">المجموع <b class="num">${fmt(sub())}</b></span><span class="tk__sum${d ? " is-disc" : " is-zero"}">${cart.disc && cart.disc.code ? "كوبون " + esc(cart.disc.code) : "الخصم"} <b class="num">${d ? "− " + fmt(d) : "0"}</b></span></div>
			<div class="tk__acts">
				<button class="tk__act" data-do="hold" ${empty ? "disabled" : ""} title="حفظ كمسودة (F9)">${ico("pause")}مسودة${kbd("F9", "kbd--on-dark")}</button>
				<button class="tk__act" data-do="disc" ${empty ? "disabled" : ""}>${ico("tag")}خصم${kbd("F4", "kbd--on-dark")}</button>
				<button class="tk__act" data-do="clear" ${empty ? "disabled" : ""}>${ico("trash")}إلغاء</button>
			</div>
			<div class="tk__payrow">
				<button class="pay" data-do="pay" ${empty ? "disabled" : ""}><span class="pay__l">ادفع${kbd("F8", "kbd--on-accent kbd--keep")}</span><span class="pay__r"><b class="num">${empty ? "0" : fmt(total())}</b><small>ريال</small></span></button>
				<button class="pay-x" data-do="exact" ${empty ? "disabled" : ""} title="نقداً بالمبلغ نفسه — يُتم البيع فوراً (F12)">${ico("cash")}<span>نقداً بالضبط</span></button>
			</div>`;
	}

	// شريط ثابت تحت السطور: تعديل السطر المختار — مكان واحد دائماً، ولا يحرّك السطور
	function renderSelbar() {
		const b = root && root.querySelector("#selbar");
		if (!b) return;
		const l = cart.lines[cart.sel];
		b.hidden = !l;
		b.innerHTML = l ? `<button class="ln__opt" data-opt title="تعديل السطر: الكمية والسعر والخصم والملاحظة (Alt+S)">${PEN}<span>تعديل السطر</span><small>${esc(l.name)}</small>${kbd("Alt+S")}</button>` : "";
	}
	let wasSel = -1; // السطر المختار قبل النقرة — نقرتان على سطر غير مختار لا تفتحان الخيارات
	function selectLine(i) {
		cart.sel = i;
		root.querySelectorAll("#lines [data-i]").forEach((r) => { const on = +r.dataset.i === i; r.classList.toggle("is-sel", on); r.setAttribute("aria-selected", on); });
		const s = root.querySelector("#lines .is-sel");
		if (s) s.scrollIntoView({ block: "nearest" });
		renderSelbar();
		persist();
	}
	// التركيز دائماً في البحث حتى يعمل قارئ الباركود — في اللمس بدون فتح لوحة المفاتيح
	function focus() {
		const qi = root && root.querySelector("#q");
		if (!qi) return;
		if (POS.mobile) { if (document.activeElement !== qi) qi.inputMode = "none"; if (document.documentElement.dataset.cart === "open") return; }
		else if (matchMedia("(pointer: coarse)").matches && document.activeElement !== qi) qi.inputMode = "none";
		qi.focus({ preventScroll: true });
	}
	// بعد إغلاق أي نافذة: Chrome يُظهر الحقل مركّزاً لكنه لا يستقبل المفاتيح — نزيل التركيز ثم نعيده في الدورة التالية
	function refocus() {
		const qi = root && root.querySelector("#q");
		if (!qi) return;
		qi.blur();
		setTimeout(() => { if (!document.querySelector("dialog[open]") && document.getElementById("lock").hidden) focus(); }, 0);
	}
	const alt = (e, en, ar) => e.altKey && !e.ctrlKey && (e.code === "Key" + en.toUpperCase() || e.key === en || e.key === en.toUpperCase() || e.key === ar);

	// ===== المفاتيح =====
	function onSearchKey(e) {
		const empty = !q;
		// Enter على بحث فارغ لا يفتح الدفع — الدفع بـ F8 أو زر «ادفع» فقط
		if (e.key === "Enter") { e.preventDefault(); if (q) submitSearch(); return; }
		if (e.key === "Escape") { e.preventDefault(); if (priceMode && !q) { togglePrice(false); return; } q = ""; e.target.value = ""; hl = 0; renderGrid(); renderQtyChip(); return; }
		if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			const d = e.key === "ArrowDown" ? 1 : -1;
			if (!empty) { hl = Math.max(0, Math.min(results.length - 1, hl + d)); renderGrid(); }
			else if (cart.lines.length) selectLine(Math.max(0, Math.min(cart.lines.length - 1, (cart.sel < 0 ? cart.lines.length : cart.sel) + d)));
			return;
		}
		if (!empty) return;
		if (e.key === "?" || e.key === "؟") { e.preventDefault(); document.getElementById("keysBtn").click(); return; }
		// «=» يبقى للكتابة: ‎=1200‎ ثم Enter يغيّر سعر السطر (إن سمحت الإعدادات)
		if (e.key === "+") { e.preventDefault(); setQty(cart.sel, (cart.lines[cart.sel] || {}).qty + 1); return; }
		if (e.key === "-") { e.preventDefault(); if (cart.lines[cart.sel]) setQty(cart.sel, cart.lines[cart.sel].qty - 1); return; }
		if (e.key === "Delete") { e.preventDefault(); remove(cart.sel); }
	}

	function topDialog() { const all = document.querySelectorAll("dialog[open]"); return all[all.length - 1] || null; }
	function onKey(e) {
		const open = topDialog();
		// مسح باركود والنافذة مفتوحة: النافذة تقرر (الدفع، تم البيع، الميزان، غير معرّف، المعلومات)
		if (open && open._scan && e.key === "Enter" && isScan(e)) { e.preventDefault(); const code = scanHit.code; undoBurst(); scanHit = null; open._scan(code); return true; }
		if (open && open._onKey) return open._onKey(e);
		if (open) return false;
		if (alt(e, "v", "ر")) { e.preventDefault(); cycle("items"); return true; }
		if (alt(e, "c", "ؤ")) { e.preventDefault(); cycle("cart"); return true; }
		if (alt(e, "s", "س")) { e.preventDefault(); if (cart.lines[cart.sel]) openLine(cart.sel); return true; }
		if (alt(e, "f", "ب")) { e.preventDefault(); togglePrice(); return true; }
		if (alt(e, "p", "ح")) { e.preventDefault(); reprintLast(); return true; }
		if (alt(e, "n", "ى")) { e.preventDefault(); openCustomer(true); return true; }
		if (alt(e, "i", "ه")) { e.preventDefault(); const it = q ? results[hl] : cart.lines[cart.sel] && byCode(cart.lines[cart.sel].code); if (it) openInfo(it); else POS.toast("اختر صنفاً أولاً", "info"); return true; }
		const map = { F2: focus, F4: () => cart.lines.length && openDisc(), F6: openCustomer, F8: () => cart.lines.length && openPay(), F9: hold, F12: () => cart.lines.length && openPay(true) };
		if (map[e.key]) { e.preventDefault(); map[e.key](); return true; }
		if (e.key === "Escape" && priceMode && e.target.id !== "q") { e.preventDefault(); togglePrice(false); return true; }
		// أي حرف يُكتب خارج البحث يذهب للبحث (قارئ الباركود يعمل من أي مكان)
		if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && !e.target.matches("input")) {
			focus();
			const qi = root.querySelector("#q");
			if (qi && document.activeElement === qi && e.target !== qi) { e.preventDefault(); qi.value += e.key; qi.dispatchEvent(new Event("input")); }
		}
		if (e.key === "Enter" && !e.target.matches("input, button") && q) { e.preventDefault(); submitSearch(); return true; }
		return false;
	}

	// ===== نافذة مساعدة =====
	function dialog(cls, html, onKey) {
		const d = document.createElement("dialog");
		d.className = `dlg ${cls}`;
		d.innerHTML = html;
		d._onKey = onKey;
		document.body.appendChild(d);
		d.addEventListener("close", () => { d.remove(); refocus(); });
		d.addEventListener("cancel", (e) => { e.preventDefault(); d.close(); });
		d.showModal();
		return d;
	}
	// تأكيد بسيط: Enter نعم، Esc لا
	function confirmBox(title, msg, yesLabel, yes) {
		const d = dialog("sm-dlg sd-confirm", `<div class="dlg__head"><h2 class="dlg__title">${ico("warn", "md")}${title}</h2></div>
			<div class="dlg__body"><p class="disc__scope">${msg}</p></div>
			<div class="dlg__foot"><button class="btn sd-push" data-no>رجوع ${kbd("Esc")}</button><button class="btn btn--pri sd-ok" data-yes>${yesLabel} ${kbd("Enter", "kbd--on-dark")}</button></div>`,
			(e) => { if (e.key === "Enter") { e.preventDefault(); go(); return true; } return false; });
		const go = () => { d.close(); yes(); };
		d.querySelector("[data-yes]").onclick = go;
		d.querySelector("[data-no]").onclick = () => d.close();
		d.querySelector("[data-yes]").focus();
		return d;
	}

	// إلغاء الفاتورة: سطر واحد فوراً مع تراجع، وسطران فأكثر بتأكيد بسيط
	function confirmClear() {
		if (!cart.lines.length) return;
		if (cart.lines.length < 2) {
			const snap = JSON.parse(JSON.stringify(cart));
			newInvoice();
			POS.toast("أُلغيت الفاتورة", "trash", { label: "تراجع", fn: () => { if (cart.lines.length) return; Object.assign(cart, snap); cart.customer = custOf(snap.customer); S.next_no--; renderTicket(); renderGrid(); focus(); } });
			return;
		}
		confirmBox(`إلغاء الفاتورة ${esc(cart.no)}`, `${cart.lines.length} أصناف بمبلغ <b class="num">${fmt(total())}</b> ريال. تُحذف كل السطور.`, "نعم، ألغِ الفاتورة", () => { newInvoice(); POS.toast("أُلغيت الفاتورة", "trash"); });
	}

	function openCustomer(direct) {
		let hlc = 0, list = D.customers.slice();
		const d = dialog("sm-dlg cust-dlg", `<div class="dlg__head"><h2 class="dlg__title">العميل</h2><button class="btn btn--ghost btn--icon" data-x aria-label="إغلاق">${ico("x")}</button></div>
			<div class="dlg__body"><label class="field">${ico("search")}<input id="cq" placeholder="الاسم أو رقم الجوال" autocomplete="off"></label><div class="cl" id="cl"></div></div>
			<div class="dlg__foot"><button class="btn btn--ghost" data-new>${ico("plus")}عميل جديد ${kbd("Alt+N")}</button><span class="panel__note sd-push">↑ ↓ للتنقل · Enter للاختيار</span></div>`,
			(e) => {
				if (alt(e, "n", "ى")) { e.preventDefault(); d.querySelector("[data-new]").click(); return true; }
				if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); hlc = Math.max(0, Math.min(list.length - 1, hlc + (e.key === "ArrowDown" ? 1 : -1))); draw(); return true; }
				if (e.key === "Enter") { e.preventDefault(); pick(list[hlc]); return true; }
				return false;
			});
		const draw = () => {
			d.querySelector("#cl").innerHTML = list.length ? list.map((c, k) => `<button class="cl__row${k === hlc ? " is-hl" : ""}" data-k="${k}">
				<span class="who__av">${c.id === "walkin" ? ico("user") : esc(c.name.trim()[0])}</span>
				<div><b>${esc(c.name)}</b><small class="num">${c.phone || "بدون اسم أو رقم"}${limitOf(c) ? ` · حد الائتمان ${fmt(limitOf(c))}` : ""}</small></div>
				${c.balance > 0 ? `<span class="badge badge--wn">عليه ${fmt(c.balance)}</span>` : (c.credit_sources || []).some((x) => x.amount > 0) ? `<span class="badge badge--ok">رصيد له ${fmt(creditOf(c))}</span>` : c.points && on("enable_loyalty_program", true) ? `<span class="badge badge--pri">${fmt(c.points)} نقطة</span>` : ""}
			</button>`).join("") : `<div class="grid__empty"><b>لم نجد عميلاً بهذا الاسم</b><span>أضفه كعميل جديد</span></div>`;
		};
		const pick = (c) => { if (!c) return; cart.customer = c; d.close(); renderTicket(); };
		d.querySelector("#cq").addEventListener("input", (e) => { const t = norm(e.target.value).replace(/\s/g, ""); list = D.customers.filter((c) => c.name.includes(e.target.value.trim()) || c.phone.replace(/\s/g, "").includes(t)); hlc = 0; draw(); });
		d.querySelector("#cl").addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) pick(list[+b.dataset.k]); });
		d.querySelector("[data-x]").onclick = () => d.close();
		d.querySelector("[data-new]").onclick = () => {
			const v = d.querySelector("#cq").value.trim();
			const isPhone = /^[\d\s٠-٩]+$/.test(v);
			d.querySelector(".dlg__title").textContent = "عميل جديد";
			d.querySelector(".dlg__body").innerHTML = `<div class="sd-grid nc"><label class="lf"><span class="sd-l">اسم العميل</span><span class="field"><input id="ncn" value="${isPhone ? "" : esc(v)}" placeholder="الاسم كما يعرفه المحل"></span></label>
				<label class="lf"><span class="sd-l">رقم الجوال</span><span class="field"><input id="ncp" class="num sd-ltr" inputmode="tel" value="${isPhone ? esc(v) : ""}" placeholder="77x xxx xxx"></span></label></div>`;
			d.querySelector(".dlg__foot").innerHTML = `<button class="btn sd-push" data-x>رجوع ${kbd("Esc")}</button><button class="btn btn--pri sd-ok" data-save>${ico("tick")}احفظ واختر ${kbd("Enter", "kbd--on-dark")}</button>`;
			const save = () => { const n = d.querySelector("#ncn").value.trim(); if (!n) { d.querySelector("#ncn").focus(); POS.toast("اكتب اسم العميل", "warn"); return; } const c = { id: "C-" + (100 + D.customers.length), name: n, phone: d.querySelector("#ncp").value.trim(), balance: 0, points: 0 }; D.customers.push(c); pick(c); POS.toast("أُضيف العميل", "user"); };
			d.querySelector("[data-save]").onclick = save; d.querySelector("[data-x]").onclick = () => d.close();
			d._onKey = (e) => { if (e.key === "Enter") { e.preventDefault(); save(); return true; } return false; };
			d.querySelector(isPhone || !v ? "#ncn" : "#ncp").focus();
		};
		draw();
		if (direct === true) d.querySelector("[data-new]").click();
		else d.querySelector("#cq").focus();
	}

	// خصم الفاتورة (additional discount) إن سمحت allow_user_to_edit_additional_discount، والكوبون (POS Coupon) دائماً
	function openDisc() {
		const TYPES = BILL_DISC() ? ["pct", "amt", "coupon"] : ["coupon"];
		const LBL = { pct: "نسبة ٪", amt: "مبلغ", coupon: "كوبون" };
		let type = cart.disc ? (cart.disc.code ? "coupon" : cart.disc.type) : TYPES[0];
		if (!TYPES.includes(type)) type = "coupon";
		const max = MAX_DISC();
		const d = dialog("sm-dlg disc-dlg", `<div class="dlg__head"><h2 class="dlg__title">${BILL_DISC() ? "خصم على الفاتورة" : "كوبون"}</h2><button class="btn btn--ghost btn--icon" data-x aria-label="إغلاق">${ico("x")}</button></div>
			${TYPES.length > 1 ? `<div class="sd-tabs"><div class="seg" id="seg" role="tablist" title="Tab أو Alt+1..3 للتبديل">${TYPES.map((t, k) => `<button data-t="${t}" role="tab">${LBL[t]} ${kbd("Alt+" + (k + 1))}</button>`).join("")}</div></div>` : `<div id="seg" hidden></div>`}
			<div class="dlg__body sd-grid disc">
				<label class="lf"><span class="sd-l">قيمة الخصم<small>المجموع <b class="num">${fmt(sub())}</b> ريال</small></span>
					<span class="field disc__field"><input id="dv" inputmode="decimal" autocomplete="off" value="${cart.disc ? (cart.disc.code || cart.disc.value) : ""}" placeholder="0" aria-label="قيمة الخصم"><small id="du"></small></span></label>
				<div class="lf"><span class="sd-l">اختيار سريع${BILL_DISC() && max ? `<small>الحد الأقصى <span class="num">${max}</span>٪</small>` : ""}</span><div class="disc__quick" id="dq"></div></div>
				${BILL_DISC() ? "" : `<p class="disc__scope sd-wide">خصم الفاتورة اليدوي غير مفعّل في إعدادات نقطة البيع.</p>`}
			</div>
			<div class="dlg__foot"><button class="btn btn--ghost" data-rm>${ico("trash")}بدون خصم</button><button class="btn sd-push" data-x>رجوع ${kbd("Esc")}</button><button class="btn btn--pri sd-ok" data-ok>طبّق ${kbd("Enter", "kbd--on-dark")}</button></div>`,
			(e) => {
				if (e.key === "Enter") { e.preventDefault(); ok(); return true; }
				if (e.altKey && /^[1-3]$/.test(norm(e.key)) && TYPES[+norm(e.key) - 1]) { e.preventDefault(); setType(TYPES[+norm(e.key) - 1]); return true; }
				if (e.key === "Tab" && e.target.id === "dv" && TYPES.length > 1) { e.preventDefault(); setType(TYPES[(TYPES.indexOf(type) + (e.shiftKey ? TYPES.length - 1 : 1)) % TYPES.length]); return true; }
				return false;
			});
		const v = d.querySelector("#dv");
		const setType = (t) => { if (t === type) return; type = t; v.value = ""; draw(); v.focus(); };
		const quick = () => (type === "pct" ? [5, 10, 15].filter((x) => !max || x <= max) : [100, 500, 1000].filter((x) => !max || x <= (sub() * max) / 100));
		const draw = () => {
			d.querySelectorAll("#seg button").forEach((b) => b.classList.toggle("is-on", b.dataset.t === type));
			d.querySelector("#du").textContent = type === "pct" ? "٪" : type === "amt" ? "ريال" : "";
			v.style.direction = type === "coupon" ? "ltr" : ""; v.placeholder = type === "coupon" ? "اكتب أو امسح رمز الكوبون" : "0";
			v.inputMode = type === "coupon" ? "text" : "decimal";
			d.querySelector("#dq").innerHTML = type === "coupon" ? `<span class="panel__note">جرّب: <b class="num">GHALLA10</b> خصم ١٠٪ · <b class="num">WELCOME500</b> خصم ٥٠٠ ريال</span>` : quick().map((x) => `<button class="btn disc__q num" data-v="${x}">${type === "pct" ? x + "٪" : fmt(x)}</button>`).join("");
		};
		const ok = () => {
			if (type === "coupon") {
				const C = { GHALLA10: { type: "pct", value: 10 }, WELCOME500: { type: "amt", value: 500 } };
				const c = C[v.value.trim().toUpperCase()];
				if (!v.value.trim()) { cart.disc = null; d.close(); renderTicket(); return; }
				if (!c) { beep(false); POS.toast("الكوبون غير صحيح أو منتهي", "warn"); v.select(); return; }
				cart.disc = Object.assign({ code: v.value.trim().toUpperCase() }, c); d.close(); renderTicket(); POS.toast("طُبّق الكوبون", "gift"); return;
			}
			const val = parseFloat(norm(v.value));
			if (!(val > 0)) { cart.disc = null; d.close(); renderTicket(); return; }
			const pct = type === "pct" ? val : (sub() ? (val / sub()) * 100 : 0);
			// max_discount_allowed حد ثابت — لا تجاوز
			if (max && pct > max + 1e-9) { beep(false); POS.toast(discMsg(), "warn"); v.select(); return; }
			cart.disc = { type, value: val };
			d.close(); renderTicket();
		};
		if (TYPES.length > 1) d.querySelector("#seg").onclick = (e) => { const b = e.target.closest("[data-t]"); if (b) setType(b.dataset.t); };
		d.querySelector("#dq").onclick = (e) => { const b = e.target.closest("[data-v]"); if (b) { v.value = b.dataset.v; ok(); } };
		d.querySelector("[data-rm]").onclick = () => { cart.disc = null; d.close(); renderTicket(); };
		d.querySelector("[data-ok]").onclick = ok;
		d.querySelectorAll("[data-x]").forEach((b) => (b.onclick = () => d.close()));
		draw(); v.focus(); v.select();
	}

	// ===== الطباعة: print_receipt_on_order_complete للطباعة التلقائية، وallow_print_last_invoice لإعادة طباعة آخر فاتورة =====
	function printReceipt(no, copy) {
		POS.toast(copy ? `نسخة مكررة — ${esc(no)}` : "أُرسلت للطابعة", "print");
	}
	function reprintLast() {
		if (!on("allow_print_last_invoice", true)) { POS.toast("إعادة طباعة آخر فاتورة غير مفعّلة في إعدادات نقطة البيع", "info"); return; }
		const last = (S.done_invoices || [])[0];
		if (!last) { POS.toast("لا توجد فاتورة مطبوعة بعد", "info"); return; }
		printReceipt(last.no, true);
	}

	function openMore() {
		const last = (S.done_invoices || [])[0];
		const canLast = on("allow_print_last_invoice", true);
		const d = dialog("sm-dlg more-dlg", `<div class="dlg__head"><h2 class="dlg__title">إجراءات الفاتورة</h2><button class="btn btn--ghost btn--icon" data-x aria-label="إغلاق">${ico("x")}</button></div>
			<div class="dlg__body more">
				<button class="more__b" data-a="debt"><span class="more__i">${ico("receipt", "md")}</span><span><b>سند قبض</b><small>عميل يسدد من حسابه (Payment Entry)</small></span></button>
				${canLast ? `<button class="more__b" data-a="last" ${last ? "" : "disabled"}><span class="more__i">${ico("print", "md")}</span><span><b>إعادة طباعة آخر فاتورة</b><small class="num">${last ? esc(last.no) + " · " + fmt(last.total) + " · Alt+P" : "لا توجد فاتورة بعد"}</small></span></button>` : ""}
			</div>`, () => false);
		d.addEventListener("click", (e) => {
			const b = e.target.closest("button"); if (!b) return;
			const a = b.dataset.a;
			if (b.hasAttribute("data-x")) return d.close();
			d.close();
			if (a === "debt") openDebt();
			if (a === "last") printReceipt(last.no, true);
		});
	}

	// ===== سند قبض (Payment Entry — Receive): العميل يسدد من رصيده المستحق =====
	function openDebt() {
		const list = D.customers.filter((c) => c.balance > 0);
		if (!list.length) { POS.toast("لا يوجد عملاء عليهم رصيد مستحق", "info"); return; }
		const MS = payModes();
		let ci = Math.max(0, list.indexOf(cart.customer)), mi = Math.max(0, MS.findIndex((m) => m.default)), ref = "";
		const d = dialog("sm-dlg debt-dlg", `<div class="dlg__head"><h2 class="dlg__title">سند قبض</h2><button class="btn btn--ghost btn--icon" data-x aria-label="إغلاق">${ico("x")}</button></div>
			<div class="dlg__body sd-grid debt">
				<label class="lf sd-wide"><span class="sd-l">العميل</span><span class="field"><select id="dc">${list.map((c, k) => `<option value="${k}" ${k === ci ? "selected" : ""}>${esc(c.name)} — عليه ${fmt(c.balance)}</option>`).join("")}</select></span></label>
				<div class="lf sd-wide"><span class="sd-l">طريقة الدفع</span><div class="seg seg--wrap" id="dm">${MS.map((m, n) => `<button data-m="${n}" class="${n === mi ? "is-on" : ""}">${ico(m.icon)}${esc(m.label)}${n < 9 ? " " + kbd("Alt+" + (n + 1)) : ""}</button>`).join("")}</div></div>
				<label class="lf debt__a"><span class="sd-l">المبلغ</span><span class="field debt__amt"><input id="da" class="num sd-ltr" inputmode="decimal" autocomplete="off" placeholder="0"><small>ريال</small></span></label>
				<label class="lf" id="drw"><span class="sd-l">رقم العملية</span><span class="field"><input id="dr" class="num sd-ltr" autocomplete="off" placeholder="رقم العملية من المحفظة"></span></label>
				<p class="panel__note sd-wide" id="dn"></p>
			</div>
			<div class="dlg__foot"><button class="btn sd-push" data-x>رجوع ${kbd("Esc")}</button><button class="btn btn--pri sd-ok" data-ok>${ico("tick")}سجّل سند القبض ${kbd("Enter", "kbd--on-dark")}</button></div>`,
			(e) => {
				if (e.key === "Enter") { e.preventDefault(); ok(); return true; }
				if (e.altKey && /^[1-9]$/.test(norm(e.key)) && MS[+norm(e.key) - 1]) { e.preventDefault(); setM(+norm(e.key) - 1); return true; }
				return false;
			});
		const a = d.querySelector("#da"), r = d.querySelector("#dr");
		const needRef = () => !!MS[mi].ref_required;
		const note = () => { const c = list[ci], v = Math.round(parseFloat(norm(a.value)) || 0); d.querySelector("#dn").textContent = `عليه ${fmt(c.balance)} · بعد السداد ${fmt(Math.max(0, c.balance - v))}`; };
		const setM = (k) => { mi = k; d.querySelectorAll("#dm button").forEach((b) => b.classList.toggle("is-on", +b.dataset.m === k)); const rw = d.querySelector("#drw"); rw.style.display = !needRef() && MS[mi].type !== "Bank" ? "none" : ""; rw.querySelector("span").textContent = needRef() ? "رقم العملية" : "رقم المرجع"; r.placeholder = needRef() ? "رقم العملية من المحفظة (إلزامي)" : "اختياري"; if (!needRef() && MS[mi].type !== "Bank") r.value = ""; (needRef() ? r : a).focus(); };
		const ok = () => {
			const c = list[ci], v = Math.round(parseFloat(norm(a.value)) || 0), m = MS[mi];
			if (!(v > 0)) { a.focus(); POS.toast("اكتب المبلغ", "warn"); return; }
			if (v > c.balance) { a.select(); POS.toast(`المبلغ أكبر من المستحق (${fmt(c.balance)})`, "warn"); return; }
			if (needRef() && !r.value.trim()) { r.focus(); POS.toast(`رقم العملية مطلوب لـ ${esc(m.label)}`, "warn"); return; }
			c.balance -= v;
			S.debt_payments.push({ doctype: "Payment Entry", payment_type: "Receive", at: now2(), customer: c.name, id: c.id, amount: v, method: m.type === "Cash" ? "cash" : m.key, mode_of_payment: m.mode_of_payment || m.label, reference_no: r.value.trim(), by: D.cashier.name });
			d.close(); renderTicket();
			POS.toast(`سند قبض ${fmt(v)} من ${esc(c.name)} — الباقي عليه ${fmt(c.balance)}`, "tick");
		};
		d.querySelector("#dc").onchange = (e) => { ci = +e.target.value; note(); a.focus(); };
		d.querySelector("#dm").onclick = (e) => { const b = e.target.closest("[data-m]"); if (b) setM(+b.dataset.m); };
		a.addEventListener("input", note);
		d.querySelector("[data-ok]").onclick = ok;
		d.querySelectorAll("[data-x]").forEach((b) => (b.onclick = () => d.close()));
		setM(mi); note(); a.focus();
	}

	// ===== خيارات السطر: الكمية، الوحدة، السعر، خصم السطر، ملاحظة =====
	function openLine(i) {
		const l = cart.lines[i];
		if (!l) return;
		const it = byCode(l.code) || {};
		const st = { qty: l.qty, uom: l.uom, price: l.price, disc: l.disc || 0, note: l.note || "" };
		const d = dialog("line-dlg ln2", `<div class="dlg__head ln2-head"><span class="ln2-pic">${pic(it, true)}</span><div class="ln2-t"><h2 class="dlg__title">${esc(l.name)}</h2><span class="num">${it.barcode || it.code}${it.brand ? ` · ${esc(it.brand)}` : ""}</span></div><button class="btn btn--ghost btn--icon" data-x aria-label="إغلاق">${ico("x")}</button></div>
			<div class="ln2-body" id="lb"></div>
			<div class="ln2-total"><span>مجموع السطر <small class="num" id="ln-calc"></small></span><b class="num"><span id="ln-sum"></span><small>ريال</small></b></div>
			<div class="dlg__foot ln2-foot"><button class="btn btn--ghost ln2-del" data-del>${ico("trash")}احذف السطر</button><button class="btn" data-x>رجوع ${kbd("Esc")}</button><button class="btn btn--pri ln2-ok" data-ok>${ico("tick")}حفظ ${kbd("Enter", "kbd--on-dark")}</button></div>`,
			(e) => {
				if (e.key === "Enter" && e.target.id !== "ln-note") { e.preventDefault(); save(); return true; }
				if (e.target.id === "ln-note" || e.ctrlKey || e.metaKey) return false;
				// P: السعر · D: الخصم · U: تبديل الوحدة · ← → على أزرار الوحدة
				if ((e.code === "KeyP" || /^[pPح]$/.test(e.key)) && d.querySelector("#ln-price")) { e.preventDefault(); const p = d.querySelector("#ln-price"); p.focus(); p.select(); return true; }
				if ((e.code === "KeyD" || /^[dDي]$/.test(e.key)) && d.querySelector("#ln-disc")) { e.preventDefault(); const x = d.querySelector("#ln-disc"); x.focus(); x.select(); return true; }
				if (e.code === "KeyU" || /^[uUع]$/.test(e.key)) { e.preventDefault(); cycleUom(1); return true; }
				if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && e.target.dataset && e.target.dataset.u) { e.preventDefault(); cycleUom(e.key === "ArrowLeft" ? 1 : -1); return true; }
				return false;
			});
		const cycleUom = (dir) => {
			if (!it.uoms) { POS.toast("لهذا الصنف وحدة واحدة", "info"); return; }
			const k = it.uoms.findIndex((u) => u.uom === st.uom);
			const u = it.uoms[(k + dir + it.uoms.length) % it.uoms.length];
			st.uom = u.uom; st.price = u.price; draw();
			const b = d.querySelector(`#ln-uom [data-u="${CSS.escape(u.uom)}"]`); if (b) b.focus();
		};
		const draw = () => {
			const uoms = it.uoms || null;
			// نموذج من عمودين: العنوان فوق الحقل، كل الحقول بنفس الارتفاع والحواف
			const f = (label, ctl, hint, wide) => `<div class="ln2-f${wide ? " ln2-f--wide" : ""}"><span class="ln2-l"><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}</span>${ctl}</div>`;
			const unit = l.weighed ? "كغ" : st.uom || it.uom || "";
			d.querySelector("#lb").innerHTML =
				f(`${l.weighed ? "الوزن" : "الكمية"} <em>(${esc(unit)})</em>`, `<div class="step step--light ln2-step"><button data-q="-1" aria-label="أنقص">${ico("minus")}</button><input id="ln-qty" class="num" inputmode="decimal" value="${qfmt(st.qty)}" aria-label="الكمية"><button data-q="1" aria-label="زد">${ico("plus2")}</button></div>`)
				+ (RATE_EDIT()
					? f("سعر الوحدة", `<label class="field ln2-in"><input id="ln-price" class="num" inputmode="decimal" value="${st.price}"><small>ريال</small></label>`, "P")
					: f("سعر الوحدة", `<div class="ln2-ro"><span class="num">${fmt(st.price)}</span><small>ريال</small></div>`))
				+ (uoms ? f("الوحدة", `<div class="ln2-uoms" id="ln-uom" role="radiogroup">${uoms.map((u) => `<button role="radio" aria-checked="${st.uom === u.uom}" data-u="${esc(u.uom)}" class="${st.uom === u.uom ? "is-on" : ""}"><b>${esc(u.uom)}${u.factor > 1 ? ` <small class="num">${u.factor} ${esc(uoms[0].uom)}</small>` : ""}</b><span class="num">${fmt(u.price)}</span></button>`).join("")}</div>`, "U", true) : "")
				+ (ITEM_DISC()
					? f("الخصم", `<label class="field ln2-in"><input id="ln-disc" class="num" inputmode="decimal" value="${st.disc || ""}" placeholder="0" aria-label="خصم السطر بالنسبة"><small>٪</small></label>`, MAX_DISC() ? `حتى <span class="num">${MAX_DISC()}</span>٪ · D` : "D")
						+ f("قيمة الخصم", `<div class="ln2-ro"><span class="num" id="ln-damt">0</span><small>ريال</small></div>`)
					: "")
				+ f("ملاحظة", `<label class="field ln2-in"><input id="ln-note" value="${esc(st.note)}" placeholder="مثلاً: بدون كيس، تغليف هدية"></label>`, "", true);
			sum();
		};
		const discSteps = () => { const m = MAX_DISC(); const xs = [0, 5, 10, 15, 20].filter((x) => !m || x <= m); if (m && m <= 50 && !xs.includes(m)) xs.push(m); if (st.disc && !xs.includes(st.disc)) xs.push(st.disc); return xs.sort((x, y) => x - y); };
		const sum = () => {
			d.querySelector("#ln-sum").textContent = fmt(Math.round(st.price * st.qty * (1 - st.disc / 100)));
			const da = d.querySelector("#ln-damt"); if (da) da.textContent = fmt(Math.round(st.price * st.qty * st.disc / 100));
			d.querySelector("#ln-calc").textContent = `${fmt(st.price)} × ${qfmt(st.qty)}${st.disc ? ` − ${st.disc}٪` : ""}`;
		};
		const save = () => {
			if (!(st.qty > 0)) { d.close(); remove(i); return; }
			const base = it.uoms ? (it.uoms.find((u) => u.uom === st.uom) || {}).price : it.price != null ? it.price : l.base;
			if (!RATE_EDIT()) st.price = base;
			if (!(st.price > 0)) { POS.toast("اكتب السعر", "warn"); return; }
			if (MAX_DISC() && st.disc > MAX_DISC()) { beep(false); POS.toast(discMsg(), "warn"); return; }
			if (!rateOk(base, st.price)) { beep(false); POS.toast(discMsg(), "warn"); const p = d.querySelector("#ln-price"); if (p) p.select(); return; }
			const need = st.qty * factorOf(it, st.uom), had = l.qty * factorOf(it, l.uom);
			if (need > had && !stockOk(it, need, i)) return;
			Object.assign(l, { qty: st.qty, uom: st.uom, price: st.price, base, disc: st.disc, note: st.note.trim() });
			d.close(); renderTicket(); renderGrid();
		};
		d.addEventListener("input", (e) => {
			if (e.target.id === "ln-qty") st.qty = parseFloat(norm(e.target.value)) || 0;
			if (e.target.id === "ln-price") st.price = Math.round(parseFloat(norm(e.target.value)) || 0);
			if (e.target.id === "ln-note") st.note = e.target.value;
			if (e.target.id === "ln-disc") { st.disc = Math.max(0, Math.min(100, parseFloat(norm(e.target.value)) || 0)); e.target.closest(".field").classList.toggle("is-err", !!MAX_DISC() && st.disc > MAX_DISC()); }
			sum();
		});
		d.addEventListener("click", (e) => {
			const b = e.target.closest("button");
			if (!b) return;
			if (b.dataset.q) { st.qty = Math.max(0, +(st.qty + +b.dataset.q * (l.weighed ? 0.25 : 1)).toFixed(3)); d.querySelector("#ln-qty").value = qfmt(st.qty); sum(); }
			else if (b.dataset.u) { const u = it.uoms.find((x) => x.uom === b.dataset.u); st.uom = u.uom; st.price = u.price; draw(); }
			else if (b.dataset.d != null) { st.disc = +b.dataset.d; d.querySelectorAll("#ln-disc button").forEach((x) => x.classList.toggle("is-on", x === b)); sum(); }
			else if (b.hasAttribute("data-ok")) save();
			else if (b.hasAttribute("data-del")) { d.close(); remove(i); }
			else if (b.hasAttribute("data-x")) d.close();
		});
		draw();
		const qi = d.querySelector("#ln-qty"); qi.focus(); qi.select();
	}

	// ===== الميزان: صنف بالوزن =====
	function openWeigh(it, lineIx) {
		if (!it) return;
		let w = 0, stable = false, timer;
		const d = dialog("sm-dlg weigh", `<div class="dlg__head sd-head-pic"><span class="line-dlg__pic">${pic(it, true)}</span><div class="line-dlg__t"><h2 class="dlg__title">${esc(it.name)}</h2><span class="panel__note"><span class="num">${fmt(it.price)}</span> ريال للكيلو</span></div><button class="btn btn--ghost btn--icon" data-x aria-label="إغلاق">${ico("x")}</button></div>
			<div class="dlg__body weigh__body"><div class="scale"><div class="scale__w"><b class="num" id="sw">0.000</b><span>كغ</span></div><span class="badge badge--wn" id="ss">${ico("clock", "xs")}ضع الصنف على الميزان…</span><div class="scale__p">السعر <b class="num" id="sp2">0</b> ريال</div></div>
			<label class="lf"><span class="sd-l">الوزن يدوياً</span><span class="field">${ico("scale")}<input id="wm" inputmode="decimal" placeholder="بالكيلو، مثلاً 1.25" autocomplete="off"></span></label></div>
			<div class="dlg__foot"><button class="btn sd-push" data-x>رجوع ${kbd("Esc")}</button><button class="btn btn--pri sd-ok" data-ok disabled>${lineIx != null ? "حدّث الوزن" : "أضف للفاتورة"} ${kbd("Enter", "kbd--on-dark")}</button></div>`,
			(e) => { if (e.key === "Enter") { e.preventDefault(); ok(); return true; } return false; });
		const show = () => {
			d.querySelector("#sw").textContent = w.toFixed(3);
			d.querySelector("#sp2").textContent = fmt(Math.round(w * it.price));
			const s = d.querySelector("#ss");
			s.className = `badge ${stable ? "badge--ok" : "badge--wn"}`;
			s.innerHTML = stable ? `${ico("tick", "xs")}الوزن ثابت` : `${ico("clock", "xs")}ينتظر ثبات الميزان…`;
			d.querySelector("[data-ok]").disabled = !(stable && w > 0);
		};
		// محاكاة الميزان: الوزن يتأرجح ثم يثبت
		const target = +(0.4 + Math.random() * 1.8).toFixed(3);
		let n = 0;
		timer = setInterval(() => { n++; w = n < 6 ? +(target * (0.6 + Math.random() * 0.5)).toFixed(3) : target; stable = n >= 6; show(); if (stable) { clearInterval(timer); setTimeout(() => { if (d.open && !d.querySelector("#wm").value) ok(); }, 350); } }, 180);
		const ok = () => {
			if (!(stable && w > 0)) return;
			clearInterval(timer); d.close();
			if (lineIx != null) { cart.lines[lineIx].qty = w; renderTicket(); }
			else add(it, 1, { weight: w });
		};
		d._scan = (code) => { clearInterval(timer); d.close(); scanCode(code); };
		d.querySelector("#wm").addEventListener("input", (e) => { clearInterval(timer); w = parseFloat(norm(e.target.value)) || 0; stable = w > 0; show(); });
		d.querySelector("[data-ok]").onclick = ok;
		d.querySelectorAll("[data-x]").forEach((b) => (b.onclick = () => d.close()));
		d.addEventListener("close", () => clearInterval(timer));
		d.querySelector("#wm").focus();
	}

	// ===== معلومات الصنف وفحص السعر =====
	function openInfo(it) {
		const near = [["فرع حدة (هنا)", it.stock], ["فرع الزبيري (تقريبي)", Math.max(0, Math.round(it.stock * 0.6 + 7))], ["المخزن الرئيسي (تقريبي)", Math.round(it.stock * 3 + 40)]];
		const d = dialog("info-dlg", `<div class="dlg__head"><h2 class="dlg__title">معلومات الصنف</h2><button class="btn btn--ghost btn--icon" data-x aria-label="إغلاق">${ico("x")}</button></div>
			<div class="info"><div class="info__pic">${pic(it, true)}</div>
			<div class="info__d"><h3>${esc(it.name)}</h3><span class="panel__note">${esc(it.brand || "")}${it.size ? " · " + esc(it.size) : ""}</span>
				<div class="info__price"><b class="num">${fmt(it.price)}</b><span>ريال / ${esc(it.uom)}</span></div>
				${it.uoms ? `<div class="info__uoms">${it.uoms.map((u) => `<span class="badge badge--pri">${esc(u.uom)}${u.factor > 1 ? " × " + u.factor : ""} · <span class="num">${fmt(u.price)}</span></span>`).join("")}</div>` : ""}
				<dl><dt>الباركود</dt><dd class="num">${it.barcode || "— (بالوزن)"}</dd><dt>رمز الصنف</dt><dd class="num">${it.code}</dd><dt>القسم</dt><dd>${esc((D.categories.find((c) => c.key === it.cat) || {}).label || "")}</dd></dl>
				<h4>المخزون</h4><div class="info__stock">${near.map(([n, v]) => `<div><span>${n}</span><b class="num ${v <= 0 ? "t-dg" : v <= 10 ? "t-wn" : ""}">${v} ${esc(it.uom)}</b></div>`).join("")}</div>
			</div></div>
			<div class="dlg__foot"><button class="btn sd-push" data-x>رجوع ${kbd("Esc")}</button><button class="btn btn--pri sd-ok" data-add>${ico("plus2")}أضف للفاتورة ${kbd("Enter", "kbd--on-dark")}</button></div>`,
			(e) => { if (e.key === "Enter") { e.preventDefault(); d.close(); add(it); return true; } return false; });
		d.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.hasAttribute("data-add")) { d.close(); add(it); } else if (b.hasAttribute("data-x")) d.close(); });
		// بعد إغلاق المعلومات يُفرّغ البحث حتى لا يلتصق المسح التالي بالنص
		d.addEventListener("close", () => { if (q) clearSearch(); });
		d._scan = (code) => { d.close(); scanCode(code); };
		const ab = d.querySelector("[data-add]"); if (ab) ab.focus();
	}

	// ===== الدفع =====
	// تفكيك الباقي إلى فئات العملة: 1,000 × 3 · 500 × 1 …
	function breakdown(n) {
		const out = [];
		let r = n;
		DENOMS.forEach((v) => { const k = Math.floor(r / v); if (k) { out.push(`${fmt(v)} × ${k}`); r -= k * v; } });
		if (r) out.push(`${fmt(r)} فكة`);
		return out;
	}
	function openPay(exact) {
		if (!cart.lines.length) return;
		const due = total();
		const cust = cart.customer;
		const named = isNamed(cust);
		// نقاط الولاء: فقط مع enable_loyalty_program (Loyalty Program — نقطة = ريال في هذا النموذج)
		const pts = on("enable_loyalty_program", true) ? cust.points || 0 : 0;
		// رصيد العميل (get_available_credit / redeem_customer_credit): مع allow_customer_credit_payment
		const csrc = on("allow_customer_credit_payment", true) ? creditSources(cust) : [];
		const cavail = csrc.reduce((s, x) => s + x.amount, 0);
		const xc = csrc.find((x) => x.xc);
		// البيع الآجل: allow_credit_sale + عميل بالاسم — الفاتورة تبقى بمبلغ مستحق (outstanding)، ليست طريقة دفع
		const creditSale = on("allow_credit_sale", true) && named;
		const partialOK = on("allow_partial_payment", false);
		const modes = payModes();
		const METHODS = modes.map((m) => Object.assign({}, m))
			.concat(cavail > 0 ? [{ key: "customer_credit", label: xc ? `رصيد العميل (مرتجع ${xc.ref})` : "رصيد العميل", icon: "back", type: "Credit" }] : [])
			.concat(pts > 0 ? [{ key: "points", label: "نقاط الولاء", sub: fmt(pts), icon: "gift", type: "Loyalty" }] : []);
		METHODS.forEach((m, k) => (m.hot = k < 9 ? `Alt+${k + 1}` : ""));
		const defM = (modes.find((m) => m.default) || modes.find((m) => m.type === "Cash") || modes[0]).key;
		const M = (k) => METHODS.find((m) => m.key === k) || { key: k, label: k, icon: "cash" };
		const isCash = (k) => M(k).type === "Cash";
		const capOf = (k) => (k === "points" ? pts : k === "customer_credit" ? cavail : Infinity);
		const rows = [{ method: defM, amount: 0, ref: "" }];
		// مرتجع الآن من شاشة الفواتير: رصيده يُطبَّق تلقائياً
		if (xc) rows.unshift({ method: "customer_credit", amount: Math.min(due, cavail), ref: "" });
		// المبلغ النقدي يبدأ بالمتبقي (محدد) — الكتابة تستبدله، و Enter يتم البيع بالضبط
		const di = rows.findIndex((r) => r.method === defM);
		rows[di].amount = Math.max(0, due - rows.reduce((s, r, k) => s + (k === di ? 0 : r.amount), 0));
		let act = di, touched = false;
		const paid = () => rows.reduce((s, r) => s + (r.amount || 0), 0);
		const rest = () => due - paid();
		const sumOf = (k) => rows.filter((r) => r.method === k).reduce((s, r) => s + (r.amount || 0), 0);
		const cashIn = () => rows.filter((r) => isCash(r.method)).reduce((s, r) => s + (r.amount || 0), 0);
		const limit = limitOf(cust);
		// «بيع آجل» قبل لمس المبلغ: لا يُحسب النقد المعبّأ مسبقاً
		const effRest = () => (touched ? rest() : due - rows.reduce((s, r) => s + (r.method === defM ? 0 : r.amount || 0), 0));
		const afterCredit = () => (cust.balance || 0) + Math.max(effRest(), 0);
		const overLimit = () => !!limit && afterCredit() > limit;
		const LIMIT_MSG = "تجاوز حد الائتمان — يحتاج مستخدماً بدور مراقب الائتمان";
		const problem = () => {
			const nonCash = paid() - cashIn();
			if (nonCash > due) return "البطاقة والمحافظ والرصيد لا تزيد عن المطلوب — الزيادة تكون نقداً فقط";
			if (sumOf("points") > pts) return `نقاط الولاء ${fmt(pts)} فقط`;
			if (sumOf("customer_credit") > cavail) return `رصيد العميل ${fmt(cavail)} فقط`;
			const nr = rows.find((r) => M(r.method).ref_required && r.amount > 0 && !String(r.ref).trim());
			if (nr) return `رقم العملية مطلوب لـ ${M(nr.method).label}`;
			if (rest() < 0 && -rest() > cashIn()) return "الباقي للعميل أكبر من النقد المدفوع";
			return "";
		};
		const canDone = () => rest() <= 0 && !problem() && rows.some((r) => r.amount > 0);
		// «بيع آجل»: المتبقي يبقى على حساب العميل
		const creditBlock = () => {
			if (effRest() <= 0) return "المبلغ مدفوع بالكامل";
			if (due - effRest() > 0 && !partialOK) return "الدفع الجزئي غير مفعّل في إعدادات نقطة البيع — احذف المبالغ أو أكمل الدفع";
			if (problem()) return problem();
			if (overLimit()) return LIMIT_MSG;
			return "";
		};

		const pad = ["7", "8", "9", "⌫", "4", "5", "6", "000", "1", "2", "3", "0"];
		const d = dialog("pd pd3", `<div class="dlg__head py-head"><h2 class="dlg__title">الدفع</h2>
				<span class="py-cust">${ico(named ? "user" : "users", "sm")}<b>${esc(cust.name)}</b><span class="num">${cart.lines.length} صنف</span></span>
				${named && on("show_customer_balance", true) ? `<span class="p2debt num" id="p2debt"></span>` : ""}
				<button class="btn btn--ghost btn--icon" data-x aria-label="رجوع">${ico("x")}</button></div>
			<div id="pdIn" class="py">
				<aside class="py-side">
					<h3 class="py-cap">طريقة الدفع</h3>
					<div class="py-methods" role="group" aria-label="طرق الدفع">
						${METHODS.map((m) => `<button class="p2m" data-m="${m.key}">${ico(m.icon)}<span class="py-m__t">${esc(m.label)}${m.sub ? `<small class="num">${esc(m.sub)}</small>` : ""}</span><b class="py-m__amt num" data-mamt="${m.key}"></b>${m.hot ? `<kbd class="py-m__k">${m.hot}</kbd>` : ""}</button>`).join("")}
					</div>
					<p class="py-tip">للدفع بأكثر من طريقة اختر طريقة ثانية؛ تأخذ المتبقي.</p>
				</aside>
				<section class="py-main">
					<div class="py-sum">
						<div class="py-due"><span>المطلوب</span><b class="num">${fmt(due)}</b><small>ريال</small></div>
						<div class="py-left" id="p2left"><span></span><b class="num"></b><small>المستلم <span class="num" id="p2paid"></span></small></div>
					</div>
					<div id="p2rows" class="py-rows"></div>
					<p class="p2err" id="p2err" role="alert"></p>
					<div class="py-entry">
						<div class="py-quick" id="p2quick"></div>
						<div class="py-pad" id="pad">${pad.map((k) => `<button data-k="${k}" class="${k === "0" ? "py-k0" : k === "⌫" || k === "000" ? "py-kf" : ""}" aria-label="${k === "⌫" ? "امسح رقماً" : k}">${k === "⌫" ? ico("back", "md") : k}</button>`).join("")}<button class="py-fill" data-fill>${ico("fill")}<span>أكمل الباقي</span><kbd class="py-m__k">F5</kbd></button></div>
					</div>
				</section>
				<div class="dlg__foot py-foot">
					<button class="btn" data-x>رجوع ${kbd("Esc")}</button>
					<p class="py-net">${S.online ? ico("wifi", "sm") + "متصل — تُرسل فوراً" : ico("wifioff", "sm") + "بدون نت — تُحفظ برقم " + cart.no}</p>
					${creditSale ? `<button class="btn p2credit" data-oncredit title="المتبقي يبقى على حساب العميل (Alt+A)">${ico("receipt")}<span>بيع آجل <small class="num" id="p2cr"></small></span>${kbd("Alt+A")}</button>` : ""}
					<button class="btn btn--pri btn--lg py-done" data-done>${ico("tick")}إتمام البيع ${kbd("Enter", "kbd--on-dark")}</button>
				</div>
			</div>`, onPayKey);

		const $ = (s) => d.querySelector(s);
		const refCell = (r, i) => {
			const m = M(r.method);
			if (m.ref_required) return `<input class="pl__ref" data-ref="${i}" value="${esc(r.ref)}" placeholder="رقم العملية" aria-label="رقم العملية — ${esc(m.label)}" aria-required="true">`;
			if (m.type === "Bank") return `<input class="pl__ref" data-ref="${i}" value="${esc(r.ref)}" placeholder="رقم المرجع (اختياري)" aria-label="رقم المرجع">`;
			if (r.method === "customer_credit") return `<span class="pl__ref pl__ref--none pl__src num">${csrc.map((x) => `${esc(x.ref)} · ${fmt(x.amount)}`).join(" — ")}</span>`;
			return `<span class="pl__ref pl__ref--none"></span>`;
		};
		// يرسم السطور مرة واحدة عند الإضافة/الحذف فقط — الكتابة لا تعيد الرسم، فلا يضيع التركيز ولا تحتاج نقرتين
		function drawRows() {
			$("#p2rows").innerHTML = rows.map((r, i) => {
				const m = M(r.method);
				return `<div class="pl${i === act ? " is-on" : ""}" data-i="${i}">
					<span class="pl__m">${ico(m.icon, "md")}<b>${esc(m.label)}</b></span>
					${refCell(r, i)}
					<label class="pl__amt"><input class="num" data-a="${i}" inputmode="decimal" autocomplete="off" value="${r.amount || ""}" placeholder="0" aria-label="مبلغ ${esc(m.label)}"><small>ريال</small></label>
					<button class="pl__x" data-rm="${i}" aria-label="احذف ${esc(m.label)}" title="احذف السطر" ${rows.length === 1 ? "disabled" : ""}>${ico("x")}</button>
				</div>`;
			}).join("");
			focusAct(true);
			update();
		}
		function focusAct(select) {
			const a = d.querySelector(`[data-a="${act}"]`);
			if (!a) return;
			a.focus();
			if (select) a.select();
			d.querySelectorAll(".pl").forEach((x) => x.classList.toggle("is-on", +x.dataset.i === act));
		}
		function setAmt(i, raw) { rows[i].amount = Math.max(0, Math.round(parseFloat(norm(raw)) || 0)); }
		function update() {
			const r = rest(), err = problem();
			$("#p2paid").textContent = fmt(paid());
			const L = $("#p2left");
			L.className = `py-left ${r > 0 ? "is-due" : r < 0 ? "is-change" : "is-ok"}`;
			L.querySelector("span").textContent = r > 0 ? "المتبقي" : r < 0 ? "الباقي للعميل" : "مدفوع بالكامل";
			L.querySelector("b").innerHTML = r === 0 ? (err ? `${ico("warn", "md")}ناقص بيانات` : `${ico("tick", "md")}جاهز للإتمام`) : fmt(Math.abs(r));
			if (r <= 0 && err) L.className = "py-left is-err";
			$("#p2err").textContent = err || (creditSale && effRest() > 0 && overLimit() ? `${LIMIT_MSG} (الحد ${fmt(limit)})` : "");
			if ($("#p2debt")) {
				const parts = [];
				if (cust.balance > 0) parts.push(`عليه ${fmt(cust.balance)}`);
				if (limit) parts.push(`حد الائتمان ${fmt(limit)}`);
				if (creditSale && r > 0 && (limit || cust.balance > 0)) parts.push(`بعد الآجل ${fmt(afterCredit())}`);
				if (cavail > 0) parts.push(`رصيد له ${fmt(cavail)}`);
				$("#p2debt").textContent = parts.join(" · ");
				$("#p2debt").hidden = !parts.length;
				$("#p2debt").classList.toggle("is-over", creditSale && r > 0 && overLimit());
			}
			const cb = $("[data-oncredit]");
			if (cb) { const why = creditBlock(); cb.disabled = !!why; cb.title = why || "المتبقي يبقى على حساب العميل (Alt+A)"; $("#p2cr").textContent = effRest() > 0 ? fmt(effRest()) : ""; }
			$("[data-done]").disabled = !canDone();
			d.querySelectorAll(".p2m").forEach((b) => {
				const used = rows.some((x) => x.method === b.dataset.m);
				b.classList.toggle("is-used", used);
				b.classList.toggle("is-act", !!rows[act] && rows[act].method === b.dataset.m);
				b.querySelector(".py-m__amt").textContent = used && sumOf(b.dataset.m) > 0 ? fmt(sumOf(b.dataset.m)) : "";
			});
			d.querySelectorAll("[data-ref]").forEach((x) => { const rr = rows[+x.dataset.ref]; x.classList.toggle("is-need", !!M(rr.method).ref_required && rr.amount > 0 && !String(rr.ref).trim()); });
			const ar = rows[act];
			const base = ar ? Math.max(rest() + (ar.amount || 0), 0) : 0;
			const cashAct = ar && isCash(ar.method);
			const sugg = cashAct && base > 0 ? [base].concat([1000, 5000, 10000, 20000].map((b) => Math.ceil(base / b) * b)).filter((v, k, a) => a.indexOf(v) === k).slice(0, 5) : [];
			$("#p2quick").innerHTML = cashAct ? sugg
				.map((v, k) => `<button class="py-q num${k === 0 ? " py-q--exact" : ""}" data-q="${v}" ${k === 0 ? "data-exact" : ""}>${k === 0 ? "<small>بالضبط</small>" : ""}${fmt(v)}</button>`).join("") : "";
			broadcast({ paid: paid() });
		}
		function addMethod(k) {
			const m = METHODS.find((x) => x.key === k);
			if (!m) return;
			const ex = rows.findIndex((r) => r.method === k);
			if (ex >= 0) { act = ex; focusAct(true); update(); return; }
			// السطر الوحيد فاضٍ أو بكامل المبلغ؟ نقسم: الطريقة الجديدة تأخذ المتبقي
			let amt = Math.max(rest(), 0);
			const src = rows[act] || rows[rows.length - 1];
			if (amt === 0) {
				// مدفوع بالكامل: الطريقة الجديدة تأخذ من مبلغ السطر النشط
				amt = Math.min(capOf(k), src.amount);
				src.amount -= amt;
			} else amt = Math.min(amt, capOf(k));
			rows.push({ method: k, amount: amt, ref: "" });
			act = rows.length - 1;
			drawRows();
			if (m.ref_required && amt > 0) { const x = d.querySelector(`[data-ref="${act}"]`); if (x) x.focus(); }
		}
		function fillRest() {
			const r = rows[act];
			if (!r) return;
			r.amount = Math.min(Math.max((r.amount || 0) + rest(), 0), capOf(r.method));
			d.querySelector(`[data-a="${act}"]`).value = r.amount || "";
			focusAct(true); update();
		}
		function complete() {
			if (!canDone()) { const e = problem(); POS.toast(e || `باقي ${fmt(rest())} — أضف طريقة دفع ثانية`, "warn"); return; }
			finish(0);
		}
		function onCredit() {
			const why = creditBlock();
			if (why) { beep(false); POS.toast(why, "warn"); return; }
			if (!touched) rows.forEach((r) => { if (r.method === defM) r.amount = 0; });
			finish(Math.max(rest(), 0));
		}
		function finish(outstanding) {
			const ents = rows.filter((r) => r.amount > 0);
			const change = outstanding ? 0 : Math.max(0, -rest());
			const no = cart.no;
			const offline = !S.online;
			// رصيد العميل المستخدم يُخصم من مصادره بالترتيب (المرتجع الحالي أولاً)
			let use = sumOf("customer_credit");
			csrc.forEach((x) => { const t = Math.min(use, x.amount); if (!t) return; use -= t; if (x.xc) { S.exchange_credit.amount -= t; if (S.exchange_credit.amount <= 0) S.exchange_credit = null; } else x.rec.amount -= t; });
			if (sumOf("points")) cust.points = Math.max(0, (cust.points || 0) - sumOf("points"));
			if (offline) POS.addPending();
			if (outstanding) cust.balance = (cust.balance || 0) + outstanding;
			// تراجع قديم معلّق لا يضع سطراً في الفاتورة التالية
			document.querySelectorAll(".toast.has-act").forEach((t) => t.remove());
			S.done_invoices = S.done_invoices || [];
			// رقم ثابت لا يتكرر (الجهاز + الوقت + عشوائي): يمنع تسجيل الفاتورة مرتين إذا أُعيد الإرسال (offline_id)
			const uid = `${D.terminal}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
			const pay = outstanding ? paid() : due;
			S.done_invoices.unshift({ no, uid, sold_at: new Date().toISOString(), synced_at: offline ? null : new Date().toISOString(), at: now2(), customer: cust.name,
				lines: cart.lines.map((l) => ({ code: l.code, name: l.name, price: l.price, qty: l.qty, uom: l.uom, disc: l.disc || undefined })), total: due,
				payments: ents.map((x) => ({ method: x.method, mode_of_payment: M(x.method).mode_of_payment || M(x.method).label, amount: x.amount, reference_no: x.ref || undefined, ref: x.ref || undefined })),
				paid_amount: pay, outstanding_amount: outstanding, status: outstanding ? (pay > 0 ? "Partly Paid" : "Unpaid") : "Paid", offline });
			lastDone = { done: true, change, paid: paid(), total: due, outstanding, no };
			broadcast(lastDone);
			const label = (x) => `${esc(M(x.method).label)}${x.ref ? ` <small class="num">(${esc(x.ref)})</small>` : ""}`;
			const notes = change ? breakdown(change) : [];
			let closed = false, buf = "";
			// «فاتورة جديدة»: تفتح فاتورة جديدة، وإن وُجد رمز ممسوح يُضاف فيها مباشرة
			const next = (code) => { if (closed) return; closed = true; clearTimeout(auto); newInvoice(); d.close(); if (code) scanCode(code); };
			const secs = +cfg("doneAutoClose", 8) || 0;
			const auto = secs > 0 ? setTimeout(() => next(), secs * 1000) : 0;
			d.addEventListener("close", () => { clearTimeout(auto); if (!closed) { closed = true; newInvoice(); } }, { once: true });
			d._scan = (code) => next(code);
			d._onKey = (e) => {
				if (e.key.length === 1 && /[0-9٠-٩]/.test(e.key) && !e.altKey && !e.ctrlKey) { e.preventDefault(); buf += norm(e.key); return true; }
				if (e.key === "Enter") { e.preventDefault(); next(buf); return true; }
				if (e.key === "p" || e.key === "P" || e.key === "ح" || e.code === "KeyP") { e.preventDefault(); printReceipt(no, autoPrint()); return true; }
				return false;
			};
			d.querySelector(".dlg__head").remove();
			const big = outstanding
				? `<small>على حساب العميل</small><b class="num">${fmt(outstanding)}</b><small>ريال — بيع آجل</small>`
				: change ? `<small>الباقي للعميل</small><b class="num">${fmt(change)}</b><small>ريال</small><span class="done__notes num" title="فئات الباقي">${notes.map((x) => `<span>${x}</span>`).join("")}</span>`
				: `<small>المبلغ مدفوع بالضبط — لا يوجد باقي</small><b class="num done__total">${fmt(due)}</b><small>ريال</small>`;
			$("#pdIn").innerHTML = `<div class="done">
				<div class="done__l">
					<span class="done__ok">${ico("tick", "md")}تم البيع</span>
					${big}
				</div>
				<div class="done__r">
					<dl>
						<dt>رقم الفاتورة</dt><dd class="num">${no}</dd>
						<dt>الإجمالي</dt><dd class="num">${fmt(due)}</dd>
						${ents.map((x) => `<dt>${label(x)}</dt><dd class="num">${fmt(x.amount)}</dd>`).join("")}
						${outstanding ? `<dt>المستحق (آجل)</dt><dd class="num">${fmt(outstanding)}</dd>` : ""}
						<dt>العميل</dt><dd>${esc(cust.name)}${outstanding ? ` <small class="num">· عليه الآن ${fmt(cust.balance)}</small>` : ""}</dd>
						<dt>الحالة</dt><dd>${offline ? `<span class="badge badge--wn">${ico("wifioff", "xs")}محفوظة على الجهاز</span>` : `<span class="badge badge--ok">${ico("tick", "xs")}أُرسلت</span>`}</dd>
					</dl>
					<p class="done__hint">امسح الصنف التالي لبدء فاتورة جديدة${secs > 0 ? ` · تُغلق تلقائياً بعد <span class="num">${secs}</span> ثوانٍ` : ""}</p>
					<div class="done__acts">
						<button class="btn" data-print>${ico("print")}${autoPrint() ? "نسخة ثانية" : "طباعة"} ${kbd("P")}</button>
						<button class="btn" data-wa>${ico("whatsapp")}واتساب</button>
						<button class="btn btn--pri btn--lg" data-next>فاتورة جديدة ${kbd("Enter", "kbd--on-dark")}</button>
					</div>
				</div>
			</div>`;
			d.classList.add("pd--done");
			$("[data-print]").onclick = () => printReceipt(no, autoPrint());
			$("[data-wa]").onclick = () => POS.toast(cust.phone ? "أُرسلت الفاتورة على واتساب" : "اختر عميلاً برقم جوال أولاً", "whatsapp");
			$("[data-next]").onclick = () => next();
			$("[data-next]").focus();
			if (autoPrint()) printReceipt(no);
		}

		function onPayKey(e) {
			if (!d.querySelector("#p2rows")) return false;
			if (e.altKey && /^[1-9]$/.test(norm(e.key))) { e.preventDefault(); touched = true; const m = METHODS[+norm(e.key) - 1]; if (m) addMethod(m.key); return true; }
			if (creditSale && alt(e, "a", "ش")) { e.preventDefault(); onCredit(); return true; }
			if (e.altKey && e.key === "Backspace") { e.preventDefault(); if (rows.length > 1) { rows.splice(act, 1); act = Math.max(0, act - 1); drawRows(); } return true; }
			// F5 وحده يكمل الباقي في السطر النشط — Enter لا يملأ شيئاً
			if (e.key === "F5") { e.preventDefault(); touched = true; fillRest(); return true; }
			if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.target.dataset && e.target.dataset.a != null) {
				e.preventDefault(); act = Math.max(0, Math.min(rows.length - 1, act + (e.key === "ArrowDown" ? 1 : -1))); focusAct(true); update(); return true;
			}
			if (e.key === "Enter") {
				e.preventDefault();
				if (e.target.tagName === "BUTTON" && !e.target.hasAttribute("data-done")) { e.target.click(); return true; }
				if (canDone()) complete();
				else POS.toast(problem() || `باقي ${fmt(rest())} — اكتب المبلغ، أو F5 لإكمال الباقي، أو اختر طريقة ثانية (Alt+1..${Math.min(9, METHODS.length)})`, "warn");
				return true;
			}
			return e.key.startsWith("F");
		}
		// مسح صنف والدفع مفتوح: الأرقام لا تُحسب مبلغاً — نغلق الدفع ونضيف الصنف
		d._scan = (code) => {
			const before = total();
			d.close();
			scanCode(code);
			if (total() !== before) POS.toast(`أُضيف صنف — المطلوب الآن <b class="num">${fmt(total())}</b>`, "plus2");
		};

		d.addEventListener("input", (e) => {
			const t = e.target;
			if (t.dataset.a != null) { touched = true; setAmt(+t.dataset.a, t.value); update(); }
			if (t.dataset.ref != null) { rows[+t.dataset.ref].ref = t.value; update(); }
		});
		d.addEventListener("focusin", (e) => {
			const i = e.target.closest && e.target.closest(".pl");
			if (i && +i.dataset.i !== act) { act = +i.dataset.i; d.querySelectorAll(".pl").forEach((x) => x.classList.toggle("is-on", +x.dataset.i === act)); update(); }
		});
		d.addEventListener("click", (e) => {
			const t = e.target.closest("button");
			const row = e.target.closest(".pl");
			if (row && !t && !e.target.matches("input, select")) { act = +row.dataset.i; focusAct(true); update(); return; }
			if (!t) return;
			if (t.dataset.m || t.dataset.q || t.dataset.k || t.dataset.rm || t.hasAttribute("data-fill")) touched = true;
			if (t.dataset.m) addMethod(t.dataset.m);
			else if (t.dataset.q && t.hasAttribute("data-exact") && rows.length === 1) { rows[0].amount = +t.dataset.q; complete(); }
			else if (t.dataset.q) { rows[act].amount = +t.dataset.q; d.querySelector(`[data-a="${act}"]`).value = t.dataset.q; focusAct(false); update(); }
			else if (t.dataset.plus) { const r = rows[act]; r.amount = (r.amount || 0) + +t.dataset.plus; const a = d.querySelector(`[data-a="${act}"]`); a.value = r.amount; a.focus(); a.setSelectionRange(a.value.length, a.value.length); update(); }
			else if (t.dataset.rm) { rows.splice(+t.dataset.rm, 1); act = Math.min(act, rows.length - 1); drawRows(); }
			else if (t.hasAttribute("data-fill")) fillRest();
			else if (t.hasAttribute("data-oncredit")) onCredit();
			else if (t.hasAttribute("data-done")) complete();
			else if (t.hasAttribute("data-x")) d.close();
			else if (t.dataset.k) {
				const a = d.querySelector(`[data-a="${act}"]`);
				const whole = a.selectionStart === 0 && a.selectionEnd === a.value.length && a.value.length > 0;
				a.value = t.dataset.k === "⌫" ? a.value.slice(0, -1) : (whole ? "" : a.value) + t.dataset.k;
				setAmt(act, a.value);
				a.focus(); a.setSelectionRange(a.value.length, a.value.length); update();
			}
		});
		// أزرار لوحة الأرقام والمبالغ السريعة لا تسرق التركيز من حقل المبلغ
		d.addEventListener("mousedown", (e) => { if (e.target.closest("#pad, [data-fill], #p2quick, .p2m")) e.preventDefault(); });
		drawRows();
		if (exact === true) {
			// نقداً بالضبط: سطر النقد يأخذ ما تبقى بعد رصيد العميل
			const ci = rows.findIndex((r) => r.method === defM);
			rows[ci].amount = Math.max(0, due - (paid() - rows[ci].amount));
			complete();
		}
	}

	POS.register("sale", { title: "البيع", icon: "cart", hot: "F1", mount, onKey, focus, unmount() { root = null; } });
})();
