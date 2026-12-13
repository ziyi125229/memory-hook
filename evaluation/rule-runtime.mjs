import fs from "node:fs";
import vm from "node:vm";
const root=new URL("../",import.meta.url);
const html=fs.readFileSync(new URL("memory-plugin-demo.html",root),"utf8");
const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
const shim = 'const store = {};\nglobalThis.localStorage = {\n  getItem: (k) => store[k] ?? null,\n  setItem: (k, v) => {\n    store[k] = String(v);\n  },\n};\n\nconst threadChildren = [];\nfunction el(extra = {}) {\n  return {\n    addEventListener() {},\n    innerHTML: "",\n    textContent: "",\n    value: "",\n    style: {},\n    disabled: false,\n    hidden: false,\n    classList: { add() {}, remove() {}, toggle() {} },\n    title: "",\n    scrollIntoView() {},\n    closest() {\n      return null;\n    },\n    appendChild(child) {\n      threadChildren.push(child);\n    },\n    remove() {},\n    parentNode: { removeChild() {} },\n    focus() {},\n    setSelectionRange() {},\n    getAttribute() {\n      return null;\n    },\n    querySelector() {\n      return null;\n    },\n    querySelectorAll() {\n      return [];\n    },\n    getBoundingClientRect() {\n      return { width: 900, height: 520, left: 0, top: 0 };\n    },\n    ...extra,\n  };\n}\nconst els = {};\nglobalThis.document = {\n  getElementById(id) {\n    if (!els[id]) {\n      els[id] = el(id === "thread" ? { children: threadChildren } : {});\n      if (id === "thread") {\n        els[id].appendChild = (child) => {\n          threadChildren.push(child);\n        };\n      }\n    }\n    return els[id];\n  },\n  createElement(tag) {\n    return el({ tagName: tag });\n  },\n  documentElement: { style: { setProperty() {} } },\n};\nglobalThis.window = globalThis;\nglobalThis.SpeechRecognition = undefined;\nglobalThis.webkitSpeechRecognition = undefined;\n\n';
export function createRuntime(initial=[]){
  const sandbox={console,setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},Date,Math,JSON,initial:JSON.parse(JSON.stringify(initial))};
  vm.createContext(sandbox);
  vm.runInContext(shim,sandbox);
  for(const f of ["memory-schema","memory-write-policy","memory-retrieval"])vm.runInContext(fs.readFileSync(new URL("js/"+f+".js",root),"utf8"),sandbox);
  vm.runInContext(script+`\n;memories.splice(0,memories.length,...initial);resolveStates();globalThis.rt={capture(text){return captureWithPolicy(text,parseMemories(text));},query(text){const r=retrieve(text);return {result:r,response:composeQueryResponse(r)};},get memories(){return memories;}};`,sandbox);
  return sandbox.rt;
}
