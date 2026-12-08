package com.port.nexusclient;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import java.util.function.Consumer;

/** Shared texture-free theme for Minecraft 1.21.1 Nexus screens. */
final class NexusMenuTheme {
    static final int GOLD=0xFFEAC27E;
    static final int GOLD_MUTED=0xFFBD936A;
    static final int VIOLET=0xFFB88CFF;
    static final int RED=0xFFC65365;
    static final int GREEN=0xFF89DEB3;
    static final int WHITE=0xFFF4EAF6;
    static final int SOFT=0xFFB9A8C8;
    static final int PANEL=0xF0171228;

    record Layout(int x,int y,int w,int h,boolean compact,int navWidth,
                  int mainX,int mainWidth,int bodyY,int bodyHeight){
        int right(){return x+w;}
        int bottom(){return y+h;}
    }
    private record Navigation(String id,String wide,String shortLabel){}
    private static final Navigation[] NAV={
        new Navigation("inicio","⌂  INÍCIO","INÍCIO"),
        new Navigation("voz","◉  VOZ DO NEXUS","VOZ"),
        new Navigation("feiticos","✦  FEITIÇOS","MAGIAS"),
        new Navigation("automacao","⚡ AUTOMAÇÃO","AUTO"),
        new Navigation("reservatorios","▣  RESERVATÓRIOS","RESERV."),
        new Navigation("ajustes","⚙  AUTORIZAÇÕES","PERM.")
    };
    private NexusMenuTheme(){}

    static Layout layout(int screenWidth,int screenHeight){
        int w=Math.min(790,Math.max(260,screenWidth-12));
        int h=Math.min(425,Math.max(185,screenHeight-10));
        int x=(screenWidth-w)/2,y=(screenHeight-h)/2;
        boolean compact=w<520||h<300;
        int sidebar=compact?0:152;
        int mainX=x+sidebar+(compact?10:17);
        int mainWidth=w-sidebar-(compact?20:28);
        int bodyY=y+(compact?79:64);
        int bodyHeight=Math.max(60,y+h-37-bodyY);
        return new Layout(x,y,w,h,compact,sidebar,mainX,mainWidth,bodyY,bodyHeight);
    }

    static void frame(GuiGraphics g,int x,int y,int w,int h){
        if(w<=16||h<=30)return;
        g.fill(x-3,y+3,x+w+3,y+h+4,0x9103000C);
        g.fill(x,y,x+w,y+h,0xF00E0B1C);
        g.fill(x+2,y+2,x+w-2,y+h-2,0xED141023);
        g.fill(x+1,y+1,x+w-1,y+4,0xFF5C327B);
        g.fill(x+1,y+1,x+w/3,y+4,0xFFC19AFF);
        g.fill(x+1,y+34,x+w-1,y+35,0xFF493155);
        g.fill(x+1,y+h-37,x+w-1,y+h-36,0xFF44304C);
        g.fill(x+1,y+5,x+3,y+17,GOLD_MUTED);
        g.fill(x+w-3,y+5,x+w-1,y+17,GOLD_MUTED);
    }

    static void section(GuiGraphics g,int x,int y,int w,int h){
        if(w<12||h<8)return;
        g.fill(x,y,x+w,y+h,0xD91B1430);
        g.fill(x,y,x+2,y+h,0xFF7646A1);
        g.fill(x+2,y,x+w,y+1,0xFF533866);
        g.fill(x+2,y+h-1,x+w,y+h,0xFF362842);
    }

    static void shell(GuiGraphics g,Layout l,String title,String subtitle){
        frame(g,l.x,l.y,l.w,l.h);
        if(!l.compact){
            g.fill(l.x+6,l.y+6,l.x+l.navWidth,l.bottom()-38,0xB017122D);
            g.fill(l.x+l.navWidth,l.y+6,l.x+l.navWidth+1,l.bottom()-38,0xFF5F4077);
            g.drawCenteredString(Minecraft.getInstance().font,"✦  NEXUS",
                l.x+l.navWidth/2,l.y+16,VIOLET);
            g.drawCenteredString(Minecraft.getInstance().font,"ATERNA",
                l.x+l.navWidth/2,l.y+29,WHITE);
        }
        var font=Minecraft.getInstance().font;
        g.drawString(font,fit(title,Math.max(60,l.mainWidth-5)),l.mainX,
            l.y+(l.compact?13:18),WHITE,false);
        g.drawString(font,fit(subtitle,Math.max(60,l.mainWidth-5)),l.mainX,
            l.y+(l.compact?26:34),SOFT,false);
        g.drawString(font,"NEXUS / NEOFORGE 1.21.1  •  CLIENT-SIDE",l.x+12,
            l.bottom()-21,GOLD_MUTED,false);
    }

    static void navigation(Layout l,String selected,Consumer<NexusMenuButton> widgets,
        Minecraft minecraft){
        for(int i=0;i<NAV.length;i++){
            final Navigation item=NAV[i];
            int x,y,w,h;
            if(l.compact){
                int gap=3,pad=7;
                w=(l.w-pad*2-gap*(NAV.length-1))/NAV.length;
                x=l.x+pad+i*(w+gap);
                y=l.y+44;h=23;
            }else{
                x=l.x+10;y=l.y+66+i*29;
                w=l.navWidth-19;h=23;
            }
            widgets.accept(NexusMenuButton.tab(x,y,w,h,
                l.compact?item.shortLabel:item.wide,
                item.id.equals(selected),b->open(minecraft,item.id)));
        }
    }

    static void open(Minecraft minecraft,String page){
        Screen next=switch(page){
            case "voz" -> new NexusVoiceBridgeScreen(null);
            case "feiticos" -> new NexusSpellScreen(null);
            case "automacao" -> new NexusAutoManaScreen(null);
            case "reservatorios" -> new NexusReservoirInfoScreen(null);
            case "ajustes" -> new NexusPermissionsScreen(new NexusHubScreen(null));
            default -> new NexusHubScreen(null);
        };
        minecraft.setScreen(next);
    }

    static String fit(String text,int maxWidth){
        if(text==null)return "";
        String s=text;
        var font=Minecraft.getInstance().font;
        while(s.length()>2&&font.width(s)>maxWidth)
            s=s.substring(0,s.length()-2)+"…";
        return s;
    }

    static void bar(GuiGraphics g,int x,int y,int w,int height,double proportion,int color){
        g.fill(x,y,x+w,y+height,0xFF302541);
        int filled=(int)Math.round(w*Math.max(0,Math.min(1,proportion)));
        if(filled>0)g.fill(x,y,x+filled,y+height,color);
        g.fill(x,y,x+w,y+1,0xFF76548A);
    }
}
