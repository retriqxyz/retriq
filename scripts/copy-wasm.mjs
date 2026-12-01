// Copies the QuickJS WebAssembly build the browser sandbox loads into public/sandbox/, so the page serves the exact file the
// server and examples/runner.mjs use from node_modules (same package, same version). Runs before every build.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const src = require.resolve("@jitl/quickjs-wasmfile-release-sync/wasm");
const version = JSON.parse(readFileSync(require.resolve("@jitl/quickjs-wasmfile-release-sync/package.json"), "utf8")).version;
const target = new URL(`../public/sandbox/quickjs-${version}.wasm`, import.meta.url);
mkdirSync(new URL("../public/sandbox/", import.meta.url), { recursive: true });
copyFileSync(src, target);
console.log(`quickjs ${version} wasm sha256 ${createHash("sha256").update(readFileSync(src)).digest("hex")}`);
