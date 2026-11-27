# Correção local de sincronização

> Arquivo histórico, arquivado em 27/11/2026. As observações abaixo descrevem o estado na data de cada etapa, não uma configuração atual completa. Para continuidade e responsabilidades atuais, consulte [README](../../README.md) e [Continuidade](../CONTINUIDADE.md). A usuária confirmou a passagem da propriedade do Firebase à conta técnica em 27/11/2026. Referências antigas a ausência de publicação, bloqueio de escritas e funcionalidades futuras foram superadas; não devem orientar operações atuais.

## Ambiente Firebase de desenvolvimento — configurado em 19/11/2026

Esta seção substitui as orientações históricas abaixo que pediam manter o app sem configuração Firebase.

- Projeto independente: `fibrarte-desenvolvimento` (Fibrarte Desenvolvimento), criado na conta pessoal confirmada pela usuária.
- Plano confirmado no console: Spark, US$ 0/mês. Sem vínculo de faturamento, cartão, upgrade, Analytics ou Gemini habilitado na criação.
- Firestore Standard: banco `(default)`, região `southamerica-east1` (São Paulo). Banco criado vazio, sem migração e sem produtos de teste.
- Authentication: somente e-mail/senha habilitado; login por link de e-mail não habilitado. Modelos de e-mail em português (Brasil), com ação de recuperação no domínio Firebase do próprio projeto. `localhost` já consta como domínio autorizado.
- Nenhuma conta de usuário ou privilégio administrativo foi criada nesta configuração. A sessão Google do console não é uma sessão administrativa da aplicação.
- Regras publicadas exclusivamente no desenvolvimento, após confirmação explícita da leitura pública: `products/{id}`, `artisans/{id}` e `settings/store` podem ser lidos sem login. TODAS as escritas são negadas, inclusive de usuários autenticados. Outros caminhos e subcoleções não têm acesso público.
- Esses caminhos públicos não devem conter dados privados. Antes de implementar lixeira, campos privados ou rascunhos, revisar regras e consultas.
- Cópia das regras: `firestore.development.rules`. Não há arquivo de deploy, alias produtivo ou pipeline instalado nesta etapa.
- Configuração pública local: `.env.development.local`, coberta por `.env.*` do `.gitignore`. Carrega em `npm run dev`, mas não no build padrão de produção. Não inclui senha administrativa ou chave privada. Storage continua sem configuração e sem habilitação.
- Firebase CLI não foi instalado: o console autenticado permitiu fazer a configuração sem acrescentar ferramentas/dependências.
- Storage, backups, tarefas agendadas e Hosting não foram habilitados. Produção e Vercel não foram acessados ou alterados.

### Verificações realizadas nesta configuração

1. Conta confirmada expressamente antes da criação. Projeto novo com ID exclusivo, sem seleção de projeto existente.
2. Região São Paulo e plano Spark confirmados pelo console.
3. Simulador de regras: leitura anônima de produto permitida; criação anônima negada; exclusão por usuário autenticado simulado negada. Nenhuma simulação grava documentos.
4. Configuração resolvida pelo Vite: desenvolvimento aponta ao projeto aprovado e domínio correspondente; build padrão de produção não carrega esse arquivo local.
5. Aplicação real em localhost: exibiu `Catálogo vazio confirmado pelo servidor.`. Não foram inseridos produtos fictícios.
6. `npm test`: 14 testes com mocks aprovados. `tsc --noEmit`: aprovado.
7. Captura da validação local: `output/firebase/catalogo-desenvolvimento.jpg`.

### Como iniciar localmente

```powershell
npm run dev -- --configLoader runner
```

O carregador runner contorna a restrição local do carregador padrão do Vite observada neste ambiente. O teste desta configuração usou `http://127.0.0.1:3100/` com o servidor limitado à interface local.

Não copiar este ambiente para Vercel. Variáveis definidas no terminal têm precedência; não injetar variáveis produtivas. Continuar com todas as funções remotas de escrita bloqueadas em `src/services/firebase.ts`.

### Pendências para a próxima etapa

- Implementar login e recuperação de senha na aplicação, com sessão segura e mensagens apropriadas.
- Criar a primeira conta administrativa por fluxo controlado, sem compartilhar sua senha no chat, e implementar lista privada de UIDs autorizados.
- Validar autenticação/autorização com contas de teste antes de permitir qualquer escrita. Ter conta Authentication não deve conceder privilégios.
- O envio real de e-mail de recuperação, login de usuário, CRUD e transferência de administração ainda não foram testados: não há contas de teste nem integração de autenticação no app.
- Avaliar solução gratuita para fotos e backup. Não habilitar Blaze, Storage, backups pagos ou agendamentos sem nova decisão.
- Depois, conceder acesso ao projeto à conta institucional conforme autorização específica. Não confundir IAM do projeto com papéis no catálogo.

## Histórico — validação da correção antes da conexão ao desenvolvimento


Esta pasta não contém repositório Git. Não houve branch, commit, deploy, migração ou acesso ao Firestore real.

## Comportamento

- O catálogo não lê produtos do IndexedDB antigo nem escreve produtos na inicialização.
- `initDatabase` apenas prepara a estrutura; não insere nem modifica exemplos.
- O Firebase usa cache em memória, sem reabrir a fila persistente de versões anteriores.
- Apenas snapshots sem `fromCache` e sem `hasPendingWrites` alimentam o catálogo. Uma resposta vazia do servidor substitui a lista por uma lista vazia.
- Dados de cache não são exibidos nesta etapa. Sem confirmação do servidor, a interface informa a situação e após 12 segundos informa falha de conexão. Há nova tentativa manual e o listener também pode recuperar a conexão.
- Erros de permissão têm mensagem própria. Ausência de configuração é distinta de catálogo vazio.
- Exclusões remotas atualizam a lista e fecham detalhes de produtos removidos.
- Todas as escritas remotas (produtos e configurações) rejeitam com erro explícito antes de chamar o SDK. A senha atual libera apenas a navegação: não habilita escrita.
- Cadastro e edição podem ser consultados/preenchidos, mas salvar fica desabilitado. Exclusão e salvar contato também ficam desabilitados.
- O formulário trata rejeição, libera nova tentativa, mantém campos e fotografia, impede chamadas simultâneas e mantém ID entre tentativas.
- O formulário mantém dados durante uma falha na sessão; não promete rascunho após recarregar a página.

## Validação automatizada isolada

Executar na raiz:

```powershell
npm test
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build --configLoader runner
```

Os testes usam node:test, TypeScript e vm, já disponíveis no projeto. O carregador substitui Firebase e hooks por mocks; imports inesperados falham. Não há SDK Firebase real nem acesso de rede nos testes. São testes de lógica com um harness de hooks, não testes DOM ou de navegador.

Cobertura: ausência de Firebase, banco vazio, produtos remotos, cache antigo/pendente, exclusão remota do último item, bloqueio de todas as escritas, permissão negada, reinicialização, inicialização sem exemplos, formulário após erro, repetição simultânea, retry da consulta, timeout e ID estável.

## Validação manual sem produção

1. Manter ausentes variáveis Firebase de produção, inclusive no terminal. Não preencher `.env.local` com produção para esta revisão.
2. Executar `npm run dev` e abrir localhost. Deve informar Firebase não configurado, sem exibir os três exemplos mesmo que existam no IndexedDB antigo.
3. Conferir a mensagem de bloqueio na gestão, se houver senha local de navegação já configurada. Não reutilizar senha produtiva. QR Code e exportações permanecem disponíveis.
4. Revisar os testes para os estados remotos simulados. Acesso a produtos remotos reais não faz parte desta validação.
5. Para teste integrado posterior, preparar emulador/projeto isolado e roteamento explícito antes de iniciar o app. Esta correção não adiciona configuração de emulador nem habilita escrita.

## Limitações e próxima etapa

- Escritas não estão habilitadas. Confirmação remota de uma escrita bem-sucedida deve ser implementada e testada junto da autenticação/autorização; não existe fallback de sucesso local.
- Regras publicadas, custos e permissões reais não foram verificados. O bloqueio no frontend não substitui regras do Firestore.
- Versões antigas publicadas ou abas antigas continuam com seu código anterior; esta alteração local não as corrige. Não apagar caches existentes indiscriminadamente: podem conter dados locais únicos. Não reutilizar uma aba antiga para validar produção.
- O cache persistente antigo permanece intacto, mas não é consumido por esta versão. Não houve exclusão de dados locais ou remotos.
- Sem consulta offline de produtos nesta etapa, por escolha de segurança.
- Acessibilidade visual, comportamento em dispositivos reais e integração com SDK/emulador ainda exigem validação.
- O build emite aviso de bundle acima de 500 kB. Divisão de bundle fica fora desta correção.


