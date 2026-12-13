import { timingSafeEqual } from "node:crypto";
// Per-instance defense only; deployment protection / shared rate limits required for public beta.
let start=Date.now(), count=0;
export function guard(req, env=process.env) {
  if(req.method !== "POST") return 405;
  if(env.LLM_ENABLED !== "true" || !env.DEEPSEEK_API_KEY || !env.MEMORY_HOOK_ACCESS_TOKEN) return 503;
  const token = req.headers?.authorization || "";
  const expected = "Bearer "+env.MEMORY_HOOK_ACCESS_TOKEN;
  const a=Buffer.from(token), b=Buffer.from(expected);
  if(a.length!==b.length || !timingSafeEqual(a,b)) return 401;
  if(Date.now()-start >= 60000){start=Date.now();count=0;}
  if(count >= 20) return 429;
  count++;
  return 200;
}
