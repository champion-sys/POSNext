// الهيكل العام: الحالة، التنقل بين الشاشات، الاختصارات العامة، الإشعارات
(function () {
	const D = window.POS_DATA;

	const POS = (window.POS = {
		data: D,
		state: {
			online: true,
			pending: 0, // فواتير بانتظار الإرسال
			next_no: D.shift.invoices + 1, // تسلسل الفواتير داخل الوردية
			screen: null,
			density: "compact",
		},
		screens: {},
		current: null,
		// الجوال: واجهة تطبيق (تنقل سفلي وسلة منبثقة) — انظر mobile.js و mobile.css
		mobile: matchMedia("(max-width: 600px)").matches,

		ico(name, size = "sm") {
			const g = window.ICONS[name];
			return g ? `<span class="wa-ico wa-ico--${size}" aria-hidden="true">${g}</span>` : "";
		},
		fmt(n) {
			return (Math.round(n) || 0).toLocaleString("en-US");
		},
		kbd(k, cls = "") {
			return `<kbd class="kbd ${cls}">${k}</kbd>`;
		},
		esc(s) {
			return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
		},
		toast(msg, icon = "tick", action) {
			const w = document.querySelector(".toast-wrap");
			w.querySelectorAll(".toast").forEach((x, i, all) => { if (i < all.length - 1) x.remove(); });
			const t = document.createElement("div");
			t.className = "toast";
			t.innerHTML = POS.ico(icon) + `<span>${msg}</span>`;
			if (action) {
				const b = document.createElement("button");
				b.className = "toast__act"; b.textContent = action.label;
				b.onclick = () => { t.remove(); action.fn(); };
				t.appendChild(b); t.classList.add("has-act");
			}
			w.appendChild(t);
			setTimeout(() => t.remove(), action ? 5000 : 2600);
		},
		invoice_no() {
			return window.POS_DOC_NO("INV", POS.state.next_no++);
		},

		/** تسجيل شاشة: {title, icon, hot, mount(el), unmount?(), onKey?(e) → true إذا استهلكت المفتاح} */
		register(key, screen) {
			POS.screens[key] = screen;
		},
		go(key) {
			if (POS.state.screen === key) return;
			const s = POS.screens[key];
			if (!s) return;
			if (POS.current && POS.current.unmount) POS.current.unmount();
			const el = document.getElementById("screen");
			el.innerHTML = "";
			el.dataset.screen = key;
			POS.state.screen = key;
			POS.current = s;
			s.mount(el);
			renderTabs();
			document.documentElement.dataset.screen = key;
			document.dispatchEvent(new CustomEvent("pos:screen", { detail: key }));
		},
		remount() {
			const k = POS.state.screen;
			if (!k) return;
			POS.state.screen = null;
			POS.go(k);
		},

		setOnline(v) {
			POS.state.online = v;
			if (v && POS.state.pending) {
				const n = POS.state.pending;
				renderStatus("syncing");
				setTimeout(() => {
					POS.state.pending = 0;
					renderStatus();
					POS.toast(`أُرسلت ${n} فاتورة إلى السيرفر`, "sync");
					document.dispatchEvent(new CustomEvent("pos:synced"));
				}, 1400);
			} else renderStatus();
		},
		addPending() {
			POS.state.pending++;
			renderStatus();
		},
		// الطابعة: أيقونة حالة فقط (تبقى الدالة لمن يستدعيها)
		setPrinter() {},
		setDensity(d) {
			POS.state.density = d;
			document.documentElement.dataset.density = POS.mobile ? "comfortable" : d; // الجوال لمس دائماً
			const b = document.getElementById("touchBtn");
			b.setAttribute("aria-pressed", d === "comfortable");
			document.dispatchEvent(new CustomEvent("pos:density"));
		},
		// الهوامش: dense = مضغوط (الافتراضي)، cozy = مريح. تُحفظ على هذا الجهاز
		setSpacing(v, save) {
			v = v === "cozy" ? "cozy" : "dense";
			POS.state.spacing = v;
			document.documentElement.dataset.spacing = v;
			document.querySelectorAll('[data-sp], [data-seg="spacing"]').forEach((b) => b.setAttribute("aria-checked", (b.dataset.sp || b.dataset.v) === v));
			if (save) { try { localStorage.setItem("pos.spacing", v); } catch (e) { /* */ } }
			document.dispatchEvent(new CustomEvent("pos:density"));
		},
	});

	function renderTabs() {
		const nav = document.getElementById("tabs");
		nav.innerHTML = Object.keys(POS.screens)
			.filter((k) => POS.screens[k].tab !== false)
			.map((k) => {
				const s = POS.screens[k];
				const on = POS.state.screen === k;
				return `<button class="tab${on ? " is-on" : ""}" data-go="${k}" aria-current="${on ? "page" : "false"}">
					${POS.ico(s.icon)}<span>${s.title}</span>${POS.kbd(s.hot)}</button>`;
			})
			.join("");
	}

	function renderStatus(mode) {
		const el = document.getElementById("netBtn");
		const { online } = POS.state;
		let pending = POS.state.pending, failed = 0;
		try { const st = POS.invoiceStore && POS.invoiceStore(); if (st) { pending = Math.max(pending, st.unsent); failed = st.sync.failed.length; } } catch (e) { /* */ }
		let cls, icon, label, sub;
		if (mode === "syncing") {
			cls = "is-sync"; icon = "sync"; label = "يرسل الفواتير…"; sub = "";
		} else if (online) {
			cls = "is-on"; icon = "wifi"; label = "متصل"; sub = failed || pending ? "" : "كل شيء مُرسل";
		} else {
			cls = "is-off"; icon = "wifioff"; label = "بدون نت"; sub = "البيع مستمر";
		}
		el.className = `net ${cls}`;
		el.innerHTML = `${POS.ico(icon)}<span class="net__txt"><b>${label}</b>${sub ? `<small>${sub}</small>` : ""}</span>`;
		el.title = "حالة الاتصال بالسيرفر (اضغط للتجربة: قطع/وصل النت)";
		el.setAttribute("aria-label", `حالة الاتصال: ${label}`);
		// شارة هادئة بجانب الاتصال: ما لم يُرسل بعد — تفتح مركز المزامنة بلمسة
		const q = document.getElementById("syncChip");
		if (q) {
			const n = failed || pending;
			q.hidden = !n || mode === "syncing";
			q.className = `net-q ${failed ? "is-dg" : "is-wn"}`;
			const txt = failed ? `${failed} لم تُرسل` : `${pending} تنتظر`;
			q.innerHTML = `${POS.ico(failed ? "warn" : "clock")}<span class="num">${txt}</span>`;
			q.title = failed ? "فواتير فشل إرسالها — افتح مركز المزامنة لإعادة الإرسال" : "فواتير بانتظار الإرسال — افتح مركز المزامنة";
			q.setAttribute("aria-label", q.title);
		}
	}

	function buildShell() {
		const c = D.cashier;
		document.getElementById("app").innerHTML = `
		<header class="top">
			<div class="top__brand">
				<span class="top__mark">${POS.ico("store", "md")}</span>
				<span class="top__titles"><b>${D.store}</b><small>صندوق ${D.terminal} · الوردية من ${D.shift.opened_at}</small></span>
			</div>
			<nav class="tabs" id="tabs" aria-label="الشاشات"></nav>
			<div class="top__end">
				<div class="top__grp">
					<button class="net" id="netBtn" type="button"></button>
					<button class="net-q" id="syncChip" type="button" hidden></button>
				</div>
				<span class="top__sep" aria-hidden="true"></span>
				<div class="top__grp">
					<span class="dev" id="devPrint" title="الطابعة">${POS.ico("print")}<span class="dev__l">الطابعة</span></span>
					<span class="dev" title="الميزان">${POS.ico("scale")}<span class="dev__l">الميزان</span></span>
					<button class="btn btn--ghost btn--sm top__b" id="dispBtn" type="button" title="افتح شاشة العميل في نافذة ثانية" aria-label="شاشة العميل">${POS.ico("monitor")}<span class="top__l">شاشة العميل</span></button>
					<span class="top__sp" id="spSeg" role="radiogroup" aria-label="الهوامش" title="الهوامش بين العناصر">
						<button type="button" role="radio" data-sp="dense">مضغوط</button><button type="button" role="radio" data-sp="cozy">مريح</button>
					</span>
					<button class="btn btn--ghost btn--sm top__b" id="touchBtn" type="button" aria-pressed="false" title="وضع اللمس: أزرار أكبر للمس بالإصبع">${POS.ico("hand")}<span>وضع اللمس</span></button>
					<button class="btn btn--ghost btn--sm top__b top__keys" id="keysBtn" type="button" title="اختصارات الكيبورد (?)" aria-label="اختصارات الكيبورد">${POS.ico("keyboard")}<span class="top__l">الاختصارات</span></button>
				</div>
				<span class="top__sep" aria-hidden="true"></span>
				<div class="top__grp">
					<span class="who" title="الكاشير: ${c.name}"><span class="who__av">${c.initials}</span><span class="who__name">${c.name}</span></span>
					<button class="btn btn--ghost btn--sm top__b" id="lockBtn" type="button" title="قفل الشاشة (Ctrl+L) — الفاتورة الحالية تبقى محفوظة" aria-label="قفل الشاشة">${POS.ico("lock")}<span class="top__l">قفل</span></button>
				</div>
			</div>
		</header>
		<main id="screen" class="screen"></main>
		<div class="toast-wrap" aria-live="polite"></div>
		<dialog class="dlg keys" id="keysDlg"></dialog>
		<div class="lock" id="lock" hidden>
			<div class="lock__card">
				<span class="who__av lock__av">${c.initials}</span>
				<b>${c.name}</b>
				<small>الشاشة مقفلة — الفاتورة الحالية محفوظة</small>
				<div class="field lock__pin">${POS.ico("lock")}<input id="pin" type="password" inputmode="numeric" maxlength="4" placeholder="الرمز السري — 4 أرقام" aria-label="الرمز السري"></div>
			</div>
		</div>`;

		document.getElementById("tabs").addEventListener("click", (e) => {
			const b = e.target.closest("[data-go]");
			if (b) POS.go(b.dataset.go);
		});
		document.getElementById("netBtn").addEventListener("click", (e) => {
			// «فشل إرسالها» يفتح لوحة المزامنة في المعلّقة بدل تبديل النت
			POS.setOnline(!POS.state.online);
		});
		document.getElementById("syncChip").addEventListener("click", () => POS.go(POS.screens.sync ? "sync" : "held"));
		document.getElementById("touchBtn").addEventListener("click", () =>
			POS.setDensity(POS.state.density === "compact" ? "comfortable" : "compact")
		);
		document.getElementById("spSeg").addEventListener("click", (e) => {
			const b = e.target.closest("[data-sp]");
			if (!b) return;
			POS.setSpacing(b.dataset.sp, true);
			if (POS.current && POS.current.focus) POS.current.focus();
		});
		document.getElementById("keysBtn").addEventListener("click", openKeys);
		document.getElementById("dispBtn").addEventListener("click", () => window.open("customer.html", "pos-display", "width=1024,height=600"));
		document.getElementById("lockBtn").addEventListener("click", lock);
		document.getElementById("lock").addEventListener("pointerup", () => document.getElementById("pin").focus());
		document.getElementById("pin").addEventListener("input", (e) => {
			if (e.target.value.length === 4) unlock();
		});
		renderStatus();
	}

	function lock() {
		const l = document.getElementById("lock");
		l.hidden = false;
		const p = document.getElementById("pin");
		p.value = "";
		p.focus();
	}
	function unlock() {
		document.getElementById("lock").hidden = true;
		if (POS.current && POS.current.focus) POS.current.focus();
	}

	function openKeys() {
		const cfg = (k, d) => { const v = cfgv(k, d); return v === true || v === 1 || v === "1"; };
		const sale = [["F2", "البحث / الباركود"], ["Alt+F", "فحص سعر بدون إضافة"], ["Alt+I", "معلومات الصنف وسعره"], ["Alt+S", "خيارات السطر"], ["٣*حليب", "كمية ثم صنف"]];
		if (cfg("allow_user_to_edit_rate", false)) sale.push(["=1200", "سعر السطر المختار"]);
		sale.push(["↑ ↓", "التنقل بين سطور السلة"], ["+ / −", "زيادة وإنقاص الكمية"], ["Delete", "حذف السطر"], ["F4", cfg("allow_user_to_edit_additional_discount", true) ? "خصم الفاتورة / كوبون" : "كوبون"], ["F6", "العميل"], ["Alt+N", "عميل جديد"], ["F9", "حفظ كمسودة"], ["F8", "الدفع"], ["F12", "نقداً بالضبط"]);
		if (cfg("allow_print_last_invoice", true)) sale.push(["Alt+P", "إعادة طباعة آخر فاتورة"]);
		sale.push(["Alt+V", "تبديل عرض الأصناف"], ["Alt+C", "تبديل عرض السلة"]);
		const pay = [["Alt+1..9", "إضافة طريقة دفع بالترتيب"], ["↑ ↓", "التنقل بين طرق الدفع"], ["F5", "أكمل الباقي في السطر"], ["Alt+⌫", "حذف طريقة الدفع"]];
		if (cfg("allow_credit_sale", true)) pay.push(["Alt+A", "بيع آجل (المتبقي على حساب العميل)"]);
		pay.push(["Enter", "إتمام البيع"], ["Esc", "رجوع"]);
		const groups = [
			["البيع", sale],
			["الدفع", pay],
			["عام", [["F1", "شاشة البيع"], ["F3", "الفواتير والمرتجعات"], ["F10", "المسودات"], ["F7", "الوردية"], ["Ctrl+M", "القائمة"], ["Ctrl+L", "قفل الشاشة"], ["?", "هذه القائمة"]]],
			["الفواتير والوردية", [["/", "البحث في الفواتير"], ["Enter", "فاتورة مرتجعة"], ["P", "إعادة طباعة"], ["Alt+R", "مرتجع بدون فاتورة"], ["1..4", "اختيار سبب الإرجاع"], ["Ctrl+Enter", "انتهيت من العد"], ["Alt+Z", "إغلاق الوردية"]]],
		];
		const dlg = document.getElementById("keysDlg");
		dlg.innerHTML = `<div class="dlg__head"><h2 class="dlg__title">اختصارات الكيبورد</h2><button class="btn btn--ghost btn--sm btn--icon" data-close aria-label="إغلاق">${POS.ico("x")}</button></div>
			<div class="dlg__body keys__grid">${groups
				.map(([t, rows]) => `<section class="keys__g"><h3>${t}</h3>${rows.map(([k, l]) => `<div class="keys__row"><span>${l}</span>${POS.kbd(k, "kbd--keep")}</div>`).join("")}</section>`)
				.join("")}</div>`;
		dlg.querySelector("[data-close]").onclick = () => dlg.close();
		dlg.showModal();
	}

	// الاختصارات العامة — تعمل من أي مكان
	document.addEventListener("keydown", (e) => {
		if (e.key === "F5") e.preventDefault();
		if (!document.getElementById("lock").hidden) { const p = document.getElementById("pin"); if (document.activeElement !== p) p.focus(); return; }
		const inField = !!(e.target.matches && e.target.matches("input, textarea"));
		if (e.ctrlKey && (e.key === "l" || e.key === "L")) { e.preventDefault(); lock(); return; }
		if (e.key === "?" && !inField) { e.preventDefault(); openKeys(); return; }
		if (document.querySelector("#keysDlg[open]")) return;
		// نافذة مفتوحة: الشاشة تتعامل مع المفتاح، ولا تنقّل بين الشاشات
		if (document.querySelector("dialog[open]")) {
			if (POS.current && POS.current.onKey) POS.current.onKey(e);
			if (/^F\d+$/.test(e.key)) e.preventDefault();
			return;
		}
		for (const k of Object.keys(POS.screens)) {
			if (POS.screens[k].hot === e.key) { e.preventDefault(); POS.go(k); return; }
		}
		if (POS.current && POS.current.onKey) POS.current.onKey(e);
	});

	document.addEventListener("pos:invoices", () => renderStatus());
	// قفل الجلسة تلقائياً بعد خمول (enable_session_lock / session_lock_timeout بالدقائق)
	let idle = 0;
	const cfgv = (k, d) => { try { const v = POS.settings && POS.settings.get(k); return v === undefined || v === null || v === "" ? d : v; } catch (e) { return d; } };
	function armIdle() {
		clearTimeout(idle);
		const en = cfgv("enable_session_lock", false), min = +cfgv("session_lock_timeout", 5) || 0;
		if ((en === true || en === 1 || en === "1") && min > 0) idle = setTimeout(() => { if (document.getElementById("lock").hidden) lock(); }, min * 60000);
	}
	["keydown", "pointerdown"].forEach((t) => document.addEventListener(t, armIdle, { passive: true, capture: true }));
	document.addEventListener("pos:settings", armIdle);
	document.addEventListener("DOMContentLoaded", () => {
		setTimeout(() => renderStatus(), 0);
		buildShell();
		let sp = null;
		try { sp = localStorage.getItem("pos.spacing"); } catch (e) { /* */ }
		POS.setSpacing(sp);
		POS.setDensity(new URLSearchParams(location.search).get("touch") ? "comfortable" : "compact");
		const start = new URLSearchParams(location.search).get("s") || "sale";
		POS.go(POS.screens[start] ? start : Object.keys(POS.screens)[0]);
		setTimeout(armIdle, 0);
	});
})();
