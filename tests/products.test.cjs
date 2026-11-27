const test = require('node:test');
const assert = require('node:assert/strict');
const {load} = require('./helpers.cjs');
const validation = load('src/services/productValidation.ts', {});
const photo = 'data:image/jpeg;base64,/9j/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const sample = {id:'test-piece',name:'Peça de teste isolado',description:'',priceCents:4590,photoData:photo,createdAt:10};
const options = {mode:'create',mutationId:'attempt-one',expectedUpdatedAt:0};
function storage(initial = {}) {
  const data = new Map(Object.entries(initial)); let error, denied, delayed, lostAck = false;
  let transactions = 0, writes = 0;
  const stamp = () => ({toMillis: () => 100});
  const sdk = {doc: (_db,...parts) => parts.join('/'), serverTimestamp: stamp, deleteField:()=>'@DELETE',
    runTransaction: async (_db, callback, settings) => {
      transactions++; assert.equal(settings.maxAttempts,1);
      if (error) throw error;
      const changes = [];
      const result = await callback({get: async ref => ({exists: () => data.has(ref),data: () => data.get(ref)}),
        set: (ref,value) => changes.push(() => {data.set(ref,value);writes++;}),
        update: (ref,value) => changes.push(() => {const next={...data.get(ref),...value};for(const key of Object.keys(next))if(next[key]==='@DELETE')delete next[key];data.set(ref,next);writes++;}),
        delete: ref => changes.push(() => {data.delete(ref);writes++;})});
      if (delayed) await delayed;
      if (error) throw error;
      changes.forEach(fn => fn());
      if (lostAck) {lostAck = false; throw {code:'unavailable'};}
      return result;
    }};
  const service = load('src/services/products.ts', {
    'firebase/firestore':sdk, './firebase':{requireDatabase: () => ({})},
    './adminAuth':{requireAdministrator: async () => {if (denied) throw denied; return {uid:'test-admin'};}},
    './productValidation':validation
  });
  return {service,data,fail: value => {error=value;},deny: value => {denied=value;},delay: promise => {delayed=promise;},
    loseAck: () => {lostAck=true;}, get transactions(){return transactions;}, get writes(){return writes;}};
}
test('Produtos. Preço em centavos sem arredondamento binário e formatos brasileiros', () => {
  for (const value of ['45,90','45.90','R$ 45,90']) assert.equal(validation.parsePrice(value),4590);
  assert.equal(validation.parsePrice('1.234,56'),123456);
  assert.equal(validation.parsePrice('0,01'),1);
  for (const value of ['', '0', '-10', 'NaN', '12,345', 'R$ 10 ou 20', '1000001']) assert.throws(() => validation.parsePrice(value));
});
test('Produtos. Campos obrigatórios e fotografia validados', () => {
  validation.validateProduct(sample);
  for (const patch of [{name:' '},{priceCents:undefined},{priceCents:0},{priceCents:1.2},{photoData:''},
    {photoData:'data:image/svg+xml;base64,AAAA'},{photoData:'data:image/jpeg;base64,'+'A'.repeat(500001)}])
    assert.throws(() => validation.validateProduct({...sample,...patch}));
});
test('Produtos. Campos desconhecidos e UTF-8 entram no orçamento do documento', () => {
  validation.assertDocumentBudget(sample);
  assert.throws(() => validation.assertDocumentBudget({...sample,future:{large:'á'.repeat(460000)}}), /limite seguro/);
});
test('Cadastro autorizado só é concluído após confirmação, sem gravar cache', async () => {
  const s=storage(); let resolve; s.delay(new Promise(done => {resolve=done;}));
  let success=false; const pending=s.service.saveProductToCloud(sample,options).then(() => {success=true;});
  await new Promise(done => setImmediate(done)); assert.equal(success,false); assert.equal(s.data.size,0);
  resolve(); await pending; assert.equal(success,true); assert.equal(s.data.get('products/test-piece').priceCents,4590);
});
for (const code of ['admin/not-authorized','permission-denied']) {
  test('Cadastro sem autorização não inicia transação: '+code, async () => {
    const s=storage();s.deny({code});await assert.rejects(s.service.saveProductToCloud(sample,options),/não autorizada/);
    assert.equal(s.transactions,0);assert.equal(s.writes,0);
  });
}
test('Edição preserva ID, criação, autoria e campos futuros; atualiza data', async () => {
  const original={...sample,createdAt:7,artisanId:'old-author',artisanName:'Autora existente',future:{keep:true},price:'R$ 45,90',updatedAt:10};
  const s=storage({'products/test-piece':original});
  await s.service.saveProductToCloud({...sample,name:'Nome editado'}, {...options,mode:'update',expectedUpdatedAt:10});
  const saved=s.data.get('products/test-piece'); assert.equal(saved.createdAt,7);assert.equal(saved.artisanId,'old-author');
  assert.equal(saved.future.keep,true);assert.equal(saved.price,'R$ 45,90');assert.equal(saved.updatedAt.toMillis(),100);
  assert.equal(s.data.size,1);
});
test('Edição concorrente é rejeitada sem sobrescrever dados remotos', async () => {
  const s=storage({'products/test-piece':{...sample,updatedAt:20}});
  await assert.rejects(s.service.saveProductToCloud(sample,{...options,mode:'update',expectedUpdatedAt:10}), /outro acesso/);
  assert.equal(s.writes,0);
});
test('Exclusão arquiva todos os dados e foto atomicamente e é repetível', async () => {
  const original={...sample,unknown:{keep:'yes'}};
  const s=storage({'products/test-piece':original});await s.service.deleteProductFromCloud(sample.id);
  assert.equal(s.data.has('products/test-piece'),false);
  const archived=s.data.get('deletedProducts/test-piece');assert.equal(archived.product.photoData,photo);
  assert.equal(archived.product.unknown.keep,'yes');assert.equal(archived.deletedBy,'test-admin');
  const count=s.writes;await s.service.deleteProductFromCloud(sample.id);assert.equal(s.writes,count);
  await assert.rejects(s.service.saveProductToCloud(sample,options), /não pode ser recriada/);
});
test('Falha de conexão e permissão não confirmam nem gravam e permitem retry', async () => {
  for (const code of ['unavailable','permission-denied']) {
    const s=storage();s.fail({code});await assert.rejects(s.service.saveProductToCloud(sample,options));assert.equal(s.data.size,0);
    s.fail(null);await s.service.saveProductToCloud(sample,options);assert.equal(s.data.size,1);
  }
});
test('Perda da resposta após commit: nova tentativa não duplica produto', async () => {
  const s=storage();s.loseAck();await assert.rejects(s.service.saveProductToCloud(sample,options), /confirmar/);
  assert.equal(s.data.size,1);const writes=s.writes;
  await s.service.saveProductToCloud(sample,options);assert.equal(s.data.size,1);assert.equal(s.writes,writes);
});
test('Falha antes do commit mantém produto e não cria arquivo parcial', async () => {
  const s=storage({'products/test-piece':sample});let resolve;s.delay(new Promise(done => {resolve=done;}));
  const pending=s.service.deleteProductFromCloud(sample.id);await new Promise(done => setImmediate(done));s.fail({code:'unavailable'});resolve();
  await assert.rejects(pending);assert.equal(s.data.has('products/test-piece'),true);assert.equal(s.data.has('deletedProducts/test-piece'),false);
});
test('Fotografia. Rejeita extensão/MIME falso, tamanho excedente e SVG', async () => {
  const processing=load('src/services/photoProcessing.ts',{'./productValidation':validation});
  await processing.validatePhotoFile(new File([new Uint8Array([255,216,255,0])],'photo.jpg',{type:'image/jpeg'}));
  await assert.rejects(processing.validatePhotoFile(new File(['not-png'],'photo.png',{type:'image/png'})),/formato/);
  await assert.rejects(processing.validatePhotoFile(new File(['svg'],'photo.svg',{type:'image/svg+xml'})),/JPEG/);
  await assert.rejects(processing.validatePhotoFile(new File([new Uint8Array(10*1024*1024+1)],'big.jpg',{type:'image/jpeg'})),/10 MiB/);
});
test('Fotografia. Redimensiona proporcionalmente e comunica erro de decodificação', async () => {
  let bad=false, canvas;
  class ImageMock {
    naturalWidth=1800;naturalHeight=900;
    set src(value){if(value)queueMicrotask(() => bad ? this.onerror?.() : this.onload?.());}
  }
  const processing=load('src/services/photoProcessing.ts',{'./productValidation':validation}, {
    URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},Image:ImageMock,setTimeout,clearTimeout,
    document:{createElement(){canvas={getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=>photo};return canvas;}}
  });
  const file=new File([new Uint8Array([255,216,255])],'photo.jpg',{type:'image/jpeg'});
  assert.equal(await processing.processPhoto(file),photo);assert.equal(canvas.width,900);assert.equal(canvas.height,450);
  bad=true;await assert.rejects(processing.processPhoto(file),/abrir a fotografia/);
});

