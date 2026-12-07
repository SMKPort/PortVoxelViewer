package com.port.nexusclient;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import net.minecraft.client.Minecraft;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.entity.player.Player;
import net.neoforged.fml.ModList;

import java.lang.reflect.Method;

/**
 * One read-only snapshot of observed local Minecraft state. No screenshots,
 * audio, chat, other-player names, commands or private memories are included.
 * Only used with independently opted-in AI telemetry and existing telemetry consent.
 */
final class NexusTelemetrySnapshot {
    private NexusTelemetrySnapshot(){}

    static JsonObject capture(Player player){
        JsonObject out=new JsonObject();
        out.addProperty("schema",1);
        out.addProperty("enabled",true);
        out.addProperty("collectedAt",System.currentTimeMillis());

        JsonObject vital=new JsonObject();
        vital.addProperty("health",player.getHealth());
        vital.addProperty("maxHealth",player.getMaxHealth());
        vital.addProperty("absorption",player.getAbsorptionAmount());
        vital.addProperty("armor",player.getArmorValue());
        vital.addProperty("hunger",player.getFoodData().getFoodLevel());
        vital.addProperty("air",player.getAirSupply());
        vital.addProperty("experienceLevel",player.experienceLevel);
        JsonArray effects=new JsonArray();
        for(MobEffectInstance effect:player.getActiveEffects()){
            if(effects.size()>=24)break;
            String effectId=effect.getEffect().unwrapKey()
                .map(k->k.location().toString()).orElse("");
            if(!effectId.matches("[a-z0-9_.-]+:[a-z0-9_./-]+"))continue;
            JsonObject entry=new JsonObject();
            entry.addProperty("id",effectId);
            entry.addProperty("amplifier",effect.getAmplifier());
            entry.addProperty("remainingTicks",Math.max(0,effect.getDuration()));
            effects.add(entry);
        }
        vital.add("effects",effects);
        out.add("player",vital);

        JsonObject world=new JsonObject();
        world.addProperty("dimension",player.level().dimension().location().toString());
        try{
            player.level().getBiome(player.blockPosition()).unwrapKey()
                .ifPresent(b->world.addProperty("biome",b.location().toString()));
        }catch(RuntimeException ignored){}
        JsonObject position=new JsonObject();
        position.addProperty("x",player.getBlockX());
        position.addProperty("y",player.getBlockY());
        position.addProperty("z",player.getBlockZ());
        world.add("position",position);
        out.add("world",world);

        JsonObject magic=new JsonObject();
        magic.addProperty("available",false);
        if(ModList.get().isLoaded("irons_spellbooks")){
            readMagic(player,magic);
            JsonArray equipped=new JsonArray();
            for(var spell:NexusVoiceCasting.equippedSpells(player).stream().limit(32).toList())
                equipped.add(spell.id());
            magic.add("equipped",equipped);
        }else magic.add("equipped",new JsonArray());
        out.add("magic",magic);

        JsonObject automation=new JsonObject();
        JsonObject heal=new JsonObject();
        heal.addProperty("enabled",NexusAutoHeal.enabled());
        heal.addProperty("thresholdPercent",NexusAutoHeal.threshold());
        heal.addProperty("lastOutcome",NexusAutoHeal.lastOutcome());
        automation.add("autoHeal",heal);

        JsonObject mana=new JsonObject();
        mana.addProperty("enabled",NexusAutoMana.enabled());
        mana.addProperty("thresholdPercent",NexusAutoMana.threshold());
        mana.addProperty("selectedSpell",NexusAutoMana.spellId());
        mana.addProperty("armed",NexusAutoMana.armed());
        mana.addProperty("lastOutcome",NexusAutoMana.outcome());
        automation.add("autoMana",mana);

        JsonObject macros=new JsonObject();
        macros.addProperty("enabled",NexusCombatMacro.enabled());
        macros.addProperty("activeCount",NexusCombatMacro.enabledCount());
        macros.addProperty("selectedSpell",NexusCombatMacro.spell());
        macros.addProperty("progress",NexusCombatMacro.progress());
        macros.addProperty("requiredHits",NexusCombatMacro.hits());
        macros.addProperty("lastOutcome",NexusCombatMacro.lastOutcome());
        automation.add("macros",macros);

        JsonObject blessing=new JsonObject();
        blessing.addProperty("enabled",NexusBlessing.enabledCount()>0);
        blessing.addProperty("activeCount",NexusBlessing.enabledCount());
        blessing.addProperty("selectedSpell",NexusBlessing.spellId());
        blessing.addProperty("lastOutcome",NexusBlessing.status());
        automation.add("blessing",blessing);

        JsonObject protection=new JsonObject();
        protection.addProperty("enabled",NexusAwakening.protectionEnabled());
        protection.addProperty("thresholdPercent",NexusAwakening.criticalPercent());
        protection.addProperty("lastOutcome",NexusAwakening.status());
        automation.add("protection",protection);

        JsonObject voice=new JsonObject();
        voice.addProperty("enabled",NexusVoiceCasting.enabled());
        voice.addProperty("lastOutcome",NexusVoiceCasting.lastOutcome());
        automation.add("voiceCast",voice);
        out.add("automations",automation);

        JsonObject arm=NexusVitals.snapshot();
        out.add("arm",arm);
        if(ClientConfig.allowMind)out.add("mind",NexusMind.snapshot());
        return out;
    }

