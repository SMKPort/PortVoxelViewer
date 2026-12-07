package com.port.nexusclient;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.network.chat.Component;

/**
 * Lightweight Minecraft-native control matching the Nexus terminal.
 * No external textures, fonts or GPU effects. Uses normal keyboard/controller
 * focus and narration through Button's vanilla accessibility behavior.
 */
final class NexusMenuButton extends Button {
    private final boolean selected;
    private final boolean danger;

    private NexusMenuButton(int x,int y,int width,int height,String label,
        OnPress onPress,boolean selected,boolean danger){
        super(x,y,width,height,Component.literal(label),onPress,DEFAULT_NARRATION);
        this.selected=selected;
        this.danger=danger;
    }

    static NexusMenuButton make(int x,int y,int width,int height,String title,
        OnPress press){
        return new NexusMenuButton(x,y,width,height,title,press,false,false);
    }
    static NexusMenuButton tab(int x,int y,int width,int height,String title,
        boolean selected,OnPress press){
        return new NexusMenuButton(x,y,width,height,title,press,selected,false);
    }
    static NexusMenuButton danger(int x,int y,int width,int height,String title,
        OnPress press){
        return new NexusMenuButton(x,y,width,height,title,press,false,true);
    }

    @Override protected void renderWidget(GuiGraphics g,int mouseX,int mouseY,float partialTick){
        int x=getX(),y=getY(),w=getWidth(),h=getHeight();
        boolean focused=isHoveredOrFocused();
        int background=selected?0xFF4F3687:focused?0xFF37264D:0xEE1D1628;
        int line=selected?0xFFB88CFF:danger?0xFFBC4F5C:
            focused?0xFF8764B8:0xFF493650;
        if(!active){background=0xE0191722;line=0xFF3F3842;}
        g.fill(x,y,x+w,y+h,background);
        g.fill(x,y,x+w,y+1,line);
        g.fill(x,y+h-1,x+w,y+h,0xFF24182E);
        g.fill(x,y,x+2,y+h,line);
        if(focused)g.fill(x+w-2,y+2,x+w,y+h-2,line);
        String label=getMessage().getString();
        int allowed=w-12;
        var font=Minecraft.getInstance().font;
        while(label.length()>2&&font.width(label)>allowed)
            label=label.substring(0,label.length()-2)+"…";
        g.drawCenteredString(font,label,x+w/2,y+(h-8)/2,
            !active?0xFF7F7387:danger?0xFFFFB8C0:
                selected?0xFFF9E5FF:0xFFEFE5F4);
    }
}
