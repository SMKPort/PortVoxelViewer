package com.port.nexusclient;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import java.util.List;

/**
 * Permissions and real equipped spells for website Voice tab.
 * Browser speech capture stays in the browser, Vosk microphone stays local.
 */
final class NexusVoiceBridgeScreen extends Screen {
    private final Screen parent;
    private String note="O site usa as magias equipadas para conjurações por voz.";
    private int page;
    NexusVoiceBridgeScreen(Screen parent){
        super(Component.literal("Nexus Aterna | Voz do Nexus"));
        this.parent=parent;
    }
    private NexusMenuTheme.Layout layout(){return NexusMenuTheme.layout(width,height);}
    private List<NexusVoiceGrammar.Spell> equipped(){
        return minecraft.player==null?List.of():NexusVoiceCasting.equippedSpells(minecraft.player);
    }
    private int pages(){return Math.max(1,(equipped().size()+3)/4);}
    private void toggleWeb(){
        if(!ClientConfig.allowWebCasting&&ClientConfig.token.isBlank()){
            note="Pareie o mod no site antes de permitir conjuração remota.";
            return;
        }
        ClientConfig.allowWebCasting=!ClientConfig.allowWebCasting;
        ClientLink.refreshSpellState();
        note=ClientConfig.allowWebCasting?
            "Conjuração do site AUTORIZADA nesta sessão. Ative voz no navegador.":
            "Conjuração do site DESLIGADA. VoiceCast offline permanece independente.";
        rebuildWidgets();
    }
    @Override protected void init(){
        var l=layout();
        NexusMenuTheme.navigation(l,"voz",this::addRenderableWidget,minecraft);
        int x=l.mainX(),y=l.bodyY(),w=l.mainWidth(),h=l.bodyHeight();
        addRenderableWidget(NexusMenuButton.tab(x+8,y+30,w-16,26,
            ClientConfig.allowWebCasting?"● CONJURAÇÃO PELO SITE: ON":
                "○ CONJURAÇÃO PELO SITE: OFF",ClientConfig.allowWebCasting,b->toggleWeb()));
        if(h>=130){
            addRenderableWidget(NexusMenuButton.tab(x+8,y+65,(w-25)/2,23,
                NexusVoiceCasting.enabled()?"VOICECAST OFFLINE: ON":"VOICECAST OFFLINE: OFF",
                NexusVoiceCasting.enabled(),b->{
                    NexusVoiceCasting.setEnabled(!NexusVoiceCasting.enabled());
                    note=NexusVoiceCasting.status();
                    rebuildWidgets();
                }));
            addRenderableWidget(NexusMenuButton.make(x+15+(w-25)/2,y+65,(w-25)/2,23,
                "SELECIONAR MICROFONE",b->minecraft.setScreen(new NexusMicrophoneScreen(this))));
        }
        if(h>=200){
            addRenderableWidget(NexusMenuButton.make(x+8,y+141,70,20,"◀ ANTER.",
                b->{if(page>0){page--;rebuildWidgets();}}));
            addRenderableWidget(NexusMenuButton.make(x+86,y+141,70,20,"PRÓX. ▶",
                b->{if(page<pages()-1){page++;rebuildWidgets();}}));
        }
        addRenderableWidget(NexusMenuButton.make(l.right()-91,l.bottom()-31,80,20,
            "VOLTAR",b->onClose()));
    }
    @Override public void onClose(){
        minecraft.setScreen(parent==null?new NexusHubScreen(null):parent);
    }
    @Override public boolean isPauseScreen(){return false;}
    @Override public void render(GuiGraphics g,int mx,int my,float partialTick){
        var l=layout();
        NexusMenuTheme.shell(g,l,"VOZ DO NEXUS",
            "CONJURAÇÃO NO SITE  /  VOICECAST OFFLINE");
        int x=l.mainX(),y=l.bodyY(),w=l.mainWidth(),h=l.bodyHeight();
        NexusMenuTheme.section(g,x,y,w,Math.min(h,97));
        g.drawString(font,"PAREAMENTO "+(ClientConfig.token.isBlank()?"PENDENTE":"CONECTADO"),
            x+8,y+10,ClientConfig.token.isBlank()?NexusMenuTheme.RED:NexusMenuTheme.GREEN,false);
        if(h>=130){
            g.drawString(font,"Nexus Aterna online: use a aba Voz do Nexus no site.",
                x+8,y+103,NexusMenuTheme.SOFT,false);
            g.drawString(font,"Exemplo:  Nexus, Divine Smite   /   Nexus, lance cura",
                x+8,y+115,NexusMenuTheme.VIOLET,false);
        }
        if(h>=200){
            NexusMenuTheme.section(g,x,y+135,w,Math.min(h-135,104));
            List<NexusVoiceGrammar.Spell> list=equipped();
            g.drawString(font,"MAGIAS EQUIPADAS: "+list.size()+"  •  "+
                (page+1)+"/"+pages(),x+164,y+147,NexusMenuTheme.GOLD,false);
            int i=0;
            for(var spell:list.stream().skip(page*4L).limit(4).toList()){
                String alias=NexusVoiceGrammar.names(spell.id()).stream()
                    .findFirst().orElse(spell.id());
                g.drawString(font,NexusMenuTheme.fit("✦ "+alias+
                    "  [slot "+spell.slot()+"]",w-22),
                    x+9,y+168+(i++)*12,NexusMenuTheme.WHITE,false);
            }
            if(list.isEmpty())
                g.drawString(font,"Equipe magias no grimório do Iron's Spells.",
                    x+9,y+176,NexusMenuTheme.SOFT,false);
        }
        if(h>=243)
            g.drawString(font,NexusMenuTheme.fit(note,w-16),x+8,l.bottom()-54,
                NexusMenuTheme.SOFT,false);
        super.render(g,mx,my,partialTick);
    }
}
