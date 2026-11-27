const test=require('node:test'),assert=require('node:assert/strict');
const {load,hooks,jsx,nodes,text,fakeBrowser}=require('./helpers.cjs');
const validation=load('src/services/productValidation.ts',{});
const clock={advanceServerClock:c=>c.serverMillis,readTrashClock:async()=>({serverMillis:1800000000000})};
const trash=load('src/services/trash.ts',{'firebase/firestore':{},'./firebase':{},'./adminAuth':{},'./productValidation':validation,'./trashClock':clock});
const view=load('src/services/catalogView.ts',{'./productValidation':validation});
const NOW=1800000000000,DAY=86400000;
const items=Array.from({length:50},(_,i)=>({id:'p'+i,name:i===0?'Cestão especial':'Peça '+i,price:'R$ 45,90',photoData:'data:foto',artisanId:i%3?'author':undefined,artisanName:i%3?'Jósefa':undefined,deletedAt:NOW-(i+1)*DAY,deletedVersion:`${(NOW-(i+1)*DAY)/1000}:0`}));
function ui(extra={}){
 const h=hooks(),browser=fakeBrowser('/admin/painel?tela=lixeira');let calls=0,retries=0,products=0;
 const modules=load('src/screens/TrashListScreen.tsx',{react:h.react,'react/jsx-runtime':jsx,'lucide-react':{},'../components/AdminPageHeader':{},'../components/AdminProductThumbnail':{},'../components/AdminPieceDetailModal':{AdminPieceDetailModal:function AdminPieceDetailModal(){}},'../services/catalogView':view,'../services/trash':trash,'../admin-products.css':{},'../admin-trash.css':{}},{window:browser,document:{activeElement:{focus(){}}}});
 let props={items:items.slice(0,15),ready:true,now:NOW,profiles:{},onRetry:()=>retries++,onProducts:()=>products++,onRestore:async targets=>{calls++;return{restored:targets.map(x=>x.id),remaining:[],unknown:[]}},...extra};
 return{...modules,render:()=>h.render(modules.TrashListScreen,props),set:patch=>props={...props,...patch},h,get calls(){return calls},get retries(){return retries},get products(){return products}};
}
const byLabel=(tree,label)=>nodes(tree).find(n=>n.props?.['aria-label']===label);
const button=(tree,label)=>nodes(tree).find(n=>n.type==='button'&&n.props.children===label);
test('Lixeira UI: estados vazio, erro, carregamento e busca sem resultado são distintos',()=>{
 const u=ui({items:[]});let t=u.render();assert.match(text(t),/Sua lixeira está vazia/);button(t,'Ver produtos').props.onClick();assert.equal(u.products,1);
 u.set({ready:false});t=u.render();assert.match(text(t),/Não foi possível carregar a lixeira/);button(t,'Tentar novamente').props.onClick();assert.equal(u.retries,1);assert.doesNotMatch(text(t),/Sua lixeira está vazia/);
 u.set({loading:true});t=u.render();assert.ok(byLabel(t,'Carregando lixeira'));
 u.set({ready:true,loading:false,items});t=u.render();nodes(t).find(n=>n.type==='input'&&n.props.type==='search').props.onChange({target:{value:'inexistente'}});t=u.render();assert.match(text(t),/Nenhuma peça encontrada/);button(t,'Limpar busca').props.onClick();t=u.render();assert.doesNotMatch(text(t),/Nenhuma peça encontrada/);
});
test('Lixeira UI: busca normaliza nome e artesã, considera nome atual de artesã desativada e ordena exclusões',()=>{
 const u=ui();const profiles={author:{status:'ready',profile:{name:'Jósefa atual',active:false}}};assert.equal(u.selectTrash(items,profiles,'CESTAO')[0].id,'p0');assert.ok(u.selectTrash(items,profiles,'JOSEFA ATUAL').every(item=>item.artisanId==='author'));assert.equal(u.selectTrash([...items].reverse(),{},'')[0].id,'p0');assert.equal(u.trashAuthor(items[0],{}),'Não informada');
});
test('Lixeira UI: seleciona apenas elegíveis da página atual e limpa ao paginar, buscar e cancelar',()=>{
 const u=ui({items});let t=u.render();byLabel(t,'Selecionar todas as peças elegíveis desta página').props.onChange();t=u.render();assert.match(text(byLabel(t,'Ações das peças selecionadas')),/20/);
 byLabel(t,'Próxima página').props.onClick();t=u.render();assert.equal(byLabel(t,'Ações das peças selecionadas'),undefined);byLabel(t,'Selecionar todas as peças elegíveis desta página').props.onChange();t=u.render();assert.match(text(byLabel(t,'Ações das peças selecionadas')),/9/);
 nodes(t).find(n=>n.type==='input'&&n.props.type==='search').props.onChange({target:{value:'peça'}});t=u.render();assert.equal(byLabel(t,'Ações das peças selecionadas'),undefined);
 byLabel(t,'Selecionar Peça 1').props.onChange();t=u.render();assert.match(text(byLabel(t,'Ações das peças selecionadas')),/1/);button(t,'Limpar seleção').props.onClick();t=u.render();assert.equal(byLabel(t,'Ações das peças selecionadas'),undefined);
});
test('Lixeira UI mobile: modo Selecionar, todas exibidas e Ver mais limpam seleção',()=>{
 const u=ui({items});let t=u.render();button(t,'Selecionar').props.onClick();t=u.render();assert.ok(byLabel(t,'Selecionar todas as peças elegíveis exibidas'));byLabel(t,'Selecionar todas as peças elegíveis exibidas').props.onChange();t=u.render();assert.match(text(byLabel(t,'Ações das peças selecionadas')),/20/);button(t,'Ver mais peças').props.onClick();t=u.render();assert.equal(byLabel(t,'Ações das peças selecionadas'),undefined);button(t,'Selecionar').props.onClick();t=u.render();byLabel(t,'Selecionar todas as peças elegíveis exibidas').props.onChange();t=u.render();assert.match(text(byLabel(t,'Ações das peças selecionadas')),/29/);
});
test('Lixeira UI: prazo exato de 30 dias bloqueia checkbox e restauração; último dia e data desconhecida',()=>{
 const u=ui({items:[items[28],items[29],{...items[0],deletedVersion:''}]});let t=u.render();assert.equal(byLabel(t,'Restaurar '+items[29].name).props.disabled,true);assert.equal(byLabel(t,'Selecionar '+items[29].name).props.disabled,true);assert.equal(byLabel(t,'Restaurar '+items[28].name).props.disabled,false);assert.equal(u.recoveryLabel(items[28],NOW),'Último dia do prazo');assert.equal(u.recoveryLabel(items[29],NOW),'Prazo de recuperação encerrado');assert.match(u.recoveryLabel(items[0],null),/não confirmado/);byLabel(t,'Selecionar todas as peças elegíveis desta página').props.onChange();t=u.render();assert.match(text(byLabel(t,'Ações das peças selecionadas')),/1/);
});
test('Lixeira UI: individual exige confirmação, pode cancelar e aguarda resposta sem duplicar',async()=>{
 let release,calls=0;const pending=new Promise(done=>release=done);const u=ui({onRestore:async targets=>{calls++;await pending;return{restored:targets.map(x=>x.id),remaining:[],unknown:[]}}});let t=u.render();byLabel(t,'Restaurar Cestão especial').props.onClick();t=u.render();assert.match(text(t),/Restaurar esta peça/);assert.equal(calls,0);button(t,'Cancelar').props.onClick();t=u.render();assert.equal(button(t,'Restaurar peça').props.disabled,true);
 byLabel(t,'Restaurar Cestão especial').props.onClick();t=u.render();const submit=button(t,'Restaurar peça');const request=submit.props.onClick();await submit.props.onClick();assert.equal(calls,1);t=u.render();assert.match(text(t),/Restaurando/);assert.doesNotMatch(text(t),/Peça restaurada com sucesso/);release();await request;t=u.render();assert.match(text(t),/Peça restaurada com sucesso/);
});
test('Lixeira UI: confirmação coletiva tem quantidade dinâmica e falha parcial não informa sucesso integral',async()=>{
 const u=ui({onRestore:async targets=>({restored:[targets[0].id],remaining:[targets[1].id],unknown:[targets[2].id]})});let t=u.render();for(let i=0;i<3;i++)byLabel(t,'Selecionar '+items[i].name).props.onChange();t=u.render();button(t,'Restaurar selecionadas').props.onClick();t=u.render();assert.match(text(t),/Restaurar 3 peças/);await button(t,'Restaurar 3 peças').props.onClick();t=u.render();assert.ok(byLabel(t,'Resultado da restauração'));assert.match(text(t),/Permaneceram na lixeira/);assert.match(text(t),/Sem confirmação/);assert.doesNotMatch(text(t),/restauradas com sucesso/);
});
test('Lixeira UI: falha preserva tentativa e permite repetir; mudança de versão remove seleção',async()=>{
 let fail=true;const u=ui({onRestore:async targets=>{if(fail)throw Error('Confira a conexão');return{restored:targets.map(x=>x.id),remaining:[],unknown:[]}}});let t=u.render();byLabel(t,'Restaurar Cestão especial').props.onClick();t=u.render();await button(t,'Restaurar peça').props.onClick();t=u.render();assert.match(text(t),/Não foi possível restaurar/);fail=false;await button(t,'Restaurar peça').props.onClick();t=u.render();assert.match(text(t),/Peça restaurada com sucesso/);
 byLabel(t,'Selecionar Peça 1').props.onChange();t=u.render();assert.ok(byLabel(t,'Ações das peças selecionadas'));u.set({items:items.map(item=>({...item,deletedVersion:'1:0'}))});u.render();t=u.render();assert.equal(byLabel(t,'Ações das peças selecionadas'),undefined);
});
test('Lixeira UI: relógio ausente bloqueia restauração e não introduz limpeza automática',()=>{
 const u=ui({now:null,clockError:'offline'});const t=u.render();assert.equal(byLabel(t,'Restaurar Cestão especial').props.disabled,true);assert.match(text(t),/verificar o prazo/);assert.doesNotMatch(text(t),/Esvaziar|automaticamente/);
});
test('Lixeira remota: cache e falha não são mostrados como lixeira vazia; relógio e nomes são reutilizados',async()=>{
 const h=hooks();let next,fail,cache;const component=()=>{};
 const modules=load('src/screens/TrashScreen.tsx',{react:h.react,'react/jsx-runtime':jsx,'../services/firebase':{isFirebaseConfigured:()=>true},'../services/trash':{...trash,subscribeToTrash:(n,f,c)=>{next=n;fail=f;cache=c;return()=>{}}},'../services/trashClock':clock,'./TrashListScreen':{TrashListScreen:component},'../services/publicArtisans':{subscribeToPublicProfiles:()=>()=>{}}},{window:fakeBrowser(),setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){}});
 const render=()=>h.render(modules.TrashScreen,{});render();await new Promise(done=>setImmediate(done));next(items);let t=render();assert.equal(t.props.ready,true);assert.equal(t.props.now,NOW);cache();t=render();assert.equal(t.props.ready,false);assert.equal(t.props.loading,true);fail({code:'unavailable'});t=render();assert.equal(t.props.ready,false);assert.equal(t.props.loading,false);assert.equal(t.props.items.length,0);h.unmount();
});
test('Lixeira UI: foto e nome abrem a janela compartilhada com todos os detalhes arquivados e sem editar',()=>{
 const piece={...items[0],description:'Descrição arquivada',categoryName:'Cestaria',material:'Fibra',measurements:'30 cm',createdAt:7};const u=ui({items:[piece],onPermanentDelete:async()=> 'deleted'});let t=u.render();const triggers=nodes(t).filter(n=>n.props?.['aria-label']==='Ver detalhes de '+piece.name);assert.equal(triggers.length,4);triggers[0].props.onClick();t=u.render();const modal=nodes(t).find(n=>n.type?.name==='AdminPieceDetailModal');assert.ok(modal);assert.equal(modal.props.piece.description,'Descrição arquivada');assert.equal(modal.props.piece.material,'Fibra');assert.equal(modal.props.piece.measurements,'30 cm');assert.match(text(modal.props.actions),/Restaurar|Excluir definitivamente/);modal.props.onClose();t=u.render();assert.equal(nodes(t).find(n=>n.type?.name==='AdminPieceDetailModal'),undefined);
});
test('Lixeira UI: exclusão definitiva de peça vencida exige confirmação, permite cancelar e aguarda confirmação',async()=>{
 let calls=0,release;const waiting=new Promise(done=>release=done);const u=ui({items:[items[40]],onPermanentDelete:async()=>{calls++;await waiting;return'deleted'}});let t=u.render();const request=()=>byLabel(t,'Excluir definitivamente '+items[40].name).props.onClick();request();t=u.render();const confirmation=()=>nodes(t).find(n=>n.props?.['aria-labelledby']==='permanent-delete-title');assert.ok(confirmation());assert.match(text(confirmation()),/não poderá ser desfeita/);assert.equal(calls,0);button(confirmation(),'Cancelar').props.onClick();t=u.render();assert.equal(button(confirmation(),'Excluir definitivamente').props.disabled,true);
 request();t=u.render();const submit=button(confirmation(),'Excluir definitivamente');const done=submit.props.onClick();await submit.props.onClick();assert.equal(calls,1);t=u.render();assert.doesNotMatch(text(t),/Peça excluída definitivamente/);release();await done;t=u.render();assert.match(text(t),/Peça excluída definitivamente/);
});
test('Lixeira UI: resultado incerto de exclusão não afirma sucesso ou que o arquivo permaneceu',async()=>{
 const u=ui({onPermanentDelete:async()=> 'unknown'});let t=u.render();byLabel(t,'Excluir definitivamente '+items[0].name).props.onClick();t=u.render();await button(nodes(t).find(n=>n.props?.['aria-labelledby']==='permanent-delete-title'),'Excluir definitivamente').props.onClick();t=u.render();assert.match(text(nodes(t).find(n=>n.props?.['aria-labelledby']==='permanent-delete-title')),/Não foi possível confirmar/);assert.doesNotMatch(text(t),/Peça excluída definitivamente|Ela permanece na lixeira/);
});
