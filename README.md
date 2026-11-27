# Fibrarte — catálogo e administração

Catálogo público de artesanato, apresentação de artesãs e portfólios, com área administrativa autenticada para gerenciar peças, autoria, categorias, lixeira, informações institucionais e materiais de divulgação.

Esta versão dá continuidade ao projeto original de [krlos01ac-web](https://github.com/krlos01ac-web/Fibrartecatalogo), com reformulação visual e funcional. O repositório original permanece como referência histórica. A autorização e a licença de redistribuição devem ser registradas pelos responsáveis; este documento não concede uma nova licença.

## Executar localmente

Instale Node.js LTS compatível com as dependências e execute:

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

## Ambiente e publicação

A implementação atual permite exclusivamente o projeto Firebase `fibrarte-desenvolvimento`. Não remova essa proteção apenas para publicar. O build de desenvolvimento valida o projeto de destino. `npm run build` isoladamente não configura o Firebase automaticamente.

O código pode ficar no GitHub e o site no Firebase Hosting, usando o plano Spark dentro de suas cotas. Usar GitHub para guardar código não exige usar GitHub Pages. A publicação deve ser uma operação explícita e validada; não há publicação automática configurada por este documento.

As configurações `firebase.*.development.json` e `firestore.development.rules` são destinadas ao ambiente de desenvolvimento. Não publique regras ou conteúdo no projeto antigo de produção por engano.

## Continuidade

Leia [docs/CONTINUIDADE.md](docs/CONTINUIDADE.md). Não inclua senhas, tokens, contas de serviço, exportações do banco ou arquivos `.env` no GitHub.
