import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { transformAsync } from "@babel/core";
import reactCompiler from "babel-plugin-react-compiler";
import { reactCompilerCacheKey } from "../../chrome-extension/scripts/build-app-cache.mjs";
const repo = fileURLToPath(new URL("../../../", import.meta.url));
const require = createRequire(import.meta.url);
const REACT_COMPILER_FINGERPRINT = [
  `@babel/core@${require("@babel/core/package.json").version}`,
  `babel-plugin-react-compiler@${require("babel-plugin-react-compiler/package.json").version}`,
  "target=19",
].join("|");

/** The Web's React Compiler pass, for a file that can hold a component or a hook. */
export async function compileReact(file, source, cacheDirectory) {
  if (!/\buse[A-Z]|<[A-Za-z]|<>/u.test(source)) return source;
  const key = reactCompilerCacheKey({
    repoRoot: repo,
    file,
    source,
    compilerFingerprint: REACT_COMPILER_FINGERPRINT,
  });
  const cached = path.join(cacheDirectory, `${key}.tsx`);
  try {
    const code = fs.readFileSync(cached, "utf8");
    try {
      const now = new Date();
      fs.utimesSync(cached, now, now);
    } catch {
      // Best-effort LRU touch; a read-only cache mount still serves hits.
    }
    return code;
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  const result = await transformAsync(source, {
    filename: file,
    babelrc: false,
    configFile: false,
    compact: false,
    plugins: [[reactCompiler, { target: "19" }]],
    parserOpts: { plugins: ["typescript", "jsx"] },
  });
  const code = result?.code ?? source;
  // Builds can run side by side: write a private file and rename it into
  // place, so a reader sees a whole entry or none, never a half-written one.
  fs.mkdirSync(cacheDirectory, { recursive: true });
  const partial = `${cached}.${process.pid}.${randomUUID()}.partial`;
  fs.writeFileSync(partial, code);
  fs.renameSync(partial, cached);
  return code;
}
