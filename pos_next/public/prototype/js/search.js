// بحث الأصناف بالعربي — يوحّد الهمزات والتاء المربوطة والياء، ويطابق بداية الكلمة، ولا يهتم بترتيب الكلمات
// window.POS_SEARCH = { norm(s), search(term, items) → items مرتبة, selfTest() → [{ name, ok, got }] }
(function () {
	const MAP = { "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ة": "ه", "ی": "ي", "ي": "ي", "ک": "ك", "ؤ": "و", "ئ": "ي" };

	function norm(s) {
		return String(s == null ? "" : s)
			.replace(/[ً-ٰٟـ]/g, "") // التشكيل والتطويل
			.replace(/[​-‏‪-‮⁦-⁩﻿]/g, "") // علامات الاتجاه المخفية
			.replace(/[أإآٱىةیکؤئ]/g, (c) => MAP[c])
			.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
			.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
			.replace(/٫/g, ".")
			.toLowerCase()
			.replace(/\s+/g, " ")
			.trim();
	}

	// يقسم النص إلى كلمات (يحذف الأقواس والفواصل، ويبقي النقطة العشرية)
	const words = (s) => norm(s).replace(/[^\p{L}\p{N}.]+/gu, " ").trim().split(" ").filter(Boolean);

	const cache = new WeakMap();
	function index(it) {
		let x = cache.get(it);
		if (x) return x;
		const name = words(it.name);
		const all = [].concat(
			name, words(it.short), words(it.brand), words((it.aliases || []).join(" ")),
			words(it.barcode), words(it.code)
		);
		x = {
			tokens: Array.from(new Set(all)),
			first: name[0] || "",
			shortFirst: words(it.short)[0] || "",
			code: norm(it.code),
			barcode: norm(it.barcode),
			len: norm(it.name).length,
		};
		cache.set(it, x);
		return x;
	}

	// كلمة البحث تطابق بداية كلمة في الصنف — ونقبلها أيضاً بعد "ال" (مراعي ← المراعي)
	const hit = (tokens, w) => tokens.some((t) => t.startsWith(w) || (t.startsWith("ال") && t.length > 2 && t.slice(2).startsWith(w)));

	function search(term, items) {
		items = items || [];
		const q = words(term);
		if (!q.length) return items.slice();
		const flat = norm(term).replace(/\s/g, "");
		const out = [];
		items.forEach((it, i) => {
			const x = index(it);
			const exact = flat && (flat === x.code || (x.barcode && flat === x.barcode));
			if (!exact && !q.every((w) => hit(x.tokens, w))) return;
			const tier = exact ? 0
				: (x.first === q[0] || x.shortFirst === q[0]) ? 1
				: (x.first.startsWith(q[0]) || x.shortFirst.startsWith(q[0])) ? 2
				: 3;
			out.push({ it, i, k: [tier, it.weighed || it.fresh ? 0 : 1, it.quick ? 0 : 1, x.len, it.stock > 0 ? 0 : 1] });
		});
		out.sort((a, b) => {
			for (let j = 0; j < a.k.length; j++) if (a.k[j] !== b.k[j]) return a.k[j] - b.k[j];
			return a.i - b.i;
		});
		return out.map((o) => o.it);
	}

	function selfTest(items) {
		items = items || (window.POS_DATA && window.POS_DATA.items) || [];
		const codes = (t) => search(t, items).map((i) => i.code);
		const R = [];
		const t = (name, fn) => {
			let got;
			try { got = codes(name.split(" ⇐ ")[0]); R.push({ name, ok: !!fn(got), got: got.slice(0, 4).join(",") }); }
			catch (e) { R.push({ name, ok: false, got: String(e) }); }
		};
		const first = (c) => (g) => g[0] === c;
		const has = (c) => (g) => g.includes(c);
		R.push({ name: "norm أَرْزٌ → ارز", ok: norm("أَرْزٌ") === "ارز", got: norm("أَرْزٌ") });
		R.push({ name: "norm حلیب (ی فارسية) → حليب", ok: norm("حلیب") === "حليب", got: norm("حلیب") });
		R.push({ name: "norm ٦٢٨ → 628", ok: norm("٦٢٨ ۱") === "628 1", got: norm("٦٢٨ ۱") });
		t("ارز ⇐ أرز بسمتي أولاً", first("4001"));
		t("أرز ⇐ أرز بسمتي", first("4001"));
		t("اندومي ⇐ إندومي", first("4010"));
		t("indomie ⇐ إندومي", first("4010"));
		t("شاى ⇐ شاي الكبوس", has("4005"));
		t("شاهي ⇐ شاي", has("4005"));
		t("زبادى ⇐ زبادي", (g) => g.includes("1005") && g.includes("1007"));
		t("تونه ⇐ تونة قودي", first("4011"));
		t("بيبسي ⇐ ببسي", first("3005"));
		t("pepsi ⇐ ببسي", first("3005"));
		t("PEPSI ⇐ ببسي", first("3005"));
		t("كولا ⇐ كوكاكولا", first("3004"));
		t("نادك حليب ⇐ حليب نادك أولاً", first("1001"));
		t("حلیب ⇐ (ی فارسية) حليب", (g) => g.length >= 4 && g.includes("1001"));
		t("بيض ⇐ بيض بلدي فقط، لا أبيض", (g) => g[0] === "9003" && !g.includes("2002") && !g.includes("5008") && !g.includes("4002"));
		t("طماطم ⇐ طماطم بلدي قبل الصلصة", (g) => g[0] === "10101" && g.indexOf("4012") > 0);
		t("روتي ⇐ خبز روتي", first("9001"));
		t("روتى ⇐ خبز روتي", first("9001"));
		t("مويه ⇐ ماء", (g) => g.length >= 3 && ["3001", "3002", "3003"].includes(g[0]));
		t("علاقي ⇐ كيس", first("9004"));
		t("كيس ⇐ كيس علاقي أولاً", first("9004"));
		t("ثلج ⇐ ثلج", first("9005"));
		t("مراعي ⇐ بعد ال", (g) => g.includes("1002") && g.includes("1004"));
		t("6281057010011 ⇐ باركود كامل", first("1001"));
		t("٦٢٨١٠٥٧٠١٠٠١١ ⇐ باركود بأرقام عربية", first("1001"));
		t("9001 ⇐ رمز الصنف", first("9001"));
		t("628105 ⇐ بداية باركود", has("1001"));
		t("حليب 200 ⇐ حليب السعودية", first("1003"));
		t("xyz ⇐ لا شيء", (g) => g.length === 0);
		return R;
	}

	window.POS_SEARCH = { norm, words, search, selfTest };
})();
