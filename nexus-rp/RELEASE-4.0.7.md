# Nexus Aterna RP 4.0.7 | Reservatórios Arcanos

## Novo módulo no site
Reservatórios Arcanos é um sistema **ficcional de roleplay**, sem conexão com
dispositivos de injeção física ou equipamentos médicos. A primeira visita
mostra Adrenalina = 75% como exemplo editável.

O usuário pode cadastrar até 12 recursos fictícios e editar seus níveis
diretamente. Para uma aplicação com IA, escreva uma ordem como
"Nexus, me injete 15% de adrenalina" e clique em APLICAR E ANUNCIAR VIA IA.

**15% de aplicação significam 15 pontos percentuais de capacidade**.
75% - 15 pontos percentuais = 60%. Tanto o navegador quanto a Render
validam o resultado, sem delegar cálculos ao Gemini.

A IA gera uma fala narrativa e o Nexus Client pareado transmite a mensagem
usando o comando de chat personalizado (inclusive subcomandos fixos) e as
cores configuradas no site. Sem conexão com o jogo ou sem resposta válida
do Gemini, não há desconto automático do nível.

## Persistência, privacidade e testes
- Histórico local de até 30 aplicações; backup JSON do site inclui os dados.
- Até 12 reservatórios, limites de 0 a 100% e precisão de uma casa decimal.
- O Gemini recebe apenas os valores dessa aplicação. O histórico não é
  enviado à API.
- O novo valor só é salvo após confirmação do processamento pelo mod.
- O plugin de chat do Somake pode aplicar outras restrições à transmissão.
- Nenhuma mudança no JAR. Compatível com Nexus Client 4.0.0-alpha.6.
- Testes unitários do servidor e da interface adicionados ao GitHub Actions.