test('Produtos: associação exige artesã ativa e nome confirmado, preservando vínculo desativado',async()=>{
 const s=storage({'artisans/author':{name:'Maria',active:true}});const linked={...sample,artisanId:'author',artisanName:'Maria'};
 await s.service.saveProductToCloud(linked,options);assert.equal(s.data.get('products/test-piece').artisanId,'author');
 s.data.set('artisans/author',{name:'Maria',active:false});await s.service.saveProductToCloud({...linked,name:'Editada'},{mode:'update',mutationId:'edit-linked',expectedUpdatedAt:100});assert.equal(s.data.get('products/test-piece').artisanId,'author');
 await assert.rejects(s.service.saveProductToCloud({...linked,id:'second'},options),/não está ativa/);
 await assert.rejects(s.service.saveProductToCloud({...sample,id:'third',artisanId:'missing',artisanName:'Outro'},options),/não está ativa/);
});
test('Produtos: resposta perdida repete vínculo sem duplicar e edição antiga sem autoria não inventa vínculo',async()=>{
 const s=storage({'artisans/author':{name:'Maria',active:true}});s.loseAck();const linked={...sample,artisanId:'author',artisanName:'Maria'};
 await assert.rejects(s.service.saveProductToCloud(linked,options));await s.service.saveProductToCloud(linked,options);assert.equal(s.writes,1);
 const old=storage({'products/test-piece':{...sample,createdAt:7,updatedAt:100}});await old.service.saveProductToCloud({...sample,name:'Nova descrição'},{mode:'update',mutationId:'old-edit',expectedUpdatedAt:100});assert.equal(old.data.get('products/test-piece').artisanId,undefined);
});

