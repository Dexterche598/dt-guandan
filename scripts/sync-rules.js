import ts from "typescript";
import { readFileSync, writeFileSync } from "node:fs";
import { format } from "prettier";
const file = new URL("../web/rules.js", import.meta.url);
const { outputText } = ts.transpileModule(
  readFileSync(new URL("../src/cards.ts", import.meta.url), "utf8"),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2023,
      module: ts.ModuleKind.ESNext,
      newLine: ts.NewLineKind.LineFeed,
    },
  },
);
const txt = await format(
  "// Generated from src/cards.ts by pnpm sync-rules. Edit the TypeScript source.\n" +
    outputText,
  { parser: "babel" },
);
if (process.argv.includes("--check")) {
  if (txt !== readFileSync(file, "utf8").replaceAll("\r\n", "\n"))
    throw Error("Run pnpm sync-rules to update web/rules.js");
} else writeFileSync(file, txt);
