package com.port.nexusclient;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Central Iron's Spells screen with actual local shortcuts, no fake spells. */
final class NexusSpellScreen extends Screen {
    private final Screen parent;
    NexusSpellScreen(Screen parent){
        super(Component.literal("Nexus Aterna | Feitiços"));
        this.parent=parent;
    }
    private NexusMenuTheme.Layout layout(){return NexusMenuTheme.layout(width,height);}
    @Override protected void init(){
        var l=layout();
        NexusMenuTheme.navigation(l,"feiticos",this::addRenderableWidget,minecraft);
        int x=l.mainX(),y=l.bodyY(),w=l.mainWidth(),h=l.bodyHeight();
        int half=(w-25)/2;
        addRenderableWidget(NexusMenuButton.make(x+8,y+42,half,27,
            "✦ PROTOCOLOS DE COMBATE",
            b->minecraft.setScreen(new NexusMacroScreen(this))));
        addRenderableWidget(NexusMenuButton.make(x+16+half,y+42,half,27,
            "MAGIAS DE MANUTENÇÃO",
            b->minecraft.setScreen(new NexusBlessingScreen(this))));
        if(h>=130){
            addRenderableWidget(NexusMenuButton.make(x+8,y+86,w-16,26,
                "◉ VOICECAST E TELEMETRIAS",
                b->minecraft.setScreen(new NexusVoiceBridgeScreen(this))));
        }
        if(h>=188){
            addRenderableWidget(NexusMenuButton.make(x+8,y+137,half,24,
                "CONFIGURAR MANA BAIXA",
                b->minecraft.setScreen(new NexusAutoManaScreen(this))));
            addRenderableWidget(NexusMenuButton.make(x+16+half,y+137,half,24,
                "EDITAR HUD DE COMBATE",
                b->minecraft.setScreen(new NexusHudEditorScreen(this))));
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
        NexusMenuTheme.shell(g,l,"FEITIÇOS","IRONS SPELLS / PROTOCOLOS / COMANDOS");
        int x=l.mainX(),y=l.bodyY(),w=l.mainWidth(),h=l.bodyHeight();
        NexusMenuTheme.section(g,x,y,w,Math.min(h,80));
        g.drawString(font,"Feitiços disponíveis no cliente: "+(minecraft.player==null?0:
            NexusVoiceCasting.equippedSpells(minecraft.player).size()),
            x+8,y+12,NexusMenuTheme.VIOLET,false);
        g.drawString(font,"A conjuração usa os slots equipados no Iron's Spells.",
            x+8,y+27,NexusMenuTheme.SOFT,false);
        if(h>=130){
            NexusMenuTheme.section(g,x,y+83,w,50);
            g.drawString(font,"IA: "+(ClientConfig.allowAITelemetry?"TELEMETRIA ATIVA":"SEM TELEMETRIA")+
                "  •  OFFLINE: "+(NexusVoiceCasting.enabled()?"ATIVO":"OFF"),
                x+8,y+121,ClientConfig.allowAITelemetry?
                    NexusMenuTheme.GREEN:NexusMenuTheme.SOFT,false);
        }
        if(h>=188){
            NexusMenuTheme.section(g,x,y+135,w,54);
            g.drawString(font,"AUTOMAÇÃO: "+(NexusAutoMana.enabled()?
                "MANA BAIXA ATIVA":"MANA BAIXA DESATIVADA"),
                x+8,y+169,NexusAutoMana.enabled()?
                    NexusMenuTheme.GREEN:NexusMenuTheme.SOFT,false);
        }
        if(h>=235)
            g.drawString(font,"QuickCast validado pelo servidor. Nenhum comando é gerado pela IA.",
                x+8,y+206,NexusMenuTheme.SOFT,false);
        super.render(g,mx,my,partialTick);
    }
}
