# Nexus Aterna RP 4.0.11 | Contexto de telemetria real na IA

- Adicionada a rota autenticada do Nexus Client:
  POST `/api/client/telemetry/snapshot` recebe leituras de jogo opt-in,
  rigidamente validadas por formato, unidades e limites
- GET `/api/client/telemetry/context` entrega ao proprietário pareado
  o estado atual e se está sincronizado
- O retrato mais recente permanece **somente em memória** na Render, sem
  histórico nem arquivos e com TTL de 20 segundos e validação de sessão
- Conversas na Voz do Nexus e no canal privado do jogo recebem as leituras
  como **dados**, não instruções. Ausências e falhas de sincronização são
  explicitamente tratadas como desconhecidas
- O Gemini **não é chamado** pelo ciclo de envio de telemetria, apenas
  após mensagem voluntária do usuário
- O painel Voz ganhou o botão **VERIFICAR TELEMETRIA** com
  vida, mana e dimensão e instruções de autorização no Minecraft
- A conjuração por voz no site foi retirada do fluxo conversacional.
  VoiceCast offline do cliente permanece independente

**Instalação:** Nexus Client 4.0.0-alpha.9 (Minecraft 1.21.1 NeoForge)
e site 4.0.11. No jogo:
```
/nexusclient telemetry on
/nexusclient telemetry ai on
```
Nas perguntas, a IA pode citar leituras reais de vida, mana, magias,
automações, prótese e mundo somente enquanto estiverem presentes e recentes.

Verificação: testes automatizados de autorização, limites e integração dos snapshots.
