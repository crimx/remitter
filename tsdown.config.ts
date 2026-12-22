import { defineConfig } from "tsdown";

const shared = defineConfig({
  clean: true,
  dts: true,
  entry: {
    index: "src/index.ts",
  },
  minify: Boolean(process.env.MINIFY),
  sourcemap: false,
  target: "esnext",
  treeshake: true,
});

export default defineConfig([
  {
    ...shared,
    format: ["cjs", "esm"],
  },
  {
    ...shared,
    deps: {
      alwaysBundle: ["@wopjs/disposable"],
      onlyBundle: ["@wopjs/disposable"],
    },
    outputOptions: {
      name: "remitter",
    },
    format: ["umd"],
  },
]);
