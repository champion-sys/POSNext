// بيانات تجريبية — بقالة/سوبرماركت في صنعاء، المبالغ بالريال اليمني (السوق الشمالي، أسعار تقديرية 2026)
// الأصناف والباركودات والصور حقيقية من Open Food Facts / Open Products Facts، وصور الخضار من Wikimedia Commons.
// المصادر والتراخيص في img/CREDITS.md
// رقم المستند بدون نت: INV-YYYY-DD-رقم الوردية-##### (السنة واليوم، ثم رقم POS Opening Shift بدون أصفار، ثم تسلسل داخل الوردية)
// كل كاشير له ورديته، فلا يتكرر الرقم بين أجهزة الفرع. المرتجع بنفس الشكل ويبدأ بـ RET
window.POS_DOC_NO = function (prefix, seq, shift, date) {
	const d = date || new Date();
	const n = shift || parseInt(String(window.POS_DATA.shift.name).split("-").pop(), 10);
	return `${prefix}-${d.getFullYear()}-${String(d.getDate()).padStart(2, "0")}-${n}-${String(seq).padStart(5, "0")}`;
};
window.POS_DATA = {
	store: "سوبرماركت الأمانة — فرع حدة",
	terminal: "K1",
	cashier: { name: "عبدالله الحمادي", initials: "عح" },
	shift: { name: "POSA-OS-26-0000012", opened_at: "07:58", opening_cash: 20000, invoices: 47 }, // name = POS Opening Shift
	categories: [
		{ key: "all", label: "الكل" },
		{ key: "quick", label: "سريعة" },
		{ key: "dairy", label: "ألبان" },
		{ key: "bakery", label: "مخبوزات" },
		{ key: "drinks", label: "مشروبات" },
		{ key: "pantry", label: "مواد غذائية" },
		{ key: "fruits", label: "خضار وفواكه" },
		{ key: "clean", label: "منظفات" },
		{ key: "snacks", label: "حلويات وسناكس" },
	],
	items: [
		// ألبان
		{ code: "1001", quick: true, barcode: "6281057010011", name: "حليب نادك طويل الأجل كامل الدسم 1 لتر", short: "حليب نادك 1ل", brand: "نادك", size: "1 لتر", aliases: ["nadec", "حليب طويل", "حليب كرتون"], cat: "dairy", price: 1250, stock: 64, uom: "حبة", image: "img/6281057010011.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 1250 }, { uom: "كرتون", factor: 12, price: 14400 }] },
		{ code: "1002", barcode: "6281007120401", name: "حليب المراعي طازج كامل الدسم 2 لتر", short: "حليب طازج 2ل", brand: "المراعي", size: "2 لتر", aliases: ["almarai", "مراعي", "حليب طازج"], cat: "dairy", price: 2400, stock: 9, uom: "حبة", image: "img/6281007120401.jpg" },
		{ code: "1003", quick: true, barcode: "6281039105018", name: "حليب السعودية كامل الدسم 200 مل", short: "حليب السعودية", brand: "السعودية", size: "200 مل", aliases: ["حليب صغير", "حليب سعودي"], cat: "dairy", price: 300, stock: 140, uom: "حبة", image: "img/6281039105018.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 300 }, { uom: "كرتون", factor: 24, price: 6600 }] },
		{ code: "1004", barcode: "6281007023122", name: "لبن المراعي طازج كامل الدسم 180 مل", short: "لبن المراعي", brand: "المراعي", size: "180 مل", aliases: ["almarai", "روب", "لبن"], cat: "dairy", price: 250, stock: 85, uom: "حبة", image: "img/6281007023122.jpg" },
		{ code: "1005", barcode: "6281007046466", name: "زبادي المراعي بالفراولة 150 غ", short: "زبادي فراولة", brand: "المراعي", size: "150 غ", aliases: ["almarai", "زبادي فراوله", "روب"], cat: "dairy", price: 350, stock: 48, uom: "حبة", image: "img/6281007046466.jpg" },
		{ code: "1006", barcode: "6281007063067", name: "زبادي المراعي طازج كامل الدسم 1 كغ", short: "زبادي 1 كغ", brand: "المراعي", size: "1 كغ", aliases: ["almarai", "روب"], cat: "dairy", price: 1900, stock: 17, uom: "علبة", image: "img/6281007063067.jpg" },
		{ code: "1007", barcode: "6297000139890", name: "زبادي الرعوي طازج كامل الدسم 170 غ", short: "زبادي الرعوي", brand: "الرعوي", size: "170 غ", aliases: ["روب"], cat: "dairy", price: 200, stock: 120, uom: "حبة", image: "img/6297000139890.jpg" },
		{ code: "1008", barcode: "5711953163906", name: "جبنة بوك القابلة للدهن الأصلية برطمان 900 غ", short: "جبنة بوك 900غ", brand: "بوك", size: "900 غ", aliases: ["puck", "بك", "جبن"], cat: "dairy", price: 4800, stock: 22, uom: "علبة", image: "img/5711953163906.jpg" },
		{ code: "1009", barcode: "3073786863111", name: "جبنة كيري بالقشطة 6 قطع 108 غ", short: "كيري 6 قطع", brand: "كيري", size: "108 غ", aliases: ["kiri", "جبن", "جبنه مثلثات"], cat: "dairy", price: 900, stock: 36, uom: "علبة", image: "img/3073786863111.jpg" },
		{ code: "1010", barcode: "6281057070008", name: "قشطة نادك طازجة 100 غ", short: "قشطة نادك", brand: "نادك", size: "100 غ", aliases: ["nadec", "قشده"], cat: "dairy", price: 450, stock: 4, uom: "حبة", image: "img/6281057070008.jpg" },
		{ code: "1011", barcode: "8716200674942", name: "حليب مبخر رينبو (أبو قوس) 170 غ", short: "حليب أبو قوس", brand: "رينبو", size: "170 غ", aliases: ["rainbow", "ابو قوس", "حليب مبخر", "حليب علبه"], cat: "dairy", price: 450, stock: 96, uom: "حبة", image: "img/8716200674942.jpg" },
		{ code: "1012", barcode: "6294017111079", name: "حليب نيدو المدعم بودرة علبة 900 غ", short: "نيدو 900غ", brand: "نستله", size: "900 غ", aliases: ["nido", "nestle", "حليب بودره", "حليب ناشف"], cat: "dairy", price: 7800, stock: 12, uom: "علبة", image: "img/6294017111079.jpg" },

		// مخبوزات
		{ code: "2001", barcode: "6281007047654", name: "خبز توست لوزين بالنخالة 615 غ", short: "توست نخالة", brand: "لوزين", size: "615 غ", aliases: ["luzeen", "توست"], cat: "bakery", price: 1300, stock: 14, uom: "كيس", image: "img/6281007047654.jpg" },
		{ code: "2002", barcode: "6281100081036", name: "خبز توست لوزين أبيض 600 غ", short: "توست أبيض", brand: "لوزين", size: "600 غ", aliases: ["luzeen", "توست"], cat: "bakery", price: 1100, stock: 21, uom: "كيس", image: "img/6281100081036.jpg" },
		{ code: "2003", barcode: "6281007042871", name: "خبز برجر لوزين بالسمسم 400 غ", short: "خبز برجر", brand: "لوزين", size: "400 غ", aliases: ["luzeen", "برجر", "برغر"], cat: "bakery", price: 900, stock: 0, uom: "كيس", image: "img/6281007042871.jpg" },
		{ code: "2004", barcode: "6281183000023", name: "كرواسون سفن دايز بالشوكولاتة 55 غ", short: "كرواسون 7Days", brand: "سفن دايز", size: "55 غ", aliases: ["7days", "seven days", "كرواسان", "كروسان"], cat: "bakery", price: 250, stock: 75, uom: "حبة", image: "img/6281183000023.jpg" },
		{ code: "2005", barcode: "6281007059831", name: "رول كيك سفن دايز بالفانيلا 240 غ", short: "رول كيك", brand: "سفن دايز", size: "240 غ", aliases: ["7days", "كيك"], cat: "bakery", price: 1200, stock: 18, uom: "علبة", image: "img/6281007059831.jpg" },
		{ code: "2006", barcode: "6281073510496", name: "شابورة السنبلة بالقمح الكامل", short: "شابورة السنبلة", brand: "السنبلة", size: "200 غ", aliases: ["شابوره", "بقسماط"], cat: "bakery", price: 900, stock: 27, uom: "كيس", image: "img/6281073510496.jpg" },

		// أصناف سريعة بدون باركود (تُباع كثيراً) — الأرقام بالأرقام الغربية دائماً
		{ code: "9001", quick: true, barcode: "", name: "خبز روتي", short: "روتي", brand: "", size: "حبة", aliases: ["روتي", "روتى", "خبز", "رغيف", "روتي فرن"], cat: "bakery", price: 50, stock: 600, uom: "حبة", image: "img/9001.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 50 }, { uom: "ربطة", factor: 10, price: 500 }] },
		{ code: "9002", quick: true, barcode: "", name: "خبز طاوة", short: "طاوة", brand: "", size: "حبة", aliases: ["طاوه", "خبز طاوه", "ملوح", "خبز بلدي", "رغيف"], cat: "bakery", price: 100, stock: 200, uom: "حبة", image: "img/9002.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 100 }, { uom: "ربطة", factor: 5, price: 500 }] },

		// مشروبات
		{ code: "3001", quick: true, barcode: "9504000019914", name: "مياه شملان معدنية 750 مل", short: "ماء شملان", brand: "شملان", size: "750 مل", aliases: ["shamlan", "مويه", "ماء", "مياه", "موية"], cat: "drinks", price: 150, stock: 400, uom: "حبة", image: "img/9504000019914.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 150 }, { uom: "كرتون", factor: 24, price: 3300 }] },
		{ code: "3002", quick: true, barcode: "9505070441001", name: "ماء شرب صنعاء 0.75 لتر", short: "ماء صنعاء", brand: "رويان", size: "0.75 لتر", aliases: ["مويه", "ماء", "مياه", "موية"], cat: "drinks", price: 150, stock: 260, uom: "حبة", image: "img/9505070441001.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 150 }, { uom: "كرتون", factor: 24, price: 3300 }] },
		{ code: "3003", barcode: "6281035000348", name: "مياه نوفا 550 مل", short: "ماء نوفا", brand: "نوفا", size: "550 مل", aliases: ["nova", "مويه", "ماء", "مياه", "موية"], cat: "drinks", price: 250, stock: 6, uom: "حبة", image: "img/6281035000348.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 250 }, { uom: "كرتون", factor: 24, price: 5500 }] },
		{ code: "3004", quick: true, barcode: "5449000000996", name: "كوكاكولا علبة 330 مل", short: "كوكاكولا علبة", brand: "كوكاكولا", size: "330 مل", aliases: ["coca", "cola", "coke", "كولا", "كوكا", "كوكا كولا", "بارد"], cat: "drinks", price: 450, stock: 210, uom: "حبة", image: "img/5449000000996.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 450 }, { uom: "كرتون", factor: 24, price: 10200 }] },
		{ code: "3005", quick: true, barcode: "0012000057472", name: "ببسي علبة 360 مل", short: "ببسي علبة", brand: "ببسي", size: "360 مل", aliases: ["pepsi", "بيبسي", "بيبس", "بيبسى", "بارد"], cat: "drinks", price: 400, stock: 180, uom: "حبة", image: "img/0012000057472.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 400 }, { uom: "كرتون", factor: 24, price: 9000 }] },
		{ code: "3006", barcode: "0012000002656", name: "سفن أب علبة 355 مل", short: "سفن أب علبة", brand: "سفن أب", size: "355 مل", aliases: ["7up", "seven up", "سفن", "سفناب", "بارد"], cat: "drinks", price: 400, stock: 95, uom: "حبة", image: "img/0012000002656.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 400 }, { uom: "كرتون", factor: 24, price: 9000 }] },
		{ code: "3007", barcode: "0012000800191", name: "ميرندا برتقال 2.25 لتر", short: "ميرندا 2.25ل", brand: "ميرندا", size: "2.25 لتر", aliases: ["mirinda", "ميراندا", "ميرنده", "بارد"], cat: "drinks", price: 1100, stock: 30, uom: "حبة", image: "img/0012000800191.jpg" },
		{ code: "3008", barcode: "9501101300033", name: "عصير راني مانجو بالقطع 250 مل", short: "راني مانجو", brand: "راني", size: "250 مل", aliases: ["rani", "عصير مانجو"], cat: "drinks", price: 400, stock: 7, uom: "حبة", image: "img/9501101300033.jpg" },
		{ code: "3009", barcode: "6281012033185", name: "عصير صن توب برتقال 250 مل", short: "صن توب برتقال", brand: "صن توب", size: "250 مل", aliases: ["suntop", "سنتوب", "عصير صغير"], cat: "drinks", price: 200, stock: 150, uom: "حبة", image: "img/6281012033185.jpg" },
		{ code: "3010", barcode: "6281022159219", name: "عصير الصافي فواكه مشكلة 1.5 لتر", short: "عصير الصافي", brand: "الصافي", size: "1.5 لتر", aliases: ["عصير كبير"], cat: "drinks", price: 1700, stock: 19, uom: "حبة", image: "img/6281022159219.jpg" },
		{ code: "3011", barcode: "6281034001063", name: "شراب فيمتو مركز 710 مل", short: "فيمتو 710مل", brand: "فيمتو", size: "710 مل", aliases: ["vimto", "فمتو"], cat: "drinks", price: 1800, stock: 40, uom: "حبة", image: "img/6281034001063.jpg" },
		{ code: "3012", barcode: "6297000747767", name: "باربيكان شراب شعير بالرمان 250 مل", short: "باربيكان رمان", brand: "باربيكان", size: "250 مل", aliases: ["barbican", "بربيكان", "شعير"], cat: "drinks", price: 450, stock: 64, uom: "حبة", image: "img/6297000747767.jpg" },

		// مواد غذائية
		{ code: "4001", barcode: "0443678616003", name: "أرز بسمتي باكستاني A-1 ‏1 كغ", short: "أرز بسمتي 1كغ", brand: "A-1", size: "1 كغ", aliases: ["رز", "عيش", "basmati"], cat: "pantry", price: 2600, stock: 26, uom: "كيس", image: "img/0443678616003.jpg" },
		{ code: "4002", barcode: "2000000150718", name: "سكر السعيد أبيض ناعم 5 كغ", short: "سكر السعيد 5كغ", brand: "السعيد", size: "5 كغ", aliases: ["سكر", "سكر ابيض"], cat: "pantry", price: 3300, stock: 40, uom: "كيس", image: "img/2000000150718.jpg" },
		{ code: "4003", barcode: "6281011111457", name: "زيت عافية ذرة نقي 750 مل", short: "زيت عافية", brand: "عافية", size: "750 مل", aliases: ["afia", "زيت ذره"], cat: "pantry", price: 1800, stock: 3, uom: "حبة", image: "img/6281011111457.jpg" },
		{ code: "4004", barcode: "6291003306877", name: "زيت نور دوار الشمس 2.7 لتر", short: "زيت نور 2.7ل", brand: "نور", size: "2.7 لتر", aliases: ["noor", "زيت شمس"], cat: "pantry", price: 4800, stock: 15, uom: "حبة", image: "img/6291003306877.jpg" },
		{ code: "4005", quick: true, barcode: "6251361100104", name: "شاي الكبوس أسود ناعم 200 غ", short: "شاي الكبوس", brand: "الكبوس", size: "200 غ", aliases: ["شاهي", "شاي احمر", "kabus"], cat: "pantry", price: 1200, stock: 52, uom: "علبة", image: "img/6251361100104.jpg" },
		{ code: "4006", barcode: "6291104230040", name: "شاي الكبوس الأخضر 200 غ", short: "كبوس أخضر", brand: "الكبوس", size: "200 غ", aliases: ["شاهي اخضر", "kabus"], cat: "pantry", price: 1300, stock: 23, uom: "علبة", image: "img/6291104230040.jpg" },
		{ code: "4007", barcode: "6281013172265", name: "شاي ربيع إكسترا سترونج ناعم 450 غ", short: "شاي ربيع 450غ", brand: "ربيع", size: "450 غ", aliases: ["rabea", "شاهي", "ربيع"], cat: "pantry", price: 3800, stock: 11, uom: "علبة", image: "img/6281013172265.jpg" },
		{ code: "4008", barcode: "8720608614011", name: "شاي ليبتون العلامة الصفراء 100 كيس", short: "ليبتون 100 كيس", brand: "ليبتون", size: "100 كيس", aliases: ["lipton", "شاهي", "شاي اكياس"], cat: "pantry", price: 2200, stock: 30, uom: "علبة", image: "img/8720608614011.jpg" },
		{ code: "4009", barcode: "7891000361917", name: "نسكافيه كلاسيك قهوة سريعة الذوبان 195 غ", short: "نسكافيه 195غ", brand: "نسكافيه", size: "195 غ", aliases: ["nescafe", "نسكافي", "قهوه"], cat: "pantry", price: 5500, stock: 8, uom: "علبة", image: "img/7891000361917.jpg" },
		{ code: "4010", quick: true, barcode: "5285000390626", name: "إندومي نودلز بنكهة الخضار 75 غ", short: "إندومي خضار", brand: "إندومي", size: "75 غ", aliases: ["indomie", "اندومي", "اندومى", "نودلز", "معكرونه سريعه"], cat: "pantry", price: 200, stock: 320, uom: "حبة", image: "img/5285000390626.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 200 }, { uom: "كرتون", factor: 40, price: 7200 }] },
		{ code: "4011", barcode: "6281014800426", name: "تونة قودي قطع خفيفة بزيت دوار الشمس 185 غ", short: "تونة قودي", brand: "قودي", size: "185 غ", aliases: ["تونه", "goody", "جودي"], cat: "pantry", price: 1200, stock: 44, uom: "علبة", image: "img/6281014800426.jpg" },
		{ code: "4012", barcode: "6281020101210", name: "صلصة طماطم لونا 400 غ", short: "صلصة لونا", brand: "لونا", size: "400 غ", aliases: ["صلصه", "معجون طماطم", "luna"], cat: "pantry", price: 900, stock: 58, uom: "علبة", image: "img/6281020101210.jpg" },
		{ code: "4013", barcode: "8032754231166", name: "مكرونة روزانا سباغيتي 400 غ", short: "مكرونة روزانا", brand: "روزانا", size: "400 غ", aliases: ["معكرونه", "مكرونه", "سباجيتي", "سباغيتي", "rozana"], cat: "pantry", price: 400, stock: 90, uom: "كيس", image: "img/8032754231166.jpg" },
		{ code: "4014", barcode: "6271003014019", name: "دقيق فاخر مطاحن الكويت 1 كغ", short: "دقيق فاخر 1كغ", brand: "مطاحن الكويت", size: "1 كغ", aliases: ["طحين", "دقيق"], cat: "pantry", price: 700, stock: 0, uom: "كيس", image: "img/6271003014019.jpg" },
		{ code: "4015", barcode: "6281007063944", name: "تمر سكري الميرة 900 غ", short: "تمر سكري", brand: "المراعي", size: "900 غ", aliases: ["تمر", "تمر سكري"], cat: "pantry", price: 5200, stock: 10, uom: "علبة", image: "img/6281007063944.jpg" },

		// خضار وفواكه (بالوزن — السعر للكيلو)
		{ code: "10101", quick: true, barcode: "", name: "طماطم بلدي", short: "طماطم", brand: "", size: "بالكيلو", aliases: ["طماط", "طماطيس", "tomato"], cat: "fruits", price: 600, stock: 85, uom: "كغ", weighed: true, image: "img/10101.jpg" },
		{ code: "10102", barcode: "", name: "بطاط", short: "بطاط", brand: "", size: "بالكيلو", aliases: ["بطاطا", "بطاطس", "potato"], cat: "fruits", price: 500, stock: 140, uom: "كغ", weighed: true, image: "img/10102.jpg" },
		{ code: "10103", barcode: "", name: "بصل أحمر", short: "بصل", brand: "", size: "بالكيلو", aliases: ["بصل", "onion"], cat: "fruits", price: 400, stock: 110, uom: "كغ", weighed: true, image: "img/10103.jpg" },
		{ code: "10104", barcode: "", name: "موز بلدي", short: "موز", brand: "", size: "بالكيلو", aliases: ["موز", "banana"], cat: "fruits", price: 900, stock: 6, uom: "كغ", weighed: true, image: "img/10104.jpg" },
		{ code: "10105", barcode: "", name: "تفاح أحمر مستورد", short: "تفاح أحمر", brand: "", size: "بالكيلو", aliases: ["تفاح", "apple"], cat: "fruits", price: 1600, stock: 38, uom: "كغ", weighed: true, image: "img/10105.jpg" },
		{ code: "10106", barcode: "", name: "خيار", short: "خيار", brand: "", size: "بالكيلو", aliases: ["خيار", "cucumber"], cat: "fruits", price: 600, stock: 42, uom: "كغ", weighed: true, image: "img/10106.jpg" },

		{ code: "10107", quick: true, barcode: "", name: "سكر سائب بالكيلو", short: "سكر سائب", brand: "", size: "بالكيلو", aliases: ["سكر", "سكر كيلو", "سكر مفرق"], cat: "pantry", price: 700, stock: 150, uom: "كغ", weighed: true, image: "img/10107.jpg" },
		{ code: "10108", quick: true, barcode: "", name: "رز سائب بالكيلو", short: "رز سائب", brand: "", size: "بالكيلو", aliases: ["ارز", "رز", "عيش", "رز كيلو", "رز مفرق"], cat: "pantry", price: 1100, stock: 120, uom: "كغ", weighed: true, image: "img/10108.jpg" },
		{ code: "10109", barcode: "", name: "دقيق سائب بالكيلو", short: "دقيق سائب", brand: "", size: "بالكيلو", aliases: ["طحين", "دقيق", "دقيق كيلو", "طحين مفرق"], cat: "pantry", price: 650, stock: 200, uom: "كغ", weighed: true, image: "img/10109.jpg" },

		// أصناف سريعة أخرى بدون باركود
		{ code: "9003", quick: true, barcode: "", name: "بيض بلدي", short: "بيض", brand: "", size: "حبة", aliases: ["بيضه", "بيض بلدي", "طبق بيض", "eggs"], cat: "dairy", price: 100, stock: 900, uom: "حبة", image: "img/9003.jpg",
			uoms: [{ uom: "حبة", factor: 1, price: 100 }, { uom: "طبق", factor: 30, price: 2900 }] },
		{ code: "9004", quick: true, barcode: "", name: "كيس بلاستيك علاقي", short: "علاقي", brand: "", size: "حبة", aliases: ["علاقي", "علاقيه", "كيس", "اكياس", "شنطه", "كيس نايلون"], cat: "clean", price: 10, stock: 5000, uom: "حبة", image: "img/9004.jpg" },
		{ code: "9005", quick: true, barcode: "", name: "ثلج كيس", short: "ثلج", brand: "", size: "كيس", aliases: ["ثلج", "ثلج مكعبات", "ice"], cat: "drinks", price: 200, stock: 40, uom: "كيس", image: "img/9005.jpg" },

		// منظفات
		{ code: "5001", barcode: "8001090028556", name: "مسحوق أريال أوتوماتيك 2.5 كغ", short: "أريال 2.5كغ", brand: "أريال", size: "2.5 كغ", aliases: ["ariel", "صابون غسيل", "مسحوق"], cat: "clean", price: 5800, stock: 14, uom: "كيس", image: "img/8001090028556.jpg" },
		{ code: "5002", barcode: "8001090342317", name: "مسحوق تايد أوتوماتيك 5 كغ", short: "تايد 5كغ", brand: "تايد", size: "5 كغ", aliases: ["tide", "صابون غسيل", "مسحوق"], cat: "clean", price: 9800, stock: 5, uom: "كيس", image: "img/8001090342317.jpg" },
		{ code: "5003", barcode: "8001841014265", name: "مسحوق تايد الأصلي 260 غ", short: "تايد 260غ", brand: "تايد", size: "260 غ", aliases: ["tide", "صابون غسيل", "مسحوق"], cat: "clean", price: 600, stock: 120, uom: "كيس", image: "img/8001841014265.jpg" },
		{ code: "5004", barcode: "8001090242105", name: "سائل جلي فيري الأصلي 400 مل", short: "فيري 400مل", brand: "فيري", size: "400 مل", aliases: ["fairy", "صابون صحون", "سائل صحون"], cat: "clean", price: 1300, stock: 33, uom: "حبة", image: "img/8001090242105.jpg" },
		{ code: "5005", barcode: "6281065102104", name: "كلوركس بلاتينيوم مبيض 1.89 لتر", short: "كلوركس 1.89ل", brand: "كلوركس", size: "1.89 لتر", aliases: ["clorox", "كلور", "مبيض"], cat: "clean", price: 2200, stock: 26, uom: "حبة", image: "img/6281065102104.jpg" },
		{ code: "5006", barcode: "6295120047040", name: "ديتول منظف متعدد الأغراض بخاخ 500 مل", short: "ديتول بخاخ", brand: "ديتول", size: "500 مل", aliases: ["dettol", "معقم"], cat: "clean", price: 2400, stock: 2, uom: "حبة", image: "img/6295120047040.jpg" },
		{ code: "5007", barcode: "6295120010150", name: "صابون ديتول الأصلي 3+1 مجاناً", short: "صابون ديتول 4", brand: "ديتول", size: "4 × 120 غ", aliases: ["dettol", "صابون"], cat: "clean", price: 1300, stock: 28, uom: "علبة", image: "img/6295120010150.jpg" },
		{ code: "5008", barcode: "6295120037935", name: "فانيش مزيل بقع للأبيض 495 مل", short: "فانيش أبيض", brand: "فانيش", size: "495 مل", aliases: ["vanish", "مزيل بقع"], cat: "clean", price: 1900, stock: 16, uom: "حبة", image: "img/6295120037935.jpg" },

		// حلويات وسناكس
		{ code: "6001", barcode: "6281036108005", name: "شيبس ليز بالملح 155 غ", short: "ليز ملح", brand: "ليز", size: "155 غ", aliases: ["lays", "لايز", "شيبس", "بطاطس"], cat: "snacks", price: 1000, stock: 45, uom: "كيس", image: "img/6281036108005.jpg" },
		{ code: "6002", barcode: "0736832639773", name: "بطاطس نعمان بنكهة الكاتشب", short: "نعمان كاتشب", brand: "نعمان", size: "حجم وسط", aliases: ["noman", "شيبس", "بطاطس"], cat: "snacks", price: 200, stock: 210, uom: "كيس", image: "img/0736832639773.jpg" },
		{ code: "6003", barcode: "6294001800019", name: "شوكولاتة جالكسي كرسبي 16 غ", short: "جالكسي كرسبي", brand: "جالكسي", size: "16 غ", aliases: ["galaxy", "جلاكسي", "شوكلاته"], cat: "snacks", price: 250, stock: 66, uom: "حبة", image: "img/6294001800019.jpg" },
		{ code: "6004", barcode: "5000159461122", name: "شوكولاتة سنيكرز 50 غ", short: "سنيكرز 50غ", brand: "سنيكرز", size: "50 غ", aliases: ["snickers", "سنكرز", "شوكلاته"], cat: "snacks", price: 450, stock: 80, uom: "حبة", image: "img/5000159461122.jpg" },
		{ code: "6005", barcode: "6294017130551", name: "كيت كات إصبعين 20.5 غ", short: "كيت كات", brand: "نستله", size: "20.5 غ", aliases: ["kitkat", "kit kat", "كتكات", "شوكلاته"], cat: "snacks", price: 250, stock: 0, uom: "حبة", image: "img/6294017130551.jpg" },
		{ code: "6006", barcode: "6281100354031", name: "بسكويت بسكريم أولكر بكريمة الكاكاو 99 غ", short: "بسكريم", brand: "أولكر", size: "99 غ", aliases: ["biskrem", "ulker", "بسكريم"], cat: "snacks", price: 350, stock: 54, uom: "حبة", image: "img/6281100354031.jpg" },
		{ code: "6007", barcode: "7622201765286", name: "بسكويت أوريو الأصلي 36.8 غ", short: "أوريو", brand: "أوريو", size: "36.8 غ", aliases: ["oreo", "اوريو"], cat: "snacks", price: 200, stock: 130, uom: "حبة", image: "img/7622201765286.jpg" },
		{ code: "6008", barcode: "6291003045790", name: "ويفر تيفاني بريك بالشوكولاتة", short: "تيفاني بريك", brand: "تيفاني", size: "حبة", aliases: ["tiffany", "تيفاني", "ويفر"], cat: "snacks", price: 150, stock: 300, uom: "حبة", image: "img/6291003045790.jpg" },
		{ code: "6009", barcode: "6281105473065", name: "بسكويت أولكر بالسمسم 70 غ", short: "أولكر سمسم", brand: "أولكر", size: "70 غ", aliases: ["ulker", "بسكويت سمسم"], cat: "snacks", price: 200, stock: 9, uom: "حبة", image: "img/6281105473065.jpg" },
		{ code: "6010", barcode: "5410126116168", name: "بسكويت لوتس بسكوف بالكراميل 156 غ", short: "لوتس بسكوف", brand: "لوتس", size: "156 غ", aliases: ["lotus", "biscoff", "لوتس"], cat: "snacks", price: 1100, stock: 24, uom: "علبة", image: "img/5410126116168.jpg" },
	],
	// ترتيب الأزرار في قسم "سريعة"
	quick_codes: ["9001", "9003", "9004", "3001", "3005", "4010", "1003", "10107", "10108", "10101", "4005", "9002", "9005", "1001", "3002", "3004"],
	// العملاء (Customer): balance = الرصيد المستحق، credit_limit من جدول credit_limits،
	// credit_sources = رصيد دائن من مرتجعات أو دفعات مقدمة (get_available_credit)، points = نقاط برنامج الولاء
	customers: [
		{ id: "walkin", name: "عميل نقدي", phone: "", balance: 0 },
		{ id: "C-0012", name: "عبدالرحمن أحمد الحداد", phone: "777 412 386", balance: 0, points: 340, credit_sources: [{ ref: "RET-2026-24-11-00002", amount: 1500 }] },
		{ id: "C-0031", name: "بقالة النور", phone: "733 908 112", balance: 48500, credit: true, credit_limit: 100000 },
		{ id: "C-0047", name: "فاطمة محمد العنسي", phone: "711 265 940", balance: 0, points: 1210 },
	],
	// طرق الدفع = صفوف payments في ملف نقطة البيع (Mode of Payment). المحافظ كل واحدة طريقة مستقلة،
	// ورقم العملية يُحفظ في reference_no. «آجل» ليس طريقة دفع: الفاتورة تبقى بمبلغ مستحق.
	pay_methods: [
		{ key: "cash", mode_of_payment: "نقد", label: "نقد", type: "Cash", icon: "cash", default: true },
		{ key: "card", mode_of_payment: "بطاقة", label: "بطاقة", type: "Bank", icon: "card" },
		{ key: "jeeb", mode_of_payment: "جيب", label: "جيب", type: "Bank", icon: "wallet", ref_required: true },
		{ key: "kuraimi", mode_of_payment: "الكريمي", label: "الكريمي", type: "Bank", icon: "wallet", ref_required: true },
		{ key: "floosak", mode_of_payment: "فلوسك", label: "فلوسك", type: "Bank", icon: "wallet", ref_required: true },
	],
	held: [
		{ id: "H-07", at: "10:42", customer: "عميل نقدي", lines: 4, total: 6350, note: "ذهب يجيب محفظته" },
		{ id: "H-08", at: "11:05", customer: "بقالة النور", lines: 12, total: 41200, note: "" },
	],
	pending_sync: [
		{ id: window.POS_DOC_NO("INV", 44, 12), at: "09:14", total: 3400, state: "sent" },
		{ id: window.POS_DOC_NO("INV", 45, 12), at: "09:20", total: 12500, state: "sent" },
	],
	denominations: [1000, 500, 250, 200, 100, 50],
	shift_totals: {
		cash_sales: 186400, card: 48200, wallet: 21300, credit: 41200,
		cash_in: 10000, cash_out: 15000, returns: 2400,
	},
};
// cache-bust: رقم إصدار للصور حتى يتحدث المتصفح
window.POS_DATA.items.forEach((i) => { if (i.image && !i.image.includes("?")) i.image += "?v=1798281490"; });
// «1 لتر» و«900 غ» لا تنقسم على سطرين: مسافة غير قابلة للكسر بين الرقم ووحدته (البحث يوحّد المسافات)
window.POS_DATA.items.forEach((i) => { i.name = i.name.replace(/(\d[\d.]*) (?=(?:لتر|مل|غ|كغ|كيس|قطع|حبة|حبات)(?:\s|$))/g, "$1\u00a0"); });
