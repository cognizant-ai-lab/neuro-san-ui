// @ts-check

import js from "@eslint/js"
import eslintReact from "@eslint-react/eslint-plugin"
import next from "@next/eslint-plugin-next"
import stylistic from "@stylistic/eslint-plugin"
import eslintVitest from "@vitest/eslint-plugin"
import {defineConfig, globalIgnores} from "eslint/config"
import eslintConfigPrettier from "eslint-config-prettier/flat"
import {importX} from "eslint-plugin-import-x"
import jestDom from "eslint-plugin-jest-dom-ya"
import preferArrowFunctions from "eslint-plugin-prefer-arrow-functions"
import reactHooks from "eslint-plugin-react-hooks"
import testingLibrary from "eslint-plugin-testing-library"
import eslintPluginUnicorn from "eslint-plugin-unicorn"
import globals from "globals"
import typescriptEslint from "typescript-eslint"

/** @type {import("eslint").Linter.Config[]} */
export default defineConfig([
    globalIgnores(["**/*.d.mts", "**/*.d.ts", "**/.next", "**/coverage/", "**/dist", "**/generated"]),

    // This enables *all* base ESLint rules. We selectively disable those we are not yet ready for in the
    // "rules" section below.
    js.configs.all,

    preferArrowFunctions.configs["all"],
    eslintPluginUnicorn.configs.all,

    typescriptEslint.configs.all,

    importX.flatConfigs.recommended,
    importX.flatConfigs.typescript,

    reactHooks.configs.flat.recommended,
    eslintReact.configs["all-type-checked"],

    eslintConfigPrettier,

    {
        plugins: {
            "@next/next": next,
            "@stylistic": stylistic,
            "testing-library": testingLibrary,
        },
        linterOptions: {
            reportUnusedDisableDirectives: "error",
            reportUnusedInlineConfigs: "error",
        },
        languageOptions: {
            // Define these globals to avoid false positives from the no-undef rule, which we want to enable as it's
            // useful
            globals: {
                ...globals.browser,
                ...globals.node,
                ...globals.vitest,
                React: "readonly",
                JSX: "readonly",
                // Speech Recognition API globals
                SpeechRecognition: "readonly",
                SpeechRecognitionEvent: "readonly",
                SpeechRecognitionErrorEvent: "readonly",
            },

            ecmaVersion: 2022,
            sourceType: "module",

            parserOptions: {
                ecmaFeatures: {jsx: true},
                projectService: {
                    allowDefaultProject: ["knip.config.ts"],
                    defaultProject: "../../../tsconfig.json",
                },
            },
        },

        settings: {
            "import/resolver": {
                node: true,
                typescript: {
                    noWarnOnMultipleProjects: true,
                },
            },
        },

        rules: {
            ...next.configs.recommended.rules,

            // Disable by default - consumers must configure with their project-specific pages path
            "@next/next/no-html-link-for-pages": "off",

            // We don't care about Next.js image optimization
            "@next/next/no-img-element": "off",

            // eslint-react duplicates these eslint-plugin-react-hooks rules. react-hooks is the source of truth, so
            // turn off the eslint-react copies to avoid reporting the same problem twice.
            "@eslint-react/error-boundaries": "off",
            "@eslint-react/exhaustive-deps": "off",
            "@eslint-react/globals": "off",
            "@eslint-react/immutability": "off",
            "@eslint-react/purity": "off",
            "@eslint-react/refs": "off",
            "@eslint-react/rules-of-hooks": "off",
            "@eslint-react/set-state-in-effect": "off",
            "@eslint-react/set-state-in-render": "off",
            "@eslint-react/static-components": "off",
            "@eslint-react/unsupported-syntax": "off",
            "@eslint-react/use-memo": "off",

            "@eslint-react/jsx-no-useless-fragment": [
                "error",
                {
                    allowExpressions: true,
                },
            ],
            // Want to allow short circuit like foo && useFoo(foo)
            "no-unused-expressions": [
                "error",
                {
                    allowShortCircuit: true,
                    allowTernary: true,
                },
            ],

            // Disallow this syntax -- confusing
            "logical-assignment-operators": ["error", "never"],

            // We want to allow TODO: and FIXME: type comments in the code
            "no-warning-comments": "off",

            // We exempt a couple of identifiers that are too ubiquitous and useful to disallow
            // Other than that, prevent and shadowing of outer scope variables and system globals
            "no-shadow": [
                "error",
                {
                    builtinGlobals: true,
                    allow: ["event", "length", "model", "screen"],
                },
            ],

            // Some extra rules that are enabled by eslint:all but somehow end up getting disabled -- maybe conflict
            // with other plugins we're using?
            // Also, the place for rules we want to explicitly enable.
            //
            // How to see which rules are enabled: yarn lint-rules
            // In any case, more rules keep us safe, so explicitly enable them here.
            "@typescript-eslint/array-type": "error",

            "@typescript-eslint/no-unused-expressions": [
                "error",
                {
                    allowShortCircuit: true,
                    allowTernary: true,
                },
            ],
            "@typescript-eslint/no-unused-private-class-members": "error",
            "@typescript-eslint/no-unused-vars": [
                "error",
                {
                    // Useful for situations like destructuring where you want to ignore certain variables. This way
                    // it can be made explicit in the name that the variable is intentionally unused.
                    argsIgnorePattern: "^_",
                    varsIgnorePattern: "^_",
                },
            ],

            "@typescript-eslint/prefer-for-of": "error",

            camelcase: [
                "error",
                {
                    properties: "never",
                },
            ],
            // Enforce === and !== everywhere, except for null checks which are a special case (== tests for both null
            // and undefined which is useful)
            eqeqeq: [
                "error",
                "always",
                {
                    null: "ignore",
                },
            ],

            "prefer-template": "error",

            "consistent-return": "error",
            "constructor-super": "error",
            "default-case": "error",
            "getter-return": "error",
            "grouped-accessor-pairs": ["error", "anyOrder", {enforceForTSTypes: true}],
            "max-depth": "error",
            "no-alert": "error",
            "no-array-constructor": "error",
            "no-const-assign": "error",
            "no-dupe-args": "error",
            "no-dupe-class-members": "error",
            "no-dupe-keys": "error",
            "no-empty-function": "error",
            "no-func-assign": "error",
            "no-import-assign": "error",
            "no-loss-of-precision": "error",
            "no-obj-calls": "error",
            "no-param-reassign": "error",
            "no-redeclare": "error",
            "no-setter-return": "error",
            "no-shadow-restricted-names": ["error", {reportGlobalThis: false}],
            "no-this-before-super": "error",
            "no-undef": "error",
            "no-unreachable": "error",
            "no-unsafe-negation": "error",
            "no-unused-private-class-members": "error",
            "no-var": "error",
            "prefer-const": "error",
            "prefer-rest-params": "error",
            "prefer-spread": "error",
            "preserve-caught-error": "warn",
            "@eslint-react/no-array-index-key": "error",
            "@eslint-react/no-unstable-default-props": "error",
            "@stylistic/jsx-curly-brace-presence": "error",
            "@stylistic/jsx-pascal-case": "error",
            "@stylistic/jsx-self-closing-comp": "error",
            "@stylistic/jsx-shorthand-fragment": "error",
            "valid-typeof": "error",

            // Plugins for tidying imports. They seem to work harmoniously together with these settings.
            // Note: sorting is done by "from" path, not by symbol name.
            // See here for explanation: https://github.com/lydell/eslint-plugin-simple-import-sort?tab=readme-ov-file#why-sort-on-from
            // Note: there are other rules this plugin can enforce but not included in the default set. We may want to
            // look into enabling the ones we want later. Doc: https://github.com/import-js/eslint-plugin-import/tree/main
            "import-x/no-deprecated": "error",
            "import-x/order": [
                "error",
                {
                    alphabetize: {
                        caseInsensitive: true,
                        order: "asc",
                    },

                    groups: [
                        ["builtin", "external", "object", "type"],
                        ["internal", "parent", "sibling", "index"],
                    ],

                    "newlines-between": "always",
                },
            ],

            "import-x/no-extraneous-dependencies": [
                "error",
                {
                    includeInternal: true,
                    includeTypes: true,
                    devDependencies: ["**/__tests__/**", "vitest*.*", "**/eslint.config.mjs", "**/knip.config.ts"],
                },
            ],

            "import-x/no-self-import": "error",
            "import-x/no-useless-path-segments": "error",
            "no-restricted-imports": [
                "error",
                {
                    /*
                    Bans any import that starts with @mui/ followed by a single segment (i.e., no additional slashes
                    after the first segment). For example, imports like @mui/core or @mui/icons would be restricted,
                    while deeper imports such as @mui/icons-material/Button would not be affected.
                    Why? According to the MUI documentation, importing directly from @mui/ can lead to larger
                    bundle sizes because it may include the entire library instead of just the specific components
                    needed. See: https://mui.com/material-ui/guides/minimizing-bundle-size/#avoid-barrel-imports
                     */
                    patterns: [{regex: "^@mui/[^/]+$"}],
                },
            ],
            "import-x/no-unresolved": "error",
            "import-x/consistent-type-specifier-style": "error",
            "import-x/first": "error",
            "import-x/newline-after-import": "error",
            "import-x/no-absolute-path": "error",
            "import-x/no-amd": "error",
            "import-x/no-commonjs": "error",
            "import-x/no-cycle": "error",
            "import-x/no-dynamic-require": "error",
            "import-x/no-empty-named-blocks": "error",
            "import-x/no-import-module-exports": "error",
            "import-x/no-mutable-exports": "error",
            "import-x/no-self-package-import": "error",
            "import-x/no-webpack-loader-syntax": "error",

            // React Compiler rules from eslint-plugin-react-hooks that are not in its recommended preset
            "react-hooks/capitalized-calls": "error",
            "react-hooks/exhaustive-effect-dependencies": "error",
            "react-hooks/memoized-effect-dependencies": "error",
            "react-hooks/rule-suppression": "error",
            "react-hooks/syntax": "error",
            "react-hooks/void-use-memo": "error",

            "sort-imports": [
                "error",
                {
                    allowSeparatedGroups: true,
                    ignoreCase: true,
                    ignoreDeclarationSort: true,
                    ignoreMemberSort: false,
                    memberSyntaxSortOrder: ["none", "all", "multiple", "single"],
                },
            ],

            // Rules we never want to enable because we disagree with them for this codebase

            // Requires strict type checks enabled in tsc which we're not ready for yet
            "@typescript-eslint/no-unnecessary-boolean-literal-compare": "off",

            // Requires strictNullChecks which isn't enabled in this repo
            "@typescript-eslint/no-useless-default-assignment": "off",

            // Too strict for current codebase (many callbacks are typed to return void)
            "@typescript-eslint/strict-void-return": "off",

            // We like being explicit about types even when "obvious"
            "@typescript-eslint/no-inferrable-types": "off",
            // These are handy in moderation -- probably should be policed in code reviews.
            "no-bitwise": "off",
            // Controversial, but it's hard to do JSX without these. Probably should be policed in code reviews.
            "no-nested-ternary": "off",
            // Not needed -- TypeScript handles these.
            // Reference: https://typescript-eslint.io/linting/troubleshooting/performance-troubleshooting/
            "import-x/no-named-as-default-member": "off",
            "import-x/default": "off",
            "import-x/namespace": "off",

            // End permanently off category

            // Rules from the various plugins and base ESLint that we are not yet ready to enable
            "@typescript-eslint/consistent-type-definitions": "off",
            "@typescript-eslint/consistent-type-imports": "off",
            "@typescript-eslint/dot-notation": "off",
            "@typescript-eslint/explicit-function-return-type": "off",
            "@typescript-eslint/explicit-member-accessibility": "off",
            "@typescript-eslint/explicit-module-boundary-types": "off",
            "@typescript-eslint/max-params": "off",
            "@typescript-eslint/member-ordering": "off",
            "@typescript-eslint/naming-convention": "off",
            "@typescript-eslint/no-base-to-string": "off",
            "@typescript-eslint/no-confusing-void-expression": "off",
            "@typescript-eslint/no-magic-numbers": "off",
            "@typescript-eslint/no-misused-promises": "off",
            "@typescript-eslint/no-unnecessary-condition": "off",
            "@typescript-eslint/no-unsafe-argument": "off",
            "@typescript-eslint/no-unsafe-assignment": "off",
            "@typescript-eslint/no-unsafe-call": "off",
            "@typescript-eslint/no-unsafe-member-access": "off",
            "@typescript-eslint/no-unsafe-return": "off",
            "@typescript-eslint/no-unsafe-enum-comparison": "off",
            "@typescript-eslint/prefer-includes": "off",
            "@typescript-eslint/no-unsafe-type-assertion": "off",
            "@typescript-eslint/unbound-method": "off",
            "@typescript-eslint/prefer-destructuring": "off",
            "@typescript-eslint/prefer-enum-initializers": "off",
            "@typescript-eslint/prefer-nullish-coalescing": "off",
            "@typescript-eslint/prefer-readonly-parameter-types": "off",
            "@typescript-eslint/promise-function-async": "off",
            "@typescript-eslint/require-await": "off",
            "@typescript-eslint/restrict-template-expressions": "off",
            "@typescript-eslint/sort-type-constituents": "off",
            "@typescript-eslint/strict-boolean-expressions": "off",
            "arrow-body-style": "off",
            "capitalized-comments": "off",
            complexity: "off",
            "func-names": "off",
            "id-length": "off",
            "init-declarations": "off",
            "line-comment-position": "off",
            "lines-around-comment": "off",
            "max-lines": "off",
            "max-lines-per-function": "off",
            "max-params": "off",
            "max-statements": "off",
            "multiline-comment-style": "off",
            "new-cap": "off",
            "no-await-in-loop": "off",
            "no-console": "off",
            "no-duplicate-imports": "off",
            "no-else-return": "off",
            "no-eq-null": "off",
            "no-inline-comments": "off",
            "no-magic-numbers": "off",
            "no-mixed-operators": "off",
            "no-negated-condition": "off",
            "no-ternary": "off",
            "no-trailing-spaces": "off",
            "no-undefined": "off",
            "no-underscore-dangle": "off",
            "no-use-before-define": "off",
            "no-void": "off",
            "one-var": "off",
            "prefer-destructuring": "off",
            "react-hooks/set-state-in-effect": "off",
            "require-await": "off",
            "sort-keys": "off",
            "spaced-comment": "off",
            "unicorn/consistent-existence-index-check": "off",
            "unicorn/no-await-expression-member": "off",
            "unicorn/prefer-set-has": "off",
            "unicorn/no-useless-undefined": "off",
            "unicorn/no-named-default": "off",
            "unicorn/no-array-reduce": "off",
            "unicorn/no-array-sort": "off",
            "unicorn/no-useless-switch-case": "off",
            "unicorn/prefer-at": "off",
            "unicorn/consistent-destructuring": "off",
            "unicorn/numeric-separators-style": "off",
            "unicorn/prefer-query-selector": "off",
            "unicorn/catch-error-name": "off",
            "unicorn/prefer-ternary": "off",
            "unicorn/consistent-function-scoping": "off",
            // Conflicts with prettier's formatting of comments
            "unicorn/no-manually-wrapped-comments": "off",
            "unicorn/no-negated-condition": "off",
            "unicorn/no-zero-fractions": "off",
            // Too noisy for now
            "unicorn/prefer-https": "off",
            "unicorn/prefer-number-properties": "off",
            "unicorn/prefer-global-this": "off",
            "unicorn/switch-case-braces": "off",
            "unicorn/no-array-for-each": "off",
            "unicorn/no-keyword-prefix": "off",
            "unicorn/filename-case": "off",
            "unicorn/no-null": "off",
            "unicorn/prevent-abbreviations": "off",
            // Too noisy and not necessarily bad code patterns -- probably should be policed in code reviews
            // if we want to eventually enable this.
            "unicorn/try-complexity": "off",
        },
    },
    {
        // Test-specific rule configuration
        files: ["**/__tests__/**/*.{js,ts,jsx,tsx}"],

        // Pull in RTL plugin
        ...testingLibrary.configs["flat/react"],
        plugins: {
            "jest-dom-ya": jestDom,
            vitest: eslintVitest,
        },
        rules: {
            // Pull in RTL rules
            ...testingLibrary.configs["flat/react"].rules,

            // All Jest DOM rules. Note: these work for Vitests as well since they only look at syntax
            ...jestDom.configs["flat/all"].rules,

            // Pull in Vitest rules.
            ...eslintVitest.configs.all.rules,

            // Indicate that these queries are implicit assertions
            "vitest/expect-expect": ["error", {assertFunctionNames: ["expect", "screen.findBy*", "screen.getBy*"]}],

            // Extra rules for tests
            "testing-library/await-async-queries": "error",
            "testing-library/no-await-sync-queries": "error",
            "testing-library/no-dom-import": "error",
            "testing-library/no-manual-cleanup": "error",
            "testing-library/prefer-user-event": "error",
            "testing-library/prefer-user-event-setup": "error",
            "vitest/warn-todo": "error",

            // Sorry testing-library: these are too useful to block.
            "testing-library/no-container": "off",
            "testing-library/no-debugging-utils": "off",
            "testing-library/no-node-access": "off",

            // Don't care about these rules in tests
            "max-classes-per-file": "off",
            "@next/next/no-img-element": "off",
            "@eslint-react/no-children-to-array": "off",
            "@typescript-eslint/no-dynamic-delete": "off",

            // Too noisy for now, but we should gradually enable and fix these
            "vitest/max-expects": "off",
            "vitest/no-conditional-expect": "off",
            "vitest/no-conditional-in-test": "off",
            "vitest/no-hooks": "off",
            "vitest/padding-around-all": "off",
            "vitest/padding-around-expect-groups": "off",
            "vitest/padding-around-test-blocks": "off",
            "vitest/prefer-called-with": "off",
            "vitest/prefer-describe-function-title": "off",
            "vitest/prefer-expect-assertions": "off",
            "vitest/prefer-expect-resolves": "off",
            "vitest/prefer-expect-type-of": "off",
            "vitest/prefer-import-in-mock": "off",
            "vitest/prefer-importing-vitest-globals": "off",
            "vitest/prefer-lowercase-title": "off",
            "vitest/prefer-mock-promise-shorthand": "off",
            "vitest/prefer-spy-on": "off",
            "vitest/prefer-strict-boolean-matchers": "off",
            "vitest/prefer-strict-equal": "off",
            "vitest/prefer-to-be": "off",
            "vitest/prefer-to-have-length": "off",
            "vitest/require-hook": "off",
            "vitest/require-mock-type-parameters": "off",
            "vitest/require-to-throw-message": "off",
            "vitest/require-top-level-describe": "off",
            "vitest/unbound-method": "off",
        },
    },
    {
        // re-enable these rules _after_ prettier since prettier disables them
        rules: {
            "@stylistic/max-len": [
                "error",
                {
                    code: 120,
                    ignoreUrls: true,
                    ignorePattern: "^import .*",
                },
            ],

            // Enforce double quotes (already handled by prettier) _and_ prevent backtick expressions with no
            // interpolation See: https://github.com/prettier/eslint-config-prettier "special rules" "quotes"
            "@stylistic/quotes": [
                "error",
                "double",
                {
                    avoidEscape: true,
                    allowTemplateLiterals: "never",
                },
            ],
            // Would like to leave this at the default setting (max = 1) but that excludes functional incantations that
            // we would like to allow such as nodes.forEach(node => {node.doSomething})
            // See: https://github.com/eslint/eslint/issues/9210
            "@stylistic/max-statements-per-line": ["error", {max: 2}],

            "no-new-native-nonconstructor": "error",
            "no-class-assign": "error",
            "import-x/no-anonymous-default-export": "error",
        },
    },
    // Disable typed linting rules for non-TypeScript files since they're not applicable
    {
        files: ["**/*.{js,mjs,cjs}"],
        ...typescriptEslint.configs.disableTypeChecked,
    },
    {
        files: ["**/*.{js,mjs,cjs}"],
        ...eslintReact.configs["disable-type-checked"],
    },
    {
        files: ["**/eslint.config.mjs"],
        languageOptions: {
            parserOptions: {
                projectService: false,
            },
        },
    },
])