## Autenticação administrativa — implementação local para revisão

### Fluxo e limites

- `AdminLoginModal` substitui o modal de senha fixa. Não há fallback para `VITE_ADMIN_PASSWORD` ou `fibrarte_unlocked`.
- `adminAuth.ts` usa Firebase Authentication (e-mail/senha, recuperação por e-mail e signOut). Não existe criação de usuário no aplicativo.
- A sessão do SDK persiste apenas na aba/sessão do navegador. Restauração exige confirmação remota de autorização; dados de cache não concedem acesso.
- Apenas o projeto `fibrarte-desenvolvimento` pode inicializar Firebase nesta versão. Configuração de outro projeto é rejeitada antes da inicialização.
- A autorização usa `administrators/{uid}` com `active: true`. A regra proposta permite get somente do próprio documento ativo, nega listagem e todas as modificações pelo cliente. Registro ausente/inativo não autoriza.
- Todas as escritas de catálogo/configuração continuam negadas no serviço e nas regras, inclusive para uma administradora autorizada.
- Listener observa revogação do registro; revalidação de token e registro ocorre também a cada 60 segundos enquanto a página está ativa. Não é revogação instantânea universal: rede, SDK e suspensão de aba influenciam a detecção. A perda de confirmação bloqueia a interface. Regras do servidor são a fronteira de segurança.
- Sair bloqueia imediatamente as telas e chama signOut; se o SDK falhar, a interface informa o problema e permanece bloqueada localmente.
- A resposta da recuperação não confirma se um endereço existe. Erros de conexão, limite de tentativas, credenciais e autorização têm mensagens específicas.

### Primeira administradora — procedimento controlado

Executar apenas após autorização explícita, no console do projeto de DESENVOLVIMENTO:

1. Revisar e publicar `firestore.development.rules`. A alteração nova permite somente a leitura do próprio registro ativo de administradora; não libera escrita alguma.
2. Em Authentication > Usuários, criar a conta por e-mail/senha. A titular define a senha diretamente no navegador; não colocar a senha no chat, código, arquivo de ambiente ou documentação. Não usar a senha da conta Google como senha da aplicação.
3. Copiar o UID atribuído pelo Authentication. Não usar e-mail como ID do documento.
4. Em Firestore, criar manualmente `administrators/{UID}` com campo booleano `active: true`. Não inserir senha, token ou chave. Não é necessário publicar a lista nem adicionar produtos.
5. Fazer login local e confirmar acesso de leitura à gestão. Testar saída e restauração por recarga. As escritas continuam bloqueadas.
6. Revogar pelo console alterando `active` para `false`. Confirmar bloqueio; depois reativar somente com autorização da responsável. Não há botão público de promoção de privilégios.
7. Recuperação: solicitar o link na aplicação; a titular abre o e-mail e redefine a senha diretamente na página do Firebase.

A conta responsável pelo console e a conta administrativa do app são identidades distintas, mesmo usando o mesmo e-mail. Adicionar futuras administradoras ou transferir responsabilidade exige procedimento controlado no console; o app não gerencia essa lista.

### Testes desta implementação

- 31 testes automatizados isolados com mocks: login válido/inválido/inexistente, autorização ausente, recuperação e rede, saída, restauração sem cache, revogação, expiração, callbacks atrasados, proteção de rotas e as regressões de sincronização.
- TypeScript sem emissão aprovado.
- Testes com mocks não comprovam regras publicadas, entrega real de e-mail ou credenciais reais. Essas verificações dependem de publicação autorizada e criação controlada de contas no desenvolvimento.
- Não foram criadas contas, publicados privilégios ou alterados dados produtivos durante a implementação local.

### Antes de liberar escritas

Implementar validação de campos nas regras, política de autoria e preço, operações online com confirmação remota e testes no emulador/projeto isolado para todos os perfis. Autenticação isolada não é autorização para habilitar CRUD.


## Separação de navegação e redesign do login — 19/11/2026

Esta seção descreve a interface atual e substitui as referências anteriores a um modal de login no catálogo.

### Rotas disponíveis

- `/`: somente catálogo público, sem login, links administrativos, e-mail da sessão ou alertas de autenticação. O catálogo não inicia o observador de sessão administrativa.
- `/admin`: página própria de login e recuperação. Sessão autorizada é redirecionada ao painel.
- `/admin/painel`: gestão protegida. Aguarda restauração/validação pelo servidor antes de mostrar conteúdo; sessão ausente, não autorizada ou com erro leva a `/admin`.
- Funcionalidades existentes permanecem no painel: `?tela=cadastro`, `?tela=cadastro&editar=ID` e `?tela=relatorios`. Essas URLs permitem histórico e atualização direta sem confundir edição com um novo cadastro. Peça ausente é informada explicitamente.
- `/artesas` e `/artesas/:id` não foram implementadas. Não há cadastros fictícios; destinos ainda indisponíveis mostram página não encontrada.
- Parâmetros antigos de gestão em `/` não abrem mais login no catálogo. Usar `/admin` diretamente.

O roteamento local usa History API (`pushState`, `replaceState` e `popstate`) sem dependências novas. Redirecionamentos de autenticação substituem a entrada do histórico. O botão Voltar funciona para a navegação entre páginas e subtelas.

Sair bloqueia a interface, chama Firebase signOut e substitui a URL por `/admin`. Restauração da sessão continua a cargo do Firebase e da autorização remota existente. O endereço administrativo não é segredo ou mecanismo de proteção.

### Identidade e acessibilidade

- Logotipo oficial existente e cores/fontes institucionais preservados.
- Fundo com `src/assets/banana-leaves.svg`, ilustração vetorial original criada para este projeto, sem imagens de terceiros ou dependências externas. Não foi copiada referência de Dribbble/Mobbin.
- A imagem de referência mencionada na solicitação não estava disponível; a composição segue os critérios textuais fornecidos.
- Cartão claro, formulário vertical, foco visível, campos e botão principal de 50 px, ações secundárias de pelo menos 44 px, labels e mensagens com role alert/status.
- Contrastes calculados: texto secundário sobre cartão acima de 6:1, botão principal acima de 9:1 e contorno dos campos acima de 3:1. Contraste não equivale a certificação completa de acessibilidade.
- A página cresce verticalmente em telas baixas; não usa altura fixa ou bloqueio de zoom. Não há armadilha de foco própria de modal.

### Links diretos e hospedagem

- `vercel.json` aponta o rewrite SPA para `/index.html`, conforme a orientação da Vercel para aplicações Vite.
- Ícones, manifesto e registro do Service Worker em `index.html` usam caminhos absolutos da raiz, evitando requisições incorretas em `/admin/painel`.
- Nenhum deploy foi executado. A configuração está preparada localmente, mas a validação da infraestrutura real da Vercel permanece pendente.

### Testes e evidências

- `npm test`: 45 testes aprovados, incluindo regressões de sincronização e autenticação, isolamento público, rotas, guardas de autenticação/autorização, login/saída, restauração, histórico e links diretos.
- TypeScript `--noEmit`: aprovado. Build Vite com `--configLoader runner`: aprovado; mantém aviso de bundle acima de 500 kB.
- Navegador local, Firebase de desenvolvimento: catálogo sem administração; `/admin/painel` sem sessão redireciona a `/admin`; recuperação alterna corretamente; Voltar ao catálogo, histórico Voltar e refresh de `/admin` confirmados.
- Layouts medidos em iframes locais: 1366×900 e 390×844 sem overflow horizontal; 320×700 e 390×420 permitem rolagem vertical sem overflow horizontal. A mudança de viewport da ferramenta não afetou a janela; por isso foram usadas prévias HTML locais com viewport interno fixo. Isso não substitui teste em celular físico/teclado virtual real.
- Foco por teclado confirmado de E-mail para Senha.
- Capturas em `output/login/`; arquivos `preview-*.html` são artefatos de teste local, não telas do produto.
- Credenciais válidas/inválidas, conta sem autorização, saída, restauração e envio de recuperação foram testados com mocks nesta etapa. Não foram reutilizadas senhas pessoais nem enviados e-mails de teste reais. Login real e entrega de e-mail devem ser conferidos pela titular sem fornecer senha ao chat.

### Validação manual

Executar `npm run dev -- --configLoader runner` e usar o endereço exibido pelo Vite. O servidor de revisão desta sessão usou `http://127.0.0.1:3100/`.

