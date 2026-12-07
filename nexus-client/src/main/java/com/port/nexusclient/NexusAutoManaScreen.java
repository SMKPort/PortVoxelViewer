package com.port.nexusclient;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/** Exactly three owner controls: equipped spell, mana percentage and on/off. */
final class NexusAutoManaScreen extends Screen {
    private final Screen parent;
    private String note="Selecione um feitiço equipado, ajuste o limite e ative.";
    NexusAutoManaScreen(Screen parent){
        super(Component.literal("Nexus Aterna | Mana baixa"));
        this.parent=parent;
    }
    private NexusMenuTheme.Layout layout(){return NexusMenuTheme.layout(width,height);}
    private void toggle(){
        try{
            NexusAutoMana.setEnabled(!NexusAutoMana.enabled());
            note=NexusAutoMana.enabled()?
                "Ativado. O Nexus usa a magia quando a mana estiver baixa.":
                "Desligado. Nenhuma magia será conjurada automaticamente.";
        }catch(Exception e){note=e.getMessage();}
        rebuildWidgets();
    }
    private void adjust(int amount){
        try{
            int n=Math.max(NexusAutoManaPolicy.MIN_PERCENT,
                Math.min(NexusAutoManaPolicy.MAX_PERCENT,
                    NexusAutoMana.threshold()+amount));
            NexusAutoMana.setThreshold(n);
            note="Limite de ativação: "+n+"% da mana máxima.";
        }catch(Exception e){note=e.getMessage();}
        rebuildWidgets();
    }
    @Override protected void init(){
        var l=layout();
        NexusMenuTheme.navigation(l,"automacao",this::addRenderableWidget,minecraft);
        int x=l.mainX(),y=l.bodyY(),w=l.mainWidth(),h=l.bodyHeight();
        addRenderableWidget(NexusMenuButton.tab(x+8,y+28,w-16,25,
            NexusAutoMana.enabled()?"● MANA BAIXA  /  LIGADO":"○ MANA BAIXA  /  DESLIGADO",
            NexusAutoMana.enabled(),b->toggle()));
        int half=(w-25)/2;
        addRenderableWidget(NexusMenuButton.make(x+8,y+79,half,23,
            "− 5%  LIMITE",b->adjust(-5)));
        addRenderableWidget(NexusMenuButton.make(x+16+half,y+79,half,23,
            "+ 5%  LIMITE",b->adjust(5)));
        if(h>=115){
            addRenderableWidget(NexusMenuButton.make(x+8,y+(h<145?103:114),w-16,
                h<145?19:25,
                "✦ SELECIONAR MAGIA EQUIPADA",
                b->minecraft.setScreen(new NexusAutoManaPickerScreen(this))));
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
        NexusMenuTheme.shell(g,l,"AUTOMAÇÃO","MANA BAIXA  /  UM FEITIÇO SELECIONADO");
        int x=l.mainX(),y=l.bodyY(),w=l.mainWidth(),h=l.bodyHeight();
        NexusMenuTheme.section(g,x,y,w,Math.min(h,172));
        g.drawString(font,"RECUPERAÇÃO DE MANA  /  "+(NexusAutoMana.enabled()?"ATIVA":"DESLIGADA"),
            x+8,y+11,NexusAutoMana.enabled()?
                NexusMenuTheme.GREEN:NexusMenuTheme.SOFT,false);
        g.drawString(font,"LIMITE DE ATIVAÇÃO: "+NexusAutoMana.threshold()+"%",
            x+8,y+62,NexusMenuTheme.WHITE,false);
        if(h>=135){
            String spell=NexusAutoMana.spellId();
            g.drawString(font,NexusMenuTheme.fit("FEITIÇO: "+(spell.isBlank()?
                "nenhum selecionado":spell),w-20),
                x+8,y+147,NexusMenuTheme.VIOLET,false);
        }
        if(h>=195){
            double mana=NexusAutoMana.mana(),max=NexusAutoMana.maximum();
            int p=max>0?Math.max(0,Math.min(100,(int)Math.round(100*mana/max))):-1;
            NexusMenuTheme.section(g,x,y+179,w,72);
            g.drawString(font,p<0?"MANA ATUAL: AGUARDANDO LEITURA":
                "MANA ATUAL: "+Math.round(mana)+"/"+Math.round(max)+"  ("+p+"%)",
                x+8,y+191,NexusMenuTheme.GOLD,false);
            NexusMenuTheme.bar(g,x+8,y+210,w-16,8,p<0?0:p/100.0,
                0xFFA77DF2);
            g.drawString(font,NexusMenuTheme.fit(note,w-20),
                x+8,y+229,NexusMenuTheme.SOFT,false);
        }
        super.render(g,mx,my,partialTick);
    }
}
