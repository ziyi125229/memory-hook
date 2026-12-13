import { guard } from "../server/request-guard.mjs";
import { understand } from "../server/deepseek-provider.mjs";
export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  const status=guard(req);
  if(status!==200) return res.status(status).json({error:"assistant-unavailable"});
  try {
    const body=typeof req.body==="string"?JSON.parse(req.body):req.body;
    if(!body || Object.keys(body).some(k=>k!=="input") || typeof body.input!=="string" || !body.input.trim() || body.input.length>3000) return res.status(400).json({error:"invalid-input"});
    return res.status(200).json(await understand(body.input));
  } catch {
    return res.status(502).json({error:"model-response-unavailable"});
  }
}
