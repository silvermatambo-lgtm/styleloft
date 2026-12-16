const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const root=__dirname+'/../';
const product=[{id:'bag-1',name:'Handbag',price:100,stock:5,variants:[
 {id:'11111111-1111-4111-8111-111111111111',name:'Black / Small',price:100,stock:2},
 {id:'22222222-2222-4222-8222-222222222222',name:'Gold / Large',price:150,stock:3}]},
 {id:'ring',name:'Ring',price:50,stock:4,variants:[]}];
const ctx=vm.createContext({require:()=>({}),module:{exports:{}},process:{env:{STYLELOFT_SUPABASE_URL:'https://example.supabase.co',STYLELOFT_SUPABASE_PUBLISHABLE_KEY:'public'}},fetch:async()=>({ok:true,json:async()=>product}),AbortSignal});
vm.runInContext(fs.readFileSync(root+'api/checkout.js','utf8')+'\nthis.test={getLiveProducts,cartFrom}',ctx);
(async()=>{
 const items=await ctx.test.getLiveProducts();
 const black='bag-1:'+product[0].variants[0].id,gold='bag-1:'+product[0].variants[1].id;
 assert.equal(items['bag-1'],undefined);
 const quote=ctx.test.cartFrom({items:[{id:black,quantity:2},{id:gold,quantity:1},{id:'ring',quantity:1}]},items);
 assert.equal(quote.subtotal,400);
 assert.equal(quote.items[0].variant_id,product[0].variants[0].id);
 assert.match(quote.items[1].name,/Gold/);
 assert.throws(()=>ctx.test.cartFrom({items:[{id:'bag-1',quantity:1}]},items));
 assert.throws(()=>ctx.test.cartFrom({items:[{id:black,quantity:2},{id:black,quantity:1}]},items));
 const html=fs.readFileSync(root+'index.html','utf8');
 const functions=html.slice(html.indexOf('function hasVariants'),html.indexOf('const allowedFilters'));
 const browser=vm.createContext({P:product.map(p=>[p.name,p.price,'Fashion','',p.id,'',p.stock,[],p.variants])});
 vm.runInContext(functions+';this.items=bagProducts()',browser);
 assert.deepEqual(Array.from(browser.items,x=>x[4]),[black,gold,'ring']);
 assert.equal(browser.items[1][1],150);
 console.log('PASS: variant IDs, selected prices, quantities, combined stock limits and ordinary products.');
})().catch(e=>{console.error(e);process.exitCode=1});
