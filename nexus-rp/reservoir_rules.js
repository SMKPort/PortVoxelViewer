"use strict";
/** Pure RP resource accounting. No physical injections or medical equipment. */
const NAME=/^[\p{L}\p{N}][\p{L}\p{N} ._()/-]{1,39}$/u;
function round(value){return Math.round((Number(value)+Number.EPSILON)*10)/10;}
function validPercent(value,allowZero=true){
  if(typeof value!=="number"||!Number.isFinite(value)||value<0||value>100||
      (!allowZero&&value<=0)||Math.abs(value*10-Math.round(value*10))>1e-7)
    throw new Error("Informe um percentual de 0 a 100 com uma casa decimal.");
  return round(value);
}
function validate(data){
  if(!data||typeof data!=="object"||Array.isArray(data))
    throw new Error("Operação de reservatório inválida.");
  const name=String(data.name||"").trim();
  if(!NAME.test(name)||/\/\//.test(name))throw new Error("Nome do reservatório inválido.");
  const before=validPercent(data.before),amount=validPercent(data.amount,false);
  const after=validPercent(data.after);
  if(amount>before||Math.abs(round(before-amount)-after)>1e-7)
    throw new Error("O valor restante deve corresponder à dose descontada.");
  return {name,before,amount,after};
}
function format(value){
  return Number.isInteger(value)?String(value):value.toFixed(1).replace(".",",");
}
function question(action){
  const data=validate(action);
  return "Nexus, REGISTRO FICCIONAL DE ROLEPLAY de Minecraft. O site validou a "+
    "aplicação simbólica de "+format(data.amount)+" pontos percentuais do "+
    "reservatório "+data.name+". Antes: "+format(data.before)+"%. "+
    "Depois: "+format(data.after)+"%. Narre em primeira pessoa uma "+
    "confirmação breve da operação virtual ao Port, como sistema da "+
    "prótese arcana. Repita o percentual restante EXATAMENTE como informado. "+
    "Não ofereça instruções médicas, não invente efeitos físicos ou valores.";
}
function checkedInventory(input){
  if(!Array.isArray(input))return [];
  const seen=new Set(),out=[];
  for(const item of input.slice(0,12)){
    if(!item||typeof item!=="object"||Array.isArray(item))continue;
    const name=String(item.name||"").trim();
    if(!NAME.test(name)||/\/\//.test(name)||seen.has(name.toLocaleLowerCase("pt-BR")))continue;
    try{
      const level=validPercent(item.level);
      out.push({name,level});
      seen.add(name.toLocaleLowerCase("pt-BR"));
    }catch(error){continue;}
  }
  return out;
}
module.exports={validate,validPercent,round,format,question,checkedInventory};
