package com.port.nexusclient;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import java.util.List;

/** Scroll-free, paginated picker for actual currently equipped spells. */
final class NexusAutoManaPickerScreen extends Screen {
    private final Screen parent;
    private int page;
    private String note="Selecione uma magia equipada. Depois ative o protocolo.";
    NexusAutoManaPickerScreen(Screen parent){
        super(Component.literal("Nexus Aterna | Selecionar magia da mana"));
        this.parent=parent;
    }
    private NexusMenuTheme.Layout layout(){return NexusMenuTheme.layout(width,height);}
    private List<String> options(){return NexusAutoMana.candidates();}
    private int rows(){return Math.max(1,Math.min(7,(layout().bodyHeight()-70)/28));}
    private int pages(){return Math.max(1,(options().size()+rows()-1)/rows());}
    @Override protected void init(){
        var l=layout();
        NexusMenuTheme.navigation(l,"automacao",this::addRenderableWidget,minecraft);
        int x=l.mainX(),y=l.bodyY(),w=l.mainWidth();
        page=Math.min(page,pages()-1);
        List<String> spells=options();
        for(int i=page*rows();i<Math.min(spells.size(),(page+1)*rows());i++){
            String id=spells.get(i);
            String human=id.substring(id.indexOf(':')+1).replace('_',' ').replace('-',' ');
            String label=(id.equals(NexusAutoMana.spellId())?"✓  ":"✦  ")+human;
            int by=y+33+(i-page*rows())*28;
            addRenderableWidget(NexusMenuButton.tab(x+8,by,w-16,23,
                NexusMenuTheme.fit(label,w-34),id.equals(NexusAutoMana.spellId()),b->{
                    try{
                        NexusAutoMana.selectSpell(id);
                        minecraft.setScreen(parent);
                    }catch(Exception ex){note=ex.getMessage();}
                }));
        }
        int foot=l.bottom()-55;
        addRenderableWidget(NexusMenuButton.make(x+8,foot,60,19,"◀ VOLTAR",
            b->{if(page>0){page--;rebuildWidgets();}}));
        addRenderableWidget(NexusMenuButton.make(x+75,foot,62,19,"PRÓX. ▶",
            b->{if(page<pages()-1){page++;rebuildWidgets();}}));
        addRenderableWidget(NexusMenuButton.make(l.right()-91,l.bottom()-31,80,20,
            "CONCLUÍDO",b->onClose()));
    }
    @Override public void onClose(){
        minecraft.setScreen(parent==null?new NexusAutoManaScreen(null):parent);
    }
    @Override public boolean isPauseScreen(){return false;}
    @Override public void render(GuiGraphics g,int mx,int my,float partialTick){
        var l=layout();
        NexusMenuTheme.shell(g,l,"ESCOLHER FEITIÇO",
            "APENAS MAGIAS EQUIPADAS NO IRON'S SPELLS");
        int x=l.mainX(),y=l.bodyY(),w=l.mainWidth(),h=l.bodyHeight();
        NexusMenuTheme.section(g,x,y,w,Math.min(h,25+rows()*28));
        g.drawString(font,"MAGIAS ENCONTRADAS: "+options().size()+
            "    |    PÁGINA "+(page+1)+"/"+pages(),
            x+8,y+12,NexusMenuTheme.GOLD,false);
        if(options().isEmpty())
            g.drawString(font,"Equipe uma magia no grimório do Iron's Spells.",
                x+8,y+44,NexusMenuTheme.SOFT,false);
        if(h>=185)
            g.drawString(font,NexusMenuTheme.fit(note,w-16),x+8,l.bottom()-72,
                NexusMenuTheme.SOFT,false);
        super.render(g,mx,my,partialTick);
    }
}
