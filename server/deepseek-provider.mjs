import { createRequire } from "node:module";
import { UNDERSTANDING_PROMPT, PROMPT_VERSION } from "./prompts.mjs";
const require = createRequire(import.meta.url);
const { validate } = require("../js/memory-understanding.js");
export async function understand(input, { env=process.env, fetchImpl=fetch }={}) {
  if (env.LLM_ENABLED !== "true" || !env.DEEPSEEK_API_KEY) throw Error("llm-unconfigured");
  const model = env.DEEPSEEK_MODEL || "deepseek-flash";
  const timeout = Math.min(15000, Math.max(1000, Number(env.LLM_TIMEOUT_MS) || 8000));
  const started = Date.now();
  const signal = AbortSignal.timeout(timeout);
  const r = await fetchImpl("https://api.deepseek.com/chat/completions", {
    method:"POST", signal, headers:{"Content-Type":"application/json",Authorization:"Bearer "+env.DEEPSEEK_API_KEY},
    body:JSON.stringify({model,thinking:{type:"disabled"},response_format:{type:"json_object"},max_tokens:1800,stream:false,
      messages:[{role:"system",content:UNDERSTANDING_PROMPT},{role:"user",content:JSON.stringify({input})}]})
  });
  if(!r.ok) throw Error("provider-http-"+r.status);
  const data = await r.json();
  const choice = data.choices?.[0];
  if (!choice || choice.finish_reason !== "stop" || typeof choice.message?.content !== "string") throw Error("provider-incomplete");
  const output = validate(JSON.parse(choice.message.content),input);
  return {output,meta:{source:"deepseek",model,promptVersion:PROMPT_VERSION,elapsedMs:Date.now()-started,usage:{inputTokens:data.usage?.prompt_tokens??null,outputTokens:data.usage?.completion_tokens??null}}};
}
