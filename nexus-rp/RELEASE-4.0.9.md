# Nexus Aterna RP 4.0.9 | Conjuração pela aba Voz do Nexus

O site passa a suportar conjuração de magias REALMENTE equipadas no Minecraft
NeoForge 1.21.1, usando o Nexus Client 4.0.0-alpha.7.

**Fluxo:** navegador reconhece a fala → aba Voz consulta os nomes equipados
informados pelo cliente → frase exata é reconhecida → solicitação autenticada
`/api/client/spell/cast` → o mod verifica permissão e magias atuais →
envia o QuickCast do Iron's Spells ao servidor. O modelo Gemini NÃO decide
o que conjurar, não pode inventar slots nem mensagens de comando.

A aba apresenta o botão "VER MAGIAS EQUIPADAS", a permissão atual e exemplos
`Nexus, Divine Smite`, `Nexus, lance cura`. Respostas conversacionais,
incluindo perguntas sobre magias, continuam normalmente no Gemini.
Pedidos de reservatórios continuam passando pelo fluxo já existente.

**Passos para ativar:**
1. Instale o Nexus Client 4.0.0-alpha.7.
2. Pareie o jogo na aba Nexus Client.
3. No jogo, use `/nexusclient voicebridge on` (precisa ser ativado a
   cada sessão e é independente do microfone offline VoiceCast).
4. Na aba Voz, ative o microfone e diga uma frase exata de magia equipada.
   O campo de texto da aba também funciona para teste.

Quando não há magia equipada correspondente, o Nexus não solicita o cast.
A API só transmite a frase normalizada pelo cliente e nunca recebe autorizações
para rodar comandos arbitrários. O servidor aplica mana e cooldown.

O reconhecimento de voz do navegador pode exigir conexão e depende das
permissões do Chrome/Edge; o Vosk do VoiceCast dentro do Minecraft permanece
offline e independente. O site requer HTTPS e pareamento para enviar ações.

Testes automatizados adicionados para validação de intenções e integração
com a ponte autenticada. Nenhum recurso é cobrado pelo Nexus para castar:
o site não chama Gemini para reconhecer os feitiços equipados.