1. Abrir `/`: confirmar ausência de login/links administrativos.
2. Abrir `/admin/painel` sem sessão: deve ir para `/admin`.
3. Em `/admin`, entrar com a conta autorizada: deve ir para `/admin/painel`. Recarregar e aguardar a confirmação remota.
4. Sair: deve retornar a `/admin`; o histórico não pode conceder acesso sem autorização.
5. Conferir recuperação com e-mail controlado e navegação por teclado.
6. Validar no dispositivo real e, futuramente, na hospedagem após autorização de deploy.

Nenhuma alteração no serviço de autenticação, configuração de ambiente ou regra do Firestore foi feita neste redesign. Todas as operações de escrita continuam bloqueadas. Não houve acesso à produção, migração, serviço pago, commit ou deploy.


## Gerenciamento seguro de produtos — implementação local para revisão

Esta seção substitui o bloqueio total de produtos descrito nas fases anteriores. As regras novas ainda aguardam autorização para publicação no Firebase de desenvolvimento; até lá o servidor publicado continua negando escritas. Configurações da loja e lista de administradoras continuam sem escrita pelo cliente.

### Modelo compatível

- `products/{ID}` contém apenas peças ativas. ID aleatório estável, nome obrigatório (até 120 caracteres), descrição opcional (até 4.000), `priceCents` inteiro de 1 a 100.000.000, `photoData` único e obrigatório.
- Novos registros: `createdAt` e `updatedAt` são timestamps do servidor; `createdBy`, `updatedBy` e `lastMutationId` identificam conta/tentativa. A interface converte datas para milissegundos e ordena junto de datas numéricas legadas.
- Edições usam update parcial. `createdAt`, `createdBy`, campos de autoria e campos desconhecidos permanecem intactos. Preço legado textual é preservado, mas a apresentação usa `priceCents` quando existir. Não há migração automática.
- Autoria nova não é exigida antes do cadastro de artesãs. Não foram criadas artesãs fictícias.
- Arquivamento aprovado pela usuária: transação copia TODO o documento para `deletedProducts/{ID}` dentro de `product`, acrescenta `deletedAt` do servidor e `deletedBy`, e só então remove a entrada pública. A transação é atômica; não há remoção definitiva dos dados/foto.
- O arquivo é privado e imutável pelo cliente nesta etapa. Sua existência impede recriar o mesmo ID, inclusive por cache antigo.
- Recuperação por 30 dias, interface da lixeira e descarte após prazo NÃO foram habilitados; o arquivo é mantido sem expiração automática. Ao implementar descarte definitivo, conservar proteção contra reutilização de IDs e revisar regras de restauração.

### Segurança e confirmação online

- `requireAdministrator()` confirma token e registro ativo no servidor. A decisão final de cada escrita é das regras do Firestore.
- `products.ts` usa apenas runTransaction com uma tentativa: não usa setDoc/writeBatch fora de transação, fila offline, IndexedDB ou cache como confirmação.
- O formulário mantém ID, data inicial e identificador de tentativa estáveis. Depois de resposta perdida, o reenvio consulta o servidor e reconhece a mesma alteração já aplicada, sem criar outro registro.
- Não há sucesso antes de resolver a transação. Perda de resposta pode deixar resultado incerto: a mensagem pede conferência/nova tentativa, sem prometer que nada chegou ao servidor.
- Edição compara `updatedAt` inicial com o registro atual e rejeita conflito. Campo preenchido não é reinicializado por atualizações remotas do mesmo ID ou falha do listener.
- A saída de `products` só é autorizada pelas regras quando existe, na MESMA operação, um arquivo novo idêntico ao registro original. delete direto, arquivo incompleto, exclusão do arquivo e alteração da lista de administradoras são negados.
- Lista pública continua consultando somente products; não precisa filtrar dados excluídos no navegador nem ler o arquivo privado.

### Limites de fotografias

- Entrada: JPEG, PNG ou WebP até 10 MiB, assinatura compatível com MIME e imagem decodificável; até 20 megapixels. SVG, GIF e HEIC exigem conversão.
- Processamento: proporção preservada, lado maior até 900 px (com reduções adicionais se necessário), JPEG com compressão progressiva. Transparência recebe fundo branco.
- `photoData` final até 500.000 caracteres, aproximadamente 366 KiB de imagem binária; regras também validam formato e tamanho. A sintaxe/marca inicial não comprova conteúdo fotográfico no servidor; a decodificação real é feita no navegador.
- O orçamento conservador de documento inclui campos legados/desconhecidos, UTF-8, metadados e margem. Recusa payload acima de 900.000 bytes estimados, abaixo do limite Firestore de 1 MiB, sem alterar dados. O servidor também impõe o limite real.
- Fotografias legadas inalteradas são preservadas; substituição exige formato validado. Registros legados muito próximos do limite podem precisar de uma foto menor antes da edição/retirada; nenhuma informação é truncada automaticamente.
- Base64 continua consumindo leituras, armazenamento e transferência do Firestore; não é solução definitiva para um acervo grande. Storage ou serviços pagos não foram habilitados.

### Testes e infraestrutura isolada

- `npm test`: testes de lógica, formulários, navegação, falhas e regressões. A implementação atingiu 61 testes aprovados.
- `npm run test:rules`: 22 testes aprovados contra Firestore Emulator em 127.0.0.1:8085, projeto SEM recursos reais `demo-fibrarte-tests`.
- Inclui SDK real + serviço real contra o emulador, regras autorizadas/não autorizadas, dados inválidos, preservação de metadados/autoria/futuro, arquivo atômico, rollback, leitura por outra instância e reconexão sem escrita tardia.
- Corte de rede testado com proxy TCP local, interrompido entre leitura e commit. Desabilitar apenas os streams do SDK não foi considerado prova de falta de conexão para RPCs de transação.
- Java 21 portátil do Adoptium, firebase-tools e rules-unit-testing foram preparados somente em `.tools/`, ignorado pelo Git. Sem instalação global, alteração do Java do sistema ou conta Firebase para os testes.
- `firebase.emulator.json` só configura o emulador. Não contém alias de produção ou publicação automática.
- Para iniciar e executar em uma nova sessão: `powershell -File scripts/test-firestore.ps1` (sem outro emulador usando a porta 8085).
- Dependências de teste locais podem ser preparadas com `npm install --prefix .tools/test-runtime --no-audit --no-fund firebase-tools@15.37.0 @firebase/rules-unit-testing@6.0.0`. O script espera um runtime Java 21 portátil em `.tools/java21/*/bin/java.exe`.

### Validação no navegador após publicação autorizada

1. Reiniciar/abrir o servidor local e entrar em `/admin` com a conta já autorizada, sem compartilhar senha no chat.
2. No painel, cadastrar uma peça claramente identificada como teste, com nome, preço e uma foto controlada. Aguardar confirmação.
3. Consultar `/` sem login em outra aba/navegador e atualizar a página.
4. Editar nome/preço, confirmar ID e criação preservados.
5. Confirmar retirada: a peça deve sair do catálogo e continuar intacta no arquivo privado.
6. Conferir mensagens ao perder conexão, negar permissão ou repetir tentativas. Não executar testes com produtos de produção.

### Pendências

- Publicação de regras novas exige aprovação explícita. Teste no projeto real de desenvolvimento depende dessa aprovação e de sessão da titular.
- Sem nova conta, migração, cópia de produtos reais, acesso a produção, faturamento, deploy de aplicação ou commits.
- Ainda falta implementar artesãs/portfólios, tornar autoria obrigatória por migração controlada e definir recuperação/descarte da lixeira de 30 dias.

### Atualização de publicação — 19/11/2026

Após autorização explícita da titular, as regras de `firestore.development.rules` foram publicadas pelo console exclusivamente em `fibrarte-desenvolvimento`. O console confirmou a nova versão publicada; evidência em `output/regras-desenvolvimento-publicadas.jpg`.

Cadastro, edição e arquivamento de uma peça de teste no desenvolvimento também foram autorizados. A validação ponta a ponta aguarda login privado da titular no aplicativo local; ainda não foi cadastrada a peça de teste. Configurações e lista de administradoras permanecem sem escrita pelo cliente. Produção não foi acessada. A compilação local passou; há aviso do Vite sobre bundle acima de 500 kB.

### Validação ponta a ponta — 20/11/2026

Com a sessão autenticada pela titular e autorização explícita, foi cadastrado somente no desenvolvimento o registro sintético `32f2ff31-7577-402c-ad4f-017f140e6da4`, nome TESTE TÉCNICO — desenvolvimento, preço 1234 centavos e PNG sintético de 1 pixel convertido pelo processador da aplicação. O aplicativo confirmou o cadastro no servidor. A edição alterou nome para TESTE TÉCNICO — editado e preço para 2345 centavos, mantendo o mesmo ID. A retirada com confirmação foi aceita pelo servidor e a peça continuou ausente após recarregar e restaurar a sessão. As regras publicadas condicionam essa retirada à cópia integral privada e atômica; não houve inspeção independente do documento arquivado pelo console nesta validação.

