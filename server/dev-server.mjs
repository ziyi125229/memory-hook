import http from "node:http";
import fs from "node:fs/promises";
import handler from "../api/understand.mjs";
const root=new URL("../",import.meta.url);
const port=Number(process.env.PORT)||3000;
http.createServer(async(req,res)=>{
  const path=new URL(req.url,"http://localhost").pathname;
  if(path==="/api/understand"){
    let body="",size=0;
    for await(const chunk of req){
      size+=chunk.length;if(size>18000){res.writeHead(413);return res.end();}
      body+=chunk;
    }
    req.body=body;
    res.status=code=>{res.statusCode=code;return res;};
    res.json=value=>{res.setHeader("Content-Type","application/json");res.end(JSON.stringify(value));};
    return handler(req,res);
  }
  if(req.method!=="GET"){res.writeHead(405);return res.end();}
  const file=path==="/"||path==="/memory-plugin-demo.html"?"memory-plugin-demo.html":path==="/memory-ui.css"?"memory-ui.css":/^\/js\/[a-z0-9-]+\.js$/.test(path)?path.slice(1):null;
  if(!file){res.writeHead(404);return res.end();}
  try{
    const bytes=await fs.readFile(new URL(file,root));
    res.setHeader("Content-Type",file.endsWith(".js")?"text/javascript; charset=utf-8":file.endsWith(".css")?"text/css; charset=utf-8":"text/html; charset=utf-8");
    res.end(bytes);
  }catch{res.writeHead(404);res.end();}
}).listen(port,"127.0.0.1",()=>console.log("Memory Hook local demo: http://127.0.0.1:"+port));
