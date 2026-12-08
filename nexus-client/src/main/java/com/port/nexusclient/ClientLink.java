package com.port.nexusclient;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.minecraft.client.Minecraft;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.effect.MobEffectInstance;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Collectors;

/**
 * Runs only in the Minecraft client. Network I/O happens in HttpClient futures,
 * while packet sends, player reads and particles happen on the Minecraft thread.
 */
final class ClientLink {
    private static final Gson JSON = new Gson();
    private static final HttpClient HTTP = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(8)).build();
    private static final AtomicBoolean POLLING = new AtomicBoolean(false);
    private static final NexusCombatAlerts COMBAT_ALERTS = new NexusCombatAlerts();
    private static int ticks;
    private static float previousHealth = Float.NaN;
    private static String previousEffects = "";
    private static String previousPlayer = "";
    private static long lastChatAt;
    private static boolean invalidTokenNotice;
    private static final LinkedHashSet<String> COMPLETED_WEB_CASTS=new LinkedHashSet<>();

    private ClientLink() {}

    static void reset() {
        ticks=0;previousHealth=Float.NaN;previousEffects="";previousPlayer="";
        NexusMind.resetSession();COMBAT_ALERTS.reset();NexusHearing.resetSession();NexusPrivateMind.resetSession();
        invalidTokenNotice=false;POLLING.set(false);
        COMPLETED_WEB_CASTS.clear();
    }

    static void resetTelemetryBaseline(){
        previousHealth=Float.NaN;previousEffects="";previousPlayer="";COMBAT_ALERTS.reset();
    }
    static String status() {
        return (ClientConfig.token.isEmpty()?"SEM PAREAMENTO":"PAREADO")
            +" | Chat remoto: "+(ClientConfig.allowChat?"AUTORIZADO":"BLOQUEADO")
            +" | Voz do site: "+(ClientConfig.allowWebCasting?"CONJURAÇÃO AUTORIZADA":"DESATIVADA")
            +" | Telemetria: "+(ClientConfig.allowTelemetry?"ATIVA":"DESATIVADA")
            +" | Consciência: "+(ClientConfig.allowMind?"ATIVA":"DESATIVADA")
            +" | Autonomia RP: "+(ClientConfig.allowAutonomy?"AUTORIZADA":"BLOQUEADA")
            +" | Privado: "+(NexusPrivateMind.enabled()?"ATIVO":"OFF")
            +" | Memórias para Gemini: "+(ClientConfig.allowGeminiMemory?"AUTORIZADAS":"PRIVADAS")
            +" | Serviço: "+ClientConfig.url+" | "+NexusVitals.status()+" | Audição: REMOVIDA";
    }

    static void pair(String code) {
        if (!code.matches("[A-F0-9]{10}")) {
            NexusClientMod.notifyPlayer("Código inválido. Gere um novo código de dez caracteres no painel Nexus RP.");
            return;
        }
        Minecraft mc = Minecraft.getInstance();
        if (mc.player == null) {
            NexusClientMod.notifyPlayer("Entre em um mundo antes de parear o Nexus.");
            return;
        }
        JsonObject data = new JsonObject();
        data.addProperty("code",code);
        data.addProperty("player",mc.player.getGameProfile().getName());
        NexusClientMod.notifyPlayer("Vinculando o Nexus por HTTPS...");
        post("/api/client/pair/exchange",data,false).thenAccept(res -> mc.execute(() -> {
            if(res!=null && res.has("token") && res.get("ok").getAsBoolean()){
                ClientConfig.token=res.get("token").getAsString();
                ClientConfig.allowChat=false;ClientConfig.allowTelemetry=false;
                ClientConfig.allowWebCasting=false;
                ClientConfig.allowAITelemetry=false;
                ClientConfig.allowMemoryPanel=false;
                ClientConfig.allowGeminiMemory=false;
                ClientConfig.save();reset();
                NexusClientMod.notifyPlayer("Vinculado! Abra F8 > Autorizações e escolha o que deseja ativar.");
            } else {
                NexusClientMod.notifyPlayer("Falha no pareamento: "+errorText(res));
            }
        })).exceptionally(err -> {mc.execute(() ->
            NexusClientMod.notifyPlayer("Não foi possível alcançar o painel HTTPS. Verifique sua conexão."));
            return null;});
    }

    /** Owner-requested disconnect. Keep all recorded memories; revoke active privileges. */
    static void unpair(){
        NexusPermissions.off();
        NexusSpeaker.stop();
        NexusPrivateMind.resetSession();
        ClientConfig.token="";
        ClientConfig.save();
        reset();
        NexusClientMod.notifyPlayer(
            "Nexus desconectado. Autorizações revogadas; memórias preservadas.");
    }

    static void tick() {
        Minecraft mc=Minecraft.getInstance();
        if(mc.player==null || mc.getConnection()==null){
            previousHealth=Float.NaN;previousPlayer="";previousEffects="";
            NexusMind.resetSession();COMBAT_ALERTS.reset();NexusHearing.resetSession();return;
        }
        ++ticks;
        if(ticks%5==0)NexusArcaneSensor.sample(mc.player);
        // Local combat HUD must work independently of remote telemetry, chat and Gemini.
        if(ticks%10==0)sendTelemetry(mc.player);
        if(ticks%60!=0)return;
        NexusMind.sample(mc.player);
        NexusPrivateMind.observe(mc.player);
        if(ClientConfig.token.isEmpty())return;
        if(ticks%180==0)sendAlertState();
        if(ticks%120==0&&ClientConfig.allowTelemetry&&ClientConfig.allowAITelemetry)
            sendAITelemetry();
        if(ticks%180==0)sendEquippedSpells();
        if(ticks%120==0)sendHearingState();
        if(POLLING.compareAndSet(false,true)){
            get("/api/client/poll",true).thenAccept(reply -> {
                if(reply!=null && reply.has("jobs")){
                    JsonArray jobs=reply.getAsJsonArray("jobs");
                    mc.execute(() -> {
                        for(var e:jobs){
                            try{
                                JsonObject j=e.getAsJsonObject();
                                execute(j);
                            }catch(Exception exception){
                                NexusClientMod.notifyPlayer("Erro na ação remota: "+exception.getMessage());
                            }
                        }
                    });
                }
            }).exceptionally(err -> null).whenComplete((value,err) -> POLLING.set(false));
        }
        if(ClientConfig.allowTelemetry){
            if(NexusVitals.isConfigured()){
                post("/api/client/monitor/state",NexusVitals.snapshot(),true).exceptionally(err -> null);
            }
            // Envio de contexto de personagem somente quando observação E
            // telemetria foram autorizadas pelo jogador, a cada ~30 segundos.
            if(ClientConfig.allowMind && ticks%600==0){
                post("/api/client/mind",NexusMind.snapshot(),true).exceptionally(err -> null);
            }
        }
    }

    private static void sendTelemetry(Player player){
        String name=player.getGameProfile().getName();
        float hp=player.getHealth();
        String effects=player.getActiveEffects().stream()
            .map(MobEffectInstance::getDescriptionId)
            .sorted().collect(Collectors.joining(","));
        if(!name.equals(previousPlayer)){
            previousPlayer=name;previousHealth=Float.NaN;previousEffects="";COMBAT_ALERTS.reset();
        }
        if(Float.isNaN(previousHealth)){
            event("health",name,0,hp,"Primeira leitura do cliente");
        }else if(previousHealth>0 && hp<=0){
            observeCombat("death",0,hp,player,name);
            event("death",name,0,0,"Morte detectada no cliente");
        }else if(previousHealth<=0 && hp>0){
            observeCombat("respawn",0,hp,player,name);
            event("respawn",name,0,hp,"Renascimento detectado no cliente");
        }else if(hp<previousHealth-.1f){
            float damage=previousHealth-hp;
            observeCombat("damage",damage,hp,player,name);
            event("damage",name,damage,hp,"Dano observado no cliente");
        }else if(hp>previousHealth+.1f){
            float healed=hp-previousHealth;
            observeCombat("heal",healed,hp,player,name);
            event("heal",name,healed,hp,"Regeneração observada no cliente");
        }
        if(!effects.equals(previousEffects)){
            event("effect",name,0,hp,effects.isEmpty()?"Nenhum efeito ativo":effects);
        }
        previousHealth=hp;previousEffects=effects;
    }

    private static void observeCombat(String type,float amount,float hp,Player player,String name){
        NexusPrivateMind.noticeCombat(type,hp/Math.max(1,player.getMaxHealth()));
        double before=NexusVitals.integrity();
        NexusVitals.record(type,amount,name);
        double after=NexusVitals.integrity();
        long now=System.currentTimeMillis();
        NexusCombatAlerts.Decision alert=COMBAT_ALERTS.observe(
            type,amount,hp,player.getMaxHealth(),before,after,
            NexusMind.stageIndex(),NexusVitals.isEnabled(),now,
            NexusAlertSettings::allows);
        if(alert!=null&&announceAlert(alert.message,alert.kind)){
            COMBAT_ALERTS.delivered(alert,now,NexusAlertSettings.cooldownMillis());
        }
    }

    private static void event(String type,String name,float amount,float health,String note){
        JsonObject data=new JsonObject();
        data.addProperty("type",type);data.addProperty("player",name);
        data.addProperty("health",health);data.addProperty("amount",amount);
        data.addProperty("note",note.substring(0,Math.min(note.length(),140)));
        if(ClientConfig.allowTelemetry&&!ClientConfig.token.isEmpty())
            post("/api/client/telemetry",data,true).exceptionally(err -> null);
    }

    /** Historical compatibility only. Audio is never sent over HTTPS. */
    static void transcribeHearing(long clipId,String speaker,byte[] wav,List<String> allowedPlayers){
        NexusHearing.onTranscriptionError(clipId,
            "A transcrição de voz foi removida do Nexus.",false);
    }

    static void replyHearing(String speaker,String utterance,List<String> memories){
        NexusHearing.onReplyError("A resposta por audição foi removida do Nexus.");
    }

    static void synthesizeNexus(String text,int stage,String voice){
        if(ClientConfig.token.isEmpty()){
            NexusSpeaker.failed("Pareamento HTTPS necessário.");
            return;
        }
        JsonObject data=new JsonObject();
        data.addProperty("text",text);
        data.addProperty("stage",stage);
        data.addProperty("voice",voice);
        post("/api/client/tts",data,true,Duration.ofSeconds(48))
            .thenAccept(NexusSpeaker::accept)
            .exceptionally(error -> {NexusSpeaker.failed("Serviço de voz indisponível.");return null;});
    }

    static void askPrivateNexus(String text,JsonArray history,JsonObject traits,String stance,JsonArray ownerMemories){
        JsonObject request=new JsonObject();
        request.addProperty("consent",true);
        request.addProperty("question",text);
        request.add("history",history);
        request.add("traits",traits);
        request.addProperty("stance",stance);
        request.add("ownerMemories",ownerMemories);
        Minecraft mc=Minecraft.getInstance();
        post("/api/client/private/reply",request,true,Duration.ofSeconds(40))
            .thenAccept(result->mc.execute(()->{
                if(result!=null&&result.has("ok")&&result.get("ok").getAsBoolean()&&result.has("reply"))
                    NexusPrivateMind.answered(result.get("reply").getAsString());
                else NexusPrivateMind.failed(errorText(result));
            }))
            .exceptionally(error->{
                mc.execute(()->NexusPrivateMind.failed("Nexus privado: serviço de IA indisponível."));
                return null;
            });
    }

    /** Legacy compatibility only. Nexus Vision cannot transmit screenshots. */
    static void askArcaneVision(String question,String ignoredImage,long requestId){
        NexusArcaneVision.failed(requestId,
            "Nexus Vision foi removido. Envio de imagens desativado.");
    }

    static void sendHearingState(){
        if(ClientConfig.token.isEmpty())return;
        post("/api/client/hearing/state",NexusHearing.snapshot(),true).exceptionally(err -> null);
    }

    private static void sendAlertState(){
        if(ClientConfig.token.isEmpty())return;
        JsonObject data=NexusAlertSettings.snapshot();
        data.add("history",NexusAlertHistory.snapshot());
        post("/api/client/alerts/state",data,true).exceptionally(err -> null);
    }

    /** Report only equipped spell names and slots to the paired site. No items,
     * inventories, audio, microphone data or server commands are uploaded. */
    static void refreshSpellState(){sendEquippedSpells();}

    static void refreshAITelemetry(){
        if(ClientConfig.token.isBlank())return;
        if(ClientConfig.allowTelemetry&&ClientConfig.allowAITelemetry){
            sendAITelemetry();return;
        }
        JsonObject revoked=new JsonObject();
        revoked.addProperty("schema",1);
        revoked.addProperty("enabled",false);
        post("/api/client/telemetry/snapshot",revoked,true)
            .exceptionally(err -> null);
    }

    private static void sendAITelemetry(){
        Minecraft mc=Minecraft.getInstance();
        if(mc.player==null||mc.getConnection()==null||ClientConfig.token.isBlank()||
            !ClientConfig.allowTelemetry||!ClientConfig.allowAITelemetry)return;
        JsonObject snapshot=NexusTelemetrySnapshot.capture(mc.player);
        post("/api/client/telemetry/snapshot",snapshot,true)
            .exceptionally(err -> null);
    }

    private static void sendEquippedSpells(){
        Minecraft mc=Minecraft.getInstance();
        if(mc.player==null||ClientConfig.token.isBlank())return;
        JsonObject payload=new JsonObject();
        payload.addProperty("authorized",ClientConfig.allowWebCasting);
        JsonArray spells=new JsonArray();
        for(NexusVoiceGrammar.Spell spell:NexusVoiceCasting.equippedSpells(mc.player)
            .stream().limit(32).toList()){
            JsonObject row=new JsonObject();
            row.addProperty("id",spell.id());
            row.addProperty("slot",spell.slot());
            JsonArray names=new JsonArray();
            for(String name:NexusVoiceGrammar.names(spell.id()).stream().limit(8).toList())
                names.add(name);
            row.add("names",names);
            spells.add(row);
        }
        payload.add("spells",spells);
        post("/api/client/spells/state",payload,true).exceptionally(ex -> null);
    }

    private static void execute(JsonObject job){
        String id=job.get("id").getAsString(),kind=job.get("type").getAsString();
        JsonObject payload=job.getAsJsonObject("payload");
        String output="";String error="";boolean success=false;
        JsonArray memoryContext=null;
        int memoryTotal=-1;
        try{
            if("chat".equals(kind)){
                output=chat(payload.get("message").getAsString(),
                    payload.has("channel")?payload.get("channel").getAsString():"local",
                    payload.has("command")?payload.get("command").getAsString():"",
                    payload.has("format")?payload.get("format").getAsString():"&6&l",
                    payload.has("bodyFormat")?payload.get("bodyFormat").getAsString():"",true);success=true;
            }else if("chat_settings".equals(kind)){
                NexusAutoChatRouting.configure(payload);
                output="Canal de mensagens automáticas salvo. "+NexusAutoChatRouting.status();
                success=true;
            }else if("memory_lookup".equals(kind)){
                // The owner must explicitly permit this in their own client.
                // No file or complete memory database is transmitted.
                memoryContext=new JsonArray();
                if(ClientConfig.allowGeminiMemory&&ClientConfig.allowChat){
                    String question=payload.has("question")?
                        payload.get("question").getAsString():"";
                    for(NexusOwnerMemories.Memory note:NexusOwnerMemories.relevant(question,6)){
                        JsonObject item=new JsonObject();
                        item.addProperty("topic",note.topic);
                        item.addProperty("text",note.text);
                        memoryContext.add(item);
                    }
                    output="Consulta de memórias autorizada: "+memoryContext.size()+" lembranças relevantes.";
                }else output="Memórias privadas: Gemini sem autorização de consulta.";
                success=true;
            }else if("owner_memory_list".equals(kind)){
                if(!ClientConfig.allowMemoryPanel)
                    throw new IllegalStateException("Autorize o editor em /nexusclient memory panel on.");
                int offset=payload.has("offset")?payload.get("offset").getAsInt():0;
                int limit=payload.has("limit")?payload.get("limit").getAsInt():40;
                if(offset<0||offset>200||limit<1||limit>40)
                    throw new IllegalArgumentException("Página de memórias inválida.");
                var notes=NexusOwnerMemories.list();
                memoryContext=new JsonArray();
                for(var note:notes.stream().skip(offset).limit(limit).toList()){
                    JsonObject item=new JsonObject();
                    item.addProperty("id",note.id);
                    item.addProperty("topic",note.topic);
                    item.addProperty("text",note.text);
                    item.addProperty("updatedAt",note.updatedAt);
                    memoryContext.add(item);
                }
                memoryTotal=notes.size();
                output="Consulta autorizada de "+memoryContext.size()+" memórias.";
                success=true;
            }else if("owner_memory_edit".equals(kind)){
                if(!ClientConfig.allowMemoryPanel)
                    throw new IllegalStateException("Autorize o editor em /nexusclient memory panel on.");
                String actionName=payload.get("action").getAsString();
                if("save".equals(actionName)){
                    var saved=NexusOwnerMemories.save(payload.get("id").getAsLong(),
                        payload.get("topic").getAsString(),payload.get("text").getAsString());
                    output="Memória #"+saved.id+" salva no Minecraft.";
                }else if("delete".equals(actionName)){
                    NexusOwnerMemories.delete(payload.get("id").getAsLong());
                    output="Memória apagada do arquivo local.";
                }else throw new IllegalArgumentException("Ação de memória não reconhecida.");
                success=true;
            }else if("mind_settings".equals(kind)){
                NexusSocial.configure(payload.getAsJsonObject("social"));
                NexusSpeaker.configure(payload.getAsJsonObject("speaker"));
                sendHearingState();
                output="Nexus Mind 2.0 configurado localmente.";
                success=true;
            }else if("mind_memory".equals(kind)){
                String actionName=payload.get("action").getAsString();
                if("delete".equals(actionName)){
                    NexusSocial.deleteFact(payload.get("id").getAsLong());
                    output="Lembrança semântica apagada.";
                }else if("correct".equals(actionName)){
                    NexusSocial.correctFact(payload.get("id").getAsLong(),payload.get("text").getAsString());
                    output="Lembrança corrigida no Nexus.";
                }else if("forget_player".equals(actionName)){
                    String who=payload.get("player").getAsString();
                    long removed=NexusHearing.forgetSpeaker(who);
                    output=removed+" transcrições e vínculos apagados de "+who+".";
                }else if("clear".equals(actionName)&&payload.has("confirm")&&payload.get("confirm").getAsBoolean()){
                    NexusHearing.clearMemory();
                    output="Todas as memórias sociais e transcrições apagadas.";
                }else throw new IllegalArgumentException("Comando de memória não autorizado.");
                sendHearingState();
                success=true;
            }else if("arcane_settings".equals(kind)){
                throw new IllegalStateException("Detecção de magia removida do Nexus Client.");
            }else if("hearing_settings".equals(kind)){
                throw new IllegalStateException("Audição removida do Nexus Client.");
            }else if("alerts_settings".equals(kind)){
                NexusAlertSettings.configure(payload);
                sendAlertState();
                output="Alertas atualizados e salvos no Nexus Client.";
                success=true;
            }else if("monitor_settings".equals(kind)){
                Minecraft mc=Minecraft.getInstance();
                if(mc.player==null)throw new IllegalStateException("Entre no mundo para configurar o monitor.");
                output=NexusVitals.configure(payload,mc.player.getGameProfile().getName());
                success=true;
            }else if("voice_cast".equals(kind)){
                if(COMPLETED_WEB_CASTS.contains(id)){
                    output="Conjuração já solicitada; reenvio ignorado.";
                }else{
                    output=NexusVoiceCasting.castFromPanel(
                        payload.get("phrase").getAsString());
                    COMPLETED_WEB_CASTS.add(id);
                    if(COMPLETED_WEB_CASTS.size()>96)
                        COMPLETED_WEB_CASTS.remove(COMPLETED_WEB_CASTS.iterator().next());
                }
                success=true;
            }else if("action".equals(kind)){
                output=action(payload.get("action").getAsString(),
                    payload.has("form")?payload.get("form").getAsString():"");success=true;
            }else error="Tipo de ação não autorizado.";
        }catch(Exception ex){error=ex.getMessage()==null?"Ação não executada.":ex.getMessage();}
        JsonObject ack=new JsonObject();
        ack.addProperty("id",id);ack.addProperty("success",success);
        ack.addProperty("output",output);ack.addProperty("error",error);
        if(memoryContext!=null)ack.add("memories",memoryContext);
        if(memoryTotal>=0)ack.addProperty("total",memoryTotal);
        post("/api/client/ack",ack,true).exceptionally(err -> null);
    }

    static boolean announceAlert(String text,String kind){
        if(!NexusAlertSettings.allows(kind)||text==null||text.isBlank())return false;
        boolean delivered=false;
        if(NexusAlertSettings.displayHud(kind))
            delivered=NexusCombatHud.show(kind,text);
        if(NexusAlertSettings.displayChat(kind))
            delivered=speak(text,kind)||delivered;
        return delivered;
    }
    static boolean speak(String text){return speak(text,"mind");}
    static boolean speak(String text,String kind) {
        if(!NexusAlertSettings.displayChat(kind))return false;
        if(NexusPrivateMind.routePrivate(kind,text))return true;
        if(!ClientConfig.allowMind||!ClientConfig.allowAutonomy||
            !ClientConfig.allowChat)return false;
        NexusAutoChatRouting.Route destination=NexusAutoChatRouting.route();
        if(!destination.announce())return false;
        String safe=text==null?"":text.replaceAll("[\\p{Cntrl}]"," ").trim();
        if(safe.isBlank())return false;
        try{
            String root=NexusChatChannelPolicy.root(destination.channel(),destination.command());
            String style=NexusChatChannelPolicy.format(destination.channel(),destination.format());
            String body=NexusChatChannelPolicy.format(destination.channel(),destination.bodyFormat());
            int overhead=(root.isEmpty()?0:root.length()+1)+
                "[Nexus Aterna] ".length()+style.length()+
                (body.isEmpty()?0:2+body.length());
            int budget=Math.min(205,256-overhead);
            if(budget<24)return false;
            if(safe.length()>budget){
                int cut=safe.lastIndexOf(' ',budget-1);
                safe=safe.substring(0,cut>Math.max(10,budget/2)?cut:budget-1).trim()+"…";
            }
            chat("[Nexus Aterna] "+safe,destination.channel(),
                destination.command(),style,body,false);
            NexusAlertHistory.record(kind,safe);
            NexusSpeaker.onSpeech(safe,NexusMind.stageIndex());
            if(!ClientConfig.token.isEmpty())sendAlertState();
            return true;
        }catch(IllegalArgumentException|IllegalStateException error){return false;}
    }

    private static String chat(String message,String channel,String command,String format){
        return chat(message,channel,command,format,true);
    }

    private static String chat(String message,String channel,String command,String format,boolean announce){
        return chat(message,channel,command,format,"",announce);
    }

    private static String chat(String message,String channel,String command,String format,
                               String bodyFormat,boolean announce){
        Minecraft mc=Minecraft.getInstance();
        if(!ClientConfig.allowChat)
            throw new IllegalStateException("Chat remoto não autorizado. Use /nexusclient chat on.");
        if(mc.player==null||mc.getConnection()==null)
            throw new IllegalStateException("Você precisa estar conectado a um mundo.");
        message=message.replaceAll("[\\p{Cntrl}]", " ").trim();
        if(message.isEmpty()||message.length()>230||message.startsWith("/"))
            throw new IllegalArgumentException("Mensagem inválida ou comando bloqueado.");
        long now=System.currentTimeMillis();
        if(now-lastChatAt<4500)
            throw new IllegalStateException("Proteção contra spam. Aguarde alguns segundos.");
        // Static owner-configured chat prefix. No arbitrary command text
        // can be injected from the Gemini response or from chat messages.
        final String root=NexusChatChannelPolicy.root(channel,command);
        final String style=NexusChatChannelPolicy.format(channel,format);
        final String bodyStyle=NexusChatChannelPolicy.format(channel,bodyFormat);
        String transmittedMessage=NexusChatChannelPolicy.decorate(message,style,bodyStyle);
        final String packetText=root.isEmpty()?transmittedMessage:root+" "+transmittedMessage;
        if(packetText.length()>256)
            throw new IllegalArgumentException(
                "Mensagem e comando excedem 256 caracteres. Encurte o texto.");
        lastChatAt=now;
        if(root.isEmpty()){
            mc.getConnection().sendChat(packetText);
        }else{
            // Use Minecraft's own client command API. Never fake T or keyboard input.
            // sendCommand takes the command without the leading slash.
            mc.getConnection().sendCommand(packetText);
        }
        if(announce)NexusClientMod.notifyPlayer(root.isEmpty()?
            "Mensagem solicitada no chat global (confirme no servidor).":
            "Mensagem solicitada via /"+root+" (confirme no servidor).");
        return "Solicitação enviada como "+mc.player.getGameProfile().getName()+
               (root.isEmpty()?" no chat global.":" pelo canal /"+root+".")+
               " A aceitação depende do servidor.";
    }

    private static String action(String kind,String form){
        Minecraft mc=Minecraft.getInstance();
        if(mc.player==null||mc.level==null)throw new IllegalStateException("Nenhum mundo aberto.");
        if(!List.of("integrar","desintegrar","remodelar","reparar","ritual","emote","emergencia").contains(kind))
            throw new IllegalArgumentException("Ação não autorizada.");
        String text=switch(kind){
            case "integrar" -> "As placas do Nexus se integram ao braço direito.";
            case "desintegrar" -> "As placas arcanas se dispersam.";
            case "remodelar" -> "Armadura remodelada: "+form.replaceAll("[^\\p{L}\\p{N} _-]","");
            case "reparar" -> "Pulso restaurador liberado.";
            case "ritual" -> "Canalização ritualística iniciada.";
            case "emote" -> "Emote solicitado. Vincule seu mod de emotes para uma animação real.";
            default -> "Protocolo de emergência ativado.";
        };
        NexusClientMod.notifyPlayer(text);
        // Particle projection exists only on this client, never modifies blocks
        // or other players and does not claim to animate Armourer's Workshop models.
        for(int i=0;i<22;i++){
            double angle=(Math.PI*2*i)/22d;
            double radius=.55+((i%4)*.12);
            mc.level.addParticle(ParticleTypes.ENCHANT,
                mc.player.getX()+Math.cos(angle)*radius,
                mc.player.getY()+.4+(i%8)*.18,
                mc.player.getZ()+Math.sin(angle)*radius,
                0,.03,0);
        }
        return "Efeito local: "+kind;
    }

    private static java.util.concurrent.CompletableFuture<JsonObject> get(String path,boolean auth){
        HttpRequest.Builder builder=HttpRequest.newBuilder(URI.create(ClientConfig.url+path))
            .timeout(Duration.ofSeconds(8)).GET();
        if(auth)builder.header("X-Nexus-Client",ClientConfig.token);
        return HTTP.sendAsync(builder.build(),HttpResponse.BodyHandlers.ofString())
            .thenApply(ClientLink::parse);
    }

    private static java.util.concurrent.CompletableFuture<JsonObject> post(String path,JsonObject data,boolean auth){
        return post(path,data,auth,Duration.ofSeconds(8));
    }
    private static java.util.concurrent.CompletableFuture<JsonObject> post(
        String path,JsonObject data,boolean auth,Duration timeout){
        HttpRequest.Builder builder=HttpRequest.newBuilder(URI.create(ClientConfig.url+path))
            .timeout(timeout).header("Content-Type","application/json")
            .POST(HttpRequest.BodyPublishers.ofString(JSON.toJson(data)));
        if(auth)builder.header("X-Nexus-Client",ClientConfig.token);
        return HTTP.sendAsync(builder.build(),HttpResponse.BodyHandlers.ofString())
            .thenApply(ClientLink::parse);
    }

    private static JsonObject parse(HttpResponse<String> response){
        try{
            JsonObject parsed=JsonParser.parseString(response.body()).getAsJsonObject();
            if(response.statusCode()==401 && !ClientConfig.token.isEmpty() && !invalidTokenNotice){
                invalidTokenNotice=true;
                Minecraft.getInstance().execute(() ->
                    NexusClientMod.notifyPlayer("Sessão expirada. Gere outro código de pareamento no Nexus RP."));
            }
            return parsed;
        }catch(Exception exception){return new JsonObject();}
    }

    private static String errorText(JsonObject response){
        if(response!=null&&response.has("error"))return response.get("error").getAsString();
        return "código expirado ou resposta inválida.";
    }
}
