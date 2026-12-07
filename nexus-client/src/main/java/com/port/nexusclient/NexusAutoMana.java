package com.port.nexusclient;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import net.minecraft.client.Minecraft;
import net.minecraft.core.Holder;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.ai.attributes.Attribute;
import net.minecraft.world.entity.player.Player;
import net.neoforged.fml.ModList;
import net.neoforged.fml.loading.FMLPaths;
import net.neoforged.neoforge.network.PacketDistributor;

import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.List;

/** Client-only, owner-authorized single-spell low-mana action.
 * Only an equipped Iron's Spells spell may be used. The Minecraft server
 * remains authoritative for mana, cooldown, effects and actual casting.
 */
final class NexusAutoMana {
    private static final Gson JSON=new GsonBuilder().setPrettyPrinting().create();
    private static final Path FILE=FMLPaths.CONFIGDIR.get().resolve("nexus-auto-mana.json");
    private static final class Config {
        int schema=1;
        boolean enabled=false;
        int thresholdPercent=NexusAutoManaPolicy.DEFAULT_PERCENT;
        String spellId="";
    }
    private static Config config;
    private static long lastCheckAt,lastAttemptAt;
    private static boolean armed=true;
    private static double lastMana=-1,lastMaxMana=-1;
    private static String lastOutcome="Protocolo de mana ainda não configurado.";
    private NexusAutoMana(){}

