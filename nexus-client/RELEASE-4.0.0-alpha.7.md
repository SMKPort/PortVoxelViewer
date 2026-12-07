# Nexus Aterna Client 4.0.0-alpha.7 | VoiceCast acionado pela aba Voz do Nexus

## O que mudou
A aba **Voz do Nexus** no site pode reconhecer frases exatas de magias
equipadas e enviar uma solicitação de conjuração ao Minecraft via Nexus Client.

A conjuração usa a mesma gramática do VoiceCast Vosk local e o mesmo pacote
`QuickCastPacket` do Iron's Spells. A IA Gemini nunca seleciona o slot,
gera comandos de jogo nem autoriza a conjuração. Exemplos de frases:
- `Nexus, Divine Smite`
- `Nexus, lance cura`
- `Nexus, conjure Sunbeam`
- `Nexus, casta Fire Bolt`

O botão **VER MAGIAS EQUIPADAS** da aba Voz consulta uma lista breve, enviada
pelo cliente pareado aproximadamente a cada nove segundos.

## Permissão
Conjurar pelo site começa **desativado em cada sessão do jogo**. No Minecraft:

```text
/nexusclient voicebridge on
/nexusclient voicebridge status
/nexusclient voicebridge off
```

A configuração não é persistida em disco. É revogada após reiniciar o jogo
ou parear novamente o mod. A Render só aceita pedidos autenticados, com o
cliente online, lista de magias recente e a permissão concedida.

O cliente valida novamente a frase, compara com as magias REALMENTE equipadas,
bloqueia ambiguidades e respeita o intervalo mínimo entre conjurações.
Comandos arbitrários, nomes de magias não equipadas, slots enviados pelo site
e frases em conversas livres são recusados.

**O servidor Minecraft continua validando mana, cooldown e regras de cast.**
A confirmação do Nexus indica que a solicitação QuickCast foi enviada, não
que o feitiço foi aceito ou causou efeitos.

## Compatibilidade e privacidade
- Minecraft 1.21.1 NeoForge; requer Iron's Spells instalado para conjurar.
- A captura de áudio na aba Voz continua sendo feita pelo navegador, como
  anteriormente. O recurso NÃO transmite áudio para a Render nem para o Vosk.
- O VoiceCast offline com Vosk continua independente e não precisa ficar ON.
- A conversa normal com Gemini permanece disponível.
- Use o site 4.0.9 para enviar ordens ao JAR 4.0.0-alpha.7.
