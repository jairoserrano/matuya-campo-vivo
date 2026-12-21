import {test} from 'node:test'
import assert from 'node:assert/strict'
import {supply} from '../../web/existencias.js'

const stock=Object.freeze({corn:0,rice:0,banana:0,yam:0,beans:0})
const lab={flags:{commerce:true}}
test('distingue un archivo parcial, un mercado sin comercio y una plaza sin insumos',()=>{
 assert.equal(supply({}),'unknown')
 assert.equal(supply({shop:{stock}}),'unknown')
 assert.equal(supply({lab,shop:{stock:{corn:0}}}),'unknown')
 assert.equal(supply({lab,shop:{stock:{...stock,yam:1}}}),'unknown')
 assert.equal(supply({lab:{flags:{commerce:false}},shop:{stock}}),'disabled')
 assert.equal(supply({lab,shop:{stock}}),'empty')
 assert.equal(supply({lab,shop:{stock:{...stock,corn:1},prices:{corn:0}}}),'empty')
})

test('la ración nocturna y la compra de mercado usan umbrales distintos',()=>{
 for(const k of Object.keys(stock))for(const qty of [0,.07999,.08,.44999,.45,1]){
   const w={lab,shop:{stock:{...stock,[k]:qty},prices:{[k]:.5}}}
   const before=structuredClone(w)
   assert.equal(supply(w),qty>=.08?'ready':'empty')
   assert.equal(supply(w,true),qty>=.45?'ready':'empty')
   assert.deepEqual(w,before)
 }
})