Evidências: `output/produto-teste-cadastrado.jpg` e `output/produto-teste-arquivado.jpg`. O outro registro denominado teste, observado durante a validação, não foi alterado.

A pedido da titular, servidor Vite adicional disponível na rede local pela porta 3101, sem deploy: catálogo em `http://192.168.0.9:3101/` e login em `/admin`. Exige computador ligado e mesma rede; IP pode mudar. Verificação HTTP feita no computador, não no celular. Firewall e isolamento Wi-Fi não foram alterados. Operações de configuração permanecem bloqueadas. Nenhum acesso a produção.

## Fase 5A — Gerenciamento de artesãs — 20/11/2026

### Situação para revisão

Implementação local concluída, sem publicação das novas regras e sem gravações de artesãs no projeto real. Projeto local sem diretório Git. Nenhum produto existente foi modificado. As regras atualmente publicadas continuam negando escritas de artesãs até autorização específica desta fase.

### Arquivos desta fase

Criados: `src/services/artisans.ts`, `src/screens/ArtisansScreen.tsx`, `tests/artisans.test.cjs`.
Modificados: `src/types.ts`, `src/navigation.ts`, `src/App.tsx`, `src/screens/ManageScreen.tsx`, `src/components/PhotoCapture.tsx`, `firestore.development.rules`, `tests/navigation.test.cjs`, `tests/sync.test.cjs`, `tests/firestore.rules.cjs`, este documento. Evidências visuais: `output/artesas-formulario-celular.jpg` e `output/artesas-formulario-computador.jpg`. Artefatos de compilação em dist são gerados localmente, sem deploy.

### Modelo e operações

- `artisans/{id}`: ID aleatório permanente de 128 bits, independente do nome; `name` obrigatório, espaços normalizados, até 120 caracteres; `presentation` opcional até 1.000 caracteres; `photoData` opcional, vazio representa ausência; `active` booleano, true na criação; `createdAt` e `updatedAt` do servidor. Metadados: `createdBy`, `updatedBy` e `lastMutationId` para auditoria/repetição segura.
- Identificadores usam crypto.getRandomValues, disponível também no HTTP local pelo celular. Não dependem de randomUUID, que pode exigir contexto seguro.
- Foto reaproveita o processamento existente: JPEG/PNG/WebP até 10 MiB e 20 megapixels na entrada, compressão proporcional JPEG até 900 px e 500.000 caracteres Base64. Documento estimado abaixo de 900.000 bytes. Sem Storage, serviço pago ou fotografia de pessoa fictícia. A ausência de foto mostra elemento neutro.
- A interface permite busca por nome sem distinguir acentos/maiúsculas, cadastro, edição, remoção/substituição da foto e confirmação de desativação/reativação. Exibe todas as situações na administração, em cartões responsivos. Nome igual é permitido.
- As alterações usam transação, checagem administrativa no servidor e confirmação do commit. ID e tentativa ficam estáveis entre reenvios; não há fila local/IndexedDB nem sincronização para a nuvem. Resultado incerto após perda de resposta exige nova tentativa, que confere a mesma operação no servidor.
- Edição altera somente nome, apresentação, foto e metadados de atualização. Mantém ID, criação, situação e campos desconhecidos. Alteração de situação escreve somente active e metadados. Nenhuma operação desse serviço escreve em products.
- Controle de concorrência usa versão completa seconds:nanoseconds de updatedAt. Conflitos preservam o formulário e pedem consulta da versão atual; não há mesclagem automática.
- Formulários preservam dados após erros de gravação e mudanças/falhas da assinatura. São rascunhos somente em memória: atualizar/fechar a página descarta conteúdo ainda não salvo. A lista e a sessão confirmadas são restauradas pelo servidor.
- Campos públicos não recebem e-mails/telefones privados no modelo; o formulário avisa para não colocar informações sensíveis no texto ou na foto. Não há filtragem automática do conteúdo escrito pela administradora.

### Regras propostas, ainda locais

- Somente administradoras ativas podem criar/editar/desativar/reativar. Validação de tipos, limites, fotografia, nome normalizado, chaves da criação, metadados do servidor e criação ativa.
- Atualizações não alteram criação, privilégios ou campos desconhecidos. Exclusão de artesãs sempre negada, inclusive para administradoras pelo cliente.
- Visitantes podem consultar somente artesãs active == true. A futura lista pública precisará usar where('active', '==', true). Cadastros desativados e listagem sem filtro ficam restritos à administração. Esta fase não cria lista pública ou portfólios.
- products, deletedProducts, settings e administrators mantêm suas regras anteriores. Permissões administrativas e configurações continuam imutáveis pelo cliente.
- Não existe nova regra publicada até autorização expressa para esta fase.

### Testes realizados

- `npm test`: 78 aprovados, incluindo 17 novos de artesãs e regressões de autenticação, produtos, formulário e navegação.
- `npm run test:rules`: 41 aprovados no Firestore Emulator, projeto demo-fibrarte-tests, incluindo 19 novos de artesãs. Foi reutilizado o emulador local existente na porta 8085. Tentativa inicial de iniciar outro emulador avisou porta ocupada; nenhum recurso remoto foi acionado.
- SDK e serviço reais contra emulador: cadastro/repetição, foto, edição, preservação de criação e campos desconhecidos, desativação/reativação, consulta por outra instância autenticada e confirmação de que o produto sintético permaneceu idêntico.
- Regras: rejeição sem login/sem autorização, dados inválidos/contatos extras/privilégios injetados, exclusão indevida, revogação, acesso público filtrado e privacidade das desativadas. Testes de produtos e arquivamento permaneceram aprovados.
- Mocks: falhas de conexão/permissão, confirmação pendente, resposta perdida, repetição sem duplicar, formulário preservado, leitura sem cache e restauração somente após retorno do servidor. Corte real da rede de transação continua coberto pelo teste compartilhado anterior com produto; para artesãs a falha de conexão foi simulada por mocks, não desconectando o computador real.
- `npm run build`: aprovado; permanece o aviso de bundle maior que 500 kB, sem impedir compilação.
- Navegador local com Firebase de desenvolvimento: seção acessível com sessão autorizada, lista vazia confirmada e formulário conferido sem submissão. Viewports 390x844 e 1280x900, sem rolagem horizontal (áreas úteis 375 e 1265 px). Nenhum cadastro real feito nesta fase.
- Não realizados nesta fase: gravações no Firebase de desenvolvimento, teste físico no celular/teclado virtual/câmera ou dois navegadores reais com artesãs. A consulta entre sessões foi validada com instâncias separadas do SDK no emulador.

### Como validar após autorização

1. Abrir `/admin/painel`, entrar e escolher Gerenciar artesãs; link direto `/admin/painel?tela=artesas`.
2. Antes de publicar regras, cadastro deve continuar sendo negado pelo servidor, mantendo os campos.
3. Após publicação autorizada e nova autorização para dados sintéticos, cadastrar uma artesã de teste sem foto, corrigir nome/apresentação, adicionar/remover foto e conferir o mesmo ID/criação no emulador ou console de desenvolvimento.
4. Buscar pelo nome, desativar com confirmação, atualizar e conferir que o cadastro continua na administração; reativar e consultar por outra sessão. Conferir catálogo de produtos sem alterações.
5. No celular na mesma rede Wi-Fi: `http://192.168.0.9:3101/admin/painel?tela=artesas`, enquanto o servidor e computador estiverem ativos. O IP pode mudar. Não foi feito deploy nem abertura de firewall.

### Pendências e limites da fase

Publicação das regras e eventual teste manual com uma artesã sintética exigem autorização específica. Cadastros sintéticos de teste permanecem armazenados, desativáveis e sem exclusão pelo aplicativo. Foto Base64 consome quotas gratuitas de armazenamento/leitura; o plano Spark não foi alterado e não garante capacidade ilimitada. Nenhum faturamento ou serviço pago foi habilitado.

Fase 5B: definir e implementar associação permanente de produto à artesã, compatibilidade/migração controlada dos registros anteriores e preservação da autoria ao desativar. Portfólios, rotas públicas e obrigatoriedade de autoria não foram implementados. Aguardar revisão antes dessas alterações.

### Publicação e validação da Fase 5A — concluídas em 20/11/2026

Após autorização explícita, foram publicadas somente em fibrarte-desenvolvimento as regras da Fase 5A descritas acima, mantendo as regras de produtos/configurações/permissões anteriores. O console confirmou a publicação e o plano Spark. Evidência: `output/regras-fase5a-publicadas.jpg`.

