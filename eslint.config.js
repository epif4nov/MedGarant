import ts from "typescript-eslint";
export default [
  {
    files: ["frontend/src/*.tsx"],
    languageOptions: {
      parser: ts.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      "no-duplicate-case": "error",
      "no-unreachable": "error",
      "no-constant-condition": "error",
      "no-debugger": "error",
      "no-eval": "error",
      "no-dupe-keys": "error",
      "no-self-assign": "error",
    },
  },
];
