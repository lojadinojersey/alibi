# Álibi

Jogo de impostor para um único iPhone passado de mão em mão. Sem conta, sem servidor de jogo, sem internet durante a partida.

## Jogar e instalar no iPhone

1. Abra https://lojadinojersey.github.io/alibi/ no Safari.
2. Toque em Compartilhar e em "Adicionar à Tela de Início".
3. Abra pelo ícone uma vez com internet e espere alguns segundos. Depois disso, funciona sem conexão.

Cada envio para a branch main roda os testes e atualiza o site.

## Rodar no computador

`node servir.js` e abra http://localhost:4173

Testes das regras: `node --test testes/`

## Onde mexer

- `sem-alibi/words.js`: categorias e palavras.
- `sem-alibi/engine.js`: regras. Modos novos entram na lista `MODES`.
- `sem-alibi/app.js`: telas. `art.js`: ilustrações. `styles.css`: visual.
- `sem-alibi/sw.js`: modo offline. Depois de alterar qualquer arquivo, aumente o número em `CACHE`, senão o iPhone continua com a versão antiga.

## Modos

- **Clássico**: a proposta original.
- **Último palpite**: o impostor eliminado diz a palavra em voz alta; o app revela a certa e o grupo marca se acertou. Se acertar, os impostores vencem.
- **Cúmplice** (5 jogadores ou mais): um jogador vê a palavra e os nomes dos impostores. Vence se algum impostor vencer, mesmo que ele próprio já tenha saído.
- **Caos**: de nenhum impostor até o máximo do grupo, em segredo (15% de chance de não haver nenhum). A votação ganha a opção "Não há impostor", que encerra a partida se vencer. Ela some depois que um impostor cai.

**Maníaco** (opção com dois ou mais impostores, ou no Caos): um dos impostores pode ser o Maníaco, com chance configurável. Só vence se for o único impostor vivo no final. Não tem direito ao último palpite.

## Contagem de rodadas com mais de um impostor

Quando um impostor cai, a rodada conta para os que ficaram e depois vale a opção escolhida: zerar, perder N rodadas ou não alterar.

## Outras regras

- Os limites de impostores e rodadas dependem do grupo e do modo.
- Se os impostores vivos (com o cúmplice) chegarem à metade dos jogadores vivos, vencem na hora.
- Empate: todos os ativos votam de novo, só entre os empatados. A partir do segundo empate, o grupo pode sortear.
- Ninguém vota em si mesmo.