O aplicativo aceitou cadastro sem foto de TESTE TÉCNICO — Fase 5A, edição da apresentação, reativação e desativação confirmadas pelo servidor. Após atualizar a página, o cadastro persistiu desativado. Evidência: `output/artesa-teste-fase5a-concluido.jpg`. O cadastro Maria criado pela titular foi observado e não alterado. Durante o teste houve rejeição por versão divergente; foi consultada a versão atual antes de continuar, sem sobrescrever alterações concorrentes.

A mensagem de falta de autorização relatada antes da publicação era compatível com as regras antigas, que negavam escritas de artesãs. As novas operações foram confirmadas pelo servidor após a publicação. Não foi necessário modificar autenticação, permissões administrativas ou produtos existentes.

### Solicitação adicional: seleção de artesã no cadastro do produto

A titular pediu busca pelo nome com escolha ao tocar na sugestão. Implementação local em `src/components/ArtisanPicker.tsx` e integração em `RegisterPieceScreen.tsx`; validação adicional em `services/products.ts` e proposta de regras em `firestore.development.rules`. Mantida a associação opcional, sem alteração automática de produtos antigos ou criação de portfólios.

A busca ignora acentos/maiúsculas, só oferece artesãs ativas confirmadas no servidor e exige seleção explícita; texto solto impede salvar até escolher/cancelar. Selecionar armazena ID permanente e nome de referência. Edição mantém associação já existente, mesmo se a artesã foi desativada. Ao atribuir/trocar, transação e regras propostas exigem ID existente/ativo e nome confirmado. Produtos antigos sem associação continuam válidos; nenhuma migração ou gravação em produto real foi executada.

ATENÇÃO: essa proposta adicional de regras para produtos NÃO foi publicada com a Fase 5A. A versão publicada ainda rejeita novas associações; é necessária autorização específica antes de publicar a alteração adicional. Emulador: 42 testes aprovados. A busca real no desenvolvimento encontrou Maria ao digitar mar e a seleção mostrou Selecionada: Maria, sem submeter produto. Evidências: `output/produto-busca-artesa.jpg` e `output/produto-artesa-selecionada.jpg`.

O nome de referência é um retrato no momento da associação; corrigir o nome da artesã mantém o ID estável, mas não atualiza em lote nomes já gravados em produtos. Exibição pública de autoria/portfólios, obrigatoriedade e eventual migração controlada permanecem fora desta extensão. Produtos existentes não foram alterados.

### Autoria opcional — decisão e publicação em 20/11/2026

A titular confirmou que a seleção de artesã não deve ser obrigatória, pois a autoria pode ser desconhecida. Campo e regras mantêm essa escolha opcional; ausência de vínculo não cria cadastro fictício nem atribuição automática. Ajustado texto da interface para '(opcional)' e 'Se não souber, deixe sem seleção'. Não se trata de uma exigência temporariamente dispensada.

Após autorização específica, as regras adicionais para autoria foram publicadas somente em fibrarte-desenvolvimento. Console confirmou nova versão publicada; evidência `output/regras-autoria-opcional-publicadas.jpg`. A regra validAuthorship aceita ausência simultânea de artisanId e artisanName; ao atribuir/trocar, exige cadastro existente/ativo e nome correspondente. Edições preservam vínculos existentes, inclusive quando a artesã já está desativada. Produtos existentes não foram modificados. Não houve novo cadastro de teste no Firebase nesta publicação.

Os testes anteriores cobrem criação sem autoria e vínculo válido/inválido (82 testes de aplicação e 42 no emulador aprovados, além da compilação). A alteração textual posterior não alterou comportamento. Nenhuma migração, acesso a produção, faturamento, deploy de aplicação ou commit.

## Fase 5B — Autoria pública e portfólios — 20/11/2026

### Entrega local

Criados `src/services/publicArtisans.ts`, `src/components/PublicLink.tsx`, `src/components/ProductAuthorship.tsx`, `src/screens/PublicArtisansScreen.tsx`, `src/screens/ArtisanPortfolioScreen.tsx` e `tests/portfolios.test.cjs`.
Modificados `src/App.tsx`, `src/navigation.ts`, `src/services/firebase.ts`, `src/screens/PublicCatalogScreen.tsx`, `src/components/PieceDetailModal.tsx`, `firestore.development.rules`, `tests/navigation.test.cjs`, `tests/sync.test.cjs`, `tests/firestore.rules.cjs` e este documento.

- Rotas públicas `/artesas` e `/artesas/{ID}` sem login. Caminhos usam identificador permanente, não o nome. Navegação pública Catálogo/Artesãs; nenhum link administrativo acrescentado ao catálogo.
- Autoria em cartões e detalhes; nome atual vem do registro da artesã, sem regravar os produtos ou atualizar em lote o texto legado. Uma assinatura por ID distinto de autora atende todos os cartões e detalhes; perfis e nomes acompanham atualizações do servidor.
- Quando o cadastro não pode ser confirmado, o nome de referência já existente no produto pode ser usado como fallback. Cadastro confirmado inexistente mostra eventual nome histórico sem link. Produto sem artisanId não recebe autora nem campo de autoria. Nenhuma nova cópia de nome é criada nesta fase.
- Lista pública consulta active == true. Nome, foto opcional e abertura do portfólio; apresentação completa fica no perfil. Cadastros desativados são omitidos na lista.
- Portfólio mostra identidade, apresentação/foto se disponíveis, grade e retorno ao catálogo. Reutiliza PublicCatalogScreen e PieceDetailModal. Consulta servidor de products com where artisanId == ID, sem baixar o catálogo inteiro nem exigir índice composto novo.
- Arquivados não são consultados: todas as grades e consultas de portfólio usam somente products. Não há contagem separada que inclua arquivo.
- Erros de conexão/permissão, carregamento, perfil inexistente e caminho inválido têm estados distintos. Snapshots de cache/escritas pendentes não confirmam os dados. IDs inválidos não geram consulta de perfil.
- Associação continua opcional. Nenhum produto existente foi alterado nesta fase, inclusive o produto teste já associado à Maria pela titular. Nenhum dado real foi copiado, nem migração executada.

### Regra proposta — ainda não publicada nesta fase

No match artisans/{artisanId}, substituir allow read condicionado por:

    allow get: if true;
    allow list: if resource.data.active == true || isAdmin();

A consulta pública por ID passa a incluir desativadas e permite responder corretamente quando o ID não existe. Listagem pública permanece restrita a active == true; a administração lista todas. Todas as escritas e regras de products/deletedProducts/settings/administrators permanecem intactas.

Importante: Firestore autoriza o documento inteiro, não esconde campos de um documento lido. A projeção do serviço limita os campos usados pela interface, mas não constitui barreira de segurança para campos privados. Os documentos de artisans são destinados apenas a dados públicos e as regras de criação continuam recusando campos extras como e-mail e telefone. Dados privados futuros deverão ficar em coleção separada, nunca nesse documento.

Antes da publicação autorizada, portfólios de artesãs ativas já funcionam; o acesso anônimo às desativadas ainda depende dessa alteração. Não publicar sem aprovação específica.

### Testes da Fase 5B

- Aplicação: 98 testes aprovados, incluindo rotas públicas/ID inválido/Voltar/Avançar, autoria atualizada e sem autoria, grade/detalhes, perfil desativado ou ausente, estado vazio, consulta filtrada, deduplicação e ausência de dados privados no modelo utilizado pela interface. Regressões administrativas mantidas.
- Firestore Emulator: 43 testes aprovados em demo-fibrarte-tests. Visitante consulta perfil desativado por ID, não enumera a coleção sem filtro, não escreve; nome atualizado é lido sem modificar o produto; após arquivamento o produto sai da consulta do portfólio e o arquivo continua privado. Nenhuma conta ou banco real usado nesses testes.
- Compilação local aprovada; permanece aviso de bundle maior que 500 kB.
- Navegador local consultando somente desenvolvimento, sem gravar: produto teste existente mostra Maria no cartão e nos detalhes; link abre seu portfólio com esse produto; lista de ativas mostra Maria; navegação Voltar/Avançar e atualização direta funcionam. Rotas retornam HTTP 200 no Vite; rewrite Vercel já existente continua apontando para index.html, sem deploy para verificar hospedagem real.
- Responsividade em viewports 390x844 e 1280x900, sem rolagem horizontal (áreas úteis 375 e 1265 px). Evidências em output/fase5b-catalogo-celular.jpg, fase5b-portfolio-celular.jpg, fase5b-artesas-celular.jpg, fase5b-portfolio-computador.jpg.
- Não foram alteradas Maria, outras artesãs ou produtos para simular casos. Perfil vazio, renomeação e arquivamento desta fase foram validados com mocks/emulador, não por mutações no projeto real. Validação anônima de desativadas no projeto real aguarda publicação autorizada; teste físico de celular e hospedagem publicada não realizados.

