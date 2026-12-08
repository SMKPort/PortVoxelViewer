# Nexus Aterna Client 4.0.0-alpha.10 | Protocolos e arquivo de memórias

O gerenciador de sequências de feitiços recebe o nome público
**Protocolos de Combate**, sem alterar seu funcionamento automático.
O comando `/nexusclient protocolos menu` abre a mesma tela,
`/nexusclient protocolos status` exibe o estado.
O alias antigo `/nexusclient macro` permanece por compatibilidade com
configurações já instaladas, mas não é recomendado para novos atalhos.
A mudança do rótulo **não torna a automação permitida** em servidores que
proíbam macros ou vantagens automáticas. Consulte as regras do servidor.

## Memórias manuais sincronizadas com o site
O Nexus Client lê/escreve o arquivo **local**
`config/nexus-owner-memories.json` em resposta a solicitações do
site proprietário e autenticado. Não há upload periódico de memórias.

Autorização por sessão:
```text
/nexusclient memory panel on
/nexusclient memory panel status
/nexusclient memory panel off
```

A permissão começa desligada e é revogada por `permissions off`,
pareamento novo ou reinício. O cliente valida novamente a permissão,
limita a consulta a 40 registros por página e mantém até 200 memórias.
São retornadas somente as lembranças solicitadas pelo proprietário.
A edição só aceita criar/editar/apagar registros existentes mediante
solicitação explícita do painel autenticado. O servidor Render só
intermedeia os pedidos; o arquivo permanece no PC do Port.

O Gemini continua com sua permissão separada para recuperar até seis
lembranças pertinentes durante uma conversa. Habilitar o editor não
autoriza o envio automático de memórias para IA.

Requer site Nexus Aterna RP 4.0.12.
