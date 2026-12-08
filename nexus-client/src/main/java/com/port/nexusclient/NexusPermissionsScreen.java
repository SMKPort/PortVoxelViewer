package com.port.nexusclient;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/**
 * The single in-game control center for Nexus permissions and settings.
 * No gameplay chat commands are required to configure any listed feature.
 * A permission is never enabled just by opening this screen.
 */
final class NexusPermissionsScreen extends Screen {
    private static final int GOLD=NexusMenuTheme.GOLD;
    private static final int WHITE=NexusMenuTheme.WHITE;
    private static final int MUTED=NexusMenuTheme.SOFT;
    private static final int RED=NexusMenuTheme.RED;
    private static final int GREEN=NexusMenuTheme.GREEN;
    private enum Tab { GERAL, IA, COMBATE, MEMORIAS, FERRAMENTAS }
    private record Entry(String id,String title,boolean permission){
        static Entry toggle(String id,String title){return new Entry(id,title,true);}
        static Entry link(String id,String title){return new Entry(id,title,false);}
    }
    private static final Entry[] GENERAL={
        Entry.toggle("chat","Chat do Nexus"),
        Entry.toggle("telemetry","Telemetria do jogo"),
        Entry.toggle("mind","Nexus Mind"),
        Entry.toggle("autonomy","Autonomia narrativa"),
        Entry.toggle("private","Canal privado"),
        Entry.toggle("privateProactive","Iniciativa privada"),
        Entry.link("pair","Pareamento Render"),
        Entry.link("privateScreen","Abrir canal privado"),
        Entry.link("status","Ver situação da conexão"),
        Entry.link("disconnect","Desconectar Nexus")
    };
    private static final Entry[] AI={
        Entry.toggle("aiTelemetry","IA lê telemetria"),
        Entry.toggle("geminiMemory","IA lê memórias"),
        Entry.toggle("memoryPanel","Memórias pelo site"),
        Entry.toggle("privateMemory","Memória privada"),
        Entry.toggle("share","Compartilhar diário"),
        Entry.toggle("speaker","Voz local do Nexus"),
        Entry.link("memoryScreen","Editar memórias"),
        Entry.link("pair","Vincular site / Render")
    };
    private static final Entry[] COMBAT={
        Entry.toggle("combatHud","HUD de combate"),
        Entry.toggle("magic","Leituras mágicas"),
        Entry.toggle("voiceCasting","VoiceCast offline"),
        Entry.toggle("autoHeal","Cura automática"),
        Entry.toggle("autoMana","Mana baixa automática"),
        Entry.toggle("awakeningProtect","Proteção crítica"),
        Entry.toggle("awakeningWarn","Avisos de combate"),
        Entry.toggle("awakeningDiary","Diário de combate"),
        Entry.link("autoManaScreen","Configurar mana baixa"),
        Entry.link("protocols","Protocolos de combate"),
        Entry.link("blessing","Manutenção de magias"),
        Entry.link("healMinus","Cura: reduzir limite"),
        Entry.link("healPlus","Cura: aumentar limite"),
        Entry.link("awakening","Configurar proteção"),
        Entry.link("hud","Editar HUD"),
        Entry.link("microphone","Configurar microfone")
    };
    private static final Entry[] MEMORIES={
        Entry.toggle("memoryPanel","Editor do site"),
        Entry.toggle("geminiMemory","Memórias para IA"),
        Entry.toggle("privateMemory","Guardar conversas"),
        Entry.toggle("privateFreedom","Livre-arbítrio RP"),
        Entry.toggle("diary","Diário social"),
        Entry.toggle("protection","Proteção social"),
        Entry.toggle("share","Compartilhar no painel"),
        Entry.link("memoryScreen","Memórias manuais"),
        Entry.link("privateScreen","Canal privado"),
        Entry.link("pair","Vincular ao site")
    };
    private static final Entry[] TOOLS={
        Entry.link("pair","Parear / desconectar"),
        Entry.link("status","Status da conexão"),
        Entry.link("microphone","Escolher microfone"),
        Entry.link("voiceLanguage","Idioma do VoiceCast"),
        Entry.link("installVosk","Instalar modelo Vosk"),
        Entry.toggle("voiceCasting","Ativar VoiceCast"),
        Entry.link("travel","Waystones / viagem"),
        Entry.link("hud","Editor de HUD"),
        Entry.link("protocols","Protocolos de combate"),
        Entry.link("blessing","Manutenção mágica"),
        Entry.link("autoManaScreen","Mana baixa"),
        Entry.link("awakening","Nexus Awakening"),
        Entry.link("memoryScreen","Memórias do Port"),
        Entry.link("privateScreen","Canal privado")
    };

