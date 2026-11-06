# Vinyl Haven

Mock de loja virtual de discos de vinil com toca-discos interativo, catálogo de álbuns e carrinho.

## Estrutura

- `index.html` — estrutura HTML5 da loja (header, toca-discos, estante, carrinho, toast).
- `css/styles.css` — estilos com custom properties (paleta aconchegante: papel envelhecido, madeira, âmbar quente) e animações.
- `js/app.js` — lógica vanilla ES6+: catálogo, Web Audio API procedural, arrastar & soltar, filtros, busca, carrinho.

## Como rodar

Basta abrir o `index.html` em um servidor local estático ou via file:// — não há build.

```bash
# opção 1: servir estaticamente
python -m http.server 8080
# opção 2: qualquer outro servidor estático
```

- Google Fonts e fontes são carregadas do CDN (fonts.googleapis.com).
- Áudio gerado proceduralmente via Web Audio API — nenhum arquivo externo.

## Funcionalidades

- Toca-discos: play/pause, RPM 33/45, volume, scratch, som procedural Lo-Fi + chiado de vinil (noise procedural com pops).
- Drag & drop: arrastar capa do álbum para o prato do toca-discos; ou botão "tocar".
- Catálogo: 6 álbuns fictícios, filtros por gênero, busca em tempo real.
- Carrinho: adicionar/remover, contador, subtotal, drawer, checkout.
