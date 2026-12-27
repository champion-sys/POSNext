// شاشة المسودات: POS Invoice / Sales Invoice بحالة docstatus = 0 (مسودة)
// حالة الإرسال (Offline Invoice Sync) في شاشة «مركز المزامنة» وليست هنا
(function () {
	const POS = window.POS;
	const D = window.POS_DATA;

	// حالة محلية تبقى بين مرات فتح الشاشة
	const removed = new Set(); // مسودات حذفها الكاشير

	let el = null;
	let sel = 0;
	let query = "";
	let rows = [];
	let leaving = false;
	let editing = null; // المسودة التي تُكتب ملاحظتها (remarks) الآن

	const cfg = (k, d) => {
		try { const v = POS.settings ? POS.settings.get(k) : undefined; return v === undefined || v === null ? d : v; } catch (e) { return d; }
	};
	const canPrint = () => !!cfg("allow_print_draft_invoices", false);

	function allHeld() {
		const extra = Array.isArray(POS.state.held_extra) ? POS.state.held_extra : [];
		return [...extra, ...D.held].filter((h) => !removed.has(h.id));
	}
	POS.heldStore = allHeld; // الوردية والقائمة ومركز المزامنة تعدّ المسودات من هنا

	function filtered() {
		const q = query.trim();
		const list = allHeld();
		if (!q) return list;
		return list.filter((h) => [h.id, h.customer, h.note, String(h.total)].some((v) => String(v || "").includes(q)));
	}

	function lineWord(n) {
		if (n === 1) return "صنف واحد";
		if (n === 2) return "صنفان";
		if (n <= 10) return `${n} أصناف`;
		return `${n} صنفاً`;
	}

	function template() {
		return `
		<div class="held">
			<section class="panel held-list" aria-labelledby="heldTitle">
				<div class="panel__head">
					<div class="held-head">
						<span class="held-tile">${POS.ico("pause", "md")}</span>
						<div>
							<h2 class="panel__title" id="heldTitle">المسودات</h2>
							<span class="panel__note" id="heldCount"></span>
						</div>
					</div>
					<button class="held-synclink" id="heldSync">${POS.ico("sync", "xs")}<span>حالة الإرسال في مركز المزامنة</span></button>
				</div>
				<div class="held-search">
					<label class="field">${POS.ico("search")}
						<input id="heldQ" type="search" placeholder="ابحث برقم المسودة أو اسم العميل أو الملاحظة" aria-label="بحث في المسودات" autocomplete="off">
					</label>
				</div>
				<div class="held-rows" id="heldRows" role="listbox" aria-label="المسودات"></div>
				<div class="held-foot">
					<span>${POS.kbd("↑ ↓")} تنقّل</span>
					<span>${POS.kbd("Enter")} أكمِلها في البيع</span>
					<span>${POS.kbd("Delete")} احذفها</span>
				</div>
			</section>
		</div>
		<dialog class="dlg held-dlg" id="heldDel"></dialog>`;
	}

	function renderList() {
		const list = (rows = filtered());
		if (sel >= list.length) sel = Math.max(0, list.length - 1);
		const total = allHeld().length;
		el.querySelector("#heldCount").textContent = total ? (total === 1 ? "مسودة واحدة" : total === 2 ? "مسودتان" : `${total} مسودات`) : "لا توجد مسودات";
		const box = el.querySelector("#heldRows");

		if (!total) {
			box.innerHTML = `<div class="held-empty">${POS.ico("pause", "lg")}<p>لا توجد مسودات. اضغط ${POS.kbd("F9", "kbd--keep")} في شاشة البيع لحفظ الفاتورة كمسودة.</p></div>`;
			return;
		}
		if (!list.length) {
			box.innerHTML = `<div class="held-empty">${POS.ico("search", "lg")}<p>لا توجد مسودة تطابق «${POS.esc(query)}».</p></div>`;
			return;
		}
		box.innerHTML = list
			.map((h, i) => {
				const on = i === sel;
				const id = POS.esc(h.id);
				const note = editing === h.id
					? `<input class="held-note-in" data-note-in="${id}" type="text" value="${POS.esc(h.note || "")}" placeholder="اكتب ملاحظة ثم Enter" maxlength="80" autocomplete="off" aria-label="ملاحظة ${id}">`
					: h.note
						? `<span class="held-note">${POS.ico("note", "xs")}<span>${POS.esc(h.note)}</span></span><button class="held-note-btn" data-note="${id}" title="عدّل الملاحظة" aria-label="عدّل ملاحظة ${id}">عدّل</button>`
						: `<button class="held-note-btn" data-note="${id}">${POS.ico("plus", "xs")}أضف ملاحظة</button>`;
				return `<div class="held-row${on ? " is-on" : ""}" role="option" aria-selected="${on}" data-i="${i}" id="held-${id}" title="نقرة تعيدها إلى البيع">
					<div class="held-row__id"><b class="num">${id}</b><small>مسودة · <span class="num">${POS.esc(h.at)}</span></small></div>
					<div class="held-row__who">
						<b>${POS.esc(h.customer || "عميل نقدي")}</b>
						<small class="held-row__note">${note}</small>
					</div>
					<div class="held-row__lines">${lineWord(h.lines)}</div>
					<div class="held-row__total"><b class="num">${POS.fmt(h.total)}</b><small>ريال</small></div>
					<div class="held-row__acts">
						<button class="btn btn--sm ${on ? "btn--pri" : ""}" data-resume="${POS.esc(h.id)}">${POS.ico("back")}<span>أكمِلها</span></button>
						${canPrint() ? `<button class="btn btn--sm btn--ghost btn--icon" data-print="${id}" aria-label="اطبع المسودة ${id}" title="اطبع المسودة">${POS.ico("print")}</button>` : ""}
						<button class="btn btn--sm btn--ghost btn--icon" data-del="${POS.esc(h.id)}" aria-label="احذف المسودة ${POS.esc(h.id)}" title="احذف المسودة">${POS.ico("trash")}</button>
					</div>
				</div>`;
			})
			.join("");
		markSel();
		const ni = box.querySelector("[data-note-in]");
		if (ni) {
			ni.focus();
			ni.select();
			ni.addEventListener("blur", () => { if (editing) saveNote(ni.value); });
		}
	}

	// ===== ملاحظة على المسودة (remarks): نقرة تفتح الخانة، Enter يحفظ، Esc يلغي =====
	function editNote(id) {
		editing = id;
		renderList();
	}
	function saveNote(v) {
		const h = allHeld().find((x) => x.id === editing);
		editing = null;
		if (h) {
			const was = h.note || "";
			h.note = String(v || "").trim();
			if (h.note !== was) POS.toast(h.note ? `حُفظت ملاحظة ${h.id}` : `حُذفت ملاحظة ${h.id}`, "note");
		}
		if (el) { renderList(); focus(); }
	}
	function cancelNote() {
		editing = null;
		renderList();
		focus();
	}

	// تغيير الاختيار بدون إعادة بناء القائمة (حتى تعمل النقرة الثانية على نفس العنصر)
	function markSel() {
		const box = el.querySelector("#heldRows");
		box.querySelectorAll(".held-row").forEach((r) => {
			const on = +r.dataset.i === sel;
			r.classList.toggle("is-on", on);
			r.setAttribute("aria-selected", on);
			const b = r.querySelector("[data-resume]");
			if (b) b.classList.toggle("btn--pri", on);
			if (on) {
				const bb = box.getBoundingClientRect(), rr = r.getBoundingClientRect();
				if (rr.top < bb.top) box.scrollTop -= bb.top - rr.top + 2;
				else if (rr.bottom > bb.bottom) box.scrollTop += rr.bottom - bb.bottom + 2;
			}
		});
	}

	// إرسال ما لم يُرسل (تستعمله الوردية ومركز المزامنة)
	function sendNow() {
		if (!POS.state.online) return;
		const n = POS.invoiceStore ? POS.invoiceStore.retryFailed() : 0;
		if (n && !POS.state.pending) POS.toast(`أُرسلت ${n} فاتورة إلى السيرفر`, "sync");
		if (POS.state.pending) POS.setOnline(true); // يبدأ الإرسال ويطلق pos:synced
	}
	if (!POS.sendUnsent) POS.sendUnsent = sendNow;

	function printDraft(id) {
		const h = allHeld().find((x) => x.id === id);
		if (h) POS.toast(`طُبعت المسودة ${h.id} — «مسودة، غير مدفوعة»`, "print");
	}

	function resume(id) {
		if (!id || leaving) return;
		leaving = true;
		if (POS.resumeHeld) POS.resumeHeld(id);
		removed.add(id);
		POS.toast(`عادت المسودة ${id} إلى شاشة البيع`, "back");
		POS.go("sale");
	}

	function askDelete(id) {
		const h = allHeld().find((x) => x.id === id);
		if (!h) return;
		const dlg = el.querySelector("#heldDel");
		dlg.innerHTML = `
			<div class="dlg__head"><h2 class="dlg__title">حذف المسودة <span class="num">${POS.esc(h.id)}</span>؟</h2><button class="btn btn--ghost btn--icon" data-x aria-label="إغلاق">${POS.ico("x")}</button></div>
			<div class="dlg__body held-dlg__body">
				<p>تحتوي على ${lineWord(h.lines)} بمبلغ <b class="num">${POS.fmt(h.total)}</b> ريال للعميل ${POS.esc(h.customer || "عميل نقدي")}. لا يمكن استرجاعها بعد الحذف.</p>
			</div>
			<div class="dlg__foot">
				<button class="btn" data-no><span>رجوع</span>${POS.kbd("Esc")}</button>
				<button class="btn btn--danger" data-yes>${POS.ico("trash")}<span>نعم، احذفها</span>${POS.kbd("Enter")}</button>
			</div>`;
		dlg.dataset.id = id;
		dlg.querySelector("[data-yes]").onclick = () => confirmDelete();
		dlg.querySelector("[data-no]").onclick = () => closeDlg();
		dlg.querySelector("[data-x]").onclick = () => closeDlg();
		dlg.showModal();
		dlg.querySelector("[data-yes]").focus();
	}

	function confirmDelete() {
		const dlg = el.querySelector("#heldDel");
		const id = dlg.dataset.id;
		removed.add(id);
		if (Array.isArray(POS.state.held_extra)) POS.state.held_extra = POS.state.held_extra.filter((h) => h.id !== id);
		dlg.close();
		POS.toast(`حُذفت المسودة ${id}`, "trash");
		renderList();
		focus();
	}
	function closeDlg() {
		el.querySelector("#heldDel").close();
		focus();
	}

	function move(d) {
		if (!rows.length) return;
		sel = (sel + d + rows.length) % rows.length;
		markSel();
	}

	function focus() {
		const q = el && el.querySelector("#heldQ");
		if (q) q.focus();
	}

	POS.register("held", {
		title: "المسودات",
		icon: "pause",
		hot: "F10",
		mount(root) {
			el = root;
			leaving = false;
			editing = null;
			sel = 0;
			query = "";
			root.innerHTML = template();
			const q = root.querySelector("#heldQ");
			q.addEventListener("input", () => {
				query = q.value;
				sel = 0;
				renderList();
			});
			const box = root.querySelector("#heldRows");
			box.addEventListener("click", (e) => {
				// أزرار داخل الصف لا تعيد الفاتورة للبيع
				if (e.target.closest("[data-note-in]")) { e.stopPropagation(); return; }
				const n = e.target.closest("[data-note]");
				if (n) { e.stopPropagation(); return editNote(n.dataset.note); }
				const r = e.target.closest("[data-resume]");
				if (r) { e.stopPropagation(); return resume(r.dataset.resume); }
				const d = e.target.closest("[data-del]");
				if (d) { e.stopPropagation(); return askDelete(d.dataset.del); }
				const pr = e.target.closest("[data-print]");
				if (pr) { e.stopPropagation(); return printDraft(pr.dataset.print); }
				// نقرة واحدة على المسودة ترجّعها للبيع
				const row = e.target.closest(".held-row");
				if (!row) return;
				const i = +row.dataset.i;
				if (e.detail > 1) return;
				sel = i;
				markSel();
				resume(rows[i].id);
			});
			root.querySelector("#heldSync").onclick = () => POS.go(POS.screens && POS.screens.sync ? "sync" : "invoices");
			renderList();
			q.focus();
		},
		unmount() {
			el = null;
		},
		onKey(e) {
			if (e.target && e.target.matches && e.target.matches("[data-note-in]")) {
				if (e.key === "Enter") { e.preventDefault(); saveNote(e.target.value); }
				else if (e.key === "Escape") { e.preventDefault(); cancelNote(); }
				return true; // الكتابة في الملاحظة لا تحرك القائمة ولا تحذف
			}
			const dlg = el && el.querySelector("#heldDel[open]");
			if (dlg) {
				if (e.key === "Escape") { e.preventDefault(); closeDlg(); return true; }
				if (e.key === "Enter" && !e.target.closest("[data-no]")) { e.preventDefault(); confirmDelete(); return true; }
				return false;
			}
			if (e.key === "ArrowDown") { e.preventDefault(); move(1); return true; }
			if (e.key === "ArrowUp") { e.preventDefault(); move(-1); return true; }
			if (e.key === "Enter" && rows[sel] && !e.target.closest("button")) { e.preventDefault(); resume(rows[sel].id); return true; }
			if (e.key === "Delete" && rows[sel]) {
				const t = e.target;
				const atEnd = !t.matches || !t.matches("input") || t.selectionStart === t.value.length;
				if (atEnd) { e.preventDefault(); askDelete(rows[sel].id); return true; }
			}
			if (e.key === "Escape" && query) {
				const q = el.querySelector("#heldQ");
				q.value = query = "";
				renderList();
				return true;
			}
			return false;
		},
		focus,
	});
})();
