# Nexus Aterna Client 4.0.0-alpha.8 | Novos menus e mana baixa

## Menus reformulados
A tecla **F8** e `/nexusclient menu` agora abrem uma **central de controle** com
atalhos para **Voz do Nexus**, **Feitiços**, **Automação**, **Reservatórios**
(informação sobre a aba do site) e **Ajustes**. A navegação tem uma barra
lateral em telas grandes e abas compactas em escalas menores.

Novos componentes compartilhados: `NexusMenuTheme` e `NexusMenuButton`.
As interfaces usam componentes gráficos simples do Minecraft, com painéis
preto/roxo, destaques violetas, texto claro e detalhes dourados, sem
texturas externas, shaders, fontes ou efeitos caros. Os menus anteriores de
macros, manutenção, microfone, Arcane Travel e Despertar receberam a moldura
comum, preservando suas ações.

- **Voz:** autorização de conjuração a partir do site, estado de pareamento,
  VoiceCast offline, seletor de microfone e lista de magias equipadas.
- **Feitiços:** atalhos para macros de combate, manutenção automática,
  conjuração por voz, HUD e mana baixa.
- **Automação:** simples controle de ON/OFF, limite em passos de 5% e
  seleção paginada de magia equipada.
- **Reservatórios:** indicação fiel de que os saldos RP ainda são armazenados
  no navegador; o mod não inventa ou sincroniza saldos locais.

## Protocolo automático de mana baixa
Apenas após selecionar um feitiço atualmente equipado e habilitar a função,
o cliente monitora a mana do Iron's Spells. Quando estiver no limite escolhido
(5% a 75%), tenta conjurar **uma vez por episódio** usando
`QuickCastPacket`, após validação de custo de mana, cooldown, slot e estado
do jogador. Bloqueia repetições, conjuração enquanto outra magia está ativa
e conflitos com macros, auto-Heal e manutenção recente.

Apenas rearma quando a mana recupera o limite + 10 pontos percentuais, e
exige no mínimo 30 segundos entre tentativas. Isso é prevenção interna de
loops, não um novo modo na interface. A escolha de outra magia desliga a
automação até nova autorização. O servidor continua responsável por
aceitar o feitiço.

Ajustes no arquivo `config/nexus-auto-mana.json`.
Dentro do jogo: `/nexusclient automana menu`, `on`, `off`, `status`.

## Nexus Vision removido
F9 deixa de ser registrado, menu Vision e comandos Vision removidos,
nenhuma captura agendada acontece e o cliente não possui mais chamada de
upload de imagem para análise. No site, a rota antiga responderá HTTP 410.

## Conjuração da Voz do site
Inclui o VoiceBridge do alpha.7. É uma permissão apenas de sessão, iniciando
desligada: `/nexusclient voicebridge on`. Magias sempre validadas localmente.

## Compatibilidade e testes
Minecraft 1.21.1, NeoForge 21.1.x, Java 21. Não exige servidor modificado.
Com o site 4.0.10, a aba Voz pode conjurar magias realmente equipadas.
Teste de política de mana incluído no GitHub Actions. A prévia visual é uma
referência: renderização real depende da escala de GUI e das fontes do jogo.