    /** Read Iron's Spells client-synced fields without requiring its API at compile time. */
    private static void readMagic(Player player,JsonObject out){
        try{
            Class<?> data=Class.forName("io.redspace.ironsspellbooks.player.ClientMagicData");
            double mana=((Number)data.getMethod("getPlayerMana").invoke(null)).doubleValue();
            Class<?> registry=Class.forName(
                "io.redspace.ironsspellbooks.api.registry.AttributeRegistry");
            Object raw=registry.getField("MAX_MANA").get(null);
            if(!(raw instanceof net.minecraft.core.Holder<?> holder))return;
            @SuppressWarnings("unchecked")
            net.minecraft.core.Holder<net.minecraft.world.entity.ai.attributes.Attribute> manaAttribute=
                (net.minecraft.core.Holder<net.minecraft.world.entity.ai.attributes.Attribute>)holder;
            double maximum=player.getAttributeValue(manaAttribute);
            if(!Double.isFinite(mana)||!Double.isFinite(maximum)||maximum<=0||
                mana<0||mana>maximum)return;
            out.addProperty("available",true);
            out.addProperty("mana",mana);
            out.addProperty("maxMana",maximum);
            out.addProperty("casting",
                Boolean.TRUE.equals(data.getMethod("isCasting").invoke(null)));
            String spellId=String.valueOf(data.getMethod("getCastingSpellId").invoke(null));
            if(spellId.matches("[a-z0-9_.-]+:[a-z0-9_./-]+"))
                out.addProperty("spellId",spellId);
            out.addProperty("spellLevel",
                Math.max(0,((Number)data.getMethod("getCastingSpellLevel").invoke(null)).intValue()));
            double progress=((Number)data.getMethod("getCastCompletionPercent").invoke(null)).doubleValue();
            if(Double.isFinite(progress)&&progress>=0&&progress<=1)
                out.addProperty("castProgress",progress);

            Class<?> attrs=Class.forName("io.redspace.ironsspellbooks.api.registry.AttributeRegistry");
            for(String field:new String[]{"SPELL_POWER","HOLY_SPELL_POWER"}){
                try{
                    Object candidate=attrs.getField(field).get(null);
                    if(!(candidate instanceof net.minecraft.core.Holder<?> attribute))continue;
                    @SuppressWarnings("unchecked")
                    var typed=(net.minecraft.core.Holder<net.minecraft.world.entity.ai.attributes.Attribute>)attribute;
                    double value=player.getAttributeValue(typed);
                    if(Double.isFinite(value)&&value>=0)
                        out.addProperty("SPELL_POWER".equals(field)?"spellPower":"holyPower",value);
                }catch(ReflectiveOperationException|ClassCastException ignored){}
            }
        }catch(Throwable ignored){
            // Unknown is better than fictional values. A partially measured field
            // is still labeled as available only after valid mana and maxMana.
        }
    }
}