    private static synchronized void load(){
        if(config!=null)return;
        config=new Config();
        if(!Files.isRegularFile(FILE))return;
        try{
            Config saved=JSON.fromJson(Files.readString(FILE,StandardCharsets.UTF_8),Config.class);
            if(saved!=null&&saved.schema==1){
                saved.thresholdPercent=NexusAutoManaPolicy.clampPercent(saved.thresholdPercent);
                if(saved.spellId==null||!saved.spellId.isBlank()&&
                    !saved.spellId.matches("[a-z0-9_.-]+:[a-z0-9_./-]+")){
                    saved.spellId="";saved.enabled=false;
                }
                if(saved.spellId.isBlank())saved.enabled=false;
                config=saved;
            }
        }catch(Exception ex){
            config.enabled=false;
            lastOutcome="Configuração de mana inválida. Protocolo desligado.";
        }
    }
    private static synchronized void save(){
        try{
            Files.createDirectories(FILE.getParent());
            Path tmp=FILE.resolveSibling(FILE.getFileName()+".tmp");
            Files.writeString(tmp,JSON.toJson(config),StandardCharsets.UTF_8);
            try{Files.move(tmp,FILE,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);}
            catch(AtomicMoveNotSupportedException ex){
                Files.move(tmp,FILE,StandardCopyOption.REPLACE_EXISTING);
            }
        }catch(Exception ex){
            throw new IllegalStateException("Não foi possível salvar o protocolo de mana.",ex);
        }
    }
    static synchronized boolean enabled(){load();return config.enabled;}
    static synchronized int threshold(){load();return config.thresholdPercent;}
    static synchronized String spellId(){load();return config.spellId;}
    static synchronized String outcome(){return lastOutcome;}
    static synchronized boolean armed(){return armed;}
    static synchronized double mana(){return lastMana;}
    static synchronized double maximum(){return lastMaxMana;}
    static synchronized String status(){
        load();
        String selected=config.spellId.isBlank()?"não selecionada":config.spellId;
        String reading=lastMaxMana>0?Math.round(lastMana)+"/"+Math.round(lastMaxMana):"sem leitura";
        return "MANA "+(config.enabled?"ON":"OFF")+" | gatilho "+config.thresholdPercent+
            "% | "+selected+" | "+reading+" | "+(armed?"ARMADO":"AGUARDANDO RECUPERAÇÃO")+
            " | "+lastOutcome;
    }
    static List<String> candidates(){
        Minecraft mc=Minecraft.getInstance();
        if(mc.player==null||!ModList.get().isLoaded("irons_spellbooks"))return List.of();
        return NexusVoiceCasting.equippedSpells(mc.player).stream()
            .map(NexusVoiceGrammar.Spell::id).distinct().limit(64).toList();
    }
    static synchronized void selectSpell(String id){
        load();
        String chosen=id==null?"":id.trim();
        if(!chosen.matches("[a-z0-9_.-]+:[a-z0-9_./-]+")||
            !candidates().contains(chosen))
            throw new IllegalArgumentException("Escolha uma magia atualmente equipada no Iron's Spells.");
        config.spellId=chosen;
        // Switching spells requires re-authorizing the new automatic action.
        config.enabled=false;
        armed=true;lastCheckAt=0;
        save();
        lastOutcome="Magia "+chosen+" selecionada. Ative o protocolo para autorizar.";
    }
    static synchronized void setEnabled(boolean on){
        load();
        if(on){
            if(!ModList.get().isLoaded("irons_spellbooks"))
                throw new IllegalStateException("Iron's Spells não está instalado.");
            if(config.spellId.isBlank()||!candidates().contains(config.spellId))
                throw new IllegalStateException("Equipe e selecione a magia primeiro.");
        }
        config.enabled=on;
        armed=true;lastCheckAt=0;
        save();
        lastOutcome=on?"Protocolo armado. Aguardando mana baixa.":
            "Protocolo de mana desligado pelo Port.";
    }
    static synchronized void setThreshold(int percent){
        load();
        if(percent<NexusAutoManaPolicy.MIN_PERCENT||percent>NexusAutoManaPolicy.MAX_PERCENT)
            throw new IllegalArgumentException("Escolha de 5% a 75% de mana.");
        config.thresholdPercent=percent;
        armed=true;lastCheckAt=0;
        save();
        lastOutcome="Gatilho de mana ajustado para "+percent+"%.";
    }
    private static double[] readMana(Player player){
        try{
            Class<?> data=Class.forName("io.redspace.ironsspellbooks.player.ClientMagicData");
            double current=((Number)data.getMethod("getPlayerMana").invoke(null)).doubleValue();
            Class<?> attributes=Class.forName(
                "io.redspace.ironsspellbooks.api.registry.AttributeRegistry");
            Object field=attributes.getField("MAX_MANA").get(null);
            if(!(field instanceof Holder<?> holder))return new double[]{-1,-1};
            @SuppressWarnings("unchecked")
            Holder<Attribute> typed=(Holder<Attribute>)holder;
            double maximum=player.getAttributeValue(typed);
            if(!Double.isFinite(current)||!Double.isFinite(maximum)||
                maximum<=0||current<0||current>maximum)
                return new double[]{-1,-1};
            return new double[]{current,maximum};
        }catch(Throwable ignored){return new double[]{-1,-1};}
    }
    private enum Check {READY, COOLDOWN, MANA, UNKNOWN}
    private static Check preflight(Player player,NexusVoiceGrammar.Spell chosen){
        try{
            Class<?> managerType=Class.forName(
                "io.redspace.ironsspellbooks.api.magic.SpellSelectionManager");
            Class<?> dataType=Class.forName(
                "io.redspace.ironsspellbooks.api.spells.SpellData");
            Class<?> spellType=Class.forName(
                "io.redspace.ironsspellbooks.api.spells.AbstractSpell");
            Object manager=managerType.getConstructor(Player.class).newInstance(player);
            Object data=managerType.getMethod("getSpellData",int.class)
                .invoke(manager,chosen.slot());
            if(data==null||Boolean.TRUE.equals(dataType.getMethod("isLocked").invoke(data)))
                return Check.UNKNOWN;
            Object spell=dataType.getMethod("getSpell").invoke(data);
            if(spell==null||!chosen.id().equals(
                String.valueOf(spellType.getMethod("getSpellId").invoke(spell))))
                return Check.UNKNOWN;
            Class<?> magic=Class.forName(
                "io.redspace.ironsspellbooks.player.ClientMagicData");
            Object cooldowns=magic.getMethod("getCooldowns").invoke(null);
            if(cooldowns==null)return Check.UNKNOWN;
            if(Boolean.TRUE.equals(cooldowns.getClass()
                .getMethod("isOnCooldown",spellType).invoke(cooldowns,spell)))
                return Check.COOLDOWN;
            int level=((Number)dataType.getMethod("getLevel").invoke(data)).intValue();
            Method levelFor=spellType.getMethod("getLevelFor",int.class,LivingEntity.class);
            int effective=((Number)levelFor.invoke(spell,level,player)).intValue();
            int cost=((Number)spellType.getMethod("getManaCost",int.class)
                .invoke(spell,effective)).intValue();
            int available=((Number)magic.getMethod("getPlayerMana").invoke(null)).intValue();
            return available>=cost?Check.READY:Check.MANA;
        }catch(Throwable ignored){return Check.UNKNOWN;}
    }
    static synchronized void tick(){
        load();
        Minecraft mc=Minecraft.getInstance();
        if(!config.enabled||mc.player==null||mc.level==null)return;
        long now=System.currentTimeMillis();
        if(now-lastCheckAt<1000)return;
        lastCheckAt=now;
        Player player=mc.player;
        if(!ModList.get().isLoaded("irons_spellbooks"))return;
        double[] amount=readMana(player);
        lastMana=amount[0];lastMaxMana=amount[1];
        if(NexusAutoManaPolicy.shouldRearm(lastMana,lastMaxMana,config.thresholdPercent)){
            if(!armed)lastOutcome="Mana recuperada. Proteção armada novamente.";
            armed=true;
        }
        boolean active=mc.screen==null&&mc.isWindowActive()&&player.isAlive()&&
            !player.isSpectator()&&mc.getConnection()!=null&&
            !NexusCombatMacro.dispatchedRecently(now,6_000L)&&
            !NexusBlessing.dispatchedRecently(now,6_000L)&&
            !NexusAutoHeal.dispatchedRecently(now,6_000L);
        if(!NexusAutoManaPolicy.shouldAttempt(config.enabled,active,
            NexusVoiceCasting.clientIsCasting(),armed,lastMana,lastMaxMana,
            config.thresholdPercent,now,lastAttemptAt))return;
        NexusVoiceGrammar.Spell chosen=null;
        for(var equipped:NexusVoiceCasting.equippedSpells(player))
            if(equipped.id().equals(config.spellId)){chosen=equipped;break;}
        if(chosen==null){lastOutcome="A magia selecionada não está equipada.";return;}
        Check check=preflight(player,chosen);
        if(check!=Check.READY){
            lastOutcome=switch(check){
                case COOLDOWN->"Magia em cooldown. Aguardando.";
                case MANA->"Mana insuficiente para a magia selecionada.";
                default->"Não foi possível validar mana/cooldown; ação bloqueada.";
            };
            return;
        }
        lastAttemptAt=now;
        armed=false;
        try{
            Class<?> packet=Class.forName(
                "io.redspace.ironsspellbooks.network.casting.QuickCastPacket");
            Object request=packet.getConstructor(int.class).newInstance(chosen.slot());
            PacketDistributor.sendToServer((CustomPacketPayload)request);
            lastOutcome="Mana baixa ("+Math.round(lastMana*100/lastMaxMana)+
                "%): solicitada "+chosen.id()+" (slot "+chosen.slot()+").";
            NexusCombatHud.show("automana",lastOutcome);
        }catch(Throwable ex){
            lastOutcome="Falha ao solicitar magia. Proteção suspensa até a mana se recuperar.";
            NexusCombatHud.show("automana",lastOutcome);
        }
    }
}
