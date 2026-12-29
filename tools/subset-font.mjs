// 教科書体フォントを、アプリで使う文字だけに小さくする: npm install && npm run font
import fs from "node:fs";
import path from "node:path";
import subsetFont from "subset-font";
import { ROOT, loadFont } from "./font-source.mjs";

const range = (a, b) => String.fromCodePoint(...Array.from({ length: b - a + 1 }, (_, i) => a + i));
const chars = [...new Set([range(0x20, 0x7e), range(0x3041, 0x3096), range(0x30a1, 0x30fc), "、。「」・ー〜×＋－＝"].join(""))].sort().join("");
const out = await subsetFont(await loadFont(), chars, { targetFormat: "woff2" });
fs.writeFileSync(path.join(ROOT, "fonts/klee-one-subset.woff2"), out);
fs.writeFileSync(path.join(ROOT, "tools/font-chars.txt"), chars);
console.log(`${[...chars].length}文字、${Math.round(out.length / 1024)}KB`);
