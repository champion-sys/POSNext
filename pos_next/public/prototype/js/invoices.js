// شاشة الفواتير: فواتير الوردية، تفاصيل الفاتورة، إعادة الطباعة، المرتجع
(function () {
	const POS = window.POS;
	const D = () => window.POS_DATA;

	// سبب المرتجع (POS Next: Track return reasons)
	const REASONS = ["تالف", "خطأ في الصنف", "غيّر رأيه", "أخرى"];

	// ===== الإعدادات (POS Settings / POS Profile) — تُقرأ عند الحاجة =====
	const cfg = (k, d) => {
		try {
			const v = POS.settings ? POS.settings.get(k) : undefined;
			return v === undefined || v === null ? d : v;
		} catch (e) { return d; }
	};
	// طرق الدفع = POS Profile › payments (Mode of Payment)
	const DEF_MODES = [
		{ mode_of_payment: "نقد", type: "Cash", default: 1 },
		{ mode_of_payment: "بطاقة", type: "Bank" },
		{ mode_of_payment: "جيب", type: "Bank" },
		{ mode_of_payment: "الكريمي", type: "Bank" },
		{ mode_of_payment: "فلوسك", type: "Bank" },
	];
	function modes() {
		const p = cfg("payments", null);
		const a = Array.isArray(p) ? p.filter((x) => x && x.mode_of_payment) : [];
		return a.length ? a : DEF_MODES;
	}
	function cashMode() {
		const m = modes();
		return (m.find((x) => x.type === "Cash") || m.find((x) => x.mode_of_payment === "نقد") || m[0]).mode_of_payment;
	}
	// ليست Mode of Payment: آجل (مبلغ مستحق)، رصيد العميل (credit_sales.py)، نقاط الولاء (Loyalty Program)
	const CREDIT = "آجل", CUST_CREDIT = "رصيد العميل", POINTS = "نقاط الولاء";
	const LEGACY = { card: "بطاقة", credit: CREDIT, exchange: CUST_CREDIT, customer_credit: CUST_CREDIT, jeeb: "جيب", kuraimi: "الكريمي", floosak: "فلوسك", credit_note: CUST_CREDIT, points: POINTS, loyalty: POINTS };
	// اسم طريقة الدفع لسطر دفع: mode_of_payment، أو مفتاح قديم من شاشة البيع
	function modeName(p) {
		if (!p) return cashMode();
		if (p.mode_of_payment) return p.mode_of_payment;
		const m = p.method;
		if (!m || m === "cash" || m === "sar") return cashMode();
		if (modes().some((x) => x.mode_of_payment === m) || m === CREDIT || m === CUST_CREDIT || m === POINTS) return m;
		if (m === "wallet") return p.prov && modes().some((x) => x.mode_of_payment === p.prov) ? p.prov : "جيب";
		return LEGACY[m] || m;
	}
	function modeIcon(name) {
		if (name === cashMode()) return "cash";
		if (name === CREDIT) return "receipt";
		if (name === CUST_CREDIT) return "back";
		if (name === POINTS) return "gift";
		if (name === "بطاقة") return "card";
		return "wallet";
	}
	// كلمة طريقة الإرجاع
	function refundWord(name) {
		if (name === cashMode()) return "نقد من الدرج";
		if (name === CUST_CREDIT) return "رصيد للعميل";
		if (name === CREDIT) return "خصم من الآجل";
		return `إلى ${name}`;
	}
	// مشترك مع الوردية والبيع
	POS.invPay = { modes, cash: cashMode, name: modeName, icon: modeIcon, CREDIT, CUST_CREDIT, POINTS };
	const isCash = (p) => modeName(p) === cashMode();
	const validDays = () => Math.max(0, Math.floor(+cfg("return_validity_days", 7) || 0)); // 0 = بلا حد
	const canReturn = () => !!cfg("allow_return", true);
	const canFree = () => canReturn() && !!cfg("allow_return_without_invoice", true);
	const canCredit = () => !!cfg("allow_customer_credit_payment", true);
	// انتهت مدة الإرجاع؟ (api/invoices.py: days_since_invoice > return_validity_days)
	const expired = (inv) => !!(inv && inv.past && validDays() && inv.ago > validDays());
	const expiredWord = () => `انتهت مدة الإرجاع (${validDays()} أيام)`;

	const DEVICE_DAYS = 7; // الجهاز يحفظ فواتير آخر 7 أيام للبحث بدون نت
	const SERVER_DELAY = 700; // محاكاة البحث في السيرفر

	// حالة تبقى بين مرات فتح الشاشة
	let samples = null; // فواتير تجريبية تُبنى مرة واحدة وتُحفظ في POS.state.sample_invoices
	const returns = []; // المرتجعات (الأحدث أولاً)
	let mark = null; // بداية الوردية الحالية: {done, returns} — null = الوردية التجريبية
	const returned = {}; // كمية مُرجعة لكل سطر: {no: {index: qty}}
	const synced = new Set();
	const syncedAt = {}; // وقت الإرسال لكل فاتورة أُرسلت بعد انقطاع // فواتير بدون نت أُرسلت بعد رجوع النت
	let retSeq = 1;
	let archive = null; // فواتير الأيام السابقة (محاكاة): تُبنى مرة واحدة
	const reprints = {}; // عدد النسخ المكررة لكل فاتورة: {no: n}
	let arch = { key: null, loading: false, hits: [] }; // نتيجة البحث في الأيام السابقة
	let archTimer = null;

	let el = null;
	let filter = "all";
	let query = "";
	let selNo = null;
	let rows = [];
	let ret = null; // حالة نافذة المرتجع

	const fmt = (n) => POS.fmt(n);
	const esc = (s) => POS.esc(s == null ? "" : s);
	const ico = (n, s) => POS.ico(n, s);
	const now = () => new Date().toTimeString().slice(0, 5);
	const qfmt = (q) => (Number.isInteger(q) ? String(q) : q.toFixed(3).replace(/0+$/, "").replace(/\.$/, ""));
	const digits = (s) => String(s).replace(/[^0-9]/g, "");
	const seqOf = (inv) => inv.no.split("-").pop(); // التسلسل داخل الوردية
	const byCode = (c) => D().items.find((i) => i.code === c);
	// تمرير داخل القائمة فقط (scrollIntoView قد يحرك الصفحة كلها)
	function keepVisible(box, row) {
		if (!box || !row) return;
		const b = box.getBoundingClientRect(), r = row.getBoundingClientRect();
		if (r.top < b.top) box.scrollTop -= b.top - r.top + 2;
		else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom + 2;
	}
	const change = (inv) => inv.payments.reduce((s, p) => s + p.amount, 0) - inv.total;
	const lineTotal = (l) => Math.round(l.price * l.qty);
	// مبلغ بإشارة سالب تبقى على يسار الرقم داخل النص العربي
	const money = (v, neg) => (neg ? `<bdi dir="ltr">−${fmt(Math.abs(v))}</bdi>` : fmt(Math.abs(v)));

	// ===== بيانات تجريبية =====
	function rng(seed) {
		return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
	}
	function buildSamples() {
		const d = D();
		const r = rng(20261223);
		const pick = (a) => a[Math.floor(r() * a.length)];
		const items = d.items.filter((i) => i.price > 0);
		const custs = d.customers || [{ name: "عميل نقدي" }];
		const walkin = custs[0];
		const out = [];
		let t = 8 * 60 + 6;
		for (let k = 0; k < 25; k++) {
			const no = window.POS_DOC_NO("INV", d.shift.invoices - 24 + k);
			t += 5 + Math.floor(r() * 9);
			const at = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
			const cust = r() < 0.68 ? walkin : pick(custs.slice(1));
			const n = 1 + Math.floor(r() * 5);
			const lines = [];
			const used = new Set();
			for (let j = 0; j < n; j++) {
				const it = pick(items);
				if (used.has(it.code)) continue;
				used.add(it.code);
				let price = it.price, uom = it.uom || "حبة", qty;
				if (it.weighed) {
					qty = [0.5, 0.75, 1, 1.25, 1.5, 2][Math.floor(r() * 6)];
					uom = "كغ";
				} else {
					qty = r() < 0.6 ? 1 : 2 + Math.floor(r() * 3);
					if (it.uoms && it.uoms.length > 1 && r() < 0.25) {
						const u = it.uoms[1];
						uom = u.uom; price = u.price; qty = 1;
					}
				}
				lines.push({ code: it.code, name: it.name, price, qty, uom });
			}
			const total = lines.reduce((s, l) => s + lineTotal(l), 0);
			let payments;
			const x = r();
			const mp = (m, amount) => ({ mode_of_payment: m, amount });
			if (cust.credit && x < 0.7) payments = [{ method: CREDIT, amount: total }];
			else if (x < 0.56) payments = [mp("نقد", total)];
			else if (x < 0.72) payments = [mp("بطاقة", total)];
			else if (x < 0.8) payments = [mp("جيب", total)];
			else if (x < 0.86) payments = [mp("الكريمي", total)];
			else if (x < 0.9) payments = [mp("فلوسك", total)];
			else {
				const c = Math.min(total, Math.round((total * 0.4) / 500) * 500 || total);
				payments = c < total ? [mp("نقد", c), mp("بطاقة", total - c)] : [mp("نقد", total)];
			}
			out.push({ kind: "sale", no, at, customer: cust.name, phone: cust.phone || "", lines, total, payments, status: k === 23 ? "failed" : "sent" });
		}
		return out.reverse();
	}
	function ensureSamples() {
		if (samples) return;
		if (POS.state.sample_invoices) { samples = POS.state.sample_invoices; return; }
		samples = POS.state.sample_invoices = buildSamples();
		// مرتجع تجريبي واحد = مرتجعات الوردية في بيانات الوردية (2400) إن أمكن
		const target = (D().shift_totals || {}).returns || 0;
		for (const inv of samples.slice(8)) {
			const i = inv.lines.findIndex((l) => Number.isInteger(l.qty) && target % l.price === 0 && target / l.price <= l.qty);
			if (i < 0 || !target) continue;
			const q = target / inv.lines[i].price;
			returned[inv.no] = { [i]: q };
			const h = +inv.at.slice(0, 2), m = +inv.at.slice(3) + 22;
			returns.push({
				kind: "return", no: window.POS_DOC_NO("RET", retSeq++), ref: inv.no,
				at: `${String(h + Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
				customer: inv.customer, phone: inv.phone, reason: "تالف",
				lines: [{ ...inv.lines[i], qty: q }], total: -target, payments: [{ mode_of_payment: "نقد", amount: -target }], status: "sent",
			});
			break;
		}
	}

	// ===== فواتير الأيام السابقة (محاكاة أرشيف السيرفر + نسخة الجهاز لآخر 7 أيام) =====
	const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
	function dayLabel(ago, d) {
		if (ago === 1) return "أمس";
		return `${WEEKDAYS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
	}
	function buildArchive() {
		const d = D();
		const r = rng(20261216);
		const pick = (a) => a[Math.floor(r() * a.length)];
		const items = d.items.filter((i) => i.price > 0);
		const custs = d.customers || [{ name: "عميل نقدي" }];
		const out = [];
		// 8 فواتير أقدم من أسبوع (على السيرفر فقط) ثم 40 فاتورة في آخر 7 أيام
		const plan = [];
		for (let k = 0; k < 8; k++) plan.push(30 - Math.floor(k / 2) * 6);
		for (let k = 0; k < 40; k++) plan.push(7 - Math.floor((k * 7) / 40));
		let lastAgo = -1, t = 0, seq = 0;
		const cur = parseInt(d.shift.name.split("-").pop(), 10), days = [...new Set(plan)]; // وردية لكل يوم
		plan.forEach((ago, k) => {
			if (ago !== lastAgo) { t = 8 * 60 + Math.floor(r() * 40); lastAgo = ago; seq = 0; }
			t += 15 + Math.floor(r() * 70);
			const day = new Date();
			day.setDate(day.getDate() - ago);
			const at = `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
			const cust = r() < 0.7 ? custs[0] : pick(custs.slice(1));
			const lines = [];
			const used = new Set();
			const n = 1 + Math.floor(r() * 4);
			for (let j = 0; j < n; j++) {
				const it = pick(items);
				if (used.has(it.code)) continue;
				used.add(it.code);
				const qty = it.weighed ? [0.5, 1, 1.5][Math.floor(r() * 3)] : r() < 0.6 ? 1 : 2 + Math.floor(r() * 2);
				// السعر وقت البيع: قد يختلف قليلاً عن السعر الحالي
				const price = r() < 0.2 ? Math.round((it.price * 0.95) / 10) * 10 : it.price;
				lines.push({ code: it.code, name: it.name, price, qty, uom: it.weighed ? "كغ" : it.uom || "حبة" });
			}
			const total = lines.reduce((s, l) => s + lineTotal(l), 0);
			const x = r();
			const pay = cust.credit && x < 0.6 ? { method: CREDIT } : { mode_of_payment: x < 0.6 ? "نقد" : x < 0.75 ? "بطاقة" : x < 0.85 ? "جيب" : x < 0.93 ? "الكريمي" : "فلوسك" };
			out.push({
				kind: "sale", no: window.POS_DOC_NO("INV", ++seq, cur - days.length + days.indexOf(ago), day), at, ago,
				date: day.toISOString().slice(0, 10), day: dayLabel(ago, day),
				customer: cust.name, phone: cust.phone || "", lines, total,
				payments: [{ ...pay, amount: total }], status: "sent", past: true,
			});
		});
		return out.reverse(); // الأحدث أولاً
	}
	function pastList() {
		if (!archive) archive = buildArchive();
		return archive;
	}
	// السيرفر يبحث في فواتير مدة الإرجاع فقط (get_invoices_for_return: posting_date >= اليوم − return_validity_days)
	// رقم فاتورة كامل يُفتح ولو كان أقدم، ويظهر «انتهت مدة الإرجاع»
	function exactNo(inv, q) {
		const s = q.trim().toUpperCase(), qd = digits(s);
		return inv.no.toUpperCase() === s || (qd.length >= 10 && digits(inv.no) === qd);
	}
	function searchPast(server) {
		const q = query.trim().toLowerCase();
		const days = validDays();
		return pastList().filter((inv) => {
			if (!server && inv.ago > DEVICE_DAYS) return false;
			if (!match(inv, filter) || !hit(inv, q)) return false;
			return !days || inv.ago <= days || exactNo(inv, q);
		});
	}
	// ابحث في الأيام السابقة: من السيرفر (مع تأخير) أو من الجهاز بدون نت
	function startPast(key) {
		clearTimeout(archTimer);
		const online = POS.state.online;
		arch = { key, loading: online, hits: online ? [] : searchPast(false), online };
		if (!online) return;
		archTimer = setTimeout(() => {
			if (arch.key !== key) return;
			arch.hits = searchPast(true);
			arch.loading = false;
			if (el && !ret) renderList();
		}, SERVER_DELAY);
	}
	function stopPast() {
		clearTimeout(archTimer);
		arch = { key: null, loading: false, hits: [] };
	}

	// ===== القائمة =====
	function doneList() {
		const src = Array.isArray(POS.state.done_invoices) ? POS.state.done_invoices : [];
		const a = mark ? src.slice(0, Math.max(0, src.length - mark.done)) : src;
		return a.map((v) => ({
			kind: "sale", no: v.no, at: v.at, customer: v.customer || "عميل نقدي",
			phone: ((D().customers || []).find((c) => c.name === v.customer) || {}).phone || "",
			lines: (v.lines || []).map((l) => ({ ...l })), total: v.total,
			// البيع الآجل: المتبقي outstanding_amount يُحسب «آجل» وليس نقداً
			payments: (() => {
				const ps = (v.payments || []).filter((p) => p && p.amount);
				const out = +v.outstanding_amount || 0;
				if (out > 0) return [...ps, { method: CREDIT, amount: out }];
				return ps.length ? ps : [{ mode_of_payment: cashMode(), amount: v.total }];
			})(),
			outstanding_amount: +v.outstanding_amount || 0,
			status: v.offline && !synced.has(v.no) ? "waiting" : "sent", live: true,
			uid: v.uid, sold_at: v.sold_at, synced_at: v.synced_at || syncedAt[v.no] || null,
		}));
	}
	function shiftReturns() {
		return mark ? returns.slice(0, Math.max(0, returns.length - mark.returns)) : returns;
	}
	function all() {
		ensureSamples();
		const sales = [...doneList(), ...(mark ? [] : samples)];
		return [...shiftReturns(), ...sales].sort((a, b) => (a.at === b.at ? 0 : a.at < b.at ? 1 : -1));
	}

	// ===== مصدر واحد للأرقام: الفواتير، الوردية، المزامنة =====
	// POS.invoiceStore() → {all, sales, returns, count, returnCount, total, byMethod, refunds, refundTotal, net, sync:{waiting, failed, sent}, unsent}
	// byMethod و refunds مفاتيحها اسم طريقة الدفع (نقد، بطاقة، جيب…) و«آجل» و«رصيد العميل» و«نقاط الولاء»
	// sync = حالة Offline Invoice Sync: waiting = Pending، failed = Failed، sent = Synced
	function store() {
		const list = all();
		const sales = list.filter((x) => x.kind === "sale");
		const rets = list.filter((x) => x.kind === "return");
		// المبالغ حسب اسم طريقة الدفع (Mode of Payment)، والنقد بعد خصم الباقي (change_amount)
		const cash = cashMode();
		const byMethod = {};
		sales.forEach((inv) => {
			const other = inv.payments.filter((p) => !isCash(p)).reduce((s, p) => s + p.amount, 0);
			const cashPaid = inv.payments.filter(isCash).reduce((s, p) => s + p.amount, 0);
			if (cashPaid) byMethod[cash] = (byMethod[cash] || 0) + Math.max(0, Math.min(cashPaid, inv.total - other));
			inv.payments.forEach((p) => { if (!isCash(p)) { const n = modeName(p); byMethod[n] = (byMethod[n] || 0) + p.amount; } });
		});
		const refunds = {};
		rets.forEach((r) => r.payments.forEach((p) => { const n = modeName(p); refunds[n] = (refunds[n] || 0) + Math.abs(p.amount); }));
		const total = sales.reduce((s, x) => s + x.total, 0);
		const refundTotal = rets.reduce((s, x) => s + Math.abs(x.total), 0);
		const sync = {
			waiting: list.filter((x) => x.status === "waiting"),
			failed: list.filter((x) => x.status === "failed"),
			sent: list.filter((x) => x.status === "sent"),
		};
		return {
			all: list, sales, returns: rets,
			count: sales.length, returnCount: rets.length,
			total, refundTotal, net: total - refundTotal,
			byMethod, refunds, sync,
			unsent: sync.waiting.length + sync.failed.length,
		};
	}
	POS.invoiceStore = store;
	// إعادة إرسال الفواتير التي فشلت (تحتاج نت). ترجع عددها
	store.retryFailed = function () {
		if (!POS.state.online) return 0;
		ensureSamples();
		let n = 0;
		[...samples, ...returns].forEach((x) => { if (x.status === "failed") { x.status = "sent"; x.synced_at = new Date().toISOString(); n++; } });
		if (n) document.dispatchEvent(new CustomEvent("pos:invoices"));
		return n;
	};
	// وردية جديدة: تبدأ الأرقام من الصفر
	store.newShift = function () {
		const a = Array.isArray(POS.state.done_invoices) ? POS.state.done_invoices : [];
		mark = { done: a.length, returns: returns.length };
		retSeq = 1;
	};
	const methods = (inv) => inv.payments.filter((p) => p.amount).map(modeName);
	function match(inv, f) {
		if (f === "all") return true;
		if (f === "return") return inv.kind === "return";
		return inv.kind === "sale" && methods(inv).includes(f);
	}
	function hit(inv, q) {
		if (!q) return true;
		const qd = digits(q);
		if ((/[a-z-]/.test(q) && inv.no.toLowerCase().includes(q)) || (inv.customer || "").includes(q)) return true;
		// أرقام فقط: التسلسل آخر الرقم، أو الرقم الطويل كاملاً، أو المبلغ (السنة واليوم والوردية مشتركة بين كل الفواتير فلا تُطابق وحدها)
		if (/^[\d\s,-]+$/.test(q) && qd.length >= 2 && (seqOf(inv).endsWith(qd) || (qd.length >= 6 && digits(inv.no).includes(qd)) || String(Math.abs(inv.total)).includes(qd))) return true;
		return false;
	}
	function filtered() {
		const q = query.trim().toLowerCase();
		return all().filter((inv) => match(inv, filter) && hit(inv, q));
	}
	// باركود فاتورة: الرقم كما هو، أو أرقامه فقط
	function findByBarcode(q) {
		const s = q.trim().toUpperCase();
		const qd = digits(s);
		if (!qd || qd.length < 5) return null;
		const list = all();
		return list.find((inv) => inv.no.toUpperCase() === s) || (/^\d+$/.test(s) && list.find((inv) => inv.kind === "sale" && (digits(inv.no) === qd || seqOf(inv) === qd))) || null;
	}

	function retLeft(inv, i) {
		if (inv.free) return 999; // بدون فاتورة: لا حد من فاتورة أصلية
		return +(inv.lines[i].qty - ((returned[inv.no] || {})[i] || 0)).toFixed(3);
	}
	function retState(inv) {
		if (inv.kind !== "sale" || !returned[inv.no]) return null;
		const left = inv.lines.reduce((s, _, i) => s + retLeft(inv, i), 0);
		return left <= 0 ? "full" : "part";
	}

	function methodWords(inv) {
		if (inv.kind === "return") return refundWord(modeName(inv.payments[0]));
		return inv.payments.map(modeName).join(" + ");
	}
	// حالة Offline Invoice Sync: Pending / Synced / Failed
	function statusBadge(inv) {
		if (inv.status === "waiting") return `<span class="badge badge--wn">${ico("clock", "xs")}بانتظار الإرسال</span>`;
		if (inv.status === "failed") return `<span class="badge badge--dg">${ico("alert", "xs")}فشل</span>`;
		return `<span class="badge badge--ok">${ico("tick", "xs")}أُرسلت</span>`;
	}
	function kindBadge(inv) {
		if (inv.kind === "return") return `<span class="badge badge--dg">${ico("back", "xs")}مرتجع</span>`;
		const s = retState(inv);
		if (s === "full") return `<span class="badge badge--nf">أُرجعت كلها</span>`;
		if (s === "part") return `<span class="badge badge--nf">أُرجع جزء</span>`;
		return "";
	}
	function lineWord(n) {
		if (n === 1) return "صنف واحد";
		if (n === 2) return "صنفان";
		if (n <= 10) return `${n} أصناف`;
		return `${n} صنفاً`;
	}
	function pic(code) {
		const it = byCode(code);
		if (!it) return "";
		if (it.image) return `<img src="${esc(it.image)}" alt="" loading="lazy" decoding="async">`;
		return POS.art ? POS.art(it) : "";
	}

	function template() {
		return `
		<div class="inv">
			<section class="panel inv-list" aria-labelledby="invTitle">
				<div class="panel__head">
					<div class="inv-head">
						<span class="inv-tile">${ico("receipt", "md")}</span>
						<div>
							<h2 class="panel__title" id="invTitle">فواتير الوردية</h2>
							<span class="panel__note" id="invCount"></span>
						</div>
					</div>
					${canFree() ? `<button class="btn btn--sm" id="freeBtn" title="مرتجع صنف بدون فاتورة">${ico("back")}<span>مرتجع بدون فاتورة</span>${POS.kbd("Alt+R")}</button>` : ""}
				</div>
				<div class="inv-tools">
					<label class="field">${ico("search")}
						<input id="invQ" type="search" placeholder="رقم الفاتورة، العميل، المبلغ، أو امسح باركود الفاتورة" aria-label="بحث في الفواتير" autocomplete="off">
						${POS.kbd("/")}
					</label>
					<div class="seg inv-seg" id="invSeg" role="tablist" aria-label="تصفية"></div>
				</div>
				<div class="inv-rows" id="invRows" role="listbox" tabindex="0" aria-label="الفواتير"></div>
				<div class="inv-foot">
					<span>${POS.kbd("↑ ↓")} تنقّل</span>
					${canReturn() ? `<span>${POS.kbd("Enter")} مرتجع</span>` : ""}
					<span>${POS.kbd("P")} إعادة طباعة</span>
					<span>${POS.kbd("Esc")} مسح البحث</span>
				</div>
			</section>
			<section class="panel inv-detail" id="invDetail" aria-live="polite"></section>
		</div>
		<dialog class="dlg inv-dlg" id="retDlg" aria-labelledby="retTitle"></dialog>`;
	}

	// التصفية: الكل، طرق الدفع المستعملة في الوردية (من POS Profile)، آجل، مرتجع
	function filters() {
		const list = all();
		const keys = [...modes().map((m) => m.mode_of_payment), CREDIT, CUST_CREDIT, POINTS];
		const used = keys.filter((k) => k === filter || list.some((inv) => match(inv, k)));
		return [{ key: "all", label: "الكل" }, ...used.map((k) => ({ key: k, label: k })), { key: "return", label: "مرتجع" }];
	}
	function renderSeg() {
		const list = all();
		el.querySelector("#invSeg").innerHTML = filters().map((f) => {
			const n = list.filter((inv) => match(inv, f.key)).length;
			const on = filter === f.key;
			return `<button role="tab" aria-selected="${on}" class="${on ? "is-on" : ""}" data-f="${f.key}">${f.label}<small class="num">${n}</small></button>`;
		}).join("");
	}

	function renderList() {
		const shiftRows = filtered();
		// لا توجد في هذه الوردية: ابحث في الأيام السابقة
		const q = query.trim();
		const wantPast = q.length >= 2 && !shiftRows.length;
		if (wantPast) {
			const key = `${q}|${filter}|${POS.state.online}`;
			if (arch.key !== key) startPast(key);
		} else if (arch.key) stopPast();
		rows = wantPast ? arch.hits.slice() : shiftRows;
		if (!rows.find((r) => r.no === selNo) && !(wantPast && arch.loading)) selNo = rows[0] ? rows[0].no : null;
		const S = store();
		el.querySelector("#invCount").innerHTML = `<span class="num">${S.count}</span> بيع · <span class="num">${S.returnCount}</span> مرتجع · مبيعات <span class="num">${fmt(S.total)}</span> ريال`;
		renderSeg();
		const box = el.querySelector("#invRows");
		if (!rows.length && !wantPast) {
			box.innerHTML = `<div class="inv-empty">${ico("search", "lg")}<p>${query ? `لا توجد فاتورة تطابق «${esc(query)}».` : "لا توجد فواتير هنا."}</p></div>`;
			renderDetail();
			return;
		}
		const row = (inv) => {
			const on = inv.no === selNo;
			const isRet = inv.kind === "return";
			const sub = isRet ? (inv.ref ? `من <span class="num">${esc(inv.ref)}</span>` : "بدون فاتورة") : `${lineWord(inv.lines.length)} · ${methodWords(inv)}`;
			return `<div class="inv-row${on ? " is-on" : ""}${isRet ? " is-ret" : ""}" role="option" aria-selected="${on}" data-no="${esc(inv.no)}">
				<div class="inv-row__id"><b class="num">${esc(inv.no)}</b><small class="num">${inv.past ? `${esc(inv.day)} · ` : ""}${esc(inv.at)}</small></div>
				<div class="inv-row__who"><b>${esc(inv.customer)}</b><small>${sub}</small></div>
				<div class="inv-row__total"><b class="num">${money(inv.total, isRet)}</b><small>ريال</small></div>
				<div class="inv-row__tags">${expired(inv) ? `<span class="badge badge--nf">${ico("clock", "xs")}انتهت مدة الإرجاع</span>` : inv.status !== "sent" ? kindBadge(inv) + statusBadge(inv) : kindBadge(inv) || statusBadge(inv)}</div>
			</div>`;
		};
		let html = shiftRows.map(row).join("");
		if (wantPast) {
			const days = validDays();
			const where = arch.online ? (days ? `من السيرفر · مدة الإرجاع <span class="num">${days}</span> أيام` : "من السيرفر") : `بدون نت: من الجهاز، آخر <span class="num">${DEVICE_DAYS}</span> أيام فقط`;
			html += `<div class="inv-none">لا توجد في فواتير هذه الوردية.</div>`;
			html += `<div class="inv-group" role="presentation">${ico("calendar", "xs")}<b>من الأيام السابقة</b><small>${where}</small></div>`;
			if (arch.loading) html += `<div class="inv-wait" role="status">${ico("sync")}<span>يبحث في السيرفر…</span></div>`;
			else if (!arch.hits.length) html += `<div class="inv-wait">${ico("search")}<span>لا توجد فاتورة تطابق «${esc(query.trim())}»${arch.online ? "" : ". قد تكون أقدم من أسبوع وتحتاج نت"}.</span></div>`;
			html += arch.hits.map(row).join("");
			if (!arch.loading && !arch.hits.length && canFree()) html += `<button class="btn btn--sm inv-free-hint" data-free>${ico("back")}<span>مرتجع بدون فاتورة</span></button>`;
		}
		box.innerHTML = html;
		keepVisible(box, box.querySelector(".inv-row.is-on"));
		renderDetail();
	}

	function current() {
		return rows.find((r) => r.no === selNo) || null;
	}

	function renderDetail() {
		const box = el.querySelector("#invDetail");
		const inv = current();
		if (!inv) {
			box.innerHTML = `<div class="inv-empty">${ico("receipt", "lg")}<p>اختر فاتورة من القائمة لعرض تفاصيلها.</p></div>`;
			return;
		}
		const isRet = inv.kind === "return";
		const rs = retState(inv);
		const exp = expired(inv);
		const canRet = !isRet && rs !== "full" && !exp;
		const cust = (D().customers || []).find((c) => c.name === inv.customer);
		const meta = isRet
			? [["العميل", esc(inv.customer)], ["من الفاتورة", inv.ref ? `<button class="inv-link num" data-jump="${esc(inv.ref)}">${esc(inv.ref)}</button>` : "بدون فاتورة"], ["السبب", esc(inv.reason)]]
			: [["العميل", `${esc(inv.customer)}${cust && cust.phone ? `<small class="num">${esc(cust.phone)}</small>` : ""}`], inv.past ? ["التاريخ", `<span class="num">${esc(inv.date)}</span>`] : ["الكاشير", esc(D().cashier.name)], ["الصندوق", esc(D().terminal)]];
		const rp = reprints[inv.no] || 0;

		box.innerHTML = `
			<div class="panel__head inv-dhead">
				<div class="inv-head">
					<span class="inv-tile${isRet ? " inv-tile--ret" : ""}">${ico(isRet ? "back" : "receipt", "md")}</span>
					<div>
						<h2 class="panel__title"><span>${isRet ? "مرتجع" : "فاتورة"}</span> <span class="num">${esc(inv.no)}</span></h2>
						<span class="panel__note"><span class="num">${inv.past ? `${esc(inv.day)} · ` : ""}${esc(inv.at)}</span> · ${lineWord(inv.lines.length)}</span>
					</div>
				</div>
				<div class="inv-badges">${exp ? `<span class="badge badge--nf">${ico("clock", "xs")}${expiredWord()}</span>` : inv.past ? `<span class="badge badge--nf">${ico("calendar", "xs")}يوم سابق</span>` : ""}${rp ? `<span class="badge badge--wn">${ico("print", "xs")}نسخة مكررة${rp > 1 ? ` ×<span class="num">${rp}</span>` : ""}</span>` : ""}${kindBadge(inv)}${statusBadge(inv)}</div>
			</div>
			<dl class="inv-meta">${meta.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
			<div class="inv-table" role="table" aria-label="أصناف الفاتورة">
				<div class="inv-tr inv-tr--head" role="row"><span role="columnheader">الصنف</span><span role="columnheader">الكمية</span><span role="columnheader">السعر</span><span role="columnheader">المجموع</span></div>
				<div class="inv-tbody">
				${inv.lines
					.map((l, i) => {
						const back = !isRet ? (returned[inv.no] || {})[i] || 0 : 0;
						return `<div class="inv-tr" role="row">
						<span class="inv-td-name" role="cell"><span class="inv-pic">${pic(l.code)}</span><span><b>${esc(l.name)}</b>${back ? `<small class="inv-back">أُرجع <span class="num">${qfmt(back)}</span></small>` : ""}</span></span>
						<span class="num" role="cell">${qfmt(l.qty)} <small>${esc(l.uom || "")}</small></span>
						<span class="num" role="cell">${fmt(l.price)}</span>
						<span class="num inv-td-sum" role="cell">${money(lineTotal(l), isRet)}</span>
					</div>`;
					})
					.join("")}
				</div>
			</div>
			<div class="inv-sum">
				<div class="inv-pays">
					${inv.payments
						.map((p) => {
							const n = modeName(p);
							return `<div class="inv-pay"><span>${ico(modeIcon(n))}${isRet ? refundWord(n) : n}${p.ref || p.reference_no ? ` <small class="num">(${esc(p.reference_no || p.ref)})</small>` : ""}</span><b class="num">${money(p.amount, isRet)}</b></div>`;
						})
						.join("")}
					${!isRet && change(inv) > 0 ? `<div class="inv-pay inv-pay--change"><span>${ico("cash")}الباقي للعميل</span><b class="num">${fmt(change(inv))}</b></div>` : ""}
				</div>
				<div class="inv-total"><span>${isRet ? "المبلغ المُرجع" : "الإجمالي"}</span><b class="num">${money(inv.total, isRet)}</b><small>ريال</small></div>
			</div>
			<div class="inv-acts">
				${isRet || !canReturn() ? "" : `<button class="btn btn--pri" id="retBtn" ${canRet ? "" : "disabled"}>${ico("back")}<span>مرتجع</span>${POS.kbd("Enter", "kbd--on-dark")}</button>`}
				<button class="btn" id="printBtn">${ico("print")}<span>إعادة طباعة</span>${POS.kbd("P")}</button>
				<button class="btn" id="waBtn">${ico("whatsapp")}<span>إرسال واتساب</span></button>
				${!isRet && exp && canReturn() ? `<span class="panel__note">${expiredWord()}</span>` : !isRet && rs === "full" ? `<span class="panel__note">كل أصنافها أُرجعت</span>` : ""}
			</div>`;
		const rb = box.querySelector("#retBtn");
		if (rb) rb.onclick = () => openReturn();
		box.querySelector("#printBtn").onclick = reprint;
		box.querySelector("#waBtn").onclick = sendWa;
		const j = box.querySelector("[data-jump]");
		if (j) j.onclick = () => jump(j.dataset.jump);
	}

	function jump(no) {
		filter = "all";
		// فاتورة من يوم سابق: ابحث عنها برقمها
		query = all().some((x) => x.no === no) ? "" : no;
		el.querySelector("#invQ").value = query;
		selNo = no;
		renderList();
	}

	function select(no) {
		selNo = no;
		el.querySelectorAll(".inv-row").forEach((r) => {
			const on = r.dataset.no === no;
			r.classList.toggle("is-on", on);
			r.setAttribute("aria-selected", on);
			if (on) keepVisible(el.querySelector("#invRows"), r);
		});
		renderDetail();
	}

	function move(d) {
		if (!rows.length) return;
		const i = Math.max(0, rows.findIndex((r) => r.no === selNo));
		select(rows[Math.min(rows.length - 1, Math.max(0, i + d))].no);
	}

	// كل إعادة طباعة تخرج بعلامة «نسخة مكررة» على الإيصال
	function reprint() {
		const inv = current();
		if (!inv) return;
		reprints[inv.no] = (reprints[inv.no] || 0) + 1;
		POS.toast(`طُبعت ${inv.kind === "return" ? "المرتجع" : "الفاتورة"} ${inv.no} — «نسخة مكررة»`, "print");
		renderDetail();
	}

	// ===== رصيد للعميل (Credit Note): مرتجع بلا دفع، يبقى رصيداً للعميل =====
	// credit_sales.py: get_available_credit / redeem_customer_credit — شاشة البيع تقرأ POS.state.exchange_credit
	// وتعرضه كطريقة دفع «رصيد العميل» في فاتورة البيع التالية
	function addCredit(r) {
		const amount = Math.abs(r.total);
		const prev = POS.state.exchange_credit;
		const keep = prev && prev.amount > 0 ? prev.amount : 0;
		POS.state.exchange_credit = { amount: keep + amount, from: r.no, ref: r.ref || null, at: now(), customer: r.customer };
		document.dispatchEvent(new CustomEvent("pos:exchange", { detail: POS.state.exchange_credit }));
	}
	function sendWa() {
		const inv = current();
		if (!inv) return;
		if (!inv.phone) return POS.toast(`${inv.customer}: لا يوجد رقم جوال`, "warn");
		POS.toast(`أُرسلت ${inv.no} على واتساب إلى ${inv.phone}`, "whatsapp");
	}

	// ===== نافذة المرتجع =====
	// طريقة الإرجاع الافتراضية: طريقة الدفع الأكبر في الفاتورة الأصلية إن كانت Mode of Payment، وإلا النقد
	function mainMethod(inv) {
		const n = modeName(inv.payments.slice().sort((a, b) => b.amount - a.amount)[0]);
		return refundOpts(inv).includes(n) ? n : cashMode();
	}
	// طرق الإرجاع: طرق الدفع في POS Profile + «رصيد للعميل» (allow_customer_credit_payment) + «خصم من الآجل» لفاتورة آجلة
	function refundOpts(inv) {
		const opts = modes().map((m) => m.mode_of_payment);
		if (canCredit()) opts.push(CUST_CREDIT);
		if (!inv.free && methods(inv).includes(CREDIT)) opts.push(CREDIT);
		return opts;
	}
	function retAmount() {
		return ret.inv.lines.reduce((s, l, i) => s + Math.round(l.price * (ret.qty[i] || 0)), 0);
	}
	const reasonOk = () => ret.reason && (ret.reason !== "أخرى" || ret.note.trim());
	const canConfirm = () => retAmount() > 0 && reasonOk();

	function openReturn() {
		const inv = current();
		if (!inv || inv.kind !== "sale" || retState(inv) === "full") return;
		if (!canReturn()) return POS.toast("المرتجع غير مفعّل في إعدادات نقطة البيع", "warn");
		if (expired(inv)) return POS.toast(`${inv.no}: ${expiredWord()}`, "warn");
		ret = { inv, qty: {}, reason: "", note: "", method: mainMethod(inv) };
		showRet();
	}
	// مرتجع بدون فاتورة (allow_return_without_invoice): يمسح الكاشير الأصناف وتُرجع بالسعر الحالي
	function openFree() {
		if (!el || !canFree()) return;
		const inv = { kind: "sale", free: true, no: "", customer: "عميل نقدي", phone: "", lines: [], payments: [{ mode_of_payment: cashMode(), amount: 0 }] };
		ret = { inv, qty: {}, reason: "", note: "", method: cashMode() };
		showRet();
	}
	function findItems(q) {
		const s = q.trim().toLowerCase();
		if (!s) return [];
		const exact = D().items.find((i) => i.barcode === s || i.code === s);
		if (exact) return [exact];
		return D().items.filter((i) => i.price > 0 && [i.name, i.short, i.code, i.barcode, ...(i.aliases || [])].some((v) => String(v || "").toLowerCase().includes(s))).slice(0, 5);
	}
	function addFree(it) {
		const inv = ret.inv;
		let i = inv.lines.findIndex((l) => l.code === it.code);
		if (i < 0) {
			inv.lines.push({ code: it.code, name: it.name, price: it.price, qty: 0, uom: it.weighed ? "كغ" : it.uom || "حبة" });
			i = inv.lines.length - 1;
			ret.qty[i] = it.weighed ? 0 : 1;
		} else if (!it.weighed) ret.qty[i] = (ret.qty[i] || 0) + 1;
		const f = el.querySelector("#retFind");
		f.value = "";
		drawFind();
		drawRows();
		drawFoot();
		const inp = el.querySelector(`#retRows input[data-i="${i}"]`);
		if (it.weighed && inp) inp.focus({ preventScroll: true });
		else f.focus({ preventScroll: true });
	}
	function drawFind() {
		const box = el.querySelector("#retFindList");
		if (!box) return;
		const list = findItems(el.querySelector("#retFind").value);
		box.innerHTML = list.map((it, k) => `<button class="inv-find__it${k === 0 ? " is-on" : ""}" data-code="${esc(it.code)}" tabindex="-1"><span class="inv-pic">${pic(it.code)}</span><span>${esc(it.name)}</span><b class="num">${fmt(it.price)}</b></button>`).join("");
	}
	function showRet() {
		const inv = ret.inv;
		const free = !!inv.free;
		const dlg = el.querySelector("#retDlg");
		dlg.innerHTML = `
			<div class="dlg__head">
				<div class="inv-head">
					<span class="inv-tile inv-tile--ret">${ico("back", "md")}</span>
					${free
						? `<div><h2 class="dlg__title" id="retTitle">مرتجع بدون فاتورة</h2><span class="panel__note">يُرجع بالسعر الحالي</span></div>`
						: `<div><h2 class="dlg__title" id="retTitle">مرتجع من <span class="num">${esc(inv.no)}</span></h2>
					<span class="panel__note">${esc(inv.customer)} · <span class="num">${inv.past ? `${esc(inv.day)} · ` : ""}${esc(inv.at)}</span> · دُفعت ${methodWords(inv)}</span></div>`}
				</div>
				<button class="btn btn--ghost btn--icon" data-x aria-label="إغلاق">${ico("x")}</button>
			</div>
			<div class="dlg__body inv-dlg__body">
				<div class="inv-rl">
					${free
						? `<div class="inv-rl__head inv-find"><label class="field">${ico("scan")}<input id="retFind" type="search" placeholder="امسح باركود الصنف أو اكتب اسمه" autocomplete="off" aria-label="صنف مُرجع"></label></div><div class="inv-find__list" id="retFindList"></div>`
						: `<div class="inv-rl__head"><span>اختر الأصناف المُرجعة</span><button class="btn btn--sm btn--ghost" data-allq>${ico("check")}<span>الكل</span>${POS.kbd("Alt+A")}</button></div>`}
					<div class="inv-rl__rows" id="retRows"></div>
				</div>
				<div class="inv-rf">
					<label class="inv-lbl" for="retReason">السبب <span class="shift-req">مطلوب</span></label>
					<div class="inv-reasons seg" id="retReason" role="radiogroup" aria-label="سبب المرتجع">
						${REASONS.map((r, k) => `<button role="radio" aria-checked="false" data-r="${r}">${POS.kbd(k + 1)}${r}</button>`).join("")}
					</div>
					<div class="field inv-note" id="retNoteBox" hidden><input id="retNote" type="text" placeholder="اكتب السبب" autocomplete="off" aria-label="سبب آخر"></div>
				</div>
				<div class="inv-rf">
					<span class="inv-lbl">طريقة الإرجاع</span>
					<div class="seg inv-methods" id="retMethod" role="radiogroup" aria-label="طريقة الإرجاع"></div>
				</div>
				<div id="retNet"></div>
			</div>
			<div class="dlg__foot inv-dlg__foot">
				<div class="inv-dlg__sum"><span>يُرجع للعميل</span><b class="num" id="retSum">0</b><small>ريال</small></div>
				<button class="btn" data-x><span>رجوع</span>${POS.kbd("Esc")}</button>
				<button class="btn btn--pri btn--lg" id="retOk">${ico("back")}<span class="inv-ok-lbl">سجّل المرتجع</span>${POS.kbd("Enter", "kbd--on-dark")}</button>
			</div>`;

		dlg.querySelectorAll("[data-x]").forEach((b) => (b.onclick = closeReturn));
		const aq = dlg.querySelector("[data-allq]");
		if (aq) aq.onclick = allQty;
		if (free) {
			const f = dlg.querySelector("#retFind");
			f.addEventListener("input", drawFind);
			dlg.querySelector("#retFindList").onclick = (e) => {
				const b = e.target.closest("[data-code]");
				if (b) addFree(byCode(b.dataset.code));
			};
		}
		dlg.querySelector("#retOk").onclick = confirmReturn;
		dlg.querySelector("#retReason").onclick = (e) => {
			const b = e.target.closest("[data-r]");
			if (b) pickReason(b.dataset.r);
		};
		dlg.querySelector("#retNote").addEventListener("input", (e) => { ret.note = e.target.value; drawFoot(); });
		dlg.querySelector("#retMethod").onclick = (e) => {
			const b = e.target.closest("[data-m]");
			if (b) { ret.method = b.dataset.m; drawMethod(); drawFoot(); }
		};
		const rowsBox = dlg.querySelector("#retRows");
		rowsBox.addEventListener("click", (e) => {
			const b = e.target.closest("[data-step]");
			if (!b) return;
			const i = +b.closest("[data-i]").dataset.i;
			stepQty(i, +b.dataset.step);
		});
		rowsBox.addEventListener("input", (e) => {
			const inp = e.target.closest("input[data-i]");
			if (!inp) return;
			setQty(+inp.dataset.i, +inp.value || 0, false);
		});
		rowsBox.addEventListener("focusin", (e) => { if (e.target.matches("input")) e.target.select(); });

		drawRows();
		drawReason();
		drawMethod();
		drawFoot();
		dlg.showModal();
		const first = free ? dlg.querySelector("#retFind") : dlg.querySelector("#retRows input:not(:disabled)");
		if (first) first.focus({ preventScroll: true });
	}
	// اختيار السبب (نقرة أو 1–4) ثم الانتقال للخطوة التالية حتى يكفي Enter
	function pickReason(r) {
		if (!ret) return;
		ret.reason = r;
		drawReason();
		drawFoot();
		const dlg = el.querySelector("#retDlg");
		let next;
		if (r === "أخرى") next = dlg.querySelector("#retNote");
		else if (retAmount() <= 0) next = dlg.querySelector("#retFind") || dlg.querySelector("#retRows input:not(:disabled)");
		else next = dlg.querySelector("#retOk");
		if (next) next.focus({ preventScroll: true });
	}

	function stepQty(i, dir) {
		const left = retLeft(ret.inv, i);
		const whole = Number.isInteger(left);
		const cur = ret.qty[i] || 0;
		setQty(i, whole ? cur + dir : dir > 0 ? left : 0, true);
	}
	function setQty(i, v, redraw) {
		const left = retLeft(ret.inv, i);
		ret.qty[i] = Math.max(0, Math.min(left, v));
		if (redraw) {
			const inp = el.querySelector(`#retRows input[data-i="${i}"]`);
			if (inp) inp.value = ret.qty[i] ? qfmt(ret.qty[i]) : "";
		}
		drawRowSums();
		drawFoot();
	}
	function allQty() {
		const every = ret.inv.lines.every((_, i) => (ret.qty[i] || 0) === retLeft(ret.inv, i));
		ret.inv.lines.forEach((_, i) => (ret.qty[i] = every ? 0 : retLeft(ret.inv, i)));
		drawRows();
		drawFoot();
	}

	function drawRows() {
		const inv = ret.inv;
		if (inv.free && !inv.lines.length) {
			el.querySelector("#retRows").innerHTML = `<p class="inv-rr__empty">امسح الأصناف التي أعادها العميل.</p>`;
			return;
		}
		el.querySelector("#retRows").innerHTML = inv.lines
			.map((l, i) => {
				const left = retLeft(inv, i);
				const done = left <= 0;
				const q = ret.qty[i] || 0;
				const sub = inv.free
					? `السعر الحالي <span class="num">${fmt(l.price)}</span> / ${esc(l.uom || "")}`
					: `<span class="num">${fmt(l.price)}</span> · بيع <span class="num">${qfmt(l.qty)}</span> ${esc(l.uom || "")}${done ? " · أُرجع كله" : left < l.qty ? ` · المتبقي <span class="num">${qfmt(left)}</span>` : ""}`;
				return `<div class="inv-rr${done ? " is-done" : ""}" data-i="${i}">
					<span class="inv-pic">${pic(l.code)}</span>
					<span class="inv-rr__name"><b>${esc(l.name)}</b><small>${sub}</small></span>
					<span class="shift-step inv-step">
						<button class="shift-step__btn" data-step="-1" tabindex="-1" aria-label="أنقص" ${done ? "disabled" : ""}>${ico("minus")}</button>
						<input class="shift-step__in num" data-i="${i}" type="number" inputmode="decimal" min="0" ${inv.free ? "" : `max="${left}"`} step="${Number.isInteger(left) ? 1 : "any"}" value="${q ? qfmt(q) : ""}" placeholder="0" aria-label="كمية ${esc(l.name)} المُرجعة" ${done ? "disabled" : ""}>
						<button class="shift-step__btn" data-step="1" tabindex="-1" aria-label="زِد" ${done ? "disabled" : ""}>${ico("plus")}</button>
					</span>
					<b class="num inv-rr__sum" data-sum></b>
				</div>`;
			})
			.join("");
		drawRowSums();
	}
	function drawRowSums() {
		el.querySelectorAll("#retRows .inv-rr").forEach((r) => {
			const i = +r.dataset.i;
			const v = Math.round(ret.inv.lines[i].price * (ret.qty[i] || 0));
			const s = r.querySelector("[data-sum]");
			s.textContent = fmt(v);
			s.classList.toggle("is-zero", !v);
			r.classList.toggle("is-on", v > 0);
		});
	}
	function drawReason() {
		el.querySelectorAll("#retReason [data-r]").forEach((b) => {
			const on = b.dataset.r === ret.reason;
			b.classList.toggle("is-on", on);
			b.setAttribute("aria-checked", on);
		});
		el.querySelector("#retNoteBox").hidden = ret.reason !== "أخرى";
	}
	function drawMethod() {
		const orig = ret.inv.free ? [] : methods(ret.inv);
		el.querySelector("#retMethod").innerHTML = refundOpts(ret.inv)
			.map((m) => {
				const on = ret.method === m;
				const word = m === cashMode() ? m : m === CUST_CREDIT ? "رصيد للعميل" : m === CREDIT ? "خصم من الآجل" : m;
				return `<button role="radio" aria-checked="${on}" class="${on ? "is-on" : ""}" data-m="${esc(m)}">${ico(modeIcon(m))}${esc(word)}${orig.includes(m) ? `<small>الأصلية</small>` : ""}</button>`;
			})
			.join("");
	}
	function drawFoot() {
		const dlg = el.querySelector("#retDlg");
		const amt = retAmount();
		dlg.querySelector("#retSum").textContent = fmt(amt);
		// النت والدرج
		const notes = [];
		if (ret.method === cashMode() && amt > 0) notes.push(`<span class="inv-hint">${ico("cash")}أعطِ العميل <b class="num">${fmt(amt)}</b> ريال من الدرج</span>`);
		else if (ret.method === CUST_CREDIT && amt > 0) notes.push(`<span class="inv-hint">${ico("back")}لا يخرج نقد: يبقى <b class="num">${fmt(amt)}</b> ريال رصيداً للعميل ويُستخدم في فاتورة البيع التالية</span>`);
		else if (ret.method === CREDIT && amt > 0) notes.push(`<span class="inv-hint">${ico("receipt")}يُخصم <b class="num">${fmt(amt)}</b> ريال من المبلغ المستحق على العميل</span>`);
		else if (amt > 0) notes.push(`<span class="inv-hint">${ico(modeIcon(ret.method))}يُرجع <b class="num">${fmt(amt)}</b> ريال عبر ${esc(ret.method)}</span>`);
		if (!POS.state.online) notes.push(`<span class="inv-hint inv-hint--wn">${ico("wifioff")}بدون نت: يُحفظ المرتجع على الجهاز ويُرسل لاحقاً</span>`);
		dlg.querySelector("#retNet").innerHTML = notes.length ? `<div class="inv-hints">${notes.join("")}</div>` : "";

		const ok = dlg.querySelector("#retOk");
		ok.disabled = !canConfirm();
		ok.querySelector(".inv-ok-lbl").textContent = amt > 0 ? `أرجِع ${fmt(amt)} ريال` : "سجّل المرتجع";
	}

	function confirmReturn() {
		if (!ret) return;
		if (!canConfirm()) {
			const dlg = el.querySelector("#retDlg");
			if (retAmount() <= 0) { const f = dlg.querySelector("#retRows input:not(:disabled)"); if (f) f.focus({ preventScroll: true }); }
			else if (!ret.reason) dlg.querySelector("#retReason [data-r]").focus({ preventScroll: true });
			else if (!reasonOk()) dlg.querySelector("#retNote").focus({ preventScroll: true });
			return;
		}
		const inv = ret.inv;
		const amt = retAmount();
		const offline = !POS.state.online;
		const lines = [];
		const back = inv.free ? {} : (returned[inv.no] = returned[inv.no] || {});
		inv.lines.forEach((l, i) => {
			const q = ret.qty[i] || 0;
			if (!q) return;
			lines.push({ ...l, qty: q });
			back[i] = +((back[i] || 0) + q).toFixed(3);
		});
		const no = window.POS_DOC_NO("RET", retSeq++);
		// Sales Invoice: is_return = 1، return_against = الفاتورة الأصلية
		const m = ret.method;
		const pay = m === CUST_CREDIT || m === CREDIT ? { method: m, amount: -amt } : { mode_of_payment: m, amount: -amt };
		const r = {
			kind: "return", no, is_return: 1, return_against: inv.free ? null : inv.no,
			ref: inv.free ? null : inv.no, refDay: inv.past ? inv.date : null, at: now(), customer: inv.customer, phone: inv.phone,
			reason: ret.reason === "أخرى" ? ret.note.trim() : ret.reason,
			lines, total: -amt, payments: [pay],
			status: offline ? "waiting" : "sent", noref: !!inv.free,
		};
		returns.unshift(r);
		if (offline) POS.addPending();
		closeReturn();
		if (m === CUST_CREDIT) {
			addCredit(r);
			POS.toast(`أُضيف رصيد للعميل — يُستخدم في فاتورة البيع التالية (${fmt(amt)} ريال)${offline ? " · محفوظ على الجهاز" : ""}`, "back", { label: "إلى البيع", fn: () => POS.go("sale") });
		} else {
			const how = m === cashMode() ? "نقداً من الدرج" : refundWord(m);
			POS.toast(`سُجّل المرتجع ${no}: ${fmt(amt)} ريال ${how}${offline ? " · محفوظ على الجهاز" : ""}`, "back");
		}
		if (filter !== "all" && filter !== "return") filter = "all";
		query = "";
		el.querySelector("#invQ").value = "";
		selNo = no;
		renderList();
	}

	function closeReturn() {
		const dlg = el && el.querySelector("#retDlg");
		if (dlg && dlg.open) dlg.close();
		ret = null;
		const list = el && el.querySelector("#invRows");
		if (list) list.focus({ preventScroll: true });
	}

	function retKey(e) {
		const dlg = el.querySelector("#retDlg");
		if (e.key === "Escape") { e.preventDefault(); closeReturn(); return true; }
		if (e.altKey && e.code === "KeyA" && !ret.inv.free) { e.preventDefault(); allQty(); return true; }
		// السبب بالأرقام 1–4 (أو Alt+1..4 من داخل خانة رقم)
		const inText = e.target.matches && e.target.matches("input");
		const n = e.altKey && /^Digit[1-4]$/.test(e.code) ? +e.code.slice(5) : !inText && !e.altKey && !e.ctrlKey && /^[1-4]$/.test(e.key) ? +e.key : 0;
		if (n) { e.preventDefault(); pickReason(REASONS[n - 1]); return true; }
		// خانة البحث عن صنف (مرتجع بدون فاتورة)
		if (e.target.id === "retFind") {
			if (e.key === "Enter") {
				e.preventDefault();
				const v = e.target.value.trim();
				const list = findItems(v);
				if (list.length) addFree(list[0]);
				else if (v) POS.toast(`لا يوجد صنف «${v}»`, "warn");
				else if (retAmount() > 0) confirmReturn();
				return true;
			}
			if (e.key === "ArrowDown") {
				const f = dlg.querySelector("#retRows input:not(:disabled)");
				if (f) { e.preventDefault(); f.focus({ preventScroll: true }); return true; }
			}
			return false;
		}
		const inp = e.target.closest && e.target.closest("#retRows input");
		if (inp) {
			const all = [...dlg.querySelectorAll("#retRows input:not(:disabled)")];
			const k = all.indexOf(inp);
			const i = +inp.dataset.i;
			if (e.key === "ArrowDown" || e.key === "ArrowUp") {
				e.preventDefault();
				const t = all[k + (e.key === "ArrowDown" ? 1 : -1)] || (k === 0 && e.key === "ArrowUp" && dlg.querySelector("#retFind"));
				if (t) t.focus({ preventScroll: true });
				return true;
			}
			if (e.key === "+" || e.key === "-") { e.preventDefault(); stepQty(i, e.key === "+" ? 1 : -1); return true; }
		}
		if (e.key === "Enter" && !e.target.closest("[data-x], [data-r], [data-m], [data-allq]")) {
			e.preventDefault();
			confirmReturn();
			return true;
		}
		return false;
	}

	function focus() {
		const q = el && el.querySelector("#invQ");
		if (q) q.focus({ preventScroll: true });
	}

	function onSynced() {
		const t = new Date().toISOString();
		returns.forEach((r) => { if (r.status === "waiting") { r.status = "sent"; r.synced_at = t; } });
		(POS.state.done_invoices || []).forEach((v) => { if (v.offline && !synced.has(v.no)) { synced.add(v.no); syncedAt[v.no] = t; } });
		if (el) renderList();
	}
	document.addEventListener("pos:synced", onSynced);
	document.addEventListener("pos:invoices", () => { if (el && !ret) renderList(); });
	// الإعدادات تغيّرت (مدة الإرجاع، السماح بالمرتجع…): أعد رسم الشاشة
	document.addEventListener("pos:settings", () => { if (el && !ret) { const q = el.querySelector("#invQ"); const v = q ? q.value : ""; el.innerHTML = template(); mountBind(el, v); } });
	// تغيّر النت أثناء البحث في الأيام السابقة: أعد البحث بالمصدر الصحيح
	document.addEventListener("DOMContentLoaded", () => {
		const net = document.getElementById("netBtn");
		if (net) new MutationObserver(() => { if (el && !ret && arch.key && arch.online !== POS.state.online) renderList(); }).observe(net, { attributes: true, attributeFilter: ["class"] });
	});

	POS.register("invoices", {
		title: "الفواتير",
		icon: "receipt",
		hot: "F3",
		mount(root) {
			el = root;
			root.innerHTML = template();
			mountBind(root, query);
		},
		unmount() {
			const dlg = el && el.querySelector("#retDlg");
			if (dlg && dlg.open) dlg.close();
			ret = null;
			el = null;
		},
		onKey,
		focus,
	});

	function mountBind(root, qv) {
		query = qv || "";
		const q = root.querySelector("#invQ");
		q.value = query;
		q.addEventListener("input", () => {
			query = q.value;
			renderList();
		});
		root.querySelector("#invSeg").onclick = (e) => {
			const b = e.target.closest("[data-f]");
			if (!b) return;
			filter = b.dataset.f;
			renderList();
		};
		const fb = root.querySelector("#freeBtn");
		if (fb) fb.onclick = openFree;
		const box = root.querySelector("#invRows");
		// نقرة تختار الفاتورة بدون إعادة بناء القائمة؛ نقرة على المختارة (أو نقرتان) تفتح المرتجع
		box.addEventListener("click", (e) => {
			if (e.target.closest("[data-free]")) return openFree();
			const r = e.target.closest(".inv-row");
			if (!r) return;
			if (r.dataset.no !== selNo) select(r.dataset.no); // المرتجع من زره أو Enter فقط — حتى لا يفتح بالخطأ
		});
		renderList();
		focus();
	}

	function onKey(e) {
		if (!el) return false;
		if (el.querySelector("#retDlg[open]")) return retKey(e);
		const t = e.target;
		const inSearch = t && t.id === "invQ";
		const inField = t && t.matches && t.matches("input, textarea, select");
		if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			move(e.key === "ArrowDown" ? 1 : -1);
			if (inSearch) el.querySelector("#invRows").focus({ preventScroll: true });
			return true;
		}
		if (e.key === "/" && !inSearch) { e.preventDefault(); focus(); return true; }
		if (e.altKey && e.code === "KeyR") { e.preventDefault(); if (canFree()) openFree(); return true; }
		// P تعيد الطباعة؛ ومن خانة البحث أيضاً إذا كانت فارغة
		const emptySearch = inSearch && !t.value;
		if ((e.code === "KeyP" || e.key === "p" || e.key === "P" || e.key === "ح") && (e.altKey || !inField || emptySearch) && !e.ctrlKey && !e.metaKey) {
			e.preventDefault();
			reprint();
			return true;
		}
		if (e.key === "Escape") {
			if (query || filter !== "all") {
				query = "";
				filter = "all";
				el.querySelector("#invQ").value = "";
				renderList();
			}
			focus();
			return true;
		}
		if (e.key === "Enter" && !(t.closest && t.closest("button"))) {
			e.preventDefault();
			// باركود فاتورة ممسوح في البحث
			if (inSearch && query.trim()) {
				if (arch.loading) return true; // ينتظر نتيجة السيرفر
				const hit = findByBarcode(query);
				if (hit) {
					jump(hit.no);
					el.querySelector("#invRows").focus({ preventScroll: true });
					POS.toast(`فُتحت الفاتورة ${hit.no}`, "scan");
					return true;
				}
			}
			if (canReturn()) openReturn();
			return true;
		}
		return false;
	}
})();
