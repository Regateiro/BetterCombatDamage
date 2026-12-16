import js from "@eslint/js";
import globals from "globals";

export default [
	{
		ignores: ["node_modules/**", "module.zip"],
	},
	js.configs.recommended,
	{
		files: ["bettercombatdamage/scripts/**/*.js", "test/**/*.mjs"],
		languageOptions: {
			ecmaVersion: 2022,
			sourceType: "module",
			globals: {
				...globals.node,
				Hooks: "readonly",
				libWrapper: "readonly",
				game: "readonly",
				ColorPicker: "readonly",
				canvas: "readonly",
				CONST: "readonly",
			},
		},
		rules: {
			"no-unused-vars": "error",
			"no-undef": "error",
			eqeqeq: ["error", "always"],
			curly: ["error", "all"],
			"no-empty": "warn",
		},
	},
];