### Logotipo solicitado durante a fase

Símbolo original enviado pela titular copiado sem modificar a imagem para public/fibrarte-symbol.jpeg (1080x1080, 48 KB). Cabeçalho combina esse símbolo com o nome oficial já completo em src/assets/fibrarte-wordmark.webp; a segunda referência enviada tem o desenho cortado, por isso não foi usada inteira nem redesenhada.

Modificados src/components/Header.tsx, index.html (favicon e apple-touch-icon), public/manifest.webmanifest e public/sw.js (cache v5 para atualizar recursos). Não houve geração de imagem, serviço pago ou recriação do símbolo. Manifest utiliza a imagem original JPEG. Ícones SVG antigos permanecem no diretório apenas por compatibilidade, sem referências atuais.

Conferência em navegador: duas imagens do cabeçalho carregadas, favicon aponta para /fibrarte-symbol.jpeg, sem rolagem horizontal. Evidência output/fase5b-logo-celular.jpg. A aparência do ícone instalado no iOS não foi verificada em aparelho real.

### Validação pela titular

No computador, abrir http://127.0.0.1:3100/ e clicar Artesãs ou no nome da autora de uma peça. Abrir também /artesas/db8f5abb4634a667c28a4c6f0a2d7cd4 (Maria já existente) e atualizar a página. Produtos sem autora devem seguir normais, sem campo Criado por.

No celular, na mesma rede Wi-Fi com servidor/computador ativos: http://192.168.0.9:3101/ e http://192.168.0.9:3101/artesas. Ícone antigo pode exigir fechar/reabrir a aba ou atualização forçada. Links externos compartilháveis fora da rede local só estarão disponíveis após futuro deploy autorizado; não foi realizado deploy.

Aguardar revisão antes de próxima fase. Sem produção, commits, serviços pagos ou alterações de autenticação.

## Complementação da Fase 5B — Gerenciamento e compartilhamento — 20/11/2026

### Publicação da regra final

Após autorização específica, publicada em fibrarte-desenvolvimento a regra que permite get público de artesãs pelo ID (inclusive desativadas), mantendo list pública somente de ativas e todas as escritas restritas. Console confirmou nova versão, Spark sem faturamento. Evidência output/regras-fase5b-publicadas.jpg. O link da artesã de teste desativada foi aberto e exibiu perfil e estado sem peças publicadas, sem modificar dados.

### Levantamento da funcionalidade anterior

src/screens/AdminScreen.tsx já continha URL editável, geração de QR Code, visualização da vitrine, impressão de placa e download do QR; não foi encontrado recurso de navigator.share ou clipboard no código anterior. A URL padrão concatenava location.origin com location.pathname e ?modo=vitrine. Depois da separação das rotas, isso apontava para /admin/painel?modo=vitrine, que exige login. O padrão foi corrigido para a raiz pública /. Mantidos o campo editável, QR e demais recursos existentes; nenhum arquivo de imagem/PDF novo é gerado pela seção Portfólios.

### Arquivos e fluxo adicionados

Criados src/services/portfolioSharing.ts, src/components/PortfolioLinkActions.tsx, src/screens/PortfoliosScreen.tsx e tests/portfolioSharing.test.cjs. Ajustados types.ts, navigation.ts, App.tsx, ManageScreen.tsx e AdminScreen.tsx e mocks/testes de navegação existentes.

Nova seção no painel, link direto /admin/painel?tela=portfolios, protegida pela mesma autenticação/autorização. Oferece catálogo geral e seleção pesquisável de artesãs, incluindo desativadas com situação explícita. Não duplica catálogos: Visualizar abre / ou /artesas/{ID} em aba separada. Links não mudam com nome ou produtos, não incluem sessão, token ou caminho administrativo.

PortfolioLinkActions centraliza Visualizar, Copiar link e Compartilhar. Confirma cópia depois de resolver Clipboard API; alternativa compatível com HTTP local usa seleção temporária e execCommand, restaurando foco e limpando o elemento. Se ambas falharem, mostra erro e campo selecionável somente então. API de compartilhamento nativo recebe somente título público e URL; recurso ausente copia o link, cancelamento não é tratado como envio. Nenhum destinatário ou mensagem é escolhido pelo aplicativo.

A seção esconde URLs longas no uso normal. Servidor é fonte da lista de artesãs e admite todas as situações administrativas. Exibe aviso contextual quando o endereço é restrito ao computador ou ao Wi-Fi. Não altera Firestore nem requer regras adicionais além da regra final já autorizada.

### HTTPS solicitado pela titular

Não substituir http por https em IP/servidor que não oferece TLS. A origem da página constrói todos os links: numa hospedagem HTTPS, Visualizar/Copiar/Compartilhar e o QR padrão usam HTTPS automaticamente.

Opção preparada: Firebase Hosting estático do projeto fibrarte-desenvolvimento, plano Spark, sem App Hosting, Cloud Functions, Storage ou faturamento. Endereço previsto https://fibrarte-desenvolvimento.web.app/ e as rotas /artesas/{ID}, com SSL automático dentro da cota gratuita de Hosting. Referências oficiais: https://firebase.google.com/docs/hosting/ e https://firebase.google.com/docs/projects/billing/firebase-pricing-plans .

Preparados somente localmente firebase.hosting.development.json (site explícito de desenvolvimento, public dist, fallback SPA, cabeçalhos de cache) e scripts/build-development.mjs, com npm run build:development. O build verifica projectId e authDomain exatos do desenvolvimento, exige configuração web e não imprime valores. Usa mode development para carregar .env.development.local; o build padrão production não lê esse arquivo, portanto não deve ser usado sozinho para publicar o ambiente de desenvolvimento.

Artefato de desenvolvimento compilado e validado, sem deploy. Publicação deverá usar explicitamente --project fibrarte-desenvolvimento --only hosting --config firebase.hosting.development.json, após autorização de habilitação/publicação em Hosting e autenticação da conta escolhida. Não alterar aliases, regras, produção ou faturamento durante essa publicação.

### Testes e limitações desta complementação

Aplicação: 112 testes aprovados, cobrindo URL geral/individual em HTTPS, IDs inválidos, origem local, Clipboard API e fallback, falhas sem sucesso indevido, cancelamento/erro de compartilhamento nativo, clique duplo, seleção de desativadas e nome corrigido sem mudar URL, rota administrativa protegida, QR existente preservado e recusa de build para projeto incorreto. Testes anteriores de Firestore permanecem 43 aprovados; a complementação não muda regras além da publicação já testada.

npm run build:development aprovado; permanece aviso de bundle maior que 500 kB. Nenhuma dependência instalada nesta complementação.

Navegador integrado: seção abriu por link direto, mostrou ativas/desativadas, busca por TESTE selecionou desativada, Visualizar aponta para o ID permanente. Botões geral/individual apresentaram confirmação de cópia. A ponte de clipboard da automação retornou conteúdo anterior ao colar; por isso não foi possível verificar independentemente o clipboard do sistema, apesar do retorno resolvido da API e testes automatizados aprovados. Necessário conferir copiar/colar no navegador pessoal após HTTPS.

Viewport medido nesta complementação: 691 px úteis sem rolagem horizontal; a ferramenta não aplicou o override de 390 px desta sessão. Captura em output/portfolios-gerenciamento-celular.jpg tem, apesar do nome, largura de tablet e não constitui teste físico de celular. Compartilhamento nativo em aparelho real não foi executado; testes cobrem mocks da API e presença condicional do botão. Não foi enviado link a outra pessoa. A abertura pública da desativada foi conferida no navegador com sessão existente; o acesso sem autenticação é coberto pelo emulador.

A publicação HTTPS ainda requer autorização: não foi realizado deploy de aplicação. Até lá, os links locais continuam HTTP e limitados à rede atual. Produção, dados existentes, plano gratuito e regras administrativas preservados. Nenhuma migração ou commit.

## Publicação HTTPS de desenvolvimento — concluída em 21/11/2026

Após autorização explícita da titular para Hosting Spark e consentimento direto no Google para Firebase CLI, a publicação foi concluída somente no site/projeto fibrarte-desenvolvimento.

