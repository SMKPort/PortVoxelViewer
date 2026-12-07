package com.port.nexusclient;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Intentionally truthful: browser-local RP resources are not stored in the mod. */
final class NexusReservoirInfoScreen extends Screen {
    private final Screen parent;
    NexusReservoirInfoScreen(Screen parent){
        super(Component.literal("Nexus Aterna | Reservatórios"));
        this.parent=parent;
    }
    private NexusMenuTheme.Layout layout(){return NexusMenuTheme.layout(width,height);}
    @Override protected void init(){
        var l=layout();
        NexusMenuTheme.navigation(l,"reservatorios",this::addRenderableWidget,minecraft);
        addRenderableWidget(NexusMenuButton.make(l.right()-91,l.bottom()-31,80,20,
            "VOLTAR",b->onClose()));
    }
    @Override public void onClose(){
        minecraft.setScreen(parent==null?new NexusHubScreen(null):parent);
    }
    @Override public boolean isPauseScreen(){return false;}
    @Override public void render(GuiGraphics g,int mx,int my,float partialTick){
        var l=layout();
        NexusMenuTheme.shell(g,l,"RESERVATÓRIOS","RECURSOS NARRATIVOS NO SITE");
        int x=l.mainX(),y=l.bodyY(),w=l.mainWidth(),h=l.bodyHeight();
        NexusMenuTheme.section(g,x,y,w,Math.min(h,145));
        g.drawString(font,"GERENCIAMENTO PELO NAVEGADOR",x+10,y+15,
            NexusMenuTheme.VIOLET,false);
        g.drawString(font,NexusMenuTheme.fit("nexus-aterna-rp.onrender.com",w-20),
            x+10,y+39,NexusMenuTheme.WHITE,false);
        if(h>=100){
            g.drawString(font,NexusMenuTheme.fit("Abra a aba Reservatórios Arcanos para cadastrar",w-20),
                x+10,y+65,NexusMenuTheme.SOFT,false);
            g.drawString(font,NexusMenuTheme.fit("recursos. Use Voz do Nexus no site para pedir ações.",w-20),
                x+10,y+79,NexusMenuTheme.SOFT,false);
        }
        if(h>=150){
            NexusMenuTheme.section(g,x,y+152,w,62);
            g.drawString(font,"DADOS LOCAIS DO NAVEGADOR",x+10,y+161,
                NexusMenuTheme.GOLD,false);
            g.drawString(font,NexusMenuTheme.fit("Os saldos ainda não são espelhados no mod.",w-20),
                x+10,y+179,NexusMenuTheme.SOFT,false);
        }
        super.render(g,mx,my,partialTick);
    }
}