test('Produtos: exclusão antiga não retira produto que acabou de ser restaurado',async()=>{
 const s=storage({'products/test-piece':{...sample,updatedAt:200,restoredBy:'admin'}});await assert.rejects(s.service.deleteProductFromCloud('test-piece',100),/restaurado em outro acesso/);assert.equal(s.data.has('products/test-piece'),true);assert.equal(s.data.has('deletedProducts/test-piece'),false);
});

test('D5. Categoria é confirmada pelo servidor; referências inexistentes ou nomes falsos são rejeitados',async()=>{
 const linked={...sample,categoryId:'cestaria',categoryName:'Cestaria',material:'Fibra',measurements:'30 cm'};
 const s=storage({'categories/cestaria':{name:'Cestaria'}});await s.service.saveProductToCloud(linked,options);assert.equal(s.data.get('products/test-piece').material,'Fibra');
 for(const patch of [{categoryId:'missing'},{categoryName:'Falsa'}]){const bad=storage({'categories/cestaria':{name:'Cestaria'}});await assert.rejects(bad.service.saveProductToCloud({...linked,...patch},options));assert.equal(bad.writes,0);}
});
test('D5. Desvinculação explícita de artesã e categoria preserva os demais campos',async()=>{
 const original={...sample,updatedAt:10,artisanId:'inactive',artisanName:'Autora antiga',categoryId:'cestaria',categoryName:'Cestaria',future:{keep:true},material:'Fibra'};
 const s=storage({'products/test-piece':original});await s.service.saveProductToCloud(sample,{...options,mode:'update',expectedUpdatedAt:10,clearArtisan:true,clearCategory:true});
 const saved=s.data.get('products/test-piece');assert.equal(saved.artisanId,undefined);assert.equal(saved.categoryId,undefined);assert.equal(saved.material,'Fibra');assert.equal(saved.future.keep,true);
});
test('D5. Descrição legada é preservada pelo serviço e o limite vale para novas descrições',async()=>{
 const original={...sample,description:'x'.repeat(700),updatedAt:10};const s=storage({'products/test-piece':original});await s.service.saveProductToCloud({...original,name:'Nome corrigido'},{...options,mode:'update',expectedUpdatedAt:10});assert.equal(s.data.get('products/test-piece').description.length,700);
 const fresh=storage();await assert.rejects(fresh.service.saveProductToCloud({...sample,description:'x'.repeat(501)},options));assert.equal(fresh.writes,0);
});
