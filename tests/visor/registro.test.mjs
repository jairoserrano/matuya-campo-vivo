import test from 'node:test'
import assert from 'node:assert/strict'
import {agrupa,hora,saldo,titulo} from '../../web/registro-datos.js'

test('las horas y los saldos se leen como en un libro',()=>{
  assert.equal(hora(545),'09:05')
  assert.equal(saldo(-1234.5),'-1.234,50')
  assert.equal(saldo(-0.0001),'0,00')
})
test('cada acta tiene su título',()=>{
  assert.equal(titulo('defuncion'),'Registro civil de defunción')
  assert.equal(titulo('separacion'),'Nota de separación')
})
test('agrupar conserva el orden de llegada',()=>{
  assert.deepEqual(agrupa([{k:'b',n:1},{k:'a',n:2},{k:'b',n:3}],x=>x.k),{b:[{k:'b',n:1},{k:'b',n:3}],a:[{k:'a',n:2}]})
})
