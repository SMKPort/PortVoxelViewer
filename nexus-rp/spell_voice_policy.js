"use strict";
/** Deterministic grammar shared with the NeoForge VoiceCast. AI never issues spells. */
const normalize=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
  .toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
const ID=/^[a-z0-9_.-]+:[a-z0-9_./-]+$/;
const VERBS=["","execute ","execute o ","execute a ","executa ","executa o ",
  "cast ","casta ","castar ","conjure ","conjura ","conjurar ","lancar ","lance "];
const WAKES=["nexus","nexo","nexos"];
function inventory(input){
  if(!Array.isArray(input))throw Error("Lista de magias inválida.");
  if(input.length>32)throw Error("Apenas 32 magias equipadas são permitidas.");
  const output=[];
  for(const item of input){
    if(!item||typeof item!=="object"||!ID.test(String(item.id||""))||
       !Number.isInteger(item.slot)||item.slot<0||item.slot>255||
       !Array.isArray(item.names)||item.names.length>8||
       item.names.some(s=>typeof s!=="string"||s.length>75||/[\u0000-\u001f\u007f<>]/.test(s)))
      throw Error("Magia equipada inválida.");
    const names=[...new Set(item.names.filter(s=>typeof s==="string"&&s.length<=75)
      .map(normalize).filter(s=>s.length>=2&&s.length<=75))];
    if(!names.length)throw Error("Magia equipada sem nome.");
    output.push({id:item.id,slot:item.slot,names});
  }
  return output;
}
function matchingSpell(text,spells){
  if(typeof text!=="string"||text.length>110||text.length<5)return null;
  const phrase=normalize(text);
  let winner=null,ambiguous=false;
  for(const item of spells||[]){
    for(const name of item.names||[]){
      if(WAKES.some(wake=>VERBS.some(verb=>phrase===wake+" "+verb+name))){
        if(winner&&(winner.id!==item.id||winner.slot!==item.slot))ambiguous=true;
        winner=item;break;
      }
    }
  }
  return ambiguous?null:winner;
}
module.exports={normalize,inventory,matchingSpell,VERBS,WAKES};
