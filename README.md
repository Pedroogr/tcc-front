# Cattle Auction — Interface web (front-end)

Interface da plataforma de remates de gado desenvolvida como Trabalho de
Conclusão de Curso. Atende compradores, vendedores, casas de leilões,
administradores e pisteiros, e inclui a estação de reconhecimento de gestos que
ajuda o pisteiro a perceber a primeira mão levantada no recinto.

A API, o banco de dados e o serviço de inferência em GPU estão no repositório
[tcc-back](https://github.com/Pedroogr/tcc-back).

## Funcionalidades

- **Comprador:** cadastro, listagem de remates, pedido de liberação para
  lances, sala do remate com transmissão ao vivo, envio de lances e área
  *Meus arremates*.
- **Vendedor:** cadastro com dados do produtor e área *Minhas vendas*.
- **Casa de leilões:** cadastro por convite, criação de remates, cadastro de
  lotes com imagens, aprovação de compradores, controle do lote em pista,
  transmissão pela câmera e microfone, histórico nominal de lances,
  encerramento do lote, *Vendas / Arremates* e códigos temporários para
  pisteiros.
- **Administrador:** painel de convites para cadastro de casas de leilões.
- **Pisteiro:** acesso por código temporário, busca de compradores aprovados e
  registro de lances presenciais com revisão antes do envio.
- **Estação de gestos:** captura da câmera, estimativa de pose com YOLO11
  Pose, detecção da primeira mão levantada e envio do alerta com imagem
  destacada ao pisteiro.

## Tecnologias

- React 19, TypeScript e Vite
- Tailwind CSS 4 e componentes Radix UI
- Socket.IO para atualização em tempo real e WebRTC para a transmissão
- ONNX Runtime Web (WebGPU, com WASM como alternativa) para a inferência de
  pose no navegador
- Vitest e Testing Library nos testes unitários; Playwright nos testes de
  ponta a ponta

## Rotas principais

| Rota                              | Tela                                     |
| --------------------------------- | ---------------------------------------- |
| `/`                               | remates, autenticação e áreas dos usuários |
| `/cadastro-escritorio/<token>`    | cadastro da casa de leilões por convite  |
| `/admin`                          | painel administrativo de convites        |
| `/operator`                       | acesso e lances do pisteiro              |
| `/gesture-station/<id-do-remate>` | estação de gestos do remate              |

## Estrutura

```text
src/
  pages/      telas de usuários e casas de leilões (remates, lotes, vendas)
  admin/      painel do administrador
  operator/   telas do pisteiro e alerta de gestos
  gesture/    estação de gestos: captura, inferência, regras de pose e rastreamento
  components/ componentes compartilhados (transmissão, lances, layout)
  api/        clientes HTTP e Socket.IO da API
  design/     tokens e base visual
public/models/ modelos YOLO11 Pose em ONNX usados no navegador
tests/        testes de ponta a ponta (Playwright)
tests/unit/   testes unitários (Vitest)
```

## Requisitos

- Node.js 20 ou superior e npm
- API do [tcc-back](https://github.com/Pedroogr/tcc-back) em execução
- Navegador atualizado (Chrome ou Firefox); WebGPU é recomendado para a
  inferência local

## Configuração local

```bash
npm install
cp .env.example .env
npm run dev          # http://localhost:5173
```

Variáveis do `.env`:

| Variável                      | Descrição                                                       |
| ----------------------------- | --------------------------------------------------------------- |
| `VITE_API_URL`                | endereço da API (`http://localhost:3000`)                       |
| `VITE_GESTURE_INFERENCE_MODE` | `local` (navegador) ou `remote` (serviço em GPU)                |
| `VITE_GESTURE_SERVER_URL`     | WebSocket do serviço de inferência, usado no modo `remote`      |

O token do serviço de inferência é informado na própria estação de gestos e
nunca deve ser gravado no `.env`. O arquivo `.env.demo` é usado pelo
`npm run build:demo`, que gera a versão servida na demonstração pública
(API e inferência no mesmo endereço, em `/api` e `/v1/pose`).

## Scripts

| Comando                | Descrição                                        |
| ---------------------- | ------------------------------------------------ |
| `npm run dev`          | servidor de desenvolvimento                      |
| `npm run build`        | verificação de tipos e build de produção         |
| `npm run build:demo`   | build da demonstração pública                    |
| `npm run preview`      | serve o build localmente                         |
| `npm run lint`         | ESLint                                           |
| `npm run test:unit`    | testes unitários (Vitest)                        |
| `npm run test:e2e`     | testes de ponta a ponta (Playwright)             |
| `npm run check:tokens` | verifica os tokens de cor e o contraste (WCAG AA) |

## Testes

```bash
npm run test:unit
npx playwright install chromium   # apenas na primeira vez
npm run test:e2e
```

Os testes de ponta a ponta sobem o Vite automaticamente e simulam as respostas
da API e do Socket.IO, então não precisam do back-end em execução. Eles cobrem
autenticação dos perfis, sala do remate, lances e histórico, notificações de
arremate, falhas temporárias de comunicação, telas do pisteiro, estação de
gestos e informações pós-remate.

## Estação de gestos

A estação é aberta pela casa de leilões na sala do remate (*Abrir estação de
gestos*) e deve ficar em um computador com câmera voltada para a plateia. A
inferência pode rodar:

- **localmente**, em um Web Worker com ONNX Runtime Web, usando WebGPU quando
  disponível e WASM como alternativa;
- **remotamente**, enviando quadros JPEG por WebSocket autenticado ao
  `gesture-server` do back-end, que executa o modelo em GPU com CUDA.

A detecção exige confiança mínima dos pontos corporais e persistência do gesto
por várias amostras antes de gerar o alerta. Não há reconhecimento facial e o
alerta não registra lance: o pisteiro confirma a oferta manualmente.

### Benchmark

Para coletar métricas de latência, acrescente `?benchmark=1` à rota da
estação:

```text
http://localhost:5173/gesture-station/ID_DO_REMATE?benchmark=1
```

O modo calcula p50/p95 de resposta, inferência, RTT, rastreamento,
apresentação e captura até apresentação, e permite exportar um JSON só com
agregados numéricos (sem imagens, poses ou token). As amostras não exportadas
são descartadas ao recarregar a aba. O procedimento completo está em
`tcc-back/gesture-server/docs/lan-validation.md`.

## Demonstração pública

A demonstração pública temporária é orquestrada pelo `tcc-back`, que compila
este front com `npm run build:demo` e o publica por um Cloudflare Quick Tunnel.
Consulte o README do [tcc-back](https://github.com/Pedroogr/tcc-back) para os
comandos.
