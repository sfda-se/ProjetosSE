# Projetos e Políticas do MDA em Sergipe

Mapa interativo dos 75 municípios de Sergipe, com os projetos do MDA e as séries das políticas da agricultura familiar e da reforma agrária. Site estático (HTML, CSS e JavaScript), sem servidor e sem dependências externas: Leaflet e fontes estão na própria pasta.

Endereço depois de publicado: https://sfda-se.github.io/ProjetosSE/

## O que o mapa faz

- Clique em um município para ver duas abas: Projetos do MDA e Políticas públicas (Proinf, Garantia-Safra, Pronaf, PAA, Fomento Rural, Proagro, Crédito Fundiário, assentamentos do Incra). Cada política mostra a participação no total do estado e a posição do município.
- Filtros por ano do projeto e política pública (destaca os municípios com registro na política marcada).
- Lista de projetos pesquisável e ordenável; "Ver no mapa" destaca os municípios de cada projeto.
- Perímetros dos assentamentos do Incra (SIGEF) desenhados em verde. Clique em um perímetro para ver a ficha, e na aba Políticas públicas use "Ver no mapa". A camada liga e desliga na legenda.
- Painel dos Territórios da Cidadania, com comparação entre eles.
- CAF: cada município mostra os CAFs de pessoa física e jurídica, localização, caracterização, atividade, sexo e jovens, e a lista de associações e cooperativas com CAF. Para atualizar, rode `python3 scripts/extrair_caf.py Relatorio_Mensal.xlsx` (gera `fonte/caf-sergipe.json`, só com Sergipe) e depois `python3 scripts/atualizar_dados.py`.
- Transparência: cada bloco mostra fonte, período, data de atualização, explicação do programa e limites dos dados. A ficha do município começa com um resumo em frases simples. Há glossário de siglas e aviso de que o site é informativo e não presta atendimento (pedidos de informação pelo Fala.BR).
- Acessibilidade: link de salto para a busca, foco visível, navegação por teclado nas fichas, tamanho de letra ajustável, alto contraste e respeito à preferência por menos movimento.
- QR code da ficha de cada município (botão na ficha, também impresso no PDF), gerado com a biblioteca qrcode-generator (licença MIT, em `lib/qrcode.js`).
- Ficha do município em PDF (botão Imprimir).
- Link direto: `?m=Maruim` abre o município, `?p=P12` destaca um projeto. Os parâmetros se combinam (`?m=Maruim&p=P12`). O botão "Copiar link" do município já monta o endereço.
- Funciona em celular.

## Como atualizar os dados

Os dados vêm de três planilhas na pasta `fonte/` e de dois arquivos de apoio.

1. Substitua as planilhas em `fonte/` mantendo o nome do arquivo:
   - `programas-mda-sergipe.xlsx` (projetos, processos, vigência, Proinf, PAA e Fomento);
   - `politicas-municipais.xlsx` (séries anuais por município);
   - `pncf-assentamentos.xlsx` (comunidades do crédito fundiário);
   - `assentamentos-portarias.json` (projetos de assentamento criados por portaria do Incra e ainda fora da relação, com o texto do ato; o script os soma à lista e aos totais do município);
   - `territorios-quilombolas.json` (territórios de comunidades quilombolas reconhecidos por portaria do Incra; cada território aparece na ficha de todos os municípios em que está);
   - `assentamentos-sigef-se.geojson` (perímetros dos assentamentos no SIGEF/Incra, gerado pelo script em R da SFDA-SE; o script de atualização cruza cada perímetro com a relação do Incra pelo código do projeto).
2. Projeto novo ou mudança de municípios: edite `fonte/projetos.json` (municípios, temas e localização aproximada). Coordenadas dos marcadores: `fonte/centroides.json`.
3. Rode, na raiz do repositório:

```
pip install openpyxl
python3 scripts/atualizar_dados.py
```

O script confere os totais com as planilhas, valida os nomes dos municípios contra a malha do IBGE e **não grava nada se encontrar erro**. Ele regrava `data/projetos.js`, `data/politicas.js`, `data/assentamentos-geojson.js`, `data/meta.js` e `data/projetos-por-municipio.json`.

4. Envie os arquivos alterados ao GitHub. O site atualiza em alguns minutos.

## Estrutura

```
index.html          página principal
css/                estilos (paleta do Governo Federal) e fontes locais
js/app.js           lógica do mapa
data/               dados gerados pelo script (não editar à mão)
fonte/              planilhas de origem e arquivos de curadoria
scripts/            atualizar_dados.py
lib/leaflet/        biblioteca do mapa
fonts/              Space Grotesk e IBM Plex Sans (licença OFL)
og-image.png        imagem de pré-visualização ao compartilhar o link
favicon.svg         ícone da aba
```

## Domínio institucional

O GitHub Pages aceita domínio próprio (por exemplo, um subdomínio de gov.br). Em Settings > Pages > Custom domain, informe o endereço e peça ao responsável pelo DNS um registro CNAME apontando para `sfda-se.github.io`. Se o endereço mudar, atualize a URL de `og:image` no `index.html`.

## Fontes

Planilhas da SFDA-SE (programas e processos do SEI), Ministério do Desenvolvimento Agrário, Banco Central (SICOR), Incra (relação de projetos e SIGEF) e malha municipal do IBGE 2025. Detalhes e cuidados de leitura estão em "Fontes e notas", dentro do mapa.
