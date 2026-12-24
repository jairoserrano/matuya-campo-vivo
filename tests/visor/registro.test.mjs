import test from 'node:test'
import assert from 'node:assert/strict'
import {agrupa,cierre,estante,hora,saldo,titulo} from '../../web/registro-datos.js'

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
test('cada libro queda en su estante y los de más saldo van primero',()=>{
  const rows=[{libro:'casa:2',tipo:'casa',saldo:4},{libro:'tienda',tipo:'tienda',saldo:9},{libro:'casa:1',tipo:'casa',saldo:7}]
  assert.deepEqual(estante(rows).map(([name,own])=>[name,own.map(b=>b.libro)]),[['EL PUEBLO',['tienda']],['CASAS',['casa:1','casa:2']]])
})
test('el cierre dice si las cuentas cuadran',()=>{
  assert.equal(cierre(undefined),'El primer cierre es a medianoche')
  assert.equal(cierre({day:9,diferencia:0}),'Día 9 · Las cuentas del pueblo cuadran')
  assert.equal(cierre({day:9,diferencia:-3.2}),'Día 9 · -3,20 UM sin origen o destino conocido')
})
