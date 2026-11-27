# Continuidade entre equipes

## Destinos acordados

- Organização GitHub: `fibrarte-projeto`.
- Contato técnico definido pela equipe: `fibrarte.extensao@gmail.com`.
- Firebase utilizado pelo código atual: `fibrarte-desenvolvimento`.
- Catálogo publicado: https://fibrartecatalogo.web.app/.
- Administração: https://fibrartecatalogo.web.app/admin.
- Repositório original: https://github.com/krlos01ac-web/Fibrartecatalogo.

O usuário informou ter concedido propriedade do Firebase à conta técnica e removido o acesso pessoal. As permissões IAM não foram auditadas por este documento. Confirmar o acesso da conta técnica ao Firestore, Authentication, Hosting e Usuários e permissões antes da entrega.

## Serviços independentes

GitHub guarda código; Firebase guarda os registros e autentica a administração; Hosting disponibiliza a aplicação. A propriedade de um não transfere a dos demais. Alterar o proprietário IAM do projeto existente não exige copiar o banco e não altera o login de administradoras no site.

## Envio inicial do código

Destino do envio inicial: `https://github.com/fibrarte-projeto/fibrarte-catalogo`. A versão atual foi preparada como um novo histórico Git a partir da pasta de trabalho. O histórico do repositório original não foi incorporado; sua referência e seus créditos são mantidos no README. Revisar a autorização e a licença de uso da base original antes de redistribuição pública.

Não enviar `output/`, `.tools/`, `.firebase/`, `node_modules/`, `dist/`, arquivos `.env`, logs, credenciais ou exportações de dados. O `.env.example` contém apenas chaves vazias e exemplos.

Antes do envio, revisar scripts e documentos para identificar identificadores ou contatos que não precisem integrar o código. Os materiais gerados e as fotografias exportadas não são um backup recuperável completo do sistema.

## Publicação

Em 27/11/2026, a versão atual foi publicada somente no Hosting, nos sites `fibrartecatalogo` e `fibrarte-desenvolvimento`, com a conta técnica da Fibrarte. O ID do projeto/banco permanece `fibrarte-desenvolvimento`; mudar o nome público não exige migrar dados. Os links de novos materiais usam `https://fibrartecatalogo.web.app`, e o domínio anterior continua funcionando. Não houve publicação de regras ou alterações de registros nessa operação. A publicação original na Vercel permanece separada.

Para atualizar os dois sites, autentique a conta autorizada na CLI Firebase, rode `npm test`, os testes de regras no emulador e `npm run build:development`. Depois execute `firebase deploy --only hosting --project fibrarte-desenvolvimento --config firebase.hosting.development.json`. A ferramenta Firebase já existente nesta estação também pode ser chamada por `node .tools/test-runtime/node_modules/firebase-tools/lib/bin/firebase.js`; a pasta `.tools` não está no GitHub. O build fixa a base pública dos materiais, preservando os valores locais para execução com Vite.

Recomendação: código no GitHub e aplicação no Firebase Hosting clássico. Manter o Spark; não ativar Blaze ou serviços pagos. Conferir as cotas atuais e o domínio público que será usado nos links e QR Codes.

Antes de publicar: rodar testes, testes de regras no emulador e build configurado; verificar rotas diretas, login, leitura e escrita autorizadas, contatos e compartilhamento. Publicar primeiro no ambiente de desenvolvimento. Uma publicação atualizada não deve ser confundida com migração para produção.

## Entrega de acesso

Manter recuperação e autenticação em duas etapas da conta técnica acessíveis ao responsável permanente. Guardar senhas e códigos em canal seguro, separado do repositório. Convidar futuros responsáveis com contas individuais sempre que o serviço permitir e revisar as permissões ao mudar a equipe.

Registrar quem responde pelo projeto, como recuperar acesso e como publicar. Não remover o último proprietário funcional. Não criar usuários administrativos do site automaticamente com base em permissões do console.
