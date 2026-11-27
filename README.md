# 🌿 Fibrarte — Catálogo Oficial de Artesanato

Catálogo digital desenvolvido para a **Fibrarte**, valorizando o artesanato em fibra de bananeira, as histórias das artesãs e suas criações. Reúne consulta pública das peças, contato institucional pelo WhatsApp e uma área administrativa para cuidar do catálogo.

**Repositório atual:** [fibrarte-projeto/fibrarte-catalogo](https://github.com/fibrarte-projeto/fibrarte-catalogo).

**Catálogo atualizado:** [fibrartecatalogo.web.app](https://fibrartecatalogo.web.app/). **Administração:** [fibrartecatalogo.web.app/admin](https://fibrartecatalogo.web.app/admin). Publicado em 27/11/2026 no projeto Firebase `fibrarte-desenvolvimento`; o endereço anterior `fibrarte-desenvolvimento.web.app` também recebe a mesma versão para preservar links existentes.

**Versão anterior na Vercel:** [fibrarte-catalogo.vercel.app](https://fibrarte-catalogo.vercel.app). Esse endereço pertence à publicação original e não foi atualizado por esta entrega.

## ✨ Principais funcionalidades

- **Catálogo público:** fotografias, nomes, descrições, preços, autoria, categorias, materiais e medidas; apresentação de variações P/M/G quando cadastradas.
- **Busca e filtros:** pesquisa de peças e combinação de categorias, artesãs e faixa de preço.
- **Artesãs e portfólios:** apresentação pública e links individuais estáveis.
- **Consulta pelo WhatsApp:** contato com a Fibrarte com mensagem relacionada à peça. O catálogo não implementa carrinho, pagamento ou processamento de pedidos.
- **Administração autenticada:** acesso por Firebase Authentication e verificação de administradora ativa; cadastro e edição de peças e artesãs.
- **Fotografias:** seleção de imagens ou captura pelo dispositivo, conforme suporte do navegador.
- **Lixeira:** arquivamento, restauração individual e em lote e exclusão definitiva com confirmação e autorização. Não há limpeza automática após 30 dias.
- **Divulgação:** compartilhamento, QR Code avulso, catálogos e portfólios em PDF nos modelos compacto e detalhado; placas em PDF e PNG com opção de impressão.
- **Informações institucionais:** contatos centralizados e utilizados no rodapé público e nos materiais gerados.
- **Exportações manuais:** CSV, JSON e ZIP de fotografias; não equivalem a um backup completo restaurável.
- **Atualização de dados:** consultas e assinaturas do Firestore com tratamento de carregamento, falhas e confirmação das operações administrativas pelo servidor.
- **Responsividade e recursos PWA:** interface para computador e celular, manifesto e service worker. O cache de recursos não garante acesso completo aos dados offline; operações administrativas exigem conexão. A instalação depende do navegador e do ambiente publicado.

## 🛠️ Tecnologias utilizadas

- React 18 e TypeScript 5.
- Vite 6, Tailwind CSS 4 e folhas CSS compartilhadas.
- Lucide React para ícones; Crimson Pro e Courier Prime para tipografia institucional.
- Firebase Authentication e Firestore Web SDK.
- `pdf-lib`, `qrcode` e `jszip` para materiais e exportações no navegador.
- Testes com o executor nativo do Node.js e testes de segurança no emulador Firestore.

As versões efetivamente instaladas são registradas em `package-lock.json`. O código fica no GitHub; a publicação proposta para esta versão é o Firebase Hosting clássico. Não há pipeline de CI/CD automático configurado.

## Origem e créditos

Esta versão dá continuidade ao projeto original de [krlos01ac-web](https://github.com/krlos01ac-web/Fibrartecatalogo), com reformulação visual e funcional. O repositório original permanece como referência histórica. A autorização e a licença de redistribuição devem ser registradas pelos responsáveis; este documento não concede uma nova licença.

## 🚀 Como executar localmente

Instale Node.js LTS compatível com as dependências, npm e Git. Clone o repositório com uma conta autorizada, pois ele foi criado como privado:

```powershell
git clone https://github.com/fibrarte-projeto/fibrarte-catalogo.git
cd fibrarte-catalogo
```

Instale as dependências e configure o ambiente:

```powershell
npm ci
Copy-Item .env.example .env.development.local
# Preencha o arquivo local com a configuração Web do Firebase autorizado.
npm run dev
```

O endereço padrão é http://localhost:3000. Para testar no celular na mesma rede, use o endereço de rede exibido pelo Vite. O localhost do celular não aponta para o computador.

## Validar

```powershell
npm test
npm run build:development
```

Os testes das regras usam exclusivamente o emulador, conforme `scripts/test-firestore.ps1`. Esse script exige Java 21 e as ferramentas locais indicadas nele. Os geradores de demonstrações em `scripts/validate-*.cjs` também dependem de recursos locais e dados em `output/`, que não integram o repositório.

## 🔐 Variáveis de ambiente e acesso ao banco

Copie [`.env.example`](.env.example) para `.env.development.local` e preencha a configuração Web do projeto Firebase autorizado:

| Variável | Finalidade |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | Chave pública da configuração Web Firebase |
| `VITE_FIREBASE_AUTH_DOMAIN` | Domínio de autenticação |
| `VITE_FIREBASE_PROJECT_ID` | Identificador do projeto autorizado |
| `VITE_FIREBASE_STORAGE_BUCKET` | Campo da configuração Web; não habilita Storage sozinho |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Campo da configuração Web; não habilita notificações sozinho |
| `VITE_FIREBASE_APP_ID` | Identificador do aplicativo Web |
| `VITE_PUBLIC_BASE_URL` | Base pública usada nos links e QR Codes |

Valores `VITE_*` são incluídos no código entregue ao navegador: **não são um local seguro para senhas ou tokens privados**. A configuração Web identifica o projeto; as regras do Firestore e a autenticação controlam o acesso. A antiga variável `VITE_ADMIN_PASSWORD` não é utilizada.

Baixar o código não baixa o banco. Configurar a aplicação para o Firebase real permite as leituras públicas autorizadas; autenticar uma administradora autorizada permite operações reais nesse mesmo banco, inclusive durante execução local. Use o emulador ou um projeto separado para testes de escrita. O login Google do console e o login administrativo do site são acessos distintos.

Não use localhost ou endereços de rede local em materiais para distribuição externa. Configure a base pública correta antes de gerar arquivos destinados à divulgação.

## 🔒 Segurança e boas práticas

- Não versionar arquivos `.env`, credenciais de contas de serviço, senhas, tokens, exportações do banco ou códigos de recuperação.
- Preservar a autenticação e a verificação de administradora ativa; não substituir por senha fixa no frontend.
- Validar regras no emulador antes de qualquer alteração ou publicação.
- Manter separação entre desenvolvimento e produção e confirmar o destino de cada operação.
- Não confundir cache local com confirmação de escrita no servidor.

Este README não certifica uma auditoria de todo o histórico nem a configuração atual de restrições de chave/domínio no Google Cloud. Essas condições precisam ser verificadas no ambiente correspondente.

## Ambiente e publicação

A implementação atual permite exclusivamente o projeto Firebase `fibrarte-desenvolvimento`. Não remova essa proteção apenas para publicar. O build de desenvolvimento valida o projeto de destino. `npm run build` isoladamente não configura o Firebase automaticamente.

O código pode ficar no GitHub e o site no Firebase Hosting, usando o plano Spark dentro de suas cotas. Usar GitHub para guardar código não exige usar GitHub Pages. A publicação deve ser uma operação explícita e validada; não há publicação automática configurada por este documento.

As configurações `firebase.*.development.json` e `firestore.development.rules` são destinadas ao ambiente de desenvolvimento. Não publique regras ou conteúdo no projeto antigo de produção por engano.

## Continuidade

Consulte o [índice da documentação](docs/README.md), o [guia de uso](docs/USO.md) e as [instruções de continuidade](docs/CONTINUIDADE.md). Requisitos e validações de etapas antigas estão separados em `docs/historico/` e não representam pendências atuais. Backup completo e restauração integral permanecem pendentes para avaliação futura.

Não inclua senhas, tokens, contas de serviço, exportações do banco ou arquivos `.env` no GitHub.

## 📄 Licença

O projeto original declara: “Este projeto é desenvolvido para o catálogo da Fibrarte. Todos os direitos reservados.” Essa declaração é preservada como referência da origem. Nenhuma licença aberta foi acrescentada a esta versão. A equipe responsável deve formalizar as permissões de uso e continuidade, incluindo código, marca, fotografias e ilustrações; bibliotecas de terceiros mantêm suas próprias licenças.