- Endereço público: https://fibrarte-desenvolvimento.web.app/
- Administração: https://fibrarte-desenvolvimento.web.app/admin
- Artesãs: https://fibrarte-desenvolvimento.web.app/artesas
- Release atual no console: ad8a39, exibido em 21/11/2026 às 09:19. Console confirmou plano Spark, sem custos mensais e sem upgrade de faturamento.
- Build: npm run build:development aprovado; verificou projectId/authDomain exatos do desenvolvimento antes da compilação.
- Publicação: Firebase CLI com --only hosting --project fibrarte-desenvolvimento --account da titular --config firebase.hosting.development.json --non-interactive. Foram enviados 14 arquivos de dist. Não foram publicados Firestore Rules, Functions, Storage ou serviços da produção.
- Login da CLI ocorreu pela conta Google já escolhida. O código temporário foi consumido sem ser incluído no relatório e o arquivo intermediário foi removido. Credenciais da ferramenta permanecem no diretório local .tools ignorado pelo Git. Cache de deploy .firebase também foi adicionado ao .gitignore.

### Validação no endereço HTTPS

Navegador em origem nova, sem sessão administrativa do aplicativo:

1. Catálogo confirmou produtos do servidor e mostrou autoria Maria no produto de teste já existente.
2. Lista pública de artesãs mostrou apenas Maria ativa.
3. Portfólio de Maria abriu por link e continuou funcionando após atualizar diretamente a rota.
4. Portfólio da artesã de teste desativada abriu sem login e mostrou a mensagem de ausência de peças publicadas.
5. Acesso direto a /admin/painel?tela=portfolios sem autenticação redirecionou para /admin, sem exibir a seção protegida.
6. Certificado HTTPS foi aceito normalmente pelo navegador, sem exceção ou aviso de segurança.
7. Console Hosting confirmou o release atual, ambos os domínios padrão e Spark. Evidência: output/hosting-spark-publicado.jpg. Outras evidências: output/desenvolvimento-https-catalogo.jpg e output/desenvolvimento-https-desativada.jpg.

Não foram feitas gravações em produtos ou artesãs durante a publicação/validação. O login administrativo válido no domínio HTTPS e copiar/compartilhar em celular físico ainda devem ser conferidos pela titular com sua senha privada; a sessão usada no localhost não é transferida automaticamente para outro domínio. Os testes automatizados anteriores (112 da aplicação e 43 do emulador) permanecem a validação de regressão, sem repetição desnecessária nesta etapa de publicação.

Os botões de links e o QR padrão usam a origem atual. Ao entrar pelo endereço HTTPS, os links copiados/compartilhados serão HTTPS. Abrir o ambiente antigo por IP/localhost continua gerando endereços locais, sem inventar TLS onde não existe.

Não é mais necessário deixar o computador ligado para acessar a versão publicada. Continua sendo ambiente de desenvolvimento com dados de teste, separado da produção. Não foi feito deploy na Vercel, acesso à produção, migração, alteração de faturamento ou commit.

## Fase 6 — Lixeira e recuperação de produtos — implementação local em 21/11/2026

### Situação e escopo

Implementação local pronta para revisão. Não foi realizado deploy, publicação de regras ou gravação/restauração no Firebase real nesta fase. Site HTTPS publicado mantém a versão anterior. Diretório continua sem repositório Git; não houve branch ou commit. Não foi acessada produção.

### Arquivos

Criados: src/services/trash.ts, src/services/trashClock.ts, src/screens/TrashScreen.tsx, tests/trash.test.cjs.
Modificados: src/services/adminAuth.ts (acesso ao token já autenticado para leitura oficial do horário), src/services/products.ts (bloqueio de exclusão antiga após restauração), src/types.ts, src/navigation.ts, src/App.tsx, src/screens/ManageScreen.tsx, src/screens/AdminScreen.tsx (assinatura da exclusão), src/components/PieceDetailModal.tsx, firestore.development.rules (somente proposta local), tests/navigation.test.cjs, tests/sync.test.cjs, tests/products.test.cjs, tests/firestore.rules.cjs e este documento.
Evidências: output/fase6-lixeira-celular.jpg e output/fase6-lixeira-computador.jpg. dist contém apenas artefato de compilação local, não publicado.

### Levantamento do arquivamento e das fotografias

A exclusão anterior usa uma transação: copia TODO products/{ID} para deletedProducts/{ID}.product, acrescenta deletedAt = serverTimestamp e deletedBy = UID, depois retira products/{ID}. A coleção privada já exige administradora ativa para leitura. Seu formato foi preservado; nenhuma migração.

Fotografias atuais são strings Base64 em photoData, dentro do próprio documento. O arquivo contém essa string integral. Não há arquivo externo compartilhado a remover no Firebase Storage. Remover futuramente somente o documento arquivado remove sua cópia da imagem, sem tocar na cópia de outro registro com Base64 idêntico. Valores legados desconhecidos/URLs externas não devem causar exclusão de recurso externo: necessitarão revisão antes do descarte definitivo.

### Interface e restauração

Nova seção Lixeira no painel e rota /admin/painel?tela=lixeira, com proteção de autenticação/autorização existente. Lista foto, nome, preço atual ou legado, data da exclusão, término e prazo restante. Inclui confirmação de restauração, estado vazio, carregamento, falha de permissão/conexão e botão de atualizar. Datas mostradas no horário de Brasília.

Restaurar usa runTransaction com uma tentativa, após nova checagem da administradora. Lê produto ativo e arquivo, recusa colisão/versão diferente, restaura no MESMO caminho/ID e remove o arquivo na MESMA transação. Preserva nome, descrição, preço, foto, autoria (mesmo de artesã desativada), criação e campos futuros desconhecidos. Não exige refazer validações de cadastro atuais sobre registros legados previamente arquivados.

Acrescenta restoredAt/restoredBy e renova updatedAt/updatedBy/lastMutationId com metadados do servidor. Isso invalida edições antigas. A exclusão pelo modal também envia sua versão original e não retira silenciosamente uma peça restaurada em outro acesso. Nenhuma reatribuição de autora ou alteração de registro de artesã.

Identificador aleatório da tentativa fica estável durante retry da mesma confirmação. Se a resposta de um commit bem-sucedido se perder, a repetição reconhece lastMutationId/restoredBy e não cria novo produto. Uma nova exclusão possui outro deletedAt, cuja versão completa seconds:nanoseconds impede que um pedido antigo restaure a exclusão nova. Erros preservam a confirmação e permitem tentar novamente, sem mensagem de sucesso antecipada ou fila offline.

Catálogo e portfólios continuam consultando somente products: somem após arquivamento e voltam após restauração confirmada. Não é necessário alterar consultas públicas nem expor deletedProducts.

### Prazo e horário confiável

30 dias corridos equivalem a 30 x 24 horas a partir do deletedAt original do servidor. Arquivos anteriores mantêm sua data original: abrir a lixeira não reinicia o prazo. Antes do instante final podem ser restaurados; exatamente no prazo e depois, não.

O relógio da tela usa readTime da API REST oficial Firestore batchGet, lendo somente o campo active do documento privado da própria administradora. Usa Firebase Auth ID token da sessão corrente, sujeito às mesmas regras; endpoint fixo de fibrarte-desenvolvimento. Não usa credenciais de serviço, OAuth da CLI ou informações de produção. Não registra tokens. Sem escrita de documento-relógio e sem serviço pago.

readTime é normalizado para ISO com milissegundos (compatibilidade com Safari) e avança pela contagem monotônica performance.now, não Date.now. Horário é reconfirmado ao abrir, atualizar ou voltar o foco à janela; tick a cada 30 segundos é somente visual. Falha na confirmação bloqueia prazo/ação na tela. A transação reconfirma horário antes de tentar restaurar, mas a decisão definitiva é request.time nas regras do servidor, inclusive se o prazo vencer entre leitura e commit.

Referência: https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases.documents/batchGet e https://firebase.google.com/docs/firestore/use-rest-api . O recurso readTime é leitura comum do Firestore, não restauração gerenciada de backup.

### Regras propostas — não publicadas

Nova função validRestoration: arquivamento deve ter deletedAt timestamp e product map; deletedAt <= request.time; request.time < deletedAt + duration.value(30, 'd'). Documento restaurado deve ser idêntico ao mapa arquivado, exceto os cinco metadados de atualização/restauração, todos validados no servidor.

products permite create adicional somente a administradora ativa, com arquivo existente ANTES e ausente DEPOIS da mesma transação, preservando o conteúdo. Criação normal continua sem poder recriar IDs arquivados. Edição normal e exclusão por arquivamento mantêm as regras existentes.

