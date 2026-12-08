"use strict";
(function(){
window.NexusRPMemoriesUpgrade=function(rp,views){
  const E=rp.escape;
  let records=[],total=0,offset=0,loading=false,busy=false;
  let error="",notice="",editingId=0,loaded=false;
  const current=()=>location.hash==="#memorias"&&document.visibilityState!=="hidden";
  const key=()=>rp.getAccess?.()||"";
  const btn=(id,title,style="ghost")=>
    '<button type="button" class="btn '+style+'" data-memory-action="'+id+'">'+title+'</button>';
  function rowList(){
    if(!records.length)return '<p class="hint">Nenhuma memória manual nesta página.</p>';
    return records.map(m=>
      '<article class="rp-evo-event"><strong>#'+E(m.id)+' · '+E(m.topic)+'</strong>'+
      '<p>'+E(m.text)+'</p><div class="buttons">'+
      '<button type="button" class="btn ghost" data-memory-edit="'+E(m.id)+'">EDITAR</button>'+
      '<button type="button" class="btn ghost" data-memory-delete="'+E(m.id)+'">APAGAR</button>'+
      '</div></article>').join("");
  }
  views.memorias=function(){
    const editing=records.find(m=>m.id===editingId)||null;
    return '<div class="eyebrow">NEXUS / ARQUIVO ARCANO / CONTROLE DO PORT</div>'+
      '<h1 class="heading">Memórias do Nexus</h1>'+
      '<p class="subheading">Edite aqui as mesmas memórias que estão salvas no Minecraft. '+
      'O site não substitui o arquivo original nem publica todas as lembranças na nuvem.</p>'+
      '<div class="notice">'+E(error||notice||(
        loaded?"Registros consultados no cliente Minecraft.":
        "Aguardando consulta ao Nexus Client."))+'</div>'+
      '<div class="grid two">'+
      '<section class="card"><div class="card-header"><h2>'+
      (editing?"EDITAR MEMÓRIA DO PORT":"NOVA MEMÓRIA DO PORT")+'</h2></div>'+
      '<form id="nexusOwnerMemoryForm">'+
      '<label class="field"><span class="field-label">ASSUNTO</span>'+
      '<input name="topic" maxlength="80" minlength="2" required value="'+E(editing?.topic||"")+
      '" placeholder="Ex.: Conselho Celestial"></label>'+
      '<label class="field"><span class="field-label">O QUE O NEXUS DEVE LEMBRAR?</span>'+
      '<textarea name="text" rows="5" maxlength="480" minlength="3" required placeholder="Registre o fato do RP com suas palavras...">'+
      E(editing?.text||"")+'</textarea></label>'+
      '<div class="buttons"><button class="btn gold" type="submit"'+(busy?" disabled":"")+'>'+
      (editing?"SALVAR ALTERAÇÃO NO MOD":"REGISTRAR NO MOD")+'</button>'+
      (editing?btn("cancel","CANCELAR EDIÇÃO"):"")+'</div></form>'+
      '<p class="hint">Exige <code>F8 > Autorizações > Memórias > Editor do site</code> no Minecraft. '+
      'Para permitir que a IA consulte memórias relevantes, a autorização é separada: '+
      '<code>F8 > Autorizações > Memórias > Memórias para IA</code>. Na aba Voz, marque a consulta de memórias.</p>'+
      '</section>'+
      '<section class="card"><div class="card-header"><h2>ARQUIVO DO MINECRAFT ('+
      E(total)+"/200)</h2></div>"+
      '<div class="buttons">'+btn("refresh","ATUALIZAR DO MOD","gold")+'</div>'+
      '<p class="hint">Nenhuma cópia permanente é salva na Render. A consulta exige pareamento e permissão durante esta sessão.</p>'+
      '<div class="nexus-memory-list">'+rowList()+'</div>'+
      '<div class="buttons">'+btn("prev","◀ ANTERIOR")+
      btn("next","PRÓXIMA ▶")+'</div>'+
      '<p class="hint">Exibindo '+E(offset+1)+' a '+E(Math.min(total,offset+records.length))+
      ' de '+E(total)+' memórias.</p></section></div>'+
      '<section class="card"><div class="card-header"><h2>MEMÓRIA SOCIAL E AFINIDADES</h2></div>'+
      '<p>O Nexus Mind 2.0 já possui diário narrativo, relações e memórias sociais '+
      'que você pode consultar e corrigir mediante autorização. As afinidades possuem '+
      'lembranças personalizadas de cada jogador, editáveis na própria ficha.</p>'+
      '<div class="buttons">'+
      '<button type="button" class="btn gold" data-action="go-mente">ABRIR MEMÓRIA SOCIAL</button>'+
      '<button type="button" class="btn ghost" data-action="go-afinidade">ABRIR AFINIDADES</button>'+
      '</div></section>';
  };
  async function refresh(){
    if(loading||busy||!current())return;
    if(!key()){error="Informe a chave HTTPS em Configurações.";rp.rerender();return;}
    loading=true;
    try{
      const response=await fetch("/api/client/memory/list?offset="+offset,{
        headers:{"X-Nexus-Key":key(),"Accept":"application/json"},
        cache:"no-store",signal:AbortSignal.timeout(12000)
      });
      const data=await response.json();
      if(!response.ok||data.ok===false)throw Error(data.error||"Falha ao consultar memórias.");
      records=Array.isArray(data.records)?data.records:[];
      total=Number(data.total)||0;error="";notice="Memórias sincronizadas a partir do jogo.";
      loaded=true;
      rp.rerender();
    }catch(e){error=String(e.message||e);rp.rerender();}
    finally{loading=false;}
  }
  async function save(data){
    if(!key())throw Error("Configure sua chave HTTPS.");
    if(!rp.clientQueue)throw Error("Nexus Client indisponível.");
    return await rp.clientQueue("/memory/edit",data);
  }
  const root=document.querySelector("#content");
  root.addEventListener("submit",async event=>{
    if(event.target.id!=="nexusOwnerMemoryForm")return;
    event.preventDefault();event.stopImmediatePropagation();
    if(busy)return;
    const form=new FormData(event.target);
    const topic=String(form.get("topic")||"").trim();
    const text=String(form.get("text")||"").trim();
    if(topic.length<2||topic.length>80||text.length<3||text.length>480)
      return rp.toast("Confira assunto e texto da memória.");
    busy=true;
    try{
      await save({action:"save",id:editingId,topic,text});
      editingId=0;notice="Memória salva no arquivo do Minecraft.";error="";
      rp.toast("Memória confirmada pelo Nexus Client.");
    }catch(e){error=String(e.message||e);rp.toast(error);}
    finally{busy=false;rp.rerender();refresh();}
  },true);
  root.addEventListener("click",async event=>{
    const edit=event.target.closest?.("[data-memory-edit]");
    const del=event.target.closest?.("[data-memory-delete]");
    const action=event.target.closest?.("[data-memory-action]")?.dataset.memoryAction;
    if(edit){editingId=Number(edit.dataset.memoryEdit)||0;rp.rerender();return;}
    if(action==="cancel"){editingId=0;rp.rerender();return;}
    if(action==="refresh"){refresh();return;}
    if(action==="prev"||action==="next"){
      const next=Math.max(0,Math.min(Math.max(0,total-1),offset+
        (action==="next"?40:-40)));
      if(next===offset)return;
      offset=next;editingId=0;refresh();return;
    }
    if(!del||busy)return;
    const id=Number(del.dataset.memoryDelete);
    const item=records.find(m=>m.id===id);
    if(!item||!window.confirm("Apagar a memória '"+item.topic+"' do Minecraft?"))return;
    busy=true;
    try{
      await save({action:"delete",id});
      editingId=0;notice="Memória apagada no Minecraft.";error="";
      rp.toast("Memória removida do arquivo local.");
    }catch(e){error=String(e.message||e);rp.toast(error);}
    finally{busy=false;rp.rerender();refresh();}
  });
  window.addEventListener("hashchange",()=>{if(current())refresh();});
  document.addEventListener("visibilitychange",()=>{if(current()&&!loaded)refresh();});
  if(current())setTimeout(refresh,0);
  return views;
};
})();
