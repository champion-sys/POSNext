import frappeUIPreset from "frappe-ui/tailwind"

/**
 * Palettes of the POS look (values from styles/pos-base.css), as 50…900 steps.
 * Existing utility classes (bg-blue-600, text-gray-500, …) keep working and
 * take the new colours: any "action" hue is the brand green.
 */
const steps = (values) =>
	Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((step, i) => [step, values[i]]))

const brand = steps(["#eef4f2", "#dce7e4", "#b9d0ca", "#8fb5ad", "#5f948b", "#0b4f4a", "#0b4f4a", "#0e3e3a", "#0e3e3a", "#0c3431"])
const gray = steps(["#f5f7f6", "#eef2f0", "#e3e8e6", "#c9d2cf", "#7d8987", "#5e6b6a", "#4a5656", "#33423f", "#1f2d2b", "#0e1a1a"])
const ok = steps(["#eff9f3", "#e1f3e8", "#b9e2ca", "#8fd0aa", "#4fae7a", "#1a8b50", "#1a8b50", "#16713f", "#12592f", "#0e4526"])
const danger = steps(["#fdf4f3", "#fbeae8", "#f2cbc7", "#e6a39d", "#d97a74", "#c9524b", "#c9524b", "#a93a34", "#8a2f2a", "#6d2521"])
const warn = steps(["#fdf8ec", "#fbf1dc", "#efdcb4", "#e0c284", "#c69b45", "#9a6c14", "#9a6c14", "#8a6116", "#6f4e12", "#573d0e"])
const info = steps(["#f1f7fd", "#e4effa", "#c2dcf2", "#93bfe4", "#5992cd", "#2568af", "#2568af", "#1f5a97", "#19487a", "#13385f"])
const RADIUS = "2px"

export default {
	presets: [frappeUIPreset],
	content: [
		"./index.html",
		"./src/**/*.{vue,js,ts,jsx,tsx}",
		"./node_modules/frappe-ui/src/components/**/*.{vue,js,ts,jsx,tsx}",
	],
	theme: {
		extend: {
			colors: {
				black: "#0e1a1a",
				gray, slate: gray,
				blue: brand, indigo: brand, purple: brand, violet: brand, teal: brand,
				green: ok, emerald: ok,
				red: danger, rose: danger, pink: danger,
				orange: warn, amber: warn, yellow: warn,
				sky: info, cyan: info,
			},
			borderRadius: Object.fromEntries(
				["none", "sm", "DEFAULT", "md", "lg", "xl", "2xl", "3xl"].map((key) => [key, RADIUS]),
			),
			fontFamily: { sans: ["var(--font)"] },
			boxShadow: {
				sm: "var(--wa-shadow-sm)", DEFAULT: "var(--wa-shadow-sm)", md: "var(--wa-shadow-md)",
				lg: "var(--wa-shadow-lg)", xl: "var(--wa-shadow-lg)", "2xl": "var(--wa-shadow-lg)",
			},
		},
	},
	plugins: [],
}
