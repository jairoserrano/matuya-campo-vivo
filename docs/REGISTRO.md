# Registro civil y libros de cuentas

Dos opciones, apagadas de fábrica. Se ven en la página **Registro y cuentas** (`web/registro.html`), en el menú
Población. La página solo lee.

En Campo vivo, la sección **Libros** del menú lateral muestra un resumen: el último cierre, el libro que se elija y las
últimas actas. Aparece cuando alguna de las dos opciones está encendida. Pide `/libros` y `/civil?breve=1` cada diez
segundos y solo mientras está a la vista. En un corte histórico no aparece, porque los cortes no guardan los libros.

| Opción | Módulo | Qué hace |
|---|---|---|
| `registroCivil` | `campo/civil.py` | Actas de nacimiento, matrimonio, separación y defunción, y documentos de identidad |
| `libros` | `campo/libros.py` | Un libro de cuentas para cada caja del pueblo |

## Registro civil

Un hecho pasa en la casa y la alcaldía no lo sabe. Queda en el libro cuando alguien va y lo declara.

1. **Quién va.** Padre o madre en un nacimiento, los dos en un matrimonio, cualquiera de los dos en una separación,
   alguien de la casa en una muerte. Cada mañana de lunes a viernes decide si va, según su sentido del deber, y sale
   cuando se desocupa. Por un nacimiento o una muerte deja la faena que tenga.
2. **Quién atiende.** La persona que tenga el cargo de Administración, si está en su puesto entre las 9:00 y las 12:00.
   Si no está, se pierde el viaje.
3. **Con qué se prueba.** Certificado de medicina o enfermería para un nacimiento, y de medicina para una muerte. Si no
   hay nadie en esos cargos, dos testigos que también tienen que ir.
4. **Plazos.** Un mes para un nacimiento, treinta días para un matrimonio y dos para una muerte. Pasado el plazo se
   registra igual y el acta lo dice.
5. **Documentos.** El número se da con el acta de nacimiento. A los 7 años se pide la tarjeta de identidad y a los 18 la
   cédula. El documento de quien murió sigue vigente hasta que se registre la muerte.

Los plazos, las pruebas y quién lleva el libro salen del Decreto 1260 de 1970 (arts. 48, 49, 67, 73, 76 y 118).

**Lo que ya había pasado.** Al encender la opción, los nacimientos, matrimonios y muertes del historial pasan al libro
como «reconstruida»: sin declarante, firma ni testigos, porque nadie los anotó. Quien vive en el pueblo ese día recibe
su documento. Las parejas del comienzo y las separaciones anteriores no tienen acta.

Límites: no tener un papel no le quita nada a nadie. Los números de documento son inventados (`MTY-00001`). La
probabilidad de ir, el horario y los 15 minutos de cada diligencia son propuestas sin fuente.

## Libros de cuentas

Llevan libro la tienda, la alcaldía, las dos veredas, la empresa de energía, el fondo común, las tiendas de barrio, los
negocios, los compradores de fuera, el banco, las juntas, cada obra pública y cada casa. La plata de las personas va al
libro de su casa.

**Nadie tiene que acordarse de anotar.** La caja anota sola cada vez que cambia su saldo, y el concepto sale de la
función que la cambió (`libros.CONCEPTOS`). Una prueba falla si se agrega un pago sin nombre.

**¿Cuadra?** Cada minuto se compara el libro con la plata que hay en la caja; una diferencia aparece como «Sin anotar».
Cada noche se suma todo el pueblo: lo que cambió en las cajas debe ser igual a lo que vino de fuera menos lo que se fue.
Si no, la página muestra cuánto quedó sin explicar. El canje de la opción `escalaReal` se muestra aparte: cambia lo que vale
la plata, no la mueve.

Los libros mostraron faltantes en la cuenta externa, que ya se corrigieron: la venta de la tienda a mayoristas y
visitantes, la compra de comida de fuera, y la gasolina, los repuestos y la compra de motos movían la caja pero no
quedaban anotadas en `externo`. La plata estaba bien; la serie de entradas y salidas estaba incompleta. **Desde esa versión las series de `externo` no se comparan con las anteriores.**

En el historial quedan dos tablas por día: `libros` (saldo inicial, entradas, salidas y saldo final) y `asientos` (por
concepto). Los renglones minuto a minuto se guardan solo para lo reciente.

Límites: los libros son para la investigación. Ningún agente los lee ni cambia de decisión por ellos.