    private final Screen parent;
    private Tab tab;
    private int page;
    private String message="Selecione a autorização ou abra um painel.";
    private String confirmation="";
    private long confirmUntil;

    NexusPermissionsScreen(){this(null);}
    NexusPermissionsScreen(Screen parent){
        super(Component.literal("Nexus Aterna | Central de Autorizações"));
        this.parent=parent;
        this.tab=Tab.GERAL;
    }
    private NexusPermissionsScreen(Screen parent,Tab tab,int page,String message){
        this(parent);this.tab=tab;this.page=page;this.message=message;
    }
    private int panelW(){return Math.min(670,width-16);}
    private int left(){return (width-panelW())/2;}
    private Entry[] entries(){return switch(tab){
        case GERAL -> GENERAL;
        case IA -> AI;
        case COMBATE -> COMBAT;
        case MEMORIAS -> MEMORIES;
        case FERRAMENTAS -> TOOLS;
    };}
    private int rows(){return Math.max(1,Math.min(8,(height-150)/28));}
    private int capacity(){return 2*rows();}
    private int pages(){return Math.max(1,(entries().length+capacity()-1)/capacity());}
    private void show(String report){
        minecraft.setScreen(new NexusPermissionsScreen(parent,tab,page,report));
    }
    @Override protected void init(){
        int x=left(),w=panelW();
        int tabW=(w-12)/Tab.values().length;
        String[] tabs={"GERAL","IA","COMBATE","MEMÓRIAS","FERRAM."};
        for(int i=0;i<tabs.length;i++){
            final Tab destination=Tab.values()[i];
            final int position=i;
            addRenderableWidget(NexusMenuButton.tab(x+5+position*tabW,45,tabW-2,21,
                tabs[i],tab==destination,b->minecraft.setScreen(
                    new NexusPermissionsScreen(parent,destination,0,
                        "Controle as funções por botões, sem comandos de chat."))));
        }
        page=Math.max(0,Math.min(page,pages()-1));
        Entry[] data=entries();
        int half=(w-19)/2;
        for(int i=page*capacity();i<Math.min(data.length,(page+1)*capacity());i++){
            Entry entry=data[i];
            int slot=i-page*capacity(),bx=x+6+(slot%2)*(half+6);
            int by=80+(slot/2)*28;
            addRenderableWidget(NexusMenuButton.tab(bx,by,half,22,
                label(entry,half),entry.permission&&NexusPermissionControls.enabled(entry.id),
                b->{
                    try{
                        if(entry.permission){
                            if(entry.id.equals("share")&&!NexusPermissionControls.enabled("share")){
                                if(!confirm("share",b,
                                    "Compartilhar o diário com o painel? Clique outra vez."))return;
                            }
                            NexusPermissionControls.toggle(entry.id);
                            show(entry.title+": "+(NexusPermissionControls.enabled(entry.id)?
                                "ATIVADO":"DESLIGADO"));
                        }else action(entry.id,b);
                    }catch(Exception exception){
                        message=entry.title+": "+exception.getMessage();
                    }
                }));
        }
        int pager=height-57;
        addRenderableWidget(NexusMenuButton.make(x+6,pager,67,20,"◀ ANTER.",
            b->{if(page>0){page--;show("Página "+(page+1)+" de "+pages());}}));
        addRenderableWidget(NexusMenuButton.make(x+79,pager,67,20,"PRÓX. ▶",
            b->{if(page<pages()-1){page++;show("Página "+(page+1)+" de "+pages());}}));
        int bottom=height-31,third=(w-21)/3;
        addRenderableWidget(NexusMenuButton.make(x+5,bottom,third,21,
            "ATIVAR GERAIS",b->{
                if(!confirm("all",b,"Ativar chat, telemetria e Mind? Clique de novo."))return;
                try{
                    NexusPermissions.all();
                    show("Autorizações gerais ativadas. IA e microfone exigem consentimento separado.");
                }catch(Exception e){message=e.getMessage();}
            }));
        addRenderableWidget(NexusMenuButton.danger(x+9+third,bottom,third,21,
            "DESLIGAR TUDO",b->{
                try{
                    NexusPermissions.off();
                    show("Autorizações revogadas. Memórias preservadas.");
                }catch(Exception e){message=e.getMessage();}
            }));
        addRenderableWidget(NexusMenuButton.make(x+13+third*2,bottom,third,21,
            "VOLTAR",b->onClose()));
    }
    private String label(Entry e,int width){
        if(e.id.equals("voiceLanguage"))
            return NexusMenuTheme.fit("Idioma VoiceCast: "+NexusVoiceCasting.language()
                .toUpperCase(),width-12);
        String label=e.title+(e.permission?
            (NexusPermissionControls.enabled(e.id)?"  [ON]":"  [OFF]"):"");
        return NexusMenuTheme.fit(label,width-12);
    }
    private boolean confirm(String type,Button button,String prompt){
        long now=System.currentTimeMillis();
        if(!type.equals(confirmation)||now>confirmUntil){
            confirmation=type;confirmUntil=now+12000;
            message=prompt;button.setMessage(Component.literal("CONFIRMAR"));return false;
        }
        confirmation="";confirmUntil=0;return true;
    }
    private void action(String id,Button source){
        switch(id){
            case "pair" -> minecraft.setScreen(new NexusPairingScreen(this));
            case "disconnect" -> {
                if(!confirm("disconnect",source,
                    "Desvincular o Nexus do site? Clique novamente."))return;
                ClientLink.unpair();show("Desconectado. Arquivos locais preservados.");
            }
            case "status" -> message=ClientLink.status();
            case "memoryScreen" -> minecraft.setScreen(new NexusMemoryScreen(this));
            case "privateScreen" -> minecraft.setScreen(new NexusPrivateScreen(this));
            case "autoManaScreen" -> minecraft.setScreen(new NexusAutoManaScreen(this));
            case "protocols" -> minecraft.setScreen(new NexusMacroScreen(this));
            case "blessing" -> minecraft.setScreen(new NexusBlessingScreen(this));
            case "awakening" -> minecraft.setScreen(new NexusAwakeningScreen(this));
            case "travel" -> minecraft.setScreen(new NexusTravelScreen(this));
            case "hud" -> minecraft.setScreen(new NexusHudEditorScreen(this));
            case "microphone" -> minecraft.setScreen(new NexusMicrophoneScreen(this));
            case "healMinus","healPlus" -> {
                int diff=id.equals("healPlus")?5:-5;
                int percent=NexusAutoHealPolicy.clampPercent(NexusAutoHeal.threshold()+diff);
                NexusAutoHeal.setThreshold(percent);
                show("Limite da cura automática: "+percent+"% da vida máxima.");
            }
            case "voiceLanguage" -> {
                String current=NexusVoiceCasting.language();
                String next="auto".equals(current)?"pt":"pt".equals(current)?"en":"auto";
                NexusVoiceCasting.setLanguage(next);
                show("VoiceCast: "+next.toUpperCase()+". Reinicie a captura para aplicar.");
            }
            case "installVosk" -> {
                String lang=NexusVoiceModels.nextMissing(NexusVoiceCasting.language());
                message=lang.isBlank()?"Modelos Vosk PT/EN já instalados.":
                    NexusVoiceModels.install(lang)?
                        "Instalando Vosk "+lang.toUpperCase()+" no seu dispositivo.":
                        NexusVoiceModels.status();
            }
            default -> throw new IllegalArgumentException("Ferramenta desconhecida.");
        }
    }
    @Override public void onClose(){
        minecraft.setScreen(parent==null?new NexusHubScreen(null):parent);
    }
    @Override public boolean isPauseScreen(){return false;}
    @Override public void render(GuiGraphics g,int mx,int my,float tick){
        int x=left(),w=panelW();
        NexusMenuTheme.frame(g,x-5,7,w+10,height-14);
        g.drawCenteredString(font,"NEXUS ATERNA / AUTORIZAÇÕES",width/2,17,GOLD);
        g.drawCenteredString(font,NexusMenuTheme.fit(
            NexusPermissionControls.summary(),w-16),width/2,32,MUTED);
        g.drawString(font,NexusMenuTheme.fit(message,w-12),x+6,height-78,
            message.toLowerCase().contains("erro")||
            message.toLowerCase().contains("inválido")?RED:GREEN,false);
        g.drawString(font,tab.name()+"  •  "+(page+1)+"/"+pages()+
            "  |  "+(ClientConfig.token.isBlank()?"RENDER OFF":"RENDER PAREADO"),
            x+152,height-52,WHITE,false);
        super.render(g,mx,my,tick);
    }
}
