(function(root){
  "use strict";
  function create(now=()=>Date.now()){
    let pending=null,last=null;
    return {
      get pending(){if(pending&&now()>=pending.expiresAt)pending=null;return pending;},
      get last(){return last;},
      setPending(data){pending={...data,expiresAt:now()+120000};return pending;},
      remember(data){last=data;},
      clear(){pending=null;last=null;},
      cancel(){pending=null;},
      choose(input){
        const p=this.pending;if(!p)return null;
        if(/^(取消|算了|不用了|cancel)$/i.test(input.trim())){pending=null;return {cancelled:true};}
        const choice=(p.options||[]).filter(x=>input===x.label||input==="选择 "+x.label||input==="选择 "+x.id);
        if(choice.length===1){pending=null;return {pending:p,choice:choice[0]};}
        return null;
      }
    };
  }
  root.MemoryHookContext={create};
  if(typeof module!=="undefined")module.exports={create};
})(typeof globalThis!=="undefined"?globalThis:this);
