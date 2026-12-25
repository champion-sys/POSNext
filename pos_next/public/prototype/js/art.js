// صور تجريبية للأصناف مرسومة بـ SVG — في النظام الحقيقي تأتي من حقل صورة الصنف (Item.image)
(function () {
	// لكل صنف: الشكل، لون العبوة، لون الملصق
	const A = {
		1001: ["carton", "#e9eef5", "#2f6db5"], 1002: ["bottle", "#f4f6f2", "#3a8a5c"], 1003: ["box", "#d8473f", "#f6e7c8"],
		1004: ["cup", "#f2f4f7", "#6a5acd"], 2001: ["bread", "#e2b36e", "#c98d44"], 2002: ["ring", "#d9a35c", "#f3e2bf"],
		2003: ["loaf", "#a8774a", "#e8cfa8"], 3001: ["water", "#cfe6f2", "#2b7fb8"], 3002: ["pack", "#cfe6f2", "#2b7fb8"],
		3003: ["can", "#c8322c", "#f2f2f2"], 3004: ["juice", "#f39a2b", "#fff4dc"], 4001: ["sack", "#efe4cf", "#7a3b2e"],
		4002: ["sack", "#f5f5f0", "#1f6aa5"], 4003: ["oil", "#f2c84b", "#2f7d4a"], 4004: ["box", "#1f5c3a", "#e9c46a"],
		4005: ["sack", "#f3ede2", "#b8862e"], 5001: ["sack", "#f07a1a", "#1d4f9c"], 5002: ["dish", "#56b36a", "#ffffff"],
		6001: ["bar", "#f1d27a", "#8a3b1f"], 6002: ["bar", "#5a2d1c", "#c9a14a"],
	};
	const ink = "rgb(14 26 26 / 22%)";
	const S = {
		carton: (c, l) => `<path d="M34 30 L50 18 L66 30 V84 H34 Z" fill="${c}" stroke="${ink}"/><path d="M34 30 H66" stroke="${ink}"/><rect x="38" y="44" width="24" height="22" fill="${l}"/><path d="M46 18 L54 18 L54 24 L46 24Z" fill="${l}"/>`,
		bottle: (c, l) => `<path d="M43 16 H57 V26 Q66 32 66 44 V84 H34 V44 Q34 32 43 26 Z" fill="${c}" stroke="${ink}"/><rect x="43" y="12" width="14" height="6" fill="${l}"/><rect x="34" y="50" width="32" height="18" fill="${l}"/>`,
		box: (c, l) => `<rect x="24" y="34" width="52" height="40" fill="${c}" stroke="${ink}"/><path d="M24 34 L32 26 H84 L76 34" fill="${c}" stroke="${ink}" opacity=".85"/><path d="M76 34 L84 26 V66 L76 74Z" fill="${c}" stroke="${ink}" opacity=".7"/><circle cx="44" cy="54" r="11" fill="${l}"/>`,
		cup: (c, l) => `<path d="M32 34 H68 L63 80 H37 Z" fill="${c}" stroke="${ink}"/><rect x="30" y="28" width="40" height="7" fill="${l}"/><path d="M35 50 H65 L64 62 H36Z" fill="${l}" opacity=".55"/>`,
		bread: (c, l) => `<ellipse cx="50" cy="56" rx="32" ry="20" fill="${c}" stroke="${ink}"/><ellipse cx="50" cy="52" rx="24" ry="12" fill="${l}" opacity=".55"/>`,
		ring: (c, l) => `<circle cx="50" cy="52" r="28" fill="${c}" stroke="${ink}"/><circle cx="50" cy="52" r="11" fill="#fff" stroke="${ink}"/><g fill="${l}"><circle cx="38" cy="38" r="2"/><circle cx="62" cy="40" r="2"/><circle cx="66" cy="58" r="2"/><circle cx="36" cy="62" r="2"/><circle cx="52" cy="72" r="2"/></g>`,
		loaf: (c, l) => `<path d="M22 50 Q22 30 50 30 Q78 30 78 50 V76 H22 Z" fill="${c}" stroke="${ink}"/><path d="M28 52 Q28 38 50 38 Q72 38 72 52 V70 H28Z" fill="${l}"/>`,
		water: (c, l) => `<path d="M44 14 H56 V22 Q64 28 64 38 V86 H36 V38 Q36 28 44 22 Z" fill="${c}" stroke="${ink}"/><rect x="44" y="10" width="12" height="6" fill="${l}"/><rect x="36" y="48" width="28" height="16" fill="${l}"/><path d="M36 72 H64" stroke="${ink}"/>`,
		pack: (c, l) => `<rect x="18" y="36" width="64" height="44" fill="${c}" stroke="${ink}"/><g fill="${l}" opacity=".9"><rect x="24" y="26" width="8" height="12"/><rect x="38" y="26" width="8" height="12"/><rect x="52" y="26" width="8" height="12"/><rect x="66" y="26" width="8" height="12"/></g><rect x="18" y="50" width="64" height="14" fill="${l}"/>`,
		can: (c, l) => `<rect x="34" y="20" width="32" height="62" fill="${c}" stroke="${ink}"/><rect x="36" y="16" width="28" height="5" fill="#cfd6d4"/><path d="M34 46 Q50 38 66 46 V54 Q50 46 34 54Z" fill="${l}"/>`,
		juice: (c, l) => `<rect x="34" y="24" width="32" height="58" fill="${c}" stroke="${ink}"/><path d="M58 24 L62 12" stroke="#d0d6d4" stroke-width="3"/><circle cx="50" cy="52" r="10" fill="${l}"/>`,
		sack: (c, l) => `<path d="M28 26 Q50 20 72 26 L76 82 Q50 88 24 82 Z" fill="${c}" stroke="${ink}"/><path d="M30 26 Q50 32 70 26" stroke="${ink}" fill="none"/><rect x="32" y="44" width="36" height="22" fill="${l}"/>`,
		oil: (c, l) => `<path d="M42 16 H56 V24 L68 34 V84 H32 V34 Z" fill="${c}" stroke="${ink}" opacity=".95"/><rect x="42" y="12" width="14" height="6" fill="${l}"/><rect x="32" y="48" width="36" height="20" fill="${l}"/><path d="M68 40 Q78 44 74 56 L68 58" fill="none" stroke="${ink}" stroke-width="2"/>`,
		dish: (c, l) => `<path d="M40 20 H54 L56 28 Q66 32 66 42 V84 H34 V42 Q34 32 44 28 Z" fill="${c}" stroke="${ink}"/><path d="M44 14 H54 V20 H44Z" fill="#e8eceb"/><path d="M38 50 Q50 44 62 50 V62 Q50 56 38 62Z" fill="${l}"/>`,
		bar: (c, l) => `<path d="M14 40 L84 32 L88 60 L18 68 Z" fill="${c}" stroke="${ink}"/><path d="M34 38 L64 34 L67 58 L37 62Z" fill="${l}"/>`,
	};
	const BG = ["#eef2f0", "#f3f1ec", "#eef1f5", "#f4efee"];
	POS.art = function (it) {
		const a = A[it.code] || ["box", "#dce7e4", "#0b4f4a"];
		const bg = BG[(+it.code) % BG.length];
		return `<svg viewBox="0 0 100 100" role="img" aria-label="${POS.esc(it.short)}" preserveAspectRatio="xMidYMid meet" style="overflow:hidden"><rect x="-200" y="-200" width="500" height="500" fill="${bg}"/><ellipse cx="50" cy="88" rx="28" ry="4" fill="rgb(14 26 26 / 8%)"/>${S[a[0]](a[1], a[2])}</svg>`;
	};
})();
