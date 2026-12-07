# Nexus Aterna Client 4.0.0-alpha.9 | Telemetria completa para IA

O Nexus passou a reunir **leituras reais disponíveis no cliente** em um
único retrato de estado, que pode ser consultado pela IA nas conversas da
aba Voz do Nexus e no canal privado. Não são comandos executáveis.

Informações coletadas e compartilhadas somente quando autorizadas:
- Jogador: vida e vida máxima, absorção, armadura, fome, ar, experiência e
  efeitos ativos com duração e amplificador
- Mundo: dimensão, bioma e coordenadas do jogador
- Iron's Spells: mana e mana máxima, magia em conjuração, nível, progresso,
  spell power, holy spell power e IDs das magias equipadas, se disponíveis
- Automações: auto-Heal, mana baixa, macros, manutenção, proteção e VoiceCast,
  incluindo limites, estados e últimos resultados observados
- Prótese: integridade, energia e segmentos do Nexus Vitals (dados RP)
- Nexus Mind: estágio e indicadores agregados, **somente se Mind estiver autorizado**

**Permissões individuais (sessão):**
```
/nexusclient telemetry on
/nexusclient telemetry ai on
/nexusclient telemetry ai status
/nexusclient telemetry ai off
```
Ou F8 > Ajustes > Geral > **IA: telemetria**, ou F8 > Voz do Nexus.

A transmissão para o servidor acontece aproximadamente a cada seis
segundos, apenas quando ambas as permissões estiverem ativas e o cliente
pareado. O servidor guarda somente o retrato atual em memória, por até
20 segundos; com perda de conexão, o estado é considerado indisponível.
A autorização da IA inicia desligada em cada sessão e é revogada
ao desativar telemetria, fechar o jogo ou parear novamente.

O acesso ao Gemini acontece somente quando o jogador faz uma pergunta
pelo site ou pelo canal privado. Telemetria periódica **não faz chamadas
periódicas ao Gemini**. Nenhum áudio, captura, transcrição de chat, token,
arquivo de memórias ou nomes de jogadores próximos é incluído.
A dimensão e as coordenadas do mundo são compartilhadas enquanto autorizado.

A janela VoiceCast no jogo agora prioriza leitura de telemetria e mantém
o reconhecimento de magias offline. A aba Voz do site foi ajustada para
conversação/diagnóstico, sem encaminhar feitiços automaticamente para
o Minecraft. Os comandos VoiceBridge de versões anteriores não são
necessários para este recurso.

Testes de integração: consentimento, revogação e build NeoForge 1.21.1 em CI.
