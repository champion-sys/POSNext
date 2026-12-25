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
		{ at: "09:12", kind: "fail", text: "فشل إرسال K1-000123 — انتهت مهلة الاتصال" },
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
		el.innerHTML = `<div class="sy">
			<header class="sy-head">
				<div class="sy-conn ${on ? "is-on" : "is-off"}">${ico(on ? "wifi" : "wifioff", "md")}<div><b>${on ? "متصل بالسيرفر" : "بدون نت"}</b><small>${on ? "آخر مزامنة " + (S.last_sync || "09:40") : "البيع مستمر — تُحفظ الفواتير على الجهاز"}</small></div></div>
				<div class="sy-kpi"><span>تنتظر</span><b class="num">${w}</b></div>
				<div class="sy-kpi ${f ? "is-dg" : ""}"><span>فشلت</span><b class="num">${f}</b></div>
				<div class="sy-kpi"><span>أُرسلت اليوم</span><b class="num">${s}</b></div>
				<div class="sy-kpi"><span>مسودات على الجهاز</span><b class="num">${heldN()}</b></div>
				<div class="sy-head__acts">
					<button class="btn btn--pri" data-act="send" ${!on || !(w + f) ? "disabled" : ""}>${ico("sync")}أرسل الآن ${POS.kbd("Alt+S", "kbd--on-dark")}</button>
					<button class="btn" data-act="pull" ${!on ? "disabled" : ""}>${ico("back")}حدّث البيانات ${POS.kbd("Alt+U")}</button>
				</div>
			</header>
			${!on ? `<p class="sy-banner">${ico("wifioff", "sm")}النت مقطوع. يمكنك البيع وإغلاق الوردية؛ كل شيء يُرسل تلقائياً عند عودة النت.</p>` : ""}
			${f ? `<p class="sy-banner sy-banner--dg">${ico("alert", "sm")}<span><b class="num">${f}</b> فاتورة فشل إرسالها. اضغط «أعد المحاولة»؛ إذا تكرر الفشل أبلغ المشرف.</span><button class="btn btn--sm" data-act="retry" ${!on ? "disabled" : ""}>أعد المحاولة</button></p>` : ""}
			<section class="sy-panel panel">
				<nav class="sy-tabs" role="tablist">
					${[["queue", "الفواتير", w + f], ["masters", "بيانات السيرفر", stale], ["log", "السجل", 0]].map(([k, t, n], i) => `<button role="tab" aria-selected="${tab === k}" data-tab="${k}">${t}${n ? `<span class="sy-dot num">${n}</span>` : ""}<kbd class="kbd">${i + 1}</kbd></button>`).join("")}
				</nav>
				<div class="sy-body">${tab === "queue" ? queue(st) : tab === "masters" ? masters() : logView()}</div>
			</section>
		</div>`;
	}

	function queue(st) {
		const rows = [...st.sync.failed.map((x) => [x, "failed"]), ...st.sync.waiting.map((x) => [x, "waiting"]), ...st.sync.sent.slice(-12).reverse().map((x) => [x, "sent"])];
		if (!rows.length) return `<div class="sy-empty">${ico("tick", "md")}<b>لا توجد فواتير بعد</b></div>`;
		const badge = (k) => k === "failed" ? `<span class="badge badge--dg">${ico("alert", "xs")}فشل (Failed)</span>` : k === "waiting" ? `<span class="badge badge--wn">${ico("clock", "xs")}بانتظار الإرسال (Pending)</span>` : `<span class="badge badge--ok">${ico("tick", "xs")}أُرسلت (Synced)</span>`;
		return `<div class="sy-table" role="table">
			<div class="sy-tr sy-th" role="row"><span>الفاتورة · offline_id</span><span>وقت البيع</span><span>synced_at</span><span>العميل</span><span class="ta-e">المبلغ</span><span>الحالة</span><span></span></div>
			${rows.map(([x, k]) => `<div class="sy-tr${k === "failed" ? " is-dg" : ""}" role="row">
				<span class="num" title="${esc(x.uid || x.no)}">${esc(x.no)}${x.kind === "return" ? ` <small class="sy-ret">مرتجع</small>` : ""}${x.uid ? `<small class="sy-uid">${esc(x.uid.split("-").slice(1).join("-"))}</small>` : ""}</span><span class="num">${esc(x.at || "")}</span><span class="num">${k === "sent" ? esc(hm(x.synced_at) || x.at || "") : "—"}</span><span>${esc(x.customer || "")}</span>
				<span class="num ta-e">${fmt(Math.abs(x.total))}</span><span>${badge(k)}</span>
				<span>${k === "failed" ? `<button class="btn btn--sm" data-act="retry" ${!S.online ? "disabled" : ""}>${ico("sync")}أعد</button>` : ""}</span></div>`).join("")}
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
