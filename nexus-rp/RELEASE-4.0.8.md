# Nexus Aterna RP 4.0.8 | Voz do Nexus + Reservatórios Arcanos

## Como funciona
A aba **Reservatórios Arcanos** é o cadastro e o painel de níveis; o comando
de aplicação passa a funcionar também diretamente na aba **Voz do Nexus**.

Exemplos:
- "Nexus, injete 15% de adrenalina" → confirma no chat e atualiza de 75% a 60%.
- "Nexus, quanto tenho de adrenalina?" → consulta o valor atual sem alterar nada.
- "Nexus, quais reservatórios tenho?" → informa os cadastrados.
- "Nexus, injete 80% de adrenalina" com apenas 60% → avisa de saldo insuficiente.
- "Nexus, injete 15% de serotonina" sem cadastro → avisa que não existe.
- "Nexus, não injete 15%" → não executa nenhuma aplicação.

O cálculo é sempre determinístico. Para aplicações autorizadas, o Gemini apenas
gera a fala de roleplay e o mod cliente envia a mensagem no canal customizado.
A alteração do nível é salva **após a confirmação de processamento do mod**.
A IA não administra dispositivos médicos nem injeta substâncias reais.

Os avisos de estoque insuficiente, inexistente, consulta e falta de informações
também são publicados no chat escolhido, usando respostas determinísticas. Eles
não consomem chamadas do Gemini e não modificam os níveis.

Em perguntas livres relacionadas aos reservatórios, a Voz envia um contexto
limitado de níveis à IA, validado pelo backend. Perguntas sem relação com os
reservatórios não compartilham o inventário.

## Dados e privacidade
Os cadastros e níveis existentes permanecem no mesmo armazenamento local do
site; consultas pela Voz leem os mesmos dados usados na aba Reservatórios.
Os registros são específicos do navegador, sem sincronização automática entre
dispositivos, e entram no backup JSON.

## Compatibilidade
Não exige alteração do JAR existente, funciona com Nexus Client 4.0.0-alpha.6
quando conectado, pareado e autorizado a enviar chat.

## Correções adicionais
Comando personalizado na tela de Configurações aceita até cinco subcomandos
fixos, alinhado às restrições do backend. A UI prioriza um botão para a Voz.
Os novos testes cobrem pedidos na tela de Voz, saldos insuficientes, registros
ausentes, fluxo negativo, perguntas livres e falhas do mod.
