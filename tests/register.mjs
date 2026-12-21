// Lets Node run the app's TypeScript directly: resolves "@/" imports and swaps
// native modules for the stand-ins in tests/mocks.
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";

const root = new URL("../", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    const mock = new URL(`tests/mocks/${specifier.replaceAll("/", "__")}.mjs`, root);
    if (!specifier.startsWith(".") && existsSync(mock)) {
      return { url: mock.href, shortCircuit: true };
    }
    if (specifier.startsWith("@/")) {
      return next(new URL(`${specifier.slice(2)}.ts`, root).href, context);
    }
    return next(specifier, context);
  },
});
