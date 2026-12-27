// مركز المزامنة — ما أُرسل وما ينتظر وما فشل، وتحديث البيانات من السيرفر، وسجل العمليات
(function () {
	const { ico, esc, fmt } = POS;
	const S = POS.state;
	const D = window.POS_DATA;
	const now = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

	// البيانات الأساسية التي ينزّلها الجهاز من السيرفر
	const MASTERS = (S.sync_masters = S.sync_masters || [
		{ key: "items", title: "الأصناف", icon: "cards", count: () => D.items.length, at: "07:55", unit: "صنف" },
		{ key: "prices", title: "الأسعار", icon: "tag", count: () => D.items.reduce((n, i) => n + Math.max(1, (i.uoms || []).length), 0), at: "07:55", unit: "سعر" },
		{ key: "stock", title: "أرصدة المخزون", icon: "chart", count: () => D.items.length, at: "07:40", unit: "رصيد", stale: true },
		{ key: "customers", title: "العملاء", icon: "users", count: () => D.customers.length, at: "07:55", unit: "عميل" },
		{ key: "offers", title: "العروض (POS Offer) والكوبونات (POS Coupon)", icon: "gift", count: () => 2, at: "07:55", unit: "عرض" },
		{ key: "settings", title: "ملف نقطة البيع و POS Settings", icon: "gear", count: () => 1, at: "07:55", unit: "ملف" },
	]);
	const LOG = (S.sync_log = S.sync_log || [
		{ at: "07:55", kind: "ok", text: "نُزّلت الأصناف والأسعار والعملاء" },
		{ at: "07:58", kind: "ok", text: "فُتحت الوردية وأُرسلت للسيرفر" },
		{ at: "09:12", kind: "fail", text: `فشل إرسال ${window.POS_DOC_NO("INV", 46)} — انتهت مهلة الاتصال` },
	]);
	const log = (kind, text) => { LOG.unshift({ at: now(), kind, text }); if (LOG.length > 40) LOG.pop(); };

	let el = null, tab = "queue";
	const store = () => (POS.invoiceStore ? POS.invoiceStore() : { sync: { waiting: [], failed: [], sent: [] }, unsent: 0 });
	const heldN = () => { try { return POS.heldStore ? POS.heldStore().length : 0; } catch (e) { return 0; } };

	function render() {
		if (!el) return;
		const st = store(), on = S.online;
		const w = st.sync.waiting.length + (S.pending || 0), f = st.sync.failed.length, s = st.sync.sent.length;
		const stale = MASTERS.filter((m) => m.stale).length;
		// الجواب أولاً: هل أُرسل كل شيء؟ ما الذي فشل؟ ماذا أفعل؟ — بإجراء واحد واضح
		let tone, icon, head, hint;
		if (!on) { tone = "wn"; icon = "wifioff"; head = "بدون نت — البيع مستمر"; hint = w + f ? `${w + f} فاتورة محفوظة على الجهاز، تُرسل تلقائياً عند عودة النت. يمكنك البيع وإغلاق الوردية.` : "يمكنك البيع وإغلاق الوردية؛ كل شيء يُرسل تلقائياً عند عودة النت."; }
		else if (f) { tone = "dg"; icon = "warn"; head = `${f} فاتورة لم تُرسل`; hint = "اضغط «أعد الإرسال». إذا تكرر الفشل أبلغ المشرف."; }
		else if (w) { tone = "wn"; icon = "clock"; head = `${w} فاتورة تنتظر الإرسال`; hint = "تُرسل تلقائياً خلال لحظات، أو اضغط «أرسل الآن»."; }
		else { tone = "ok"; icon = "tick"; head = "كل الفواتير أُرسلت"; hint = `متصل بالسيرفر · آخر مزامنة ${S.last_sync || "09:40"}`; }
		const canSend = on && w + f > 0;
		el.innerHTML = `<div class="sy">
			<header class="sy-head">
				<div class="sy-st is-${tone}" role="status">
					<span class="sy-st__i">${ico(icon, "md")}</span>
					<div class="sy-st__t"><b>${head}</b><small>${hint}</small></div>
					<div class="sy-head__acts">
						${canSend ? `<button class="btn btn--pri btn--lg" data-act="send">${ico("sync")}${f ? "أعد الإرسال" : "أرسل الآن"} ${POS.kbd("Alt+S", "kbd--on-dark")}</button>` : ""}
						<button class="btn${canSend ? " btn--ghost" : ""}" data-act="pull" ${!on ? "disabled" : ""}>${ico("back")}حدّث البيانات ${POS.kbd("Alt+U")}</button>
					</div>
				</div>
				<div class="sy-kpis">
					<div class="sy-kpi ${f ? "is-dg" : ""}"><span>فشل إرسالها</span><b class="num">${f}</b></div>
					<div class="sy-kpi ${w ? "is-wn" : ""}"><span>تنتظر</span><b class="num">${w}</b></div>
					<div class="sy-kpi"><span>أُرسلت اليوم</span><b class="num">${s}</b></div>
					<div class="sy-kpi"><span>مسودات على الجهاز</span><b class="num">${heldN()}</b></div>
				</div>
			</header>
			<section class="sy-panel panel">
				<nav class="sy-tabs" role="tablist">
					${[["queue", "الفواتير", w + f], ["masters", "بيانات السيرفر", stale], ["log", "السجل", 0]].map(([k, t, n], i) => `<button role="tab" aria-selected="${tab === k}" data-tab="${k}"><kbd class="kbd">${i + 1}</kbd>${t}${n ? `<span class="sy-dot num">${n}</span>` : ""}</button>`).join("")}
				</nav>
				<div class="sy-body">${tab === "queue" ? queue(st) : tab === "masters" ? masters() : logView()}</div>
			</section>
		</div>`;
	}

	function queue(st) {
		const rows = [...st.sync.failed.map((x) => [x, "failed"]), ...st.sync.waiting.map((x) => [x, "waiting"]), ...st.sync.sent.slice(0, 12).map((x) => [x, "sent"])];
		if (!rows.length) return `<div class="sy-empty">${ico("tick", "md")}<b>لا توجد فواتير بعد</b></div>`;
		const badge = (k) => k === "failed" ? `<span class="badge badge--dg" title="Failed">${ico("alert", "xs")}لم تُرسل</span>` : k === "waiting" ? `<span class="badge badge--wn" title="Pending">${ico("clock", "xs")}تنتظر</span>` : `<span class="badge badge--ok" title="Synced">${ico("tick", "xs")}أُرسلت</span>`;
		return `<div class="sy-table" role="table">
			<div class="sy-tr sy-th" role="row"><span title="offline_id">الفاتورة</span><span>وقت البيع</span><span title="synced_at">وقت الإرسال</span><span>العميل</span><span class="ta-e">المبلغ</span><span>الحالة</span><span></span></div>
			${rows.map(([x, k]) => `<div class="sy-tr${k === "failed" ? " is-dg" : ""}" role="row">
				<span class="num" title="${esc(x.uid || x.no)}">${esc(x.no)}${x.kind === "return" ? ` <small class="sy-ret">مرتجع</small>` : ""}${x.uid ? `<small class="sy-uid">${esc(x.uid.split("-").slice(1).join("-"))}</small>` : ""}</span><span class="num">${esc(x.at || "")}</span><span class="num">${k === "sent" ? esc(hm(x.synced_at) || x.at || "") : "—"}</span><span>${esc(x.customer || "")}</span>
				<span class="num ta-e">${fmt(Math.abs(x.total))}</span><span>${badge(k)}</span>
				<span>${k === "failed" ? `<button class="btn btn--sm" data-act="retry" ${!S.online ? "disabled" : ""} aria-label="أعد إرسال ${esc(x.no)}">${ico("sync")}أعد الإرسال</button>` : ""}</span></div>`).join("")}
			${st.sync.sent.length > 12 ? `<p class="sy-more">و<span class="num">${st.sync.sent.length - 12}</span> فاتورة مُرسلة أخرى في شاشة الفواتير</p>` : ""}
		</div>`;
	}
	function hm(iso) { if (!iso) return ""; const d = new Date(iso); return isNaN(d) ? "" : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; }
	function masters() {
		return `<div class="sy-ms">${MASTERS.map((m) => `<div class="sy-m${m.stale ? " is-stale" : ""}">
			<span class="sy-m__i">${ico(m.icon)}</span>
			<div class="sy-m__t"><b>${m.title}</b><small><span class="num">${fmt(m.count())}</span> ${m.unit} · آخر تحديث <span class="num">${m.at}</span>${m.stale ? " · قديم" : ""}</small></div>
			<button class="btn btn--sm" data-pull="${m.key}" ${!S.online ? "disabled" : ""}>${ico("back")}حدّث</button></div>`).join("")}</div>
			<p class="st-note">${ico("info", "sm")}يحتفظ الجهاز بنسخة من هذه البيانات للعمل بدون نت. التحديث اليدوي مفيد بعد تغيير سعر أو صنف في ERPNext.</p>`;
	}
	function logView() {
		return `<ol class="sy-log">${LOG.map((l) => `<li class="is-${l.kind}"><span class="num">${l.at}</span>${ico(l.kind === "fail" ? "alert" : l.kind === "warn" ? "warn" : "tick", "sm")}<span>${esc(l.text)}</span></li>`).join("")}</ol>`;
	}

	function send() {
		if (!S.online) return;
		const st = store(), n = st.unsent + (S.pending || 0);
		if (POS.sendUnsent) POS.sendUnsent(); else if (POS.invoiceStore) POS.invoiceStore.retryFailed();
		S.last_sync = now();
		log("ok", n ? `أُرسلت ${n} فاتورة` : "لا شيء للإرسال");
		render();
	}
	function pull(key) {
		if (!S.online) return;
		const list = key ? MASTERS.filter((m) => m.key === key) : MASTERS;
		list.forEach((m) => { m.at = now(); m.stale = false; });
		S.last_sync = now();
		log("ok", key ? `حُدّثت ${list[0].title}` : "حُدّثت كل البيانات من السيرفر");
		POS.toast(key ? `حُدّثت ${list[0].title}` : "حُدّثت كل البيانات", "sync");
		render();
	}

	["pos:invoices", "pos:synced"].forEach((ev) => document.addEventListener(ev, () => render()));
	// يتابع تغيّر حالة النت لتحديث الشاشة والسجل
	const origSet = POS.setOnline.bind(POS);
	POS.setOnline = function (v) { const was = S.online; origSet(v); if (was !== S.online) log(S.online ? "ok" : "warn", S.online ? "عاد النت" : "انقطع النت — البيع مستمر بدون نت"); render(); };

	POS.register("sync", {
		title: "مركز المزامنة", icon: "sync", tab: false,
		mount(root) {
			el = root; render();
			root.addEventListener("click", (e) => {
				const t = e.target.closest("button"); if (!t) return;
				if (t.dataset.tab) { tab = t.dataset.tab; render(); return; }
				if (t.dataset.pull) return pull(t.dataset.pull);
				const a = t.dataset.act;
				if (a === "send" || a === "retry") send();
				if (a === "pull") pull();
			});
		},
		unmount() { el = null; },
		onKey(e) {
			if (document.querySelector("dialog[open]")) return false;
			if (e.altKey && (e.key === "s" || e.key === "س")) { e.preventDefault(); send(); return true; }
			if (e.altKey && (e.key === "u" || e.key === "ع")) { e.preventDefault(); pull(); return true; }
			const n = parseInt(e.key, 10);
			if (!e.altKey && n >= 1 && n <= 3) { tab = ["queue", "masters", "log"][n - 1]; render(); return true; }
			if (e.key === "Escape") { POS.go("sale"); return true; }
			return false;
		},
	});
})();
