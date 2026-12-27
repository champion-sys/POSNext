// شاشة الوردية — مطابقة لـ POS Next:
//   فتح الوردية  = POS Opening Shift › balance_details (mode_of_payment, amount)
//   إغلاق الوردية = POS Closing Shift › payment_reconciliation (mode_of_payment, opening_amount, expected_amount, closing_amount, difference)
//   المتوقع لكل طريقة = الافتتاح + مدفوعات الفواتير بهذه الطريقة (المرتجعات بالسالب، والنقد بعد الباقي) + سندات القبض (Payment Entry)
//   عدّ الفئات أداة مساعدة تجمع النقد في closing_amount لطريقة النقد
//   hide_expected_amount (POS Settings) = عدّ أعمى: المتوقع والفرق مخفيان حتى «انتهيت من العد»
(function () {
	const POS = window.POS;
	const D = window.POS_DATA;
	const st = POS.state;

	const cfg = (k, d) => {
		try { const v = POS.settings ? POS.settings.get(k) : undefined; return v === undefined || v === null ? d : v; } catch (e) { return d; }
	};
	// طرق الدفع من POS Profile › payments (المصدر المشترك في invoices.js)
	const DEF_MODES = ["نقد", "بطاقة", "جيب", "الكريمي", "فلوسك"];
	const modes = () => (POS.invPay ? POS.invPay.modes().map((m) => m.mode_of_payment) : DEF_MODES);
	const cashName = () => (POS.invPay ? POS.invPay.cash() : "نقد");
	const nameOf = (p) => (POS.invPay ? POS.invPay.name(p) : p.mode_of_payment || "نقد");
	const icoOf = (n) => (POS.invPay ? POS.invPay.icon(n) : n === cashName() ? "cash" : "wallet");
	const others = () => modes().filter((m) => m !== cashName());
	const hideExp = () => !!cfg("hide_expected_amount", true);

	// تبقى بين مرات فتح الشاشة
	const counts = Object.fromEntries(D.denominations.map((d) => [d, 0])); // عدّ الإغلاق
	const openCounts = Object.fromEntries(D.denominations.map((d) => [d, 0])); // عدّ الافتتاح
	const LS_KEY = "pos.shift";
	let saved = null;
	try { saved = JSON.parse(localStorage.getItem(LS_KEY) || "null"); } catch (e) { saved = null; }
	const firstRun = !!new URLSearchParams(location.search).get("open");
	st.shift_open = firstRun ? false : !(saved && saved.open === false);
	let mode = st.shift_open ? "close" : "open";
	let revealed = false;
	let reason = "";
	let closed = false;
	let opening = null; // balance_details: {mode: amount} — null = الوردية التجريبية
	const openIn = {}; // مبالغ الافتتاح للطرق غير النقدية
	const closeIn = {}; // المبلغ المعدود/المسوّى للطرق غير النقدية
	let openedAt = D.shift.opened_at;
	let lastClose = saved && saved.open === false ? saved : null; // {at, closing: {mode: amount}, unsent}
	let el = null;
	let before = new Set(); // سندات قبض سُجّلت قبل بدء هذه الوردية

	const now = () => new Date().toTimeString().slice(0, 5);
	const fmt = (v) => POS.fmt(v);
	const esc = (s) => POS.esc(s == null ? "" : String(s));
	// مبلغ بإشارة: تبقى الإشارة يسار الرقم داخل النص العربي
	const sg = (v) => (v > 0 ? `<bdi dir="ltr">+${fmt(v)}</bdi>` : v < 0 ? `<bdi dir="ltr">−${fmt(-v)}</bdi>` : "0");

	// كل أرقام الفواتير من مصدر واحد: POS.invoiceStore() في invoices.js
	const EMPTY = { count: 0, returnCount: 0, total: 0, refundTotal: 0, byMethod: {}, refunds: {}, unsent: 0 };
	const S = () => (POS.invoiceStore ? POS.invoiceStore() : EMPTY);
	const sales = (m) => S().byMethod[m] || 0;
	const refunds = (m) => S().refunds[m] || 0;
	// سندات القبض (Payment Entry › Receive) — يكتبها وكيل البيع في POS.state.debt_payments
	const debts = () => (Array.isArray(st.debt_payments) ? st.debt_payments : []).filter((x) => x && !before.has(x));
	const amt = (x) => Math.abs(+x.amount || 0);
	const debtBy = (m) => debts().filter((x) => nameOf({ method: x.method, mode_of_payment: x.mode_of_payment }) === m).reduce((s, x) => s + amt(x), 0);

	const sumOf = (c) => D.denominations.reduce((s, d) => s + d * (c[d] || 0), 0);
	const openAmt = (m) => (opening ? opening[m] || 0 : m === cashName() ? D.shift.opening_cash : 0);
	const expected = (m) => openAmt(m) + sales(m) - refunds(m) + debtBy(m);
	const closing = (m) => (m === cashName() ? sumOf(counts) : Math.max(0, +closeIn[m] || 0));
	const diff = (m) => closing(m) - expected(m);
	const total = (f) => modes().reduce((s, m) => s + f(m), 0);
	const anyDiff = () => modes().some((m) => diff(m) !== 0);
	const shown = () => revealed || closed; // المتوقع ظاهر؟
	const cur = () => (mode === "open" ? openCounts : counts);
	const heldCount = () => (POS.heldStore ? POS.heldStore().length : D.held.length);
	const pending = () => S().unsent; // بانتظار الإرسال + فشل
	// آخر إغلاق: رصيد النقد المعدود (للزر «نفس رصيد آخر إغلاق»)
	const lastCash = () => (lastClose && lastClose.closing ? lastClose.closing[cashName()] || 0 : lastClose && lastClose.counted ? lastClose.counted : D.shift.opening_cash);

	// أول شرط ناقص للإغلاق: {key, msg} أو null — الفواتير غير المرسلة لا تمنع الإغلاق
	function blocker() {
		if (!revealed) return { key: "count", msg: "عُدّ النقد واكتب مبالغ الطرق الأخرى ثم اضغط «انتهيت من العد»" };
		if (anyDiff() && !reason.trim()) return { key: "reason", msg: "اكتب سبب الفرق" };
		return null;
	}
	const canClose = () => !closed && !blocker();

	function diffInfo(d) {
		if (d === 0) return { cls: "ok", word: "مطابق", text: "النقد مطابق للمتوقع" };
		if (d > 0) return { cls: "nf", word: `زيادة ${fmt(d)}`, text: "في الدرج أكثر من المتوقع" };
		return { cls: "dg", word: `عجز ${fmt(-d)}`, text: "في الدرج أقل من المتوقع" };
	}
	function diffCell(d) {
		if (!shown()) return `<span class="shift-mt__blind">—</span>`;
		const c = d === 0 ? "ok" : d > 0 ? "nf" : "dg";
		return `<span class="shift-mt__d is-${c}">${d === 0 ? "مطابق" : sg(d)}</span>`;
	}

	// صفوف الفئات — مشتركة بين الفتح والإغلاق
	function rowsHTML(c) {
		return `<div class="shift-row shift-row--head" aria-hidden="true"><span>الفئة</span><span>العدد</span><span>المجموع</span></div>
			<div class="shift-rows" role="group" aria-label="فئات النقد">
			${D.denominations
				.map(
					(d, i) => `<div class="shift-row" data-d="${d}">
				<label class="shift-den" for="den-${d}"><b class="num">${fmt(d)}</b><small>ريال</small></label>
				<div class="shift-step">
					<button class="shift-step__btn" data-step="-1" aria-label="أنقص ${fmt(d)}" tabindex="-1">${POS.ico("minus")}</button>
					<input class="shift-step__in num" id="den-${d}" data-i="${i}" type="number" inputmode="numeric" min="0" step="1" value="${c[d] || ""}" placeholder="0" aria-label="عدد أوراق ${fmt(d)} ريال">
					<button class="shift-step__btn" data-step="1" aria-label="زِد ${fmt(d)}" tabindex="-1">${POS.ico("plus")}</button>
				</div>
				<span class="shift-sub num" data-sub></span>
			</div>`
				)
				.join("")}
			</div>`;
	}

	function head(icon, title, note, id, extra) {
		return `<div class="panel__head">
			<div class="shift-head">
				<span class="shift-tile">${POS.ico(icon, "md")}</span>
				<div><h2 class="panel__title" id="${id}">${title}</h2><span class="panel__note">${note}</span></div>
			</div>${extra || ""}
		</div>`;
	}
	const moneyIn = (attr, m, v) => `<input class="shift-mt__in num" ${attr}="${esc(m)}" type="number" inputmode="numeric" min="0" step="1" value="${v || ""}" placeholder="0" aria-label="${esc(m)}">`;

	// ===== قالب الإغلاق =====
	function templateClose() {
		return `
		<div class="shift">
			<section class="panel shift-count" aria-labelledby="cntTitle">
				${head("cash", "عُدّ النقد في الدرج", hideExp() ? "اكتب عدد كل فئة. المتوقع يظهر بعد انتهاء العد." : "اكتب عدد كل فئة. المجموع هو المعدود لطريقة النقد.", "cntTitle")}
				${rowsHTML(counts)}
				<div class="shift-total" id="shiftTotal"></div>
			</section>

			<aside class="shift-side">
				<section class="panel shift-modes shift-close" aria-labelledby="mtTitle">
					${head("table", "إغلاق الوردية حسب طريقة الدفع", `من <span class="num">${openedAt}</span> · ${esc(D.cashier.name)}`, "mtTitle")}
					<div class="shift-side__body">
						<div class="shift-mt" role="table" aria-label="طرق الدفع">
							<div class="shift-mt__r shift-mt__h" role="row"><span role="columnheader">الطريقة</span><span role="columnheader">الافتتاح</span><span role="columnheader" class="shift-mt__eh">المتوقع<span class="shift-mt__lock" title="يظهر بعد «انتهيت من العد»">${POS.ico("lock", "xs")}</span></span><span role="columnheader">المعدود</span><span role="columnheader">الفرق</span></div>
							${modes()
								.map((m) => `<div class="shift-mt__r" role="row" data-m="${esc(m)}">
								<span class="shift-mt__m" role="cell">${POS.ico(icoOf(m), "xs")}<b>${esc(m)}</b></span>
								<span class="num" role="cell">${fmt(openAmt(m))}</span>
								<span class="num" role="cell" data-exp></span>
								<span role="cell" data-cl>${m === cashName() ? `<span class="shift-mt__box"><small>من العدّ</small><b class="num shift-mt__cash" data-cash></b></span>` : moneyIn("data-close", m, closeIn[m])}</span>
								<span class="num" role="cell" data-df></span>
							</div>`)
								.join("")}
							<div class="shift-mt__r shift-mt__t" role="row"><span role="cell">الإجمالي</span><span class="num" role="cell">${fmt(total(openAmt))}</span><span class="num" role="cell" data-texp></span><span class="num" role="cell" data-tcl></span><span class="num" role="cell" data-tdf></span></div>
						</div>
						<div class="shift-reason" id="reasonBox" hidden>
							<label for="shiftReason">سبب الفرق <span class="shift-req">مطلوب</span></label>
							<div class="field"><input id="shiftReason" type="text" placeholder="مثلاً: باقٍ زائد لعميل" value="${esc(reason)}" autocomplete="off"></div>
						</div>
						<h3 class="shift-sec">قبل الإغلاق</h3>
						<ul class="shift-checks" id="shiftChecks" aria-label="قبل الإغلاق"></ul>
					</div>
					<div class="shift-acts">
						<button class="btn btn--lg" id="sumBtn">${POS.ico("doc")}<span>ملخص الوردية</span>${POS.kbd("Alt+X")}</button>
						<button class="btn btn--pri btn--lg shift-acts__main" id="zBtn">${POS.ico("lock")}<span class="shift-z-lbl">إغلاق الوردية</span>${POS.kbd("Alt+Z", "kbd--on-dark")}</button>
					</div>
				</section>
			</aside>
		</div>
		<dialog class="dlg shift-dlg" id="zDlg"></dialog>`;
	}

	// ===== قالب الفتح =====
	function templateOpen() {
		const d = new Date();
		const date = d.toLocaleDateString("ar-YE-u-nu-latn", { weekday: "long", day: "numeric", month: "long" });
		return `
		<div class="shift shift--open">
			<section class="panel shift-count" aria-labelledby="opTitle">
				${head("cash", "رصيد الافتتاح — النقد", "اكتب عدد كل فئة تضعها في الدرج قبل أول فاتورة.", "opTitle",
					`<button class="btn" id="lastBtn">${POS.ico("check")}<span>نفس رصيد آخر إغلاق (<span class="num">${fmt(lastCash())}</span>)</span>${POS.kbd("Alt+S")}</button>`)}
				${rowsHTML(openCounts)}
				<div class="shift-total" id="shiftTotal"></div>
			</section>

			<aside class="shift-side">
				<section class="panel shift-modes shift-close" aria-labelledby="newTitle">
					${head("clock", "وردية جديدة", `صندوق ${esc(D.terminal)} · ${esc(D.cashier.name)} · ${date} · <span class="num" id="opNow">${now()}</span>`, "newTitle")}
					<div class="shift-side__body">
						<div class="shift-mt shift-mt--open" role="table" aria-label="رصيد الافتتاح حسب طريقة الدفع">
							<div class="shift-mt__r shift-mt__h" role="row"><span role="columnheader">الطريقة</span><span role="columnheader">رصيد الافتتاح</span></div>
							${modes()
								.map((m) => `<div class="shift-mt__r" role="row" data-m="${esc(m)}">
								<span class="shift-mt__m" role="cell">${POS.ico(icoOf(m), "xs")}<b>${esc(m)}</b></span>
								<span role="cell" data-cl>${m === cashName() ? `<span class="shift-mt__box"><small>من العدّ</small><b class="num shift-mt__cash" data-ocash></b></span>` : moneyIn("data-open", m, openIn[m])}</span>
							</div>`)
								.join("")}
							<div class="shift-mt__r shift-mt__t" role="row"><span role="cell">الإجمالي</span><span class="num" role="cell" data-otot></span></div>
						</div>
						${lastClose ? `<p class="shift-last">${POS.ico("clock", "xs")}<span>آخر إغلاق <span class="num">${esc(lastClose.at)}</span>${lastClose.unsent ? ` · لم تُرسل ${invWord(lastClose.unsent)} بعد` : ""}</span></p>` : ""}
						<h3 class="shift-sec" id="stTitle">قبل البدء</h3>
						<ul class="shift-checks" id="shiftChecks" aria-labelledby="stTitle"></ul>
					</div>
					<div class="shift-acts shift-acts--one">
						<button class="btn btn--pri btn--lg shift-acts__main" id="startBtn">${POS.ico("check")}<span>ابدأ الوردية</span>${POS.kbd("Ctrl+Enter", "kbd--on-dark")}</button>
					</div>
				</section>
			</aside>
		</div>`;
	}

	function renderRows() {
		const c = cur();
		el.querySelectorAll(".shift-row[data-d]").forEach((r) => {
			const d = +r.dataset.d;
			const n = c[d] || 0;
			const sub = r.querySelector("[data-sub]");
			sub.textContent = fmt(d * n);
			sub.classList.toggle("is-zero", n === 0);
		});
	}

	function check(state, word, label, sub, key, act) {
		const ic = { ok: "tick", wn: "warn", dg: "alert", nf: "info" }[state];
		return `<li class="shift-check"${key ? ` data-check="${key}"` : ""}><span class="badge badge--${state}">${POS.ico(ic, "xs")}${word}</span><span class="shift-check__txt"><b>${label}</b>${sub ? `<small>${sub}</small>` : ""}</span>${act || ""}</li>`;
	}

	// ===== فتح الوردية =====
	const openTotal = () => sumOf(openCounts) + others().reduce((s, m) => s + (Math.max(0, +openIn[m] || 0)), 0);
	function renderOpen() {
		const c = sumOf(openCounts);
		const last = lastCash();
		const same = c === last;
		el.querySelector("#shiftTotal").innerHTML = `
			<div class="shift-fig"><span>نقد الافتتاح</span><b class="num shift-big">${fmt(c)}</b></div>
			<div class="shift-fig"><span>آخر إغلاق</span><b class="num shift-mid">${fmt(last)}</b></div>
			<div class="shift-fig shift-fig--diff">
				<span>المقارنة</span>
				<span class="badge badge--${same ? "ok" : "nf"} shift-diff"><span class="num">${same ? "مطابق" : c > last ? `أكثر بـ ${fmt(c - last)}` : `أقل بـ ${fmt(last - c)}`}</span></span>
			</div>`;
		const oc = el.querySelector("[data-ocash]");
		if (oc) oc.textContent = fmt(c);
		const ot = el.querySelector("[data-otot]");
		if (ot) ot.textContent = fmt(openTotal());
		el.querySelector("#shiftChecks").innerHTML =
			check(c ? "ok" : "nf", c ? "تم" : "صفر", "نقد الافتتاح", c ? `${fmt(c)} ريال في الدرج` : "يمكنك البدء بدون رصيد نقدي")
			+ (st.online ? check("ok", "متصل", "النت", "") : check("wn", "بدون نت", "النت", "يمكنك البدء. الفواتير تُحفظ على الجهاز وتُرسل عند عودة النت"));
	}
	// «نفس رصيد آخر إغلاق»: توزيع النقد على الفئات بنقرة واحدة
	function fillLast() {
		const target = lastCash();
		const plan = { 1000: 10, 500: 10, 250: 10, 200: 5, 100: 10, 50: 10 };
		let c = Object.fromEntries(D.denominations.map((d) => [d, plan[d] || 0]));
		if (sumOf(c) !== target) {
			let left = target;
			c = Object.fromEntries(D.denominations.map((d) => { const n = Math.floor(left / d); left -= n * d; return [d, n]; }));
		}
		D.denominations.forEach((d) => (openCounts[d] = c[d]));
		el.querySelectorAll(".shift-step__in").forEach((i) => { const d = +i.closest("[data-d]").dataset.d; i.value = openCounts[d] || ""; });
		renderRows();
		renderOpen();
		el.querySelector("#startBtn").focus();
	}
	function startShift() {
		const bal = { [cashName()]: sumOf(openCounts) };
		others().forEach((m) => (bal[m] = Math.max(0, +openIn[m] || 0)));
		opening = bal;
		openedAt = now();
		closed = false;
		revealed = !hideExp();
		reason = "";
		D.denominations.forEach((d) => { counts[d] = 0; openCounts[d] = 0; });
		Object.keys(openIn).forEach((k) => delete openIn[k]);
		Object.keys(closeIn).forEach((k) => delete closeIn[k]);
		before = new Set(Array.isArray(st.debt_payments) ? st.debt_payments : []);
		if (POS.invoiceStore) POS.invoiceStore.newShift();
		// وردية جديدة = POS Opening Shift جديد: يتغير رقمها ويبدأ تسلسل الفواتير من 00001
		D.shift.name = D.shift.name.replace(/\d+$/, (n) => String(+n + 1).padStart(n.length, "0"));
		st.next_no = 1;
		if (st.cart) { st.cart.no = POS.invoice_no(); try { localStorage.setItem("pos.cart", JSON.stringify(st.cart)); } catch (e) { /* */ } }
		mode = "close";
		st.shift_open = true;
		try { localStorage.removeItem(LS_KEY); } catch (e) { /* */ }
		gate();
		const sub = document.querySelector(".top__titles small");
		if (sub) sub.textContent = `صندوق ${D.terminal} · الوردية من ${openedAt}`;
		const t = Object.values(bal).reduce((s, v) => s + v, 0);
		POS.toast(`بدأت الوردية — رصيد الافتتاح ${fmt(t)} ريال`, "check");
		POS.go("sale");
	}
	function newShift() {
		const z = el && el.querySelector("#zDlg");
		if (z && z.open) z.close();
		mode = "open";
		if (el) mountInto(el);
	}

	// ===== إغلاق الوردية =====
	function renderModes() {
		const show = shown();
		modes().forEach((m) => {
			const r = el.querySelector(`.shift-mt__r[data-m="${CSS.escape(m)}"]`);
			if (!r) return;
			r.querySelector("[data-exp]").innerHTML = show ? fmt(expected(m)) : `<span class="shift-mt__blind" aria-label="مخفي حتى انتهاء العد">•••</span>`;
			r.querySelector("[data-df]").innerHTML = diffCell(diff(m));
			const c = r.querySelector("[data-cash]");
			if (c) c.textContent = fmt(closing(m));
		});
		el.querySelector("[data-texp]").innerHTML = show ? fmt(total(expected)) : `<span class="shift-mt__blind" aria-label="مخفي حتى انتهاء العد">•••</span>`;
		el.querySelector(".shift-mt").classList.toggle("is-blind", !show);
		el.querySelector("[data-tcl]").textContent = fmt(total(closing));
		el.querySelector("[data-tdf]").innerHTML = diffCell(total(diff));
		el.querySelector("#reasonBox").hidden = !(show && anyDiff());
	}

	function renderTotal() {
		const box = el.querySelector("#shiftTotal");
		const cash = cashName();
		const c = closing(cash);
		if (!shown()) {
			box.innerHTML = `
				<div class="shift-fig"><span>النقد المعدود</span><b class="num shift-big" data-big>${fmt(c)}</b></div>
				<div class="shift-fig shift-fig--hidden"><span>المتوقع</span><b class="shift-hidden">${POS.ico("lock")}يظهر بعد العد</b></div>
				<button class="btn btn--lg shift-done" id="revealBtn">${POS.ico("check")}<span>انتهيت من العد</span>${POS.kbd("Ctrl+Enter")}</button>`;
			box.querySelector("#revealBtn").onclick = reveal;
			return;
		}
		const info = diffInfo(diff(cash));
		const r = refunds(cash), dc = debtBy(cash);
		box.innerHTML = `
			<div class="shift-fig"><span>النقد المعدود</span><b class="num shift-big" data-big>${fmt(c)}</b></div>
			<div class="shift-fig"><span>النقد المتوقع</span><b class="num shift-mid">${fmt(expected(cash))}</b></div>
			<div class="shift-fig shift-fig--diff is-${info.cls}">
				<span>الفرق</span>
				<span class="badge badge--${info.cls} shift-diff">${POS.ico(info.cls === "ok" ? "tick" : info.cls === "dg" ? "alert" : "info", "xs")}<span class="num">${info.word}</span></span>
				<small>${info.text}</small>
			</div>
			<p class="shift-expl">المتوقع = افتتاح ${fmt(openAmt(cash))} + مبيعات نقد ${fmt(sales(cash))}${r ? ` − مرتجعات نقد ${fmt(r)}` : ""}${dc ? ` + سندات قبض نقد ${fmt(dc)}` : ""}</p>`;
	}

	function renderChecks() {
		if (mode === "open") return renderOpen();
		const p = pending();
		const h = heldCount();
		let html = "";
		if (closed) {
			html += check("ok", "مغلقة", "الوردية أُغلقت", `الساعة ${lastClose ? lastClose.at : ""}`);
			if (lastClose && lastClose.unsent) html += check("wn", "لم تُرسل", `لم تُرسل ${invWord(lastClose.unsent)}`, "ستُرسل عند عودة النت");
		} else {
			if (!revealed) html += check("wn", "لم يكتمل", "العدّ", "عُدّ النقد واكتب مبالغ الطرق الأخرى ثم «انتهيت من العد»", "count");
			if (revealed && anyDiff())
				html += reason.trim() ? check("ok", "مكتوب", "سبب الفرق", "", "reason") : check("wn", "ناقص", "سبب الفرق", "اكتبه تحت جدول طرق الدفع", "reason");
			const sendBtn = p && st.online ? `<button class="btn btn--sm shift-check__act" data-send>${POS.ico("sync")}<span>أرسل الآن</span></button>` : "";
			html += p
				? check("wn", `${p} لم تُرسل`, "إرسال الفواتير", st.online ? "الأفضل إرسالها قبل الإغلاق" : "يمكن الإغلاق بدون نت. تُرسل عند عودة النت", "sync", sendBtn)
				: check("ok", "تم", "إرسال الفواتير", "كل الفواتير وصلت إلى السيرفر", "sync");
			html += h
				? check("wn", `${h} مسودة`, "المسودات", "يمكن الإغلاق، لكن راجعها أولاً", "held")
				: check("ok", "لا شيء", "المسودات", "", "held");
		}
		el.querySelector("#shiftChecks").innerHTML = html;
		const sb = el.querySelector("#shiftChecks [data-send]");
		if (sb) sb.onclick = sendUnsent;

		const z = el.querySelector("#zBtn");
		const lbl = z.querySelector(".shift-z-lbl");
		if (closed) {
			z.removeAttribute("aria-disabled");
			lbl.textContent = "وردية جديدة";
			const ic = z.querySelector(".wa-ico");
			if (ic) ic.outerHTML = POS.ico("plus");
			const k = z.querySelector(".kbd");
			if (k) k.remove();
		} else if (canClose()) z.removeAttribute("aria-disabled");
		else z.setAttribute("aria-disabled", "true"); // يبقى قابلاً للنقر ليشرح ما الناقص
	}

	function sendUnsent() {
		if (!st.online) return;
		if (POS.sendUnsent) POS.sendUnsent();
		else if (POS.invoiceStore) {
			const n = POS.invoiceStore.retryFailed();
			if (st.pending) POS.setOnline(true);
			else if (n) POS.toast(`أُرسلت ${n} فاتورة إلى السيرفر`, "sync");
		}
		renderChecks();
	}

	// الإغلاق غير ممكن بعد: أخبر الكاشير بأول شرط ناقص ونبّه صفّه
	function explainBlock() {
		const b = blocker();
		if (!b) return;
		POS.toast(b.msg, "warn");
		const row = el.querySelector(`#shiftChecks [data-check="${b.key}"]`);
		if (row) {
			row.classList.remove("is-pulse");
			void row.offsetWidth;
			row.classList.add("is-pulse");
			row.addEventListener("animationend", () => row.classList.remove("is-pulse"), { once: true });
		}
		if (b.key === "count") { const r = el.querySelector("#revealBtn"); if (r) r.focus(); }
		else if (b.key === "reason") { const r = el.querySelector("#shiftReason"); if (r) r.focus(); }
	}

	function renderAll() {
		renderRows();
		if (mode === "open") return renderOpen();
		renderModes();
		renderTotal();
		renderChecks();
	}

	function setCount(d, n) {
		cur()[d] = Math.max(0, Math.floor(+n || 0));
	}

	function reveal() {
		if (revealed || mode !== "close") return;
		revealed = true;
		renderModes();
		renderTotal();
		renderChecks();
		const r = el.querySelector("#shiftReason");
		if (anyDiff() && r) r.focus();
		else el.querySelector("#zBtn").focus();
	}

	// ===== ملخص الوردية (عرض للوردية الحالية فقط — لا يغيّر شيئاً) =====
	function dlHTML(rows) {
		// رقم واحد = اتجاه أرقام؛ نص مركّب (عدد · مبلغ) = بنص عربي وأرقامه داخل span
		const pure = (v) => /^[\d,.+−-]+$/.test(String(v));
		const mix = (v) => String(v).replace(/(^|[^\w>"=-])([\d][\d,.]*)/g, '$1<span class="num">$2</span>');
		return rows.map(([k, v]) => `<div><dt>${k}</dt><dd${pure(v) ? ' class="num"' : ""}>${pure(v) ? v : mix(v)}</dd></div>`).join("");
	}
	function summaryRows() {
		const sd = S();
		const hide = !shown();
		const cash = cashName();
		const extra = [POS.invPay ? POS.invPay.CREDIT : "آجل", POS.invPay ? POS.invPay.CUST_CREDIT : "رصيد العميل", POS.invPay ? POS.invPay.POINTS : "نقاط الولاء"];
		const rows = [
			["فتحت الوردية", `<span class="num">${esc(openedAt)}</span>`],
			["الكاشير", esc(D.cashier.name)],
			["عدد الفواتير", `${sd.count} بيع${sd.returnCount ? ` · ${sd.returnCount} مرتجع` : ""}`],
			["إجمالي المبيعات", fmt(sd.total)],
		];
		modes().forEach((m) => rows.push([`مبيعات ${esc(m)}`, m === cash && hide ? "يظهر بعد العد" : fmt(sales(m))]));
		extra.forEach((m) => { if (sales(m)) rows.push([esc(m), fmt(sales(m))]); });
		rows.push(["المرتجعات", sd.returnCount ? `${sd.returnCount} مرتجع · ${fmt(sd.refundTotal)} ريال` : "0"]);
		const dp = debts();
		if (dp.length) rows.push(["سندات القبض", `${dp.length} سند · ${fmt(dp.reduce((s, x) => s + amt(x), 0))} ريال`]);
		rows.push(["رصيد الافتتاح", fmt(total(openAmt))]);
		rows.push(["النقد المتوقع", hide ? "يظهر بعد العد" : fmt(expected(cash))]);
		return rows;
	}
	function openSummary() {
		if (mode !== "close") return;
		const dlg = el.querySelector("#zDlg");
		dlg.innerHTML = `
			<div class="dlg__head"><h2 class="dlg__title">ملخص الوردية</h2><button class="btn btn--ghost btn--icon" data-x aria-label="رجوع">${POS.ico("x")}</button></div>
			<div class="dlg__body"><dl class="shift-dl shift-dl--z">${dlHTML(summaryRows())}</dl><p class="shift-zsub">عرض فقط — الوردية تبقى مفتوحة.</p></div>
			<div class="dlg__foot">
				<button class="btn" data-x><span>رجوع</span>${POS.kbd("Esc")}</button>
			</div>`;
		dlg.dataset.step = "x";
		dlg.querySelectorAll("[data-x]").forEach((b) => (b.onclick = closeZ));
		dlg.showModal();
		dlg.querySelector(".dlg__foot [data-x]").focus();
	}

	// جدول POS Closing Shift داخل نافذة التأكيد
	function closingTable() {
		const row = (m) => `<div class="shift-mt__r" role="row"><span class="shift-mt__m" role="cell">${POS.ico(icoOf(m), "xs")}<b>${esc(m)}</b></span><span class="num" role="cell">${fmt(openAmt(m))}</span><span class="num" role="cell">${fmt(expected(m))}</span><span class="num" role="cell">${fmt(closing(m))}</span><span class="num" role="cell">${diffCell(diff(m))}</span></div>`;
		return `<div class="shift-mt shift-mt--dlg" role="table" aria-label="إغلاق الوردية حسب طريقة الدفع">
			<div class="shift-mt__r shift-mt__h" role="row"><span role="columnheader">الطريقة</span><span role="columnheader">الافتتاح</span><span role="columnheader">المتوقع</span><span role="columnheader">المعدود</span><span role="columnheader">الفرق</span></div>
			${modes().map(row).join("")}
			<div class="shift-mt__r shift-mt__t" role="row"><span role="cell">الإجمالي</span><span class="num" role="cell">${fmt(total(openAmt))}</span><span class="num" role="cell">${fmt(total(expected))}</span><span class="num" role="cell">${fmt(total(closing))}</span><span class="num" role="cell">${diffCell(total(diff))}</span></div>
		</div>`;
	}
	const invWord = (n) => (n === 1 ? "فاتورة واحدة" : n === 2 ? "فاتورتان" : n <= 10 ? `${n} فواتير` : `${n} فاتورة`);
	const unsentLine = (p) => `لم تُرسل ${invWord(p)} — ستُرسل عند عودة النت`;

	function openZ() {
		if (closed) return newShift();
		if (!canClose()) return explainBlock();
		const dlg = el.querySelector("#zDlg");
		const p = pending();
		const online = st.online;
		const sd = S();
		dlg.innerHTML = `
			<div class="dlg__head"><h2 class="dlg__title">إغلاق الوردية</h2><button class="btn btn--ghost btn--icon" data-x aria-label="رجوع">${POS.ico("x")}</button></div>
			<div class="dlg__body shift-zbody">
				${p ? `<div class="shift-zwarn" role="alert">
					${POS.ico("warn")}
					<span><b>${unsentLine(p)}</b>
					<small>${online ? "الأفضل أن ترسلها الآن قبل الإغلاق." : "يمكنك الإغلاق الآن. الفواتير محفوظة على الجهاز وتظهر في مركز المزامنة."}</small></span>
					${online ? `<button class="btn btn--sm" data-send>${POS.ico("sync")}<span>أرسل الآن</span></button>` : ""}
				</div>` : ""}
				<p class="shift-zsub shift-zsub--top">من <span class="num">${esc(openedAt)}</span> إلى <span class="num">${now()}</span> · ${esc(D.cashier.name)} · <span class="num">${sd.count}</span> بيع${sd.returnCount ? ` · <span class="num">${sd.returnCount}</span> مرتجع` : ""} · مبيعات <span class="num">${fmt(sd.total)}</span> ريال</p>
				${closingTable()}
				${anyDiff() ? `<p class="shift-zsub"><b>سبب الفرق:</b> ${esc(reason)}</p>` : ""}
			</div>
			<div class="dlg__foot">
				<button class="btn" data-x><span>رجوع</span>${POS.kbd("Esc")}</button>
				<button class="btn btn--pri" data-ok>${POS.ico("lock")}<span>أغلق الوردية</span>${POS.kbd("Enter", "kbd--on-dark")}</button>
			</div>`;
		dlg.dataset.step = "z";
		dlg.querySelectorAll("[data-x]").forEach((b) => (b.onclick = closeZ));
		dlg.querySelector("[data-ok]").onclick = doClose;
		const sb = dlg.querySelector("[data-send]");
		if (sb) sb.onclick = () => { sendUnsent(); setTimeout(() => { if (dlg.open && dlg.dataset.step === "z") { dlg.close(); openZ(); } }, 1600); };
		if (!dlg.open) dlg.showModal();
		dlg.querySelector("[data-ok]").focus();
	}
	function closeZ() {
		const z = el.querySelector("#zDlg");
		if (z.dataset.step === "done") return newShift();
		z.close();
	}
	// POS Closing Shift يُرسل؛ النافذة نفسها تعرض «أُغلقت» وتقود إلى فتح وردية جديدة
	function doClose() {
		const p = pending();
		const cl = Object.fromEntries(modes().map((m) => [m, closing(m)]));
		closed = true;
		lastClose = { open: false, at: now(), closing: cl, counted: cl[cashName()] || 0, unsent: p };
		st.shift_open = false; // لا وردية مفتوحة: البيع ينتظر فتح وردية جديدة
		try { localStorage.setItem(LS_KEY, JSON.stringify(lastClose)); } catch (e) { /* */ }
		const sub = document.querySelector(".top__titles small");
		if (sub) sub.textContent = `صندوق ${D.terminal} · لا توجد وردية مفتوحة`;
		renderModes();
		renderChecks();
		const dlg = el.querySelector("#zDlg");
		dlg.dataset.step = "done";
		dlg.innerHTML = `
			<div class="dlg__head"><h2 class="dlg__title">أُغلقت الوردية</h2><button class="btn btn--ghost btn--icon" data-x aria-label="لاحقاً">${POS.ico("x")}</button></div>
			<div class="dlg__body shift-donez">
				<span class="shift-donez__tags"><span class="badge badge--ok">${POS.ico("tick", "xs")}أُغلقت الوردية الساعة <span class="num">${lastClose.at}</span></span>${p ? `<span class="badge badge--wn">${POS.ico("clock", "xs")}${unsentLine(p)}</span>` : ""}</span>
				<div class="shift-hand"><span>سلّم النقد المعدود للمسؤول</span><span><b class="num">${fmt(cl[cashName()] || 0)}</b><small>ريال</small></span></div>
				<p>للبيع من جديد افتح وردية واكتب رصيد الافتتاح.</p>
			</div>
			<div class="dlg__foot">
				<button class="btn" data-x><span>لاحقاً</span>${POS.kbd("Esc")}</button>
				<button class="btn btn--pri" data-new>${POS.ico("plus")}<span>افتح وردية جديدة</span>${POS.kbd("Enter", "kbd--on-dark")}</button>
			</div>`;
		dlg.querySelector("[data-new]").onclick = newShift;
		dlg.querySelectorAll("[data-x]").forEach((x) => (x.onclick = newShift)); // «لاحقاً» و× تُبقي شاشة فتح الوردية ظاهرة
		dlg.querySelector("[data-new]").focus();
		POS.toast(p ? `أُغلقت الوردية — ${unsentLine(p)}` : "أُغلقت الوردية", "lock");
		gate();
	}

	function focus() {
		const i = el && el.querySelector(".shift-step__in");
		if (i) { i.focus(); i.select(); }
	}

	function onDensity() {
		if (el) renderAll();
	}
	function onSynced() {
		setTimeout(() => { if (el && mode === "close") { renderModes(); renderTotal(); renderChecks(); } }, 0);
	}

	function mountInto(root) {
		el = root;
		if (mode === "close" && !hideExp()) revealed = true;
		root.innerHTML = mode === "open" ? templateOpen() : templateClose();
		const rowsBox = root.querySelector(".shift-rows");
		rowsBox.addEventListener("input", (e) => {
			const i = e.target.closest(".shift-step__in");
			if (!i) return;
			const d = +i.closest("[data-d]").dataset.d;
			setCount(d, i.value);
			renderRows();
			if (mode === "open") return renderOpen();
			renderModes();
			if (shown()) renderTotal(), renderChecks();
			else root.querySelector("#shiftTotal [data-big]").textContent = fmt(closing(cashName()));
		});
		rowsBox.addEventListener("click", (e) => {
			const b = e.target.closest("[data-step]");
			if (!b) return;
			const row = b.closest("[data-d]");
			const d = +row.dataset.d;
			setCount(d, (cur()[d] || 0) + +b.dataset.step);
			const inp = row.querySelector("input");
			inp.value = cur()[d] || "";
			inp.dispatchEvent(new Event("input", { bubbles: true }));
		});
		root.addEventListener("focusin", (e) => {
			if (e.target.matches(".shift-step__in, .shift-mt__in")) e.target.select();
		});
		// مبالغ الطرق غير النقدية (افتتاح أو إغلاق)
		const mt = root.querySelector(".shift-mt");
		mt.addEventListener("input", (e) => {
			const i = e.target.closest(".shift-mt__in");
			if (!i) return;
			const v = Math.max(0, Math.floor(+i.value || 0));
			if (i.dataset.open) { openIn[i.dataset.open] = v; renderOpen(); }
			else if (i.dataset.close) { closeIn[i.dataset.close] = v; renderModes(); if (shown()) renderChecks(); }
		});
		if (mode === "open") {
			root.querySelector("#startBtn").onclick = startShift;
			root.querySelector("#lastBtn").onclick = fillLast;
		} else {
			root.querySelector("#sumBtn").onclick = openSummary;
			root.querySelector("#zBtn").onclick = openZ;
			const r = root.querySelector("#shiftReason");
			r.addEventListener("input", () => { reason = r.value; renderChecks(); });
			r.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); openZ(); } });
		}
		renderAll();
		focus();
	}

	// ===== بوابة فتح الوردية: تغطي الشاشات الأخرى حين لا توجد وردية مفتوحة =====
	let gateEl = null;
	function gate() {
		if (!gateEl) return;
		const show = !st.shift_open && st.screen && st.screen !== "shift";
		gateEl.hidden = !show;
	}
	document.addEventListener("DOMContentLoaded", () => {
		const app = document.getElementById("app");
		const scr = document.getElementById("screen");
		if (!app || !scr) return;
		gateEl = document.createElement("div");
		gateEl.className = "shift-gate";
		gateEl.hidden = true;
		gateEl.innerHTML = `<div class="shift-gate__card" role="alertdialog" aria-labelledby="gateT">
			<span class="shift-tile">${POS.ico("clock", "md")}</span>
			<b id="gateT">لا توجد وردية مفتوحة</b>
			<small>اكتب رصيد الافتتاح لتبدأ البيع.</small>
			<button class="btn btn--pri" id="gateBtn">${POS.ico("cash")}<span>افتح الوردية</span>${POS.kbd("Enter", "kbd--on-dark")}</button>
		</div>`;
		app.appendChild(gateEl);
		gateEl.querySelector("#gateBtn").onclick = () => POS.go("shift");
		new MutationObserver(gate).observe(scr, { attributes: true, attributeFilter: ["data-screen"] });
		if (!st.shift_open) {
			const sub = document.querySelector(".top__titles small");
			if (sub) sub.textContent = `صندوق ${D.terminal} · لا توجد وردية مفتوحة`;
		}
		setTimeout(gate, 0);
		// البوابة ظاهرة: Enter يفتح الوردية، ولا تصل الكتابة إلى الشاشة التي خلفها (مفاتيح F تعمل)
		window.addEventListener("keydown", (e) => {
			if (gateEl.hidden || /^F\d+$/.test(e.key) || e.key === "?") return;
			const lock = document.getElementById("lock");
			if (lock && !lock.hidden) return;
			if (e.ctrlKey && (e.key === "l" || e.key === "L")) return;
			e.stopImmediatePropagation();
			e.preventDefault();
			if (e.key === "Enter") POS.go("shift");
		}, true);
	});

	// التنقل بـ Enter / الأسهم بين خانات المبالغ
	function nextAfterCounts() {
		if (mode === "open") return el.querySelector("[data-open]") || el.querySelector("#startBtn");
		return el.querySelector("[data-close]") || (shown() ? el.querySelector("#zBtn") : el.querySelector("#revealBtn"));
	}
	function nextAfterModes() {
		if (mode === "open") return el.querySelector("#startBtn");
		if (!shown()) return el.querySelector("#revealBtn");
		return anyDiff() && !reason.trim() ? el.querySelector("#shiftReason") : el.querySelector("#zBtn");
	}
	const go = (t) => { if (t) { t.focus(); if (t.select) t.select(); } };

	POS.register("shift", {
		title: "الوردية",
		icon: "clock",
		hot: "F7",
		mount(root) {
			document.addEventListener("pos:synced", onSynced);
			document.addEventListener("pos:invoices", onSynced);
			document.addEventListener("pos:density", onDensity);
			mountInto(root);
		},
		unmount() {
			document.removeEventListener("pos:synced", onSynced);
			document.removeEventListener("pos:invoices", onSynced);
			document.removeEventListener("pos:density", onDensity);
			el = null;
		},
		onKey(e) {
			if (!el) return false;
			const z = el.querySelector("#zDlg[open]");
			if (z) {
				if (e.key === "Escape") { e.preventDefault(); closeZ(); return true; }
				if (e.key === "Enter" && !e.target.closest("[data-x], [data-send]")) {
					e.preventDefault();
					const step = z.dataset.step;
					step === "done" ? newShift() : step === "x" ? closeZ() : doClose();
					return true;
				}
				return false;
			}
			if (mode === "open" && e.altKey && e.code === "KeyS") { e.preventDefault(); fillLast(); return true; }
			if (e.key === "Enter" && e.ctrlKey) {
				e.preventDefault();
				mode === "open" ? startShift() : reveal();
				return true;
			}
			if (mode === "close") {
				if (e.altKey && e.code === "KeyX") { e.preventDefault(); openSummary(); return true; }
				if (e.altKey && e.code === "KeyZ") { e.preventDefault(); openZ(); return true; }
			}

			const mi = e.target.closest && e.target.closest(".shift-mt__in");
			if (mi && (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp")) {
				e.preventDefault();
				const all = [...el.querySelectorAll(".shift-mt__in")];
				const k = all.indexOf(mi) + (e.key === "ArrowUp" ? -1 : 1);
				if (k < 0) go([...el.querySelectorAll(".shift-step__in")].pop());
				else if (k < all.length) go(all[k]);
				else if (e.key === "Enter") go(nextAfterModes());
				return true;
			}

			const inp = e.target.closest && e.target.closest(".shift-step__in");
			if (inp) {
				const all = [...el.querySelectorAll(".shift-step__in")];
				const i = +inp.dataset.i;
				if (e.key === "Enter" || e.key === "ArrowDown") {
					e.preventDefault();
					if (i < all.length - 1) go(all[i + 1]);
					else if (e.key === "Enter") go(nextAfterCounts());
					return true;
				}
				if (e.key === "ArrowUp") { e.preventDefault(); go(all[i - 1]); return true; }
				if (e.key === "+" || e.key === "-") {
					e.preventDefault();
					const d = +inp.closest("[data-d]").dataset.d;
					setCount(d, (cur()[d] || 0) + (e.key === "+" ? 1 : -1));
					inp.value = cur()[d] || "";
					inp.dispatchEvent(new Event("input", { bubbles: true }));
					return true;
				}
			}
			return false;
		},
		focus,
	});
})();
