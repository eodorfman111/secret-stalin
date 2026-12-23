import {build} from "esbuild";
import {readFileSync,writeFileSync} from "node:fs";
const result=await build({stdin:{contents:'import {createRoot} from "react-dom/client";import {GameApp} from "./src/components/GameApp";createRoot(document.getElementById("app")).render(<GameApp/>);',resolveDir:process.cwd(),loader:"tsx"},bundle:true,minify:true,write:false,jsx:"automatic",target:"safari16",legalComments:"inline"});
const js=result.outputFiles[0].text.replaceAll("</script","<\\/script");
writeFileSync("ios/Game.html",`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Secret Stalin</title><style>${readFileSync("src/app/globals.css","utf8")}</style><div id="app"></div><!-- ${readFileSync("ios/Notices.txt","utf8").replaceAll("--","- -")} --><script>${js}</script></html>`);
