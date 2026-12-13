(function(root){
  "use strict";
  const vague = /^(它|他|她|那个|这个|东西|那件东西|这件东西|那里|这里|某处|某人)$/;
  const uncertain = /可能|也许|大概|好像|不确定|假设|如果|要是|听说|据说|不知道|不一定|不是.*(?:而是|是)/;
  const future = /(?:打算|准备|想要|明天|后天|下周|以后).*(?:放|借|拿|还)/;
  const topicTag = c => c.topic ? ["topic:"+c.topic] : [];
  function dueEnd(raw,now=Date.now()){
    if(!raw)return null;
    const base=new Date(now);base.setHours(23,59,59,999);
    let d=new Date(base);
    const explicit=raw.match(/^(\d{4})[-年](\d{1,2})[-月](\d{1,2})日?(?:之前|前)?$/);
    if(explicit){
      d.setFullYear(+explicit[1],+explicit[2]-1,+explicit[3]);
      if(d.getFullYear()!==+explicit[1]||d.getMonth()!==+explicit[2]-1||d.getDate()!==+explicit[3])return null;
    }else if(/^今天(?:之前|前)?$/.test(raw)){}
    else if(/^明天(?:之前|前)?$/.test(raw))d.setDate(d.getDate()+1);
    else if(/^后天(?:之前|前)?$/.test(raw))d.setDate(d.getDate()+2);
    else{
      const week=raw.match(/^(本周|这周|下周)([一二三四五六日天])(?:之前|前)?$/);
      if(!week)return null;
      const day="一二三四五六日".indexOf(week[2]==="天"?"日":week[2]);
      d.setDate(d.getDate()-(d.getDay()+6)%7+day+(week[1]==="下周"?7:0));
    }
    return d.toISOString();
  }
  function adapt(c,input,now=Date.now()){
    if(c.certainty!=="EXPLICIT" || uncertain.test(c.sourceText) || vague.test(c.subject) || vague.test(c.object)) throw Error("uncertain-candidate");
    if(!input.includes(c.subject) && c.subject!=="user") throw Error("unbound-subject");
    if(!c.sourceText.includes(c.object)) throw Error("unbound-value");
    if(c.scope && !input.includes(c.scope) || c.topic && !input.includes(c.topic) || c.dueText && !input.includes(c.dueText)) throw Error("unbound-context");
    const base={memoryType:c.memoryType,subject:c.subject,predicate:c.predicate,object:c.object,content:c.sourceText,
      tags:[...(c.scope?["scope:"+c.scope]:[]),...topicTag(c)],sourceKind:"USER_EXPLICIT",confidence:.92,parserSource:"llm",parsed:null};
    if(c.memoryType==="STATE"){
      if(c.subject==="user" || c.temporality!=="CURRENT" || future.test(c.sourceText) || /没(?:有)?(?:放|借|拿|还)|不要|别放|别借/.test(c.sourceText)) throw Error("unsafe-state");
      const event=c.event;
      const person=event==="lend"||event==="possession_transfer";
      if(!event || c.predicate !== (person?(event==="lend"?"borrower":"holder"):"location")) throw Error("state-predicate");
      // Evidence must name a compatible operation or a location assertion. No guessed transition.
      if(person ? !/借给|拿走|拿着|在.*那|交给|带走/.test(c.sourceText) : !/放|在|挪|收|搁|搬|拿到|还/.test(c.sourceText)) throw Error("state-evidence");
      base.parsed={type:person?(event==="lend"?"lending":"possession"):"location",object:c.subject,location:person?null:{raw:c.object,hierarchy:[c.object],vague:false},
        person:person?c.object:null,event,status:person?(event==="lend"?"lent":"with_person"):"stored",originalText:c.sourceText,uncertain:false,confidence:.92,source:"ai",isCurrent:true};
    } else if(c.memoryType==="PROFILE"){
      if(/不喜欢|不爱|不喝|不吃|不要|不能|避开/.test(c.sourceText) && !/改成|改喝/.test(c.sourceText)) throw Error("negative-preference");
      if(c.temporality!=="LONG_TERM" || /这次|这顿|今天想|这趟|暂时/.test(c.sourceText) || !["prefers","prefers_in_scope","named","remembers"].includes(c.predicate)) throw Error("non-durable-profile");
      if(!/喜欢|习惯|平时|以后|一直|通常|默认|记住|偏好|更爱|每次|都用|改成|改喝/.test(c.sourceText)) throw Error("profile-evidence");
    } else if(c.memoryType==="TASK"){
      if(!["scheduled_on","task"].includes(c.predicate)||c.temporality!=="FUTURE"||!/要|得|必须|计划|提醒|待办|截止|之前|改到|提交|完成|安排/.test(c.sourceText)) throw Error("task-evidence");
      base.taskKey=c.subject; base.due=c.dueText||"";
      if(c.dueText) {base.tags.push("due:"+c.dueText);base.validUntil=dueEnd(c.dueText,now)||undefined;}
    } else if(c.memoryType==="EPISODIC"){
      if(c.temporality!=="PAST"||!["happened","notes"].includes(c.predicate)) throw Error("episode-evidence");
    }
    return base;
  }
  root.MemoryHookCandidateAdapter={adapt,dueEnd};
  if(typeof module!=="undefined") module.exports={adapt,dueEnd};
})(typeof globalThis!=="undefined"?globalThis:this);
