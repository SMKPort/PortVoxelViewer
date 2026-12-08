package com.port.nexusclient;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import java.util.Locale;

/**
 * Secure owner-only pairing and disconnect screen.
 * Pairing codes are entered here, never echoed to public Minecraft chat.
 */
final class NexusPairingScreen extends Screen {
    private final Screen parent;
    private EditBox code;
    private String note="Gere o código no site e informe aqui para conectar o Nexus.";
    private boolean confirmDisconnect;
    NexusPairingScreen(Screen parent){
        super(Component.literal("Nexus Aterna | Pareamento"));
        this.parent=parent;
    }
    private int left(){return (width-Math.min(430,width-18))/2;}
    private int panel(){return Math.min(430,width-18);}
    @Override protected void init(){
        int x=left(),w=panel(),y=Math.max(78,height/3);
        code=new EditBox(font,x+9,y,w-18,20,Component.literal("Código de pareamento"));
        code.setMaxLength(10);
        code.setHint(Component.literal("Código de 10 caracteres do site"));
        addRenderableWidget(code);
        addRenderableWidget(NexusMenuButton.make(x+9,y+28,(w-27)/2,22,
            "PAREAR",b->{
                String entered=code.getValue().trim().toUpperCase(Locale.ROOT);
                if(!entered.matches("[A-F0-9]{10}")){
                    note="Código inválido. Use dez caracteres hexadecimais do site.";
                    return;
                }
                ClientLink.pair(entered);
                note="Solicitação de pareamento enviada. Confira a conexão.";
                code.setValue("");
            }));
        addRenderableWidget(NexusMenuButton.danger(x+18+(w-27)/2,y+28,(w-27)/2,22,
            ClientConfig.token.isBlank()?"SEM VÍNCULO":
                confirmDisconnect?"CONFIRMAR DESCONEXÃO":"DESCONECTAR",
            b->{
                if(ClientConfig.token.isBlank())return;
                if(!confirmDisconnect){
                    confirmDisconnect=true;note="Clique novamente para desconectar e revogar as permissões.";
                    b.setMessage(Component.literal("CONFIRMAR DESCONEXÃO"));
                    return;
                }
                ClientLink.unpair();
                confirmDisconnect=false;note="Nexus desvinculado. Memórias locais preservadas.";
                rebuildWidgets();
            }));
        addRenderableWidget(NexusMenuButton.make(x+w-101,height-32,92,20,"VOLTAR",
            b->onClose()));
    }
    @Override public void onClose(){minecraft.setScreen(parent);}
    @Override public boolean isPauseScreen(){return false;}
    @Override public void render(GuiGraphics g,int mx,int my,float partial){
        int x=left(),w=panel(),y=Math.max(78,height/3);
        NexusMenuTheme.frame(g,x-4,14,w+8,height-23);
        g.drawCenteredString(font,"NEXUS ATERNA  /  PAREAMENTO",width/2,30,
            NexusMenuTheme.GOLD);
        g.drawCenteredString(font,"STATUS: "+(ClientConfig.token.isBlank()?
            "SEM PAREAMENTO":"TOKEN CONFIGURADO"),width/2,49,
            ClientConfig.token.isBlank()?NexusMenuTheme.RED:NexusMenuTheme.GREEN);
        g.drawString(font,NexusMenuTheme.fit("Site: "+ClientConfig.url,w-16),
            x+9,64,NexusMenuTheme.SOFT,false);
        if(height>=235){
            g.drawString(font,NexusMenuTheme.fit(note,w-18),x+9,y+65,
                NexusMenuTheme.SOFT,false);
            g.drawString(font,"Depois de parear, configure as autorizações em F8.",
                x+9,y+80,NexusMenuTheme.WHITE,false);
        }
        super.render(g,mx,my,partial);
    }
}
