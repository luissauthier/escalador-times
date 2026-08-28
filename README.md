# Times de Vôlei

Site simples para organizar times de vôlei amador: cadastre o grupo, avalie os jogadores de forma anônima e monte dois times o mais equilibrados possível.

Tudo funciona no navegador, sem servidor e sem banco de dados. Os dados ficam salvos no próprio aparelho (`localStorage`) e podem ser exportados em um arquivo JSON.

## Como usar

1. Abra `index.html` no navegador ou acesse o site no GitHub Pages.
2. Em **Jogadores**, cadastre os nomes do grupo.
3. Em **Avaliar**, cada pessoa escolhe o próprio nome e dá nota de 1 a 10 para os colegas. Ninguém se avalia e as notas individuais não aparecem publicamente — só a média.
4. Em **Times**, marque quem vai jogar a rodada e toque em **Montar Times**.
5. Em **Dados**, exporte um backup de vez em quando.

O site começa vazio. Se quiser só testar, use **Carregar dados de exemplo** na aba Dados.

## Publicar no GitHub Pages

1. Envie este projeto para um repositório no GitHub.
2. Abra **Settings**.
3. Entre em **Pages**.
4. Em **Build and deployment**, escolha **Deploy from a branch**.
5. Selecione a branch `main` e a pasta `/ (root)`.
6. Salve e aguarde alguns minutos. O site ficará em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.

Não é necessário build, Node.js nem backend. Basta os arquivos `index.html`, `style.css` e `app.js` na raiz do repositório.
