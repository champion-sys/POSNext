// قائمة نقطة البيع — زر في الشريط العلوي (Ctrl+M) يفتح لوحة جانبية بكل الأقسام
(function () {
	window.ICONS.menu = window.ICONS.menu || '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 5.5h14M3 10h14M3 14.5h9"/></svg>';
	const { ico, esc } = POS;
	const S = POS.state;
	const D = window.POS_DATA;

	// المسودات = فواتير بحالة مسودة (docstatus 0)
	if (POS.screens.held) POS.screens.held.title = "المسودات";

	const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
	const ITEMS = () => {
		const st = safe(() => POS.invoiceStore(), null);
		const unsent = (st ? st.unsent : 0) + (S.pending || 0);
		const failed = st ? st.sync.failed.length : 0;
		const held = safe(() => POS.heldStore().length, (D.held || []).length);
		return [
			{ group: "البيع" },
			{ go: "sale", icon: "cart", title: "البيع", sub: "فاتورة جديدة ومسح الأصناف", hot: "F1" },
			{ go: "held", icon: "pause", title: "المسودات", sub: held ? `${held} مسودة محفوظة` : "لا توجد مسودات", badge: held || "", hot: "F10" },
			{ go: "invoices", icon: "receipt", title: "الفواتير", sub: st ? `${st.count} فاتورة اليوم · المرتجع وإعادة الطباعة` : "فواتير الوردية والمرتجع", hot: "F3" },
			{ group: "الوردية" },
			{ go: "shift", icon: "cash", title: "إغلاق الوردية", sub: "ملخص الوردية والعد والإغلاق", hot: "F7" },
			{ group: "النظام" },
			{ go: "sync", icon: "sync", title: "مركز المزامنة", sub: !S.online ? "بدون نت — الفواتير محفوظة على الجهاز" : failed ? `${failed} فشل إرسالها` : unsent ? `${unsent} تنتظر الإرسال` : "كل شيء مُرسل", badge: failed || unsent || "", tone: failed ? "dg" : unsent ? "wn" : "", hot: "" },
			{ go: "settings", icon: "gear", title: "الإعدادات", sub: "ملف نقطة البيع و POS Settings", hot: "" },
		];
	};

	let open = false, hl = 0, opener = null;
	const box = document.createElement("div");
	box.className = "mn";
	box.hidden = true;
	box.setAttribute("role", "dialog");
	box.setAttribute("aria-modal", "true");
	box.setAttribute("aria-label", "القائمة");

	function draw() {
		const list = ITEMS(), acts = list.filter((x) => !x.group);
		let n = 0;
		box.innerHTML = `<div class="mn__scrim" data-close></div>
			<aside class="mn__panel">
				<header class="mn__head">
					<span class="top__mark">${ico("store", "md")}</span>
					<div class="mn__who"><b>${esc(D.store)}</b><small>صندوق <span class="num">${esc(D.terminal)}</span> · ${esc(D.cashier.name)}</small></div>
					<button class="btn btn--ghost btn--icon btn--sm" data-close aria-label="إغلاق">${ico("x")}</button>
				</header>
				<nav class="mn__list">
					${list.map((x) => {
						if (x.group) return `<h3 class="mn__g">${x.group}</h3>`;
						const i = n++;
						const on = x.go && S.screen === x.go;
						return `<button class="mn__i${on ? " is-on" : ""}${i === hl ? " is-hl" : ""}" data-i="${i}">
							<span class="mn__ic">${ico(x.icon)}</span>
							<span class="mn__t"><b>${x.title}</b><small>${x.sub}</small></span>
							<span class="mn__bc">${x.badge !== "" && x.badge != null ? `<span class="mn__badge num${x.tone ? " is-" + x.tone : ""}">${x.badge}</span>` : ""}</span>
							<span class="mn__k">${x.hot ? `<kbd class="kbd">${x.hot}</kbd>` : ""}</span>
							<span class="mn__n"><kbd class="kbd">${i + 1}</kbd></span>
						</button>`;
					}).join("")}
				</nav>
				<footer class="mn__foot">
					<button class="btn btn--sm btn--ghost" data-act="lock">${ico("lock")}<span>قفل الشاشة</span>${POS.kbd("Ctrl+L")}</button>
					<button class="btn btn--sm btn--ghost" data-act="logout">${ico("logout")}<span>تبديل الكاشير</span></button>
				</footer>
			</aside>`;
		box._acts = acts;
	}
	function show() {
		if (document.querySelector("dialog[open]") || !document.getElementById("lock").hidden) return;
		opener = document.activeElement; open = true;
		const acts = ITEMS().filter((x) => !x.group);
		hl = Math.max(0, acts.findIndex((x) => x.go === S.screen));
		draw(); box.hidden = false;
		requestAnimationFrame(() => box.classList.add("is-open"));
		const b = box.querySelector(".mn__i.is-hl"); if (b) b.focus();
		document.getElementById("menuBtn").setAttribute("aria-expanded", "true");
	}
	function hide(refocus = true) {
		open = false; box.classList.remove("is-open"); box.hidden = true;
		document.getElementById("menuBtn").setAttribute("aria-expanded", "false");
		if (refocus && opener && opener.focus) opener.focus();
	}
	function run(i) {
		const x = box._acts[i]; if (!x) return;
		hide(false);
		if (x.go) { POS.go(x.go); return; }
	}

	box.addEventListener("click", (e) => {
		if (e.target.closest("[data-close]")) return hide();
		const a = e.target.closest("[data-act]");
		if (a) { hide(false); if (a.dataset.act === "lock") document.getElementById("lockBtn").click(); else POS.toast("سجّل الكاشير التالي دخوله برمزه", "user"); return; }
		const b = e.target.closest("[data-i]");
		if (b) run(+b.dataset.i);
	});

	// المفاتيح: تُلتقط قبل الشاشات حين تكون القائمة مفتوحة
	document.addEventListener("keydown", (e) => {
		if (e.ctrlKey && (e.key === "m" || e.key === "M" || e.key === "ة")) { e.preventDefault(); e.stopImmediatePropagation(); open ? hide() : show(); return; }
		if (!open) return;
		e.stopImmediatePropagation();
		const n = box._acts.length;
		if (e.key === "Escape") { e.preventDefault(); hide(); return; }
		if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault(); hl = (hl + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
			box.querySelectorAll(".mn__i").forEach((b) => b.classList.toggle("is-hl", +b.dataset.i === hl));
			box.querySelector(`.mn__i[data-i="${hl}"]`).focus(); return;
		}
		if (e.key === "Enter") { e.preventDefault(); run(hl); return; }
		const d = parseInt(String(e.key).replace(/[٠-٩]/, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c)), 10);
		if (d >= 1 && d <= n) { e.preventDefault(); run(d - 1); return; }
		if (/^F\d+$/.test(e.key)) { e.preventDefault(); return; }
	}, true);

	document.addEventListener("DOMContentLoaded", () => {
		document.body.appendChild(box);
		const brand = document.querySelector(".top__brand");
		if (brand) {
			const b = document.createElement("button");
			b.className = "mnb"; b.id = "menuBtn"; b.type = "button";
			b.setAttribute("aria-haspopup", "dialog"); b.setAttribute("aria-expanded", "false");
			b.title = "القائمة (Ctrl+M)";
			b.innerHTML = `${ico("menu")}<span>القائمة</span>`;
			b.addEventListener("click", () => (open ? hide() : show()));
			brand.parentNode.insertBefore(b, brand);
		}
		// اسم الشاشة الحالية بعد اسم المحل — بدل التبويبات المكررة
		const scr = document.createElement("span");
		scr.className = "scr"; scr.id = "scrTitle";
		if (brand) brand.after(scr);
		const setTitle = () => { const k = S.screen, sc = POS.screens[k]; if (sc) scr.innerHTML = `${ico(sc.icon)}<span>${sc.title}</span>${sc.hot ? POS.kbd(sc.hot) : ""}`; };
		const go0 = POS.go.bind(POS);
		POS.go = function (k) { go0(k); setTitle(); };
		setTimeout(setTitle, 0);
		// شارة على زر القائمة إذا فيه فواتير فاشلة أو منتظرة
		const dot = () => {
			const st = safe(() => POS.invoiceStore(), null), b = document.getElementById("menuBtn"); if (!b) return;
			const f = st ? st.sync.failed.length : 0, w = (st ? st.sync.waiting.length : 0) + (S.pending || 0);
			b.dataset.dot = f ? "dg" : w ? "wn" : "";
		};
		["pos:invoices", "pos:synced"].forEach((ev) => document.addEventListener(ev, dot));
		setTimeout(dot, 50);
	});
})();
