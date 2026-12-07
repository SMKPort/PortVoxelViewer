package com.port.nexusclient;

/**
 * Deterministic local low-mana trigger. The owner selects the equipped spell;
 * Gemini, the website and browser speech recognition never authorize it.
 */
final class NexusAutoManaPolicy {
    static final int MIN_PERCENT=5;
    static final int MAX_PERCENT=75;
    static final int DEFAULT_PERCENT=25;
    static final int REARM_MARGIN=10;
    static final long RETRY_COOLDOWN_MS=30_000L;

    private NexusAutoManaPolicy(){}

    static int clampPercent(int percent){
        return Math.max(MIN_PERCENT,Math.min(MAX_PERCENT,percent));
    }
    static boolean shouldRearm(double mana,double maximum,int threshold){
        if(!Double.isFinite(mana)||!Double.isFinite(maximum)||maximum<=0||
            mana<0||mana>maximum)return false;
        return mana*100/maximum>=Math.min(100,clampPercent(threshold)+REARM_MARGIN);
    }
    static boolean shouldAttempt(boolean enabled,boolean ready,boolean casting,
        boolean armed,double mana,double maximum,int threshold,long now,long lastAttempt){
        if(!enabled||!ready||casting||!armed||now<0||now-lastAttempt<RETRY_COOLDOWN_MS)
            return false;
        if(!Double.isFinite(mana)||!Double.isFinite(maximum)||maximum<=0||
            mana<0||mana>maximum)return false;
        return mana*100/maximum<=clampPercent(threshold);
    }
}
