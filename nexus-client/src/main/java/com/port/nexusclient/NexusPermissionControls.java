package com.port.nexusclient;

/**
 * Single local source for the GUI permission switches.
 * These are explicit user choices; none grants Minecraft server permissions,
 * OS microphone access, Gemini credentials, or third-party voice consent.
 */
final class NexusPermissionControls {
    private NexusPermissionControls(){}

    static boolean enabled(String id){
        return switch(id){
            case "chat" -> ClientConfig.allowChat;
            case "telemetry" -> ClientConfig.allowTelemetry;
            case "aiTelemetry" -> ClientConfig.allowAITelemetry;
            case "mind" -> ClientConfig.allowMind;
            case "autonomy" -> ClientConfig.allowAutonomy;
            case "private" -> NexusPrivateMind.enabled();
            case "privateProactive" -> NexusPrivateMind.autonomous();
            case "privateMemory" -> NexusPrivateMind.memoryEnabled();
            case "memoryPanel" -> ClientConfig.allowMemoryPanel;
            case "geminiMemory" -> ClientConfig.allowGeminiMemory;
            case "autoMana" -> NexusAutoMana.enabled();
            case "awakeningProtect" -> NexusAwakening.protectionEnabled();
            case "awakeningWarn" -> NexusAwakening.warningsEnabled();
            case "awakeningDiary" -> NexusAwakening.journalEnabled();
            case "privateFreedom" -> NexusPrivateMind.freedomEnabled();
            case "magic" -> NexusArcaneSensor.settingEnabled();
            case "combatHud" -> NexusHudSettings.get("combat").enabled;
            case "autoHeal" -> NexusAutoHeal.enabled();
            case "voiceCasting" -> NexusVoiceCasting.enabled();
            case "speaker" -> NexusSpeaker.settingEnabled();
            case "diary" -> NexusSocial.diaryEnabled();
            case "protection" -> NexusSocial.protectionEnabled();
            case "share" -> NexusSocial.sharingEnabled();
            default -> throw new IllegalArgumentException("Permissão desconhecida: "+id);
        };
    }

    static void toggle(String id){set(id,!enabled(id));}

    static void set(String id,boolean on){
        switch(id){
            case "chat" -> {
                ClientConfig.allowChat=on;
                if(!on)ClientConfig.allowAutonomy=false;
                ClientConfig.save();
            }
            case "telemetry" -> {
                ClientConfig.allowTelemetry=on;
                if(!on)ClientConfig.allowAITelemetry=false;
                ClientConfig.save();
                ClientLink.resetTelemetryBaseline();
                ClientLink.refreshAITelemetry();
            }
            case "aiTelemetry" -> {
                if(on&&!ClientConfig.allowTelemetry)
                    throw new IllegalStateException("Ative Telemetria antes da leitura pela IA.");
                if(on&&ClientConfig.token.isBlank())
                    throw new IllegalStateException("Pareie o Nexus Client antes de ativar a IA.");
                ClientConfig.allowAITelemetry=on;
                ClientLink.refreshAITelemetry();
            }
            case "mind" -> {
                ClientConfig.allowMind=on;
                if(!on)ClientConfig.allowAutonomy=false;
                ClientConfig.save();NexusMind.resetSession();
            }
            case "autonomy" -> {
                if(on&&(!ClientConfig.allowChat||!ClientConfig.allowMind))
                    throw new IllegalStateException("Ative Chat e Mente antes da autonomia.");
                ClientConfig.allowAutonomy=on;ClientConfig.save();
            }
            case "private" -> NexusPrivateMind.enable(on);
            case "privateProactive" -> NexusPrivateMind.setProactive(on);
            case "memoryPanel" -> {
                if(on&&ClientConfig.token.isBlank())
                    throw new IllegalStateException("Pareie o Nexus Client antes de liberar a edição pelo site.");
                ClientConfig.allowMemoryPanel=on;
            }
            case "geminiMemory" -> {
                if(on&&(ClientConfig.token.isBlank()||!ClientConfig.allowChat))
                    throw new IllegalStateException(
                        "Pareie e autorize o chat antes de liberar memórias à IA.");
                ClientConfig.allowGeminiMemory=on;
                ClientConfig.save();
            }
            case "autoMana" -> NexusAutoMana.setEnabled(on);
            case "awakeningProtect" -> NexusAwakening.protection(on);
            case "awakeningWarn" -> NexusAwakening.warnings(on);
            case "awakeningDiary" -> NexusAwakening.journal(on);
            case "privateMemory" -> {
                // Unlike the legacy memory-off chat command, this only stops
                // future writes. A permission menu must not silently erase data.
                NexusPrivateMind.setMemoryWithoutClearing(on);
            }
            case "privateFreedom" -> NexusPrivateMind.setFreedom(on);
            case "magic" -> {
                NexusArcaneSensor.enabled(on);
                NexusArcaneSensor.scanNearby(on);
                NexusHudSettings.enabled("magic",on);
            }
            case "combatHud" -> NexusHudSettings.enabled("combat",on);
            case "autoHeal" -> NexusAutoHeal.setEnabled(on);
            case "voiceCasting" -> {
                NexusVoiceCasting.setEnabled(on);
                if(on&&!NexusVoiceCasting.enabled())
                    throw new IllegalStateException(NexusVoiceCasting.status());
            }
            case "speaker" -> {
                NexusSpeaker.enable(on);
                ClientLink.sendHearingState();
            }
            case "diary", "protection", "share" -> {
                NexusSocial.setting(id,on);
                ClientLink.sendHearingState();
            }
            default -> throw new IllegalArgumentException("Permissão desconhecida: "+id);
        }
    }

    static String summary(){
        return (ClientConfig.token.isBlank()?"Render: SEM PAREAMENTO":"Render: PAREADO")+
            " | Audição de jogadores: REMOVIDA";
    }
}
