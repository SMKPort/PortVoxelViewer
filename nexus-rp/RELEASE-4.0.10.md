# Nexus Aterna RP 4.0.10 | Voz do Nexus + limpeza de Vision

O site mantém a aba Voz do Nexus, agora preparada para as solicitações de
conjuração por voz da versão 4.0.0-alpha.8 do mod. O site consulta as magias
realmente equipadas e, em ordens exatas ("Nexus, Divine Smite",
"Nexus, lance cura"), solicita ao Nexus Client o QuickCast do Iron's Spells.
O reconhecimento no navegador não permite que o Gemini invente ou execute
comandos de jogo. É necessária autorização no cliente e pareamento HTTPS.

**Nexus Vision foi retirado da central**. O comando de captura desapareceu
dos atalhos do painel e da busca, e POST /api/client/vision/analyze responde
HTTP 410 antes de ler o corpo da imagem; imagens não são analisadas nem
enviadas ao Gemini pela rota aposentada.

Conversas livres continuam disponíveis mesmo quando a consulta à lista
de magias está temporariamente indisponível. Pedidos explicitamente
identificados como conjuração não são executados nesse caso.

Os reservatórios RP continuam no navegador, separados da seleção de magias.
Os novos menus do Minecraft (F8) usam a estética Nexus e informam
corretamente a origem desses dados.
