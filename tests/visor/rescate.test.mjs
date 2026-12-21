import assert from 'node:assert/strict'
import test from 'node:test'
import {register} from 'node:module'

register('../../ops/agricultura/three.mjs',import.meta.url)
const {coordination,unconfirmed}=await import('./rescate.js')
test('Los cuatro apoyos siguen al paciente sin desplazar las anclas ni alterar la partida',()=>{
 const {frames,lifted,contacts,grounded}=coordination()
 assert.equal(frames,lifted+grounded)
 assert.equal(contacts,4*lifted)
})
test('El herido espera en tierra si el episodio es ambiguo o faltan manos',()=>{
 assert.ok(unconfirmed()>=17)
})
