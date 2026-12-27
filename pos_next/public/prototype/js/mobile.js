// واجهة الجوال: تنقل سفلي، شريط سلة عائم، سلة منبثقة، وصفحات تفاصيل بزر رجوع
// تعمل تحت 600px فقط (POS.mobile)؛ الشاشات الكبيرة لا تتأثر.
(function () {
	const { ico, fmt } = POS;
	const root = document.documentElement;
	const mq = matchMedia("(max-width: 600px)");
	const TABS = [
		{ go: "sale", icon: "store", t: "البيع" },
		{ go: "held", icon: "pause", t: "المسودات" },
		{ go: "invoices", icon: "receipt", t: "الفواتير" },
		{ go: "shift", icon: "cash", t: "الوردية" },
		{ more: true, icon: "menu", t: "المزيد" },
	];
	let nav, bar, back, cart = { count: 0, lines: 0, total: 0 };

	// ===== طبقة واحدة فوق الشاشة: السلة أو صفحة تفاصيل. زر الرجوع في الجوال يغلقها بدل الخروج =====
	let layer = null;
	function openLayer(kind) {
		if (layer === kind) return;
		layer = kind;
		if (kind === "cart") root.dataset.cart = "open"; else root.dataset.page = "open";
		history.pushState({ posLayer: kind }, "");
		if (kind === "cart") { const a = document.activeElement; if (a && a.blur) a.blur(); const l = document.getElementById("lines"); if (l) l.scrollTop = l.scrollHeight; }
		draw();
	}
	function shut() { layer = null; delete root.dataset.cart; delete root.dataset.page; draw(); }
	function closeLayer() {
		if (!layer) return;
		shut();
		if (history.state && history.state.posLayer) history.back();
	}
	window.addEventListener("popstate", () => { if (layer) shut(); });
	POS.closeLayer = closeLayer;

	const badge = () => { try { return POS.heldStore().length; } catch (e) { return 0; } };
	function draw() {
		if (!nav) return;
		const s = POS.state.screen, inMore = s === "sync" || s === "settings";
		let unsent = 0;
		try { unsent = POS.invoiceStore().unsent; } catch (e) { /* */ }
		nav.innerHTML = TABS.map((x) => {
			const on = x.more ? inMore : x.go === s, n = x.go === "held" ? badge() : x.more ? unsent : 0;
			return `<button type="button" class="mnav__b${on ? " is-on" : ""}" ${x.more ? 'data-more aria-haspopup="dialog"' : `data-go="${x.go}"`} ${on ? 'aria-current="page"' : ""}><span class="mnav__i">${ico(x.icon, "md")}${n ? `<i class="num${x.more ? " is-dg" : ""}">${n}</i>` : ""}</span><span>${x.t}</span></button>`;
		}).join("");
		const show = s === "sale" && cart.lines > 0;
		bar.hidden = !show;
		root.toggleAttribute("data-hascart", show);
		if (show) bar.innerHTML = `<span class="mcart__n num">${cart.lines}</span><span class="mcart__t">عرض السلة</span><span class="mcart__s"><b class="num">${fmt(cart.total)}</b> ريال</span>${ico("chevronStart", "md")}`;
		back.hidden = root.dataset.page !== "open";
	}

	function apply() {
		const was = POS.mobile;
		POS.mobile = mq.matches;
		root.toggleAttribute("data-mobile", POS.mobile);
		POS.setDensity(POS.state.density);
		if (was !== POS.mobile) { if (layer) closeLayer(); POS.remount(); }
		draw();
	}

	document.addEventListener("pos:cart", (e) => {
		cart = e.detail;
		if (!cart.lines && layer === "cart") closeLayer();
		draw();
	});
	document.addEventListener("pos:screen", () => { if (layer) closeLayer(); draw(); });
	["pos:invoices", "pos:synced"].forEach((t) => document.addEventListener(t, draw));

	document.addEventListener("DOMContentLoaded", () => {
		nav = document.createElement("nav");
		nav.className = "mnav"; nav.setAttribute("aria-label", "التنقل");
		bar = document.createElement("button");
		bar.className = "mcart"; bar.type = "button"; bar.hidden = true;
		back = document.createElement("button");
		back.className = "mback"; back.type = "button"; back.hidden = true;
		back.setAttribute("aria-label", "رجوع"); back.innerHTML = ico("chevronEnd", "md");
		document.querySelector(".top").prepend(back);
		const app = document.getElementById("app");
		app.insertBefore(bar, document.querySelector(".toast-wrap"));
		app.insertBefore(nav, document.querySelector(".toast-wrap"));

		nav.addEventListener("click", (e) => {
			const b = e.target.closest("button"); if (!b) return;
			if (b.hasAttribute("data-more")) { document.getElementById("menuBtn").click(); return; }
			if (layer) closeLayer();
			POS.go(b.dataset.go);
		});
		bar.addEventListener("click", () => openLayer("cart"));
		back.addEventListener("click", closeLayer);

		// قائمة ← تفاصيل: الفاتورة أو قسم الإعدادات يفتح صفحة كاملة
		document.addEventListener("click", (e) => {
			if (!POS.mobile) return;
			if (e.target.closest("[data-mclose]") || e.target.classList.contains("sale")) { closeLayer(); return; }
			if (e.target.closest(".inv-row, .st-nav__b")) openLayer("page");
		});
		// الأقسام تنطوي (بلا صور) عند النزول في الأصناف لتتسع الشاشة
		document.addEventListener("scroll", (e) => {
			const g = e.target;
			if (!POS.mobile || !g.id || g.id !== "grid") return;
			const c = g.closest(".cat"), min = c.classList.contains("is-min");
			if (!min && g.scrollTop > 72 && g.scrollHeight - g.clientHeight > 260) c.classList.add("is-min");
			else if (min && g.scrollTop < 8) c.classList.remove("is-min");
		}, true);
		mq.addEventListener("change", apply);
		apply();
	});
})();
