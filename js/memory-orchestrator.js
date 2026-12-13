(function(root){
  "use strict";
  function create({understand,memories,policy,helpers=()=>({}),commit=()=>{},fallback,now=()=>Date.now(),context=root.MemoryHookContext.create(now)}){
    let busy=false;
    const finished=new Map();
    const result=(kind,answer,extra={})=>({kind,answer,evidenceIds:[],...extra});
    function query(q, selectedId=null){
      const r=(root.MemoryHookRetrieval?.retrieveStructured||root.MemoryHookQueryPlanner.plan)(q,memories,{now:now(),selectedId});
      if(r.kind==="CLARIFY"){
        context.setPending({kind:"QUERY",query:q,options:r.options});
        return result("CLARIFY",r.question,{options:r.options});
      }
      const a=root.MemoryHookQueryPlanner.answer(r);
      if(r.kind==="ANSWER")context.remember({query:q,evidenceIds:a.evidenceIds});
      return result(r.kind,a.answer,{evidenceIds:a.evidenceIds});
    }
    async function run(input,requestId){
      if(finished.has(requestId))return finished.get(requestId);
      if(busy)return result("FAILED","上一条操作仍在处理。");
      busy=true;
      let outcome;
      try {
        let chosen=context.choose(input);
        if(chosen?.cancelled)outcome=result("CANCELLED","已取消。");
        else if(chosen?.pending.kind==="QUERY")outcome=query(chosen.pending.query,chosen.choice.id);
        else if(chosen?.pending.kind==="DELETE"){
          const p=chosen.pending;
          if(p.snapshot!==JSON.stringify(memories))outcome=result("CLARIFY","记忆已变化，请重新选择删除对象。");
          else {
            const copy=JSON.parse(JSON.stringify(memories));
            const d=policy.decideMemoryWrite(p.input,copy,{helpers:helpers()});
            if(d.flow!=="delete"||d.decisions[0]?.action!=="DELETE"||!(d.targets||[]).some(m=>m.id===p.targetId)||d.targets.length!==1)outcome=result("CLARIFY","无法唯一确定删除目标。");
            else{
              const action=policy.executeMemoryDecision(d.decisions[0],null,copy,{targets:d.targets});
              commit(copy);context.clear();
              outcome=result("DELETED","已删除 "+action.deletedIds.length+" 条记忆。");
            }
          }
        }
        else if(chosen?.pending.kind==="WRITE"){
          // Re-evaluate exact proposals only if store unchanged since confirmation.
          if(chosen.pending.snapshot!==JSON.stringify(memories))outcome=result("CLARIFY","记忆已变化，请重新描述本次操作。");
          else outcome=write(chosen.pending.input,chosen.pending.candidates,true);
        }else {
          const pending=context.pending;
          const supplement=pending?.kind==="SUPPLEMENT" && /^补充[：:]/.test(input);
          if(supplement)input=pending.input+"。"+input.replace(/^补充[：:]/,"");
          if(pending)context.cancel();
          // Never send the entire library. Only current input, or prior input plus
          // explicit supplement in a pending clarification.
          let response;
          try{
            response=await understand(input);
            root.MemoryHookUnderstanding.validate(response.output,input);
          }catch{
            outcome=result("FALLBACK","AI 暂不可用，本次未执行。可选择基础记忆模式重试。");
            if(fallback)outcome={...outcome,legacy:true};
          }
          if(response && !outcome){
            const o=response.output;
            if(o.ambiguities.length){
              context.setPending({kind:"SUPPLEMENT",input,options:[]});
              outcome=result("CLARIFY","我还需要确认一些信息。请用「补充：…」说明明确的对象或内容。");
            }
            else if(o.intent==="QUERY")outcome=query(o.query);
            else if(o.intent==="CAPTURE"||o.intent==="UPDATE"||o.intent==="MIXED"){
              if(o.intent==="MIXED")outcome=result("CLARIFY","请先分开提交记忆记录和查询，避免混合操作误写。");
              else {
                let candidates;
                try{candidates=o.candidates.map(c=>root.MemoryHookCandidateAdapter.adapt(c,input,now()));}catch{context.setPending({kind:"SUPPLEMENT",input,options:[]});outcome=result("CLARIFY","这句话有不确定或无法从原文核实的信息，请用「补充：…」明确后再记录。");}
                if(candidates&&!outcome){
                  if(!candidates.length)outcome=result("IGNORE","这次没有可确认的长期记忆。");
                  else {
                    // LLM candidate updates require an explicit preview confirmation.
                    const options=[{id:"confirm-write",label:"确认保存"}];
                    context.setPending({kind:"WRITE",input,candidates,snapshot:JSON.stringify(memories),options});
                    outcome=result("CLARIFY","请核对将保存的记忆："+candidates.map(c=>c.subject+"："+(typeof c.object==="string"?c.object:c.content)).join("；"),{options});
                  }
                }
              }
            }else if(o.intent==="DELETE"){
              const d=policy.decideMemoryWrite(input,memories,{helpers:helpers()});
              const target=d.targets?.length===1?d.targets[0]:null;
              const name=target && String(target.object||target.subject||"");
              if(d.flow==="delete"&&d.decisions[0]?.action==="DELETE"&&target&&name&&name!=="user"&&input.includes(name)){
                // For current state, removing only the latest record could revive
                // its old location via the legacy state resolver. Use explicit card deletion instead.
                if(target.memoryType==="STATE"&&target.isCurrent&&memories.some(m=>m.id!==target.id&&m.memoryStatus==="SUPERSEDED"&&m.object===target.object))
                  outcome=result("CLARIFY","该物品有历史状态，请在记忆卡片中明确删除范围。");
                else{
                  const options=[{id:"confirm-delete",label:"确认删除"}];
                  context.setPending({kind:"DELETE",input,targetId:target.id,snapshot:JSON.stringify(memories),options});
                  outcome=result("CLARIFY","确认删除这条记忆？"+(target.content||target.originalText||name),{options});
                }
              }else outcome=result("CLARIFY","请明确删除哪条记忆，或在记忆卡片上选择删除。");
            }
            else if(o.intent==="CLARIFY_RESPONSE")outcome=result("CLARIFY","没有匹配的待确认选项，请重新说明。");
            else outcome=result("IGNORE","这次先不写入长期记忆。");
            outcome.meta=response.meta;
          }
        }
      }catch{outcome=result("FAILED","本次操作未完成，请重试。");}
      finally{busy=false;}
      if(requestId){finished.set(requestId,outcome);if(finished.size>100)finished.delete(finished.keys().next().value);}
      return outcome;
    }
    function write(input,candidates){
      const snapshot=JSON.stringify(memories);
      const copy=JSON.parse(snapshot);
      const decision=policy.applyValidatedCandidates(input,candidates,copy,{helpers:helpers(),now:new Date(now()).toISOString()});
      if(decision.primary?.action==="CLARIFY")return result("CLARIFY",decision.primary.clarifyQuestion);
      const saved=decision.results.filter(r=>r.memory).map(r=>r.memory);
      if(!saved.length)return result("IGNORE","已有相同记忆，无需重复保存。");
      if(JSON.stringify(memories)!==snapshot)return result("FAILED","记忆已变化，请重试。");
      commit(copy);
      return result("SAVED","已保存 "+saved.length+" 条记忆。",{evidenceIds:saved.map(m=>m.id),decisions:decision.decisions.map(d=>({action:d.action,ruleId:d.ruleId}))});
    }
    return {run,context};
  }
  root.MemoryHookOrchestrator={create};
  if(typeof module!=="undefined")module.exports={create};
})(typeof globalThis!=="undefined"?globalThis:this);
