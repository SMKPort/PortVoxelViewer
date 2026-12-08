package com.port.nexusclient;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Main F8 Nexus menu. All displayed state comes from the live local client. */
final class NexusHubScreen extends Screen {
    private final Screen parent;
    NexusHubScreen(Screen parent){
        super(Component.literal("Nexus Aterna | Central"));
        this.parent=parent;
    }
    private NexusMenuTheme.Layout layout(){return NexusMenuTheme.layout(width,height);}
    @Override protected void init(){
        var l=layout();
        NexusMenuTheme.navigation(l,"inicio",this::addRenderableWidget,minecraft);
        int x=l.mainX(),y=l.bodyY(),w=l.mainWidth(),h=l.bodyHeight();
        if(l.compact()){
            int step=Math.max(22,Math.min(39,(h-5)/3));
            addRenderableWidget(NexusMenuButton.make(x+8,y+7,w-16,step-4,
                "◉  VOZ DO NEXUS   /   SPELLCAST",b->NexusMenuTheme.open(minecraft,"voz")));
            addRenderableWidget(NexusMenuButton.make(x+8,y+7+step,w-16,step-4,
                "✦  FEITIÇOS   /   PROTOCOLOS",b->NexusMenuTheme.open(minecraft,"feiticos")));
            addRenderableWidget(NexusMenuButton.make(x+8,y+7+2*step,w-16,step-4,
                "⚡  AUTOMAÇÃO   /   MANA BAIXA",b->NexusMenuTheme.open(minecraft,"automacao")));
        }else{
            int gap=9,tile=(w-2*gap)/3;
            addRenderableWidget(NexusMenuButton.make(x+9,y+142,tile-18,27,
                "ABRIR VOZ",b->NexusMenuTheme.open(minecraft,"voz")));
            addRenderableWidget(NexusMenuButton.make(x+tile+gap+9,y+142,tile-18,27,
                "FEITIÇOS",b->NexusMenuTheme.open(minecraft,"feiticos")));
            addRenderableWidget(NexusMenuButton.make(x+2*(tile+gap)+9,y+142,
                Math.max(50,w-2*(tile+gap)-18),27,
                "AUTOMAÇÃO",b->NexusMenuTheme.open(minecraft,"automacao")));
            if(h>=228){
                addRenderableWidget(NexusMenuButton.make(x+7,y+195,(w-21)/2,24,
                    "EDITAR HUD  (F7)",b->minecraft.setScreen(new NexusHudEditorScreen(this))));
                addRenderableWidget(NexusMenuButton.make(x+14+(w-21)/2,y+195,
                    (w-21)/2,24,
                    "AUTORIZAÇÕES",b->NexusMenuTheme.open(minecraft,"ajustes")));
            }
        }
        addRenderableWidget(NexusMenuButton.make(l.right()-91,l.bottom()-31,80,20,
            "FECHAR",b->onClose()));
    }
    @Override public boolean isPauseScreen(){return false;}
    @Override public void onClose(){minecraft.setScreen(parent);}
    @Override public void render(GuiGraphics g,int mx,int my,float partialTick){
        var l=layout();
        NexusMenuTheme.shell(g,l,"NEXUS ATERNA RP","CENTRAL ARCANA  /  CONTROLE LOCAL");
        int x=l.mainX(),y=l.bodyY(),w=l.mainWidth(),h=l.bodyHeight();
        if(l.compact()){
            NexusMenuTheme.section(g,x,y,w,Math.min(h,145));
        }else{
            int gap=9,tile=(w-2*gap)/3;
            tile(g,x,y,tile,180,"◉","VOZ DO NEXUS",
                "Converse pelo site e",
                "consulte telemetrias reais.");
            tile(g,x+tile+gap,y,tile,180,"✦","FEITIÇOS",
                "Iron's Spells, protocolos",
                "e conjuração offline.");
            tile(g,x+2*(tile+gap),y,w-2*(tile+gap),180,"⚡","AUTOMAÇÃO",
                "Gatilho de mana baixa",
                "e proteção do jogador.");
            if(h>=228){
                NexusMenuTheme.section(g,x,y+188,w,40);
                g.drawString(font,"PAREAMENTO  "+(ClientConfig.token.isBlank()?"PENDENTE":"CONECTADO"),
                    x+9,y+181+14,ClientConfig.token.isBlank()?
                        NexusMenuTheme.RED:NexusMenuTheme.GREEN,false);
                g.drawString(font,"VOICECAST OFFLINE  "+
                    (NexusVoiceCasting.enabled()?"ATIVO":"DESLIGADO"),
                    x+w/2,y+181+14,NexusMenuTheme.SOFT,false);
            }
        }
        super.render(g,mx,my,partialTick);
    }
    private void tile(GuiGraphics g,int x,int y,int w,int h,String icon,String name,
        String description1,String description2){
        NexusMenuTheme.section(g,x,y,w,h);
        g.drawCenteredString(font,icon,x+w/2,y+17,NexusMenuTheme.VIOLET);
        g.drawCenteredString(font,NexusMenuTheme.fit(name,w-8),
            x+w/2,y+52,NexusMenuTheme.WHITE);
        g.drawCenteredString(font,NexusMenuTheme.fit(description1,w-9),
            x+w/2,y+79,NexusMenuTheme.SOFT);
        g.drawCenteredString(font,NexusMenuTheme.fit(description2,w-9),
            x+w/2,y+91,NexusMenuTheme.SOFT);
    }
}
