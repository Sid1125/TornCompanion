import { copyFile, readFile, writeFile } from "node:fs/promises";
const manifest=JSON.parse(await readFile("manifest.json","utf8"));
await writeFile("dist/manifest.json",JSON.stringify(manifest,null,2)+"\n");
