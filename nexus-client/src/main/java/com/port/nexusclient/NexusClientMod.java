package com.port.nexusclient;

import net.minecraft.commands.Commands;
import net.minecraft.network.chat.Component;
import net.minecraft.client.Minecraft;
import net.minecraft.client.KeyMapping;
import com.mojang.blaze3d.platform.InputConstants;
import org.lwjgl.glfw.GLFW;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.neoforge.client.event.RegisterKeyMappingsEvent;
import net.neoforged.neoforge.client.event.RegisterGuiLayersEvent;
import net.minecraft.resources.ResourceLocation;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.client.event.ClientTickEvent;
import net.neoforged.neoforge.client.event.RegisterClientCommandsEvent;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.GameShuttingDownEvent;
import net.neoforged.neoforge.event.entity.player.AttackEntityEvent;

@Mod(value = NexusClientMod.MOD_ID, dist = Dist.CLIENT)
public class NexusClientMod {
    public static final String MOD_ID = "nexusclient";

    private static final KeyMapping PRIVATE_KEY=new KeyMapping(
        "key.nexusclient.private",InputConstants.Type.KEYSYM,GLFW.GLFW_KEY_N,"key.categories.misc");
    private static final KeyMapping PERMISSIONS_KEY=new KeyMapping(
        "key.nexusclient.permissions",InputConstants.Type.KEYSYM,GLFW.GLFW_KEY_F8,"key.categories.misc");
    private static final KeyMapping HUD_KEY=new KeyMapping(
        "key.nexusclient.hud",InputConstants.Type.KEYSYM,GLFW.GLFW_KEY_F7,"key.categories.misc");
    private static final KeyMapping VOICE_CAST_KEY=new KeyMapping(
        "key.nexusclient.voicecast",InputConstants.Type.KEYSYM,GLFW.GLFW_KEY_F6,"key.categories.misc");
    public NexusClientMod(IEventBus modBus) {
        modBus.addListener(this::onRegisterKeys);
        modBus.addListener(this::onRegisterHud);
        ClientConfig.load();
        // Paid Plasmo transcription has been retired. Keep archived memories only.
        NexusHearing.listen(false);
        NeoForge.EVENT_BUS.addListener(this::onTick);
        NeoForge.EVENT_BUS.addListener(this::registerCommands);
        NeoForge.EVENT_BUS.addListener(this::onShutdown);
        NeoForge.EVENT_BUS.addListener(this::onAttackEntity);
    }

    private void onRegisterKeys(RegisterKeyMappingsEvent event){
        event.register(PRIVATE_KEY);
        event.register(PERMISSIONS_KEY);
        event.register(HUD_KEY);
        event.register(VOICE_CAST_KEY);
    }

    private void onRegisterHud(RegisterGuiLayersEvent event){
        event.registerAboveAll(ResourceLocation.fromNamespaceAndPath(MOD_ID,"nexus_alerts"),
            (graphics,partialTick)->NexusCombatHud.render(graphics));
    }

    private void onShutdown(GameShuttingDownEvent event){
        NexusVoiceCasting.shutdown();
    }

    private void onAttackEntity(AttackEntityEvent event){
        NexusCombatMacro.onAttack(event);
    }

    private void onTick(ClientTickEvent.Post event) {
        ClientLink.tick();
        NexusVoiceCasting.tick();
        NexusAwakening.tick(); // opt-in HP guard before combat automation
        NexusAutoHeal.tick();
        NexusCombatMacro.tick();
        NexusBlessing.tick();
        NexusArcaneTravel.tick();
        NexusAutoMana.tick();
        Minecraft mc=Minecraft.getInstance();
        while(PRIVATE_KEY.consumeClick()){
            if(mc.player!=null&&mc.screen==null)
                mc.setScreen(new NexusPrivateScreen());
        }
        while(PERMISSIONS_KEY.consumeClick()){
            if(mc.player!=null&&mc.screen==null)
                mc.setScreen(new NexusHubScreen(null));
        }
        while(HUD_KEY.consumeClick()){
            if(mc.player!=null&&mc.screen==null)
                mc.setScreen(new NexusHudEditorScreen(null));
        }
        while(VOICE_CAST_KEY.consumeClick()){
            if(mc.player!=null&&mc.screen==null){
                NexusVoiceCasting.setEnabled(!NexusVoiceCasting.enabled());
                notifyPlayer(NexusVoiceCasting.status());
            }
        }
    }

    /**
     * One optional recovery shortcut. All configuration, pairing, consent,
     * combat protocols and memory editing live in the F8 Nexus UI.
     */
    private void registerCommands(RegisterClientCommandsEvent event) {
        event.getDispatcher().register(Commands.literal("nexusclient")
            .executes(ctx -> {
                openMenu();
                return 1;
            })
            .then(Commands.literal("menu").executes(ctx -> {
                openMenu();
                return 1;
            })));
    }

    private static void openMenu() {
        Minecraft minecraft=Minecraft.getInstance();
        if(minecraft.player!=null)
            minecraft.setScreen(new NexusHubScreen(null));
    }

    static void notifyPlayer(String text) {
        Minecraft minecraft = Minecraft.getInstance();
        if (minecraft.player != null) {
            minecraft.player.displayClientMessage(Component.literal("§6[ATERNA] §f" + text), false);
        }
    }
}
