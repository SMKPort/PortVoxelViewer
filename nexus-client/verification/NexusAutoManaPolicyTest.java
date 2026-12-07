package com.port.nexusclient;

public final class NexusAutoManaPolicyTest {
    private static void check(boolean ok,String message){
        if(!ok)throw new AssertionError(message);
    }
    public static void main(String[] args){
        check(NexusAutoManaPolicy.clampPercent(0)==5,"minimum threshold");
        check(NexusAutoManaPolicy.clampPercent(200)==75,"maximum threshold");
        check(NexusAutoManaPolicy.shouldAttempt(true,true,false,true,
            20,100,25,60000,0),"low mana with permission");
        check(!NexusAutoManaPolicy.shouldAttempt(false,true,false,true,
            20,100,25,60000,0),"never cast without consent");
        check(!NexusAutoManaPolicy.shouldAttempt(true,false,false,true,
            20,100,25,60000,0),"never cast without active game");
        check(!NexusAutoManaPolicy.shouldAttempt(true,true,true,true,
            20,100,25,60000,0),"do not cast while busy");
        check(!NexusAutoManaPolicy.shouldAttempt(true,true,false,false,
            20,100,25,60000,0),"only once per low-mana episode");
        check(!NexusAutoManaPolicy.shouldAttempt(true,true,false,true,
            75,100,25,60000,0),"never cast at healthy mana");
        check(!NexusAutoManaPolicy.shouldAttempt(true,true,false,true,
            20,100,25,60000,50000),"minimum retry gap");
        check(!NexusAutoManaPolicy.shouldAttempt(true,true,false,true,
            Double.NaN,100,25,60000,0),"missing readings fail closed");
        check(!NexusAutoManaPolicy.shouldAttempt(true,true,false,true,
            -1,100,25,60000,0),"negative mana invalid");
        check(!NexusAutoManaPolicy.shouldAttempt(true,true,false,true,
            25,0,25,60000,0),"missing maximum fails closed");
        check(!NexusAutoManaPolicy.shouldRearm(30,100,25),
            "must recover above threshold + margin");
        check(NexusAutoManaPolicy.shouldRearm(35,100,25),
            "recovering to margin rearms");
        System.out.println("NexusAutoManaPolicyTest OK");
    }
}