deletedProducts continua privado e imutável. Sua remoção só é autorizada se não havia produto ativo antes e há produto completo restaurado depois, dentro do prazo. Delete isolado, alteração de deletedAt, remoção vencida e restauração com nome/preço/foto/autoria/campos diferentes são negados. Assim, esta alteração NÃO habilita descarte definitivo.

Artesãs, portfólios, configurações, permissões administrativas e leituras públicas permanecem com as regras anteriores. Publicação depende de autorização específica da titular. Antes disso, a restauração local no projeto real será negada pelas regras antigas; a validação funcional foi feita no emulador.

### Proposta para exclusão definitiva — NÃO implementada nem ativada

Mecanismo inicial recomendado: descarte MANUAL por administradora, somente após expiração confirmada no servidor e confirmação explícita. Em transação, garantir produto ativo ausente, conferir a versão da exclusão, criar uma reserva privada mínima do ID (por exemplo purgedProducts/{ID}, apenas data/responsável) e remover o arquivo. Regras de criação precisariam consultar essa reserva para impedir que dados antigos recriem um produto definitivamente excluído. A reserva não conteria nome, preço, foto ou autoria.

Não basta apagar o arquivo: a ausência dele hoje liberaria uma criação nova com o mesmo ID. Por isso a reserva e novas regras são necessárias antes de habilitar descarte. Nenhum endpoint, botão ativo ou coleção de descarte foi criado nesta fase. Não haverá remoção de artesãs, outros produtos ou fotos externas.

Custo estimado: nenhuma infraestrutura paga adicional para o fluxo manual. Por item, aproximadamente três leituras de estado, uma gravação da reserva e uma exclusão de arquivo, além das verificações das regras. Operações normais podem usar as cotas Spark (50 mil leituras/dia, 20 mil gravações/dia, 20 mil exclusões/dia, 1 GiB armazenado), sem garantia de capacidade ilimitada. A consulta de horário também consome leituras da conta administrativa. Não habilitar faturamento.

Não é possível prometer descarte autônomo pontual no Spark com o código atual. TTL exige faturamento e não implementaria sozinho a transação/reserva de ID. Timer do navegador não é agendador confiável e não será usado para apagar dados. Referência oficial: https://firebase.google.com/docs/firestore/quotas . Nenhum TTL, Cloud Functions ou tarefa agendada foi habilitado.

Riscos antes do descarte: ação irreversível, seleção errada, corrida com restauração e perda de proteção contra recriação se a reserva não for atômica. Exportações existentes de produtos ativos não são backup da lixeira; não presumir backup habilitado. Antes de ativar, definir exportação administrativa do arquivo/lote e retenção desse backup, revisar regras e aprovar separadamente o mecanismo.

Estratégia de testes do futuro descarte: emulador apenas, itens dentro/no/depois do prazo, relógio local incorreto, ausência de sessão/privilégio, produto ativo/arquivo conflitante, corrida com restauração, falha antes/depois do commit, repetição, verificação da remoção da Base64 e preservação dos demais documentos, reserva que nega recriação por cache antigo. Só testar descarte no projeto real com um registro explicitamente autorizado e descartável.

### Testes executados

- npm test: 127 aprovados. Inclui novo serviço, relógio, tela, prazo exato, retry/commit incerto, bloqueio por permissão, preservação de dados, tentativas de outra exclusão e regressões existentes.
- npm run test:rules: 64 aprovados em demo-fibrarte-tests, emulador local. Regras efetivas de restauração, preservação integral, rejeição de foto/preço/autoria/metadados forjados, prazo servidor, imutabilidade do arquivo, privado para visitantes, reconexão e corte físico do TCP antes de commit. O teste de rede confirmou que o produto não apareceu depois de reconectar.
- Serviço real + SDK contra emulador: excluir, listar/consultar arquivo, restaurar mesmo ID, repetir, consultar por nova instância pública, preservar foto/autoria/campos futuros e recusar exclusão/restauração antigas.
- REST contra emulador com token sintético: batchGet devolveu readTime para administradora e negou outra conta, sem escrita. Mock do relógio verificou endpoint fixo de desenvolvimento e resposta ausente/inválida/permissão.
- npm run build:development aprovado. Aviso existente de bundle maior que 500 kB permanece.
- Navegador local, somente leitura: a lixeira exibiu o produto de teste anteriormente arquivado, preço, data de exclusão e término corretos; relógio REST real confirmou horário. Abri e cancelei a confirmação, sem restaurar o registro. Testados viewports 390x844 e 1280x900, sem rolagem horizontal, com capturas em output/fase6-lixeira-celular.jpg e output/fase6-lixeira-computador.jpg.

### Limitações e validação pela titular

Nenhuma regra nova foi publicada e nenhum deploy de aplicação foi feito: o site HTTPS ainda não contém a Fase 6. Para revisão local, abrir http://127.0.0.1:3100/admin/painel?tela=lixeira com a sessão autorizada. No celular, mesma rede/computador ativo, usar http://192.168.0.9:3101/admin/painel?tela=lixeira (IP pode mudar).

Antes de publicar regras, usar apenas a listagem; o servidor real ainda nega restauração. Depois da publicação autorizada, validar o ciclo com produto de teste conhecido, confirmar ID/foto/autoria e conferir catálogo/portfólio por outra sessão. Publicação da aplicação HTTPS exige autorização separada, pois a Fase 6 proibiu deploy.

A lixeira carrega a coleção privada e fotos em uma assinatura, adequada ao acervo pequeno atual; um acervo grande precisará de paginação para controlar leituras/transferência. Arquivos sem data confiável ou muito próximos do limite do documento ficam bloqueados para revisão, sem truncar dados. O erro de permissão pode indicar sessão revogada ou prazo vencido no instante do commit: atualizar e conferir os dois.

Não foram executados restauração de registro existente no Firebase real, descarte definitivo, agendador, teste físico em celular ou Safari real. Datas e regras de expiração, estado vazio e falhas foram testados isoladamente. Nenhuma configuração paga, credencial administrativa fixa, migração, produção ou commit.

### Fase 6 — publicação autorizada das regras em 21/11/2026

Após autorização explícita da titular, as regras de firestore.development.rules foram compiladas e publicadas com sucesso exclusivamente em fibrarte-desenvolvimento. A Firebase CLI confirmou released rules to cloud.firestore e Deploy complete.

Comando limitado a --only firestore:rules --project fibrarte-desenvolvimento --account da titular --config firebase.emulator.json --non-interactive. A configuração do emulador foi utilizada apenas como referência local ao arquivo de regras; não foram publicados índices, Hosting, Functions ou outros serviços.

Restauração administrativa integral e atômica liberada somente antes de 30 dias segundo request.time. Remoção isolada do arquivo, modificação da data de exclusão e exclusão definitiva continuam proibidas. Nenhum produto foi restaurado, cadastrado ou excluído durante essa publicação, e nenhuma configuração de produção ou faturamento foi alterada.

Não houve deploy da aplicação. A seção Lixeira está disponível apenas na versão local até uma publicação da aplicação autorizada separadamente. O site HTTPS continua com a versão anterior. Não houve commit. Testes anteriores: 127 da aplicação e 64 no emulador aprovados; não foram repetidos sem mudança de código.

### Fase 6 — aplicação publicada após autorização em 21/11/2026

A titular autorizou publicar a aplicação. Foi executado novamente npm run build:development (aprovado e destino de desenvolvimento verificado), seguido de deploy limitado a --only hosting --project fibrarte-desenvolvimento --account da titular --config firebase.hosting.development.json --non-interactive. Não houve novo deploy de regras, Functions ou serviços de produção.

CLI confirmou publicação concluída. Console registrou release b024fa em 21/11/2026 às 10:06, mantendo Spark sem faturamento. Evidência output/fase6-publicada-hosting.jpg. O HTML servido em HTTPS carrega /assets/index-DycmfYs9.js, exatamente o artefato local da Fase 6. Acesso anônimo à rota /admin/painel?tela=lixeira redirecionou para /admin, preservando a proteção.

Lixeira disponível na versão publicada após login em https://fibrarte-desenvolvimento.web.app/admin : Painel → Lixeira. Link direto https://fibrarte-desenvolvimento.web.app/admin/painel?tela=lixeira (se não houver sessão, entrar primeiro e abrir pelo painel). Nenhum produto foi restaurado ou excluído durante a publicação. Exclusão definitiva e tarefas automáticas continuam bloqueadas.

Testes de referência permanecem 127 da aplicação e 64 no emulador aprovados; nesta etapa foi refeita a compilação e conferida a publicação, sem repetir testes inalterados. Restauração real na origem HTTPS não foi executada porque a sessão administrativa válida precisa ser iniciada privadamente pela titular. Produção, cotas gratuitas e credenciais preservadas; sem commit.
