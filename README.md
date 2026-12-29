# Mapa de Projetos e Políticas do MDA em Sergipe

Mapa interativo dos projetos financiados pelo Ministério do Desenvolvimento Agrário e Agricultura Familiar (MDA) em Sergipe, elaborado pela Superintendência Federal de Desenvolvimento Agrário de Sergipe (SFDA-SE).

Ao clicar em um município, abre-se uma caixa de diálogo com os projetos do MDA naquela localidade: edital, proponente, instrumento, objeto, público-alvo, beneficiários e informações específicas do município, como documentos emitidos nos mutirões e cestas de alimentos distribuídas. Cada projeto mostra estágio (por exemplo, "Em seleção"), órgão responsável, vigência e valores. O botão **programas sem município** no cabeçalho lista os programas ainda sem localização definida. Em cada município há também a aba **Políticas públicas**, com o histórico do Proinf (2009 a 2020) e séries anuais de Garantia-Safra, Pronaf, PAA, Fomento Rural, Proagro, Crédito Fundiário (PNCF) e assentamentos da reforma agrária. O campo de busca na lateral localiza qualquer um dos 75 municípios pelo nome.

## Estrutura

```
index.html                         página principal
css/style.css                      estilos
js/app.js                          lógica do mapa (Leaflet), busca e caixa de diálogo
data/municipios-geojson.js         malha municipal de Sergipe (IBGE 2025, simplificada)
data/projetos.js                   projetos por município e centroides (usado pelo mapa)
data/politicas.js                  séries municipais das políticas públicas (usado pelo mapa)
data/politicas-municipais.xlsx     planilha de origem das políticas públicas
data/programas-mda-sergipe.xlsx    planilha de origem dos programas, do Proinf e dos territórios (dez/2026)
data/projetos-por-municipio.json   os mesmos projetos em JSON legível
.github/workflows/pages.yml        publicação automática no GitHub Pages
```

## Executar localmente

Não há dependências para instalar. Abra o `index.html` no navegador ou, se preferir, use um servidor local:

```
python3 -m http.server 8000
```

Depois acesse http://localhost:8000.

## Publicar no GitHub Pages

1. Crie um repositório no GitHub e envie estes arquivos para a branch `main`.
2. Em **Settings > Pages**, em **Build and deployment**, escolha **Source: GitHub Actions**.
3. A cada `push` na `main`, o workflow publica o site em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.

## Atualizar os dados

Os dados exibidos no mapa estão em `data/projetos.js`, na estrutura `municipios > NOME DO MUNICÍPIO > lista de projetos`. Os nomes dos municípios devem ser idênticos aos da malha (campo `NM_MUN`), por exemplo "Graccho Cardoso" e "Itaporanga d'Ajuda". Cada projeto aceita os campos `nome`, `edital`, `processo`, `instrumento`, `proponente`, `objeto`, `publico_alvo`, `resultados`, `beneficiarios_se`, `equipamentos`, `beneficiarios_nome`, `valor` e `nota_local` (texto destacado como "Neste município"). A lista `centroids` guarda latitude e longitude do marcador de cada município.

### Políticas públicas

`data/politicas.js` guarda, por município, as séries de cada política. Ele foi gerado a partir de `data/politicas-municipais.xlsx` (uma aba por política, com a aba "Leia-me" descrevendo fontes e períodos). Para atualizar, gere o arquivo novamente a partir da planilha nova, mantendo os nomes dos municípios idênticos aos da malha.

## Fontes e tecnologias

- Malha municipal: IBGE, Municípios de Sergipe 2025.
- Projetos, Proinf e territórios: planilha "Programas do MDA em Sergipe" (atualização de dezembro de 2026), da SFDA-SE.
- Políticas públicas: Portal da Transparência (CGU), Banco Central (SICOR e Proagro), MDS (VIS DATA 3) e Incra, conforme a aba "Leia-me" da planilha `data/politicas-municipais.xlsx`.
- Mapa: [Leaflet](https://leafletjs.com/).
