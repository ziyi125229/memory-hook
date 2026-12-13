#!/usr/bin/env node
/**
 * Minimal static export for Capacitor (webDir = www).
 * Keeps memory-plugin-demo.html as the source of truth for demos + regression.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const www = path.join(root, "www");
const jsDir = path.join(www, "js");

const demoHtml = path.join(root, "memory-plugin-demo.html");
const motionJs = path.join(root, "js", "motion.js");
const voiceJs = path.join(root, "js", "voice-native.js");
const schemaJs = path.join(root, "js", "memory-schema.js");
const policyJs = path.join(root, "js", "memory-write-policy.js");
const retrievalJs = path.join(root, "js", "memory-retrieval.js");

for (const file of [demoHtml, motionJs, voiceJs, schemaJs, policyJs, retrievalJs]) {
  if (!fs.existsSync(file)) {
    console.error("Missing " + path.relative(root, file));
    process.exit(1);
  }
}

fs.mkdirSync(jsDir, { recursive: true });
fs.copyFileSync(demoHtml, path.join(www, "index.html"));
fs.copyFileSync(path.join(root, "memory-ui.css"), path.join(www, "memory-ui.css"));
fs.copyFileSync(motionJs, path.join(www, "js", "motion.js"));
fs.copyFileSync(voiceJs, path.join(www, "js", "voice-native.js"));
fs.copyFileSync(schemaJs, path.join(www, "js", "memory-schema.js"));
fs.copyFileSync(policyJs, path.join(www, "js", "memory-write-policy.js"));
fs.copyFileSync(retrievalJs, path.join(www, "js", "memory-retrieval.js"));

for(const name of ["memory-understanding.js","memory-candidate-adapter.js","memory-context.js","memory-query-planner.js","memory-orchestrator.js","memory-ui.js"]) {
  fs.copyFileSync(path.join(root,"js",name),path.join(jsDir,name));
}
console.log("Prepared Capacitor webDir:");
console.log("  www/index.html  ← memory-plugin-demo.html");
console.log("  www/js/motion.js ← js/motion.js");
console.log("  www/js/voice-native.js ← js/voice-native.js");
console.log("  www/js/memory-schema.js ← js/memory-schema.js");
console.log("  www/js/memory-write-policy.js ← js/memory-write-policy.js");
console.log("  www/js/memory-retrieval.js ← js/memory-retrieval.js");
