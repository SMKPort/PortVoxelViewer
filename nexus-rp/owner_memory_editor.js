"use strict";
/** The server relays owner-edited memories but never persists a complete archive. */
const clean=(s,max)=>String(s??"").replace(/[\u0000-\u001f\u007f§<>]/g," ")
  .replace(/\s+/g," ").trim().slice(0,max);
function checkAction(data){
  if(!data||typeof data!=="object")throw Error("Pedido de memória inválido.");
  const action=String(data.action||"");
  if(action==="delete"){
    if(!Number.isSafeInteger(data.id)||data.id<=0)
      throw Error("Identificador de memória inválido.");
    return {action,id:data.id};
  }
  if(action!=="save")throw Error("Ação de memória desconhecida.");
  const id=data.id===undefined?0:data.id;
  if(!Number.isSafeInteger(id)||id<0)throw Error("Identificador de memória inválido.");
  if(typeof data.topic!=="string"||typeof data.text!=="string"||
     data.topic.length>80||data.text.length>480)throw Error("Memória excede o limite.");
  const topic=clean(data.topic,80),text=clean(data.text,480);
  if(topic.length<2||text.length<3)throw Error("Informe assunto e texto da memória.");
  return {action,id,topic,text};
}
function checkRows(data){
  if(!Array.isArray(data)||data.length>200)throw Error("Lista de memórias inválida.");
  const used=new Set();
  return data.map(row=>{
    if(!row||typeof row!=="object"||!Number.isSafeInteger(row.id)||
       row.id<=0||used.has(row.id)||typeof row.topic!=="string"||
       typeof row.text!=="string"||row.topic.length>80||row.text.length>480)
      throw Error("Registro de memória inválido.");
    const topic=clean(row.topic,80),text=clean(row.text,480);
    if(topic.length<2||text.length<3)throw Error("Registro vazio.");
    used.add(row.id);
    return {id:row.id,topic,text,
      updatedAt:Number.isSafeInteger(row.updatedAt)&&row.updatedAt>0?
        row.updatedAt:0};
  });
}
module.exports={checkAction,checkRows};
