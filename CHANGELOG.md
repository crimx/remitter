# Changelog

All notable changes to this project will be documented in this file. See [commit-and-tag-version](https://github.com/absolute-version/commit-and-tag-version) for commit guidelines.

## [0.6.0](https://github.com/crimx/remitter/compare/v0.5.1...v0.6.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* duplicate `on()` registrations with the same listener now fire independently with isolated idempotent disposers instead of being deduplicated.
* event storage now uses a null-prototype object instead of `Map`, so numeric keys and their string equivalents (e.g. `0` and `"0"`) map to the same event.
* listeners added during an active `emit()` are no longer invoked during that same emit cycle.

### Performance Improvements & Refactoring

* **remitter:** replace `adaptive-set` and `Map` storage with a null-prototype event map and intrusive doubly-linked listener list ([8602cc1](https://github.com/crimx/remitter/commit/8602cc119a08d6af43484641fcf80ffeb6f9628a))

### Bug Fixes

* **remitter:** handle falsy event names (`""`, `0`) properly in `has()` and `clear()`, detach `once` abortable disposers on `off()`/`clear()`/`dispose()`, guard against infinite recursion in `onError`, and harden re-entrant `remit` lifecycle cleanup ([8602cc1](https://github.com/crimx/remitter/commit/8602cc119a08d6af43484641fcf80ffeb6f9628a))

## [0.5.1](https://github.com/crimx/remitter/compare/v0.5.0...v0.5.1) (2025-07-08)

## [0.5.0](https://github.com/crimx/remitter/compare/v0.4.6...v0.5.0) (2025-07-08)

## [0.4.6](https://github.com/crimx/remitter/compare/v0.4.5...v0.4.6) (2024-10-22)

## [0.4.5](https://github.com/crimx/remitter/compare/v0.4.4...v0.4.5) (2024-10-18)

### [0.4.4](https://github.com/crimx/remitter/compare/v0.4.3...v0.4.4) (2024-08-21)

### [0.4.3](https://github.com/crimx/remitter/compare/v0.4.2...v0.4.3) (2024-07-29)


### Bug Fixes

* **remit:** should dispose before next remit ([06bc0aa](https://github.com/crimx/remitter/commit/06bc0aa5f5708f5de56e34319b81540ccd8e0a2a))

### [0.4.2](https://github.com/crimx/remitter/compare/v0.4.1...v0.4.2) (2024-07-22)

### [0.4.1](https://github.com/crimx/remitter/compare/v0.4.0...v0.4.1) (2024-05-14)

### [0.4.0](https://github.com/crimx/remitter/compare/v0.3.6...v0.4.0) (2024-05-14)


### ⚠ BREAKING CHANGES

* remove root exported `ANY_EVENT` in favor of `remitter.ANY_EVENT`, `onAny`, `offAny`, `hasAny` and `clearAny` methods.
* remove `count` method.
* remove `ReadonlyRemitter` type in favor of `EventReceiver` type.

### Features

* add `hasAny` and `clearAny` ([e8c0eba](https://github.com/crimx/remitter/commit/e8c0eba73bf8565b8c89946202c192207bb5fb2b))
* add error event ([c5aa4a7](https://github.com/crimx/remitter/commit/c5aa4a7f6409cdf28af898421d05b2cb171723f1))

### [0.3.6](https://github.com/crimx/remitter/compare/v0.3.5...v0.3.6) (2024-04-23)


### Features

* **remitter:** add remitAny ([05761cc](https://github.com/crimx/remitter/commit/05761cccbf78211a454b46a0d58c8a33d8b09bb1))

### [0.3.5](https://github.com/crimx/remitter/compare/v0.3.4...v0.3.5) (2024-04-23)


### Features

* **remitter:** add onAny, onceAny and offAny ([0bca307](https://github.com/crimx/remitter/commit/0bca307c230e71b04b9b52dd33c932bde88f0da5))

### [0.3.4](https://github.com/crimx/remitter/compare/v0.3.3...v0.3.4) (2024-01-28)

### [0.3.3](https://github.com/crimx/remitter/compare/v0.3.2...v0.3.3) (2023-10-30)

### [0.3.2](https://github.com/crimx/remitter/compare/v0.3.1...v0.3.2) (2023-08-23)

### [0.3.1](https://github.com/crimx/remitter/compare/v0.3.0...v0.3.1) (2023-08-22)


### Bug Fixes

* **remitter:** remit ANY_EVENT if listener count > 0 ([b2c1455](https://github.com/crimx/remitter/commit/b2c145570a6208c55eaaa9850c6273e5b13183bb))

## [0.3.0](https://github.com/crimx/remitter/compare/v0.2.17...v0.3.0) (2023-08-17)

### [0.2.17](https://github.com/crimx/remitter/compare/v0.2.16...v0.2.17) (2023-08-17)

### [0.2.16](https://github.com/crimx/remitter/compare/v0.2.15...v0.2.16) (2023-08-16)

### [0.2.15](https://github.com/crimx/remitter/compare/v0.2.14...v0.2.15) (2023-08-16)

### [0.2.14](https://github.com/crimx/remitter/compare/v0.2.13...v0.2.14) (2023-08-16)

### [0.2.13](https://github.com/crimx/remitter/compare/v0.2.12...v0.2.13) (2023-08-16)

### [0.2.12](https://github.com/crimx/remitter/compare/v0.2.11...v0.2.12) (2023-08-07)


### Features

* **remitter:** add ANY_EVENT ([7fdc13e](https://github.com/crimx/remitter/commit/7fdc13eeae637bea3fdfbca5996e26040671ef78))

### [0.2.11](https://github.com/crimx/remitter/compare/v0.2.10...v0.2.11) (2023-05-22)


### Bug Fixes

* allow adding same listener to both on and once ([f44cb44](https://github.com/crimx/remitter/commit/f44cb44e0b846bfb563dd19ccf9fae6d4cb4ac8f))

### [0.2.10](https://github.com/crimx/remitter/compare/v0.2.9...v0.2.10) (2023-05-17)

### [0.2.9](https://github.com/crimx/remitter/compare/v0.2.8...v0.2.9) (2022-08-30)


### Features

* add once ([d6b401b](https://github.com/crimx/remitter/commit/d6b401b5488d3765b1167cf41cebe32bf79c956d))

### [0.2.8](https://github.com/crimx/remitter/compare/v0.2.7...v0.2.8) (2022-08-24)


### Bug Fixes

* start remit immediately if eventName exists listeners ([af2081e](https://github.com/crimx/remitter/commit/af2081ea1a7298c324973c33bd4467af6e0cdc5c))

### [0.2.7](https://github.com/crimx/remitter/compare/v0.2.6...v0.2.7) (2022-08-12)

### [0.2.6](https://github.com/crimx/remitter/compare/v0.2.3...v0.2.6) (2022-07-12)


### Bug Fixes

* listener typings ([1ecc833](https://github.com/crimx/remitter/commit/1ecc833c648d12b610e66e2f81c72adbf17fad52))
* tpying ([cb5cfb2](https://github.com/crimx/remitter/commit/cb5cfb2387a548f8d2015560e9b98016cdc3c18e))

### [0.2.3](https://github.com/crimx/remitter/compare/v0.2.2...v0.2.3) (2022-06-17)

### [0.2.2](https://github.com/crimx/remitter/compare/v0.2.1...v0.2.2) (2022-06-17)

### [0.2.1](https://github.com/crimx/remitter/compare/v0.2.0...v0.2.1) (2022-06-16)

## [0.2.0](https://github.com/crimx/remitter/compare/v0.1.0...v0.2.0) (2022-06-16)

## 0.1.0 (2022-06-16)


### Features

* add remitter ([bdea21b](https://github.com/crimx/remitter/commit/bdea21b3d29d29570d6f2790d91649d47e950691))

### [1.2.1](https://github.com/crimx/value-enhancer/compare/v1.2.0...v1.2.1) (2022-06-10)

## [1.2.0](https://github.com/crimx/value-enhancer/compare/v1.1.1...v1.2.0) (2022-06-10)


### Features

* add val manager ([8d89dbf](https://github.com/crimx/value-enhancer/commit/8d89dbfc0f364c14486bc52bd9823e89b96dc81e))

### [1.1.1](https://github.com/crimx/value-enhancer/compare/v1.1.0...v1.1.1) (2022-06-02)


### Bug Fixes

* remove readonly val enhancer setter ([62aaf22](https://github.com/crimx/value-enhancer/commit/62aaf22fd099c1234d6de32c2692e837f16b9e5a))

## [1.1.0](https://github.com/crimx/value-enhancer/compare/v1.0.3...v1.1.0) (2022-06-01)


### Features

* add with readonly value enhancer ([1b96c9a](https://github.com/crimx/value-enhancer/commit/1b96c9abcc8b98a29c9c39af5044f5dfbc392722))

### [1.0.3](https://github.com/crimx/value-enhancer/compare/v1.0.2...v1.0.3) (2022-04-13)

### [1.0.2](https://github.com/crimx/value-enhancer/compare/v1.0.1...v1.0.2) (2022-04-08)

### [1.0.1](https://github.com/crimx/value-enhancer/compare/v1.0.0...v1.0.1) (2022-04-08)

## [1.0.0](https://github.com/crimx/value-enhancer/compare/v0.0.9...v1.0.0) (2022-04-07)

### 0.0.9 (2022-04-07)


### Features

* add enhanced combine val ([3efb541](https://github.com/crimx/value-enhancer/commit/3efb541597115eabcc99fe460fe291153e6b9599))
* add side-effect-binder ([e4543aa](https://github.com/crimx/value-enhancer/commit/e4543aa75f10f849aa084ca98a61c5eaa089466c))
* add value-enhancer ([7099609](https://github.com/crimx/value-enhancer/commit/70996096c3ef9bcce05d2c9edfbe738aedcebf4f))
* add withValueEnhancer ([91ee585](https://github.com/crimx/value-enhancer/commit/91ee585a3d6e336d75b1cb1dd4634facb7386396))
* v1 api ([bab746f](https://github.com/crimx/value-enhancer/commit/bab746f5a50b5389db3b1126293e5c24fc40d1ea))


### Bug Fixes

* add meta for enhanceVal ([6dfbd4a](https://github.com/crimx/value-enhancer/commit/6dfbd4ade54e9ed71de306136a9dbb87614f3aff))
* fix combine incorrect reaction params ([3319d50](https://github.com/crimx/value-enhancer/commit/3319d50f2de3eb8e9a50fd3891281256a751a17e))
