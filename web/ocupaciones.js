// Índice del visor por acción EFECTIVA. No traducir la profesión, el
// compromiso previsto ni el resultado de la cosecha en la actividad actual.
// Al viajar se conserva la identidad en el vehículo, sin otro peatón.
const active=new Map(),other=new Map()
function groups(map,items){
 for(const [kind,actions] of items)for(const action of actions)map.set(action,kind)
}
groups(active,[
 ['ordeño',['Ordeñando']],
 ['corral',['Alimentando gallinas']],
 ['bloquera',['Trabajando en la bloquera']],
 ['prensa',['Prensando palma']],
 ['quesera',['Haciendo queso']],
 ['molino',['Moliendo maíz']],
 ['lijado',['Taller','En taller vecinal','Aserrando madera']],
 ['mesa',['Comiendo','Almorzando','Desayunando','Cenando']],
 ['vaso',['Bebiendo agua']],
 ['clase',['Estudios','En la escuela','Estudio campesino','En formación','Formación práctica','Oficio']],
 ['planilla',['Gestionando solicitudes','Revisando cuentas del hogar','Consultando precios','Coordinando clases']],
 ['despacho',['Transporte']],
 ['docencia',['Enseñando']],
 ['cultivos',['Asesorando cultivos','Aprendizaje agrícola']],
 ['semillas',['Feria de semillas']],
 ['despensa',['Organizando la despensa']],
 ['escoba',['Barriendo']],
 ['diálogo',['Conversando','En reunión','Compartiendo saberes','En familia','Visita vecinal',
             'Compartiendo en la plaza','En encuentro vecinal','Encuentro de saberes','Pidiendo ayuda a un vecino','Preguntando por comida a un vecino','Reclamando al vecino']],
 ['asamblea',['En junta','Organizando comunidad','Minga de Semillas','Minga de Agua','Minga de Energía','Convocando minga','Protestando frente a la alcaldía']],
 ['encuentro',['Acompañando comunidad','En encuentro religioso','En el velorio','En la misa de despedida',
              'Acompañando el entierro','Visitando el cementerio']],
 ['saludo',['Buscando compañía']],
 ['carpintería',['Construyendo','Reparando vivienda','Autoconstrucción','Reparación concertada',
                 'Reparación por encargo','Conservando la vivienda','Trabajando en el convite','Arreglando la casa']],
 ['mecánica',['Reparando equipos']],
 ['electricidad',['Reparando red','Encendiendo la planta de energía']],
 ['reciclaje',['Clasificando residuos','Recogiendo residuos']],
 ['teléfono',['Llamando por ayuda','Llamando al personal de salud']],
 ['vigilancia',['Vigilando la plaza']],
 ['radio',['Escuchando el clima']],
 ['aseo',['Aseándose']],
 ['ritmo',['Escuchando música']],
 ['fiesta',['Fiesta del pueblo']],
 ['público',['Torneo de fútbol']],
 ['venta',['Atendiendo tienda','Vendiendo en la madrugada','Administrando mercado','Comercio','Vendiendo en la plaza']],
 ['compra',['Mercando temprano','Regateando en un puesto','Buscando comida en la plaza','Recogiendo agua del carrotanque']],
 // Una meta en la ferretería no acredita la entrega. Solo la segunda
 // etapa de abasto ("Llevando …") justifica mostrar una carretilla cargada.
 ['pedido',['Comprando herramienta','Pagando agua de riego','Comprando semilla',
            'Comprando insumo fitosanitario','Comprando abono','Apartando animales para la feria',
            'Gastando en la tienda']],
 ['retiro',['Recogiendo bloques en la bloquera','Recogiendo compost en la compostera',
            'Recogiendo bloques en la tienda','Recogiendo herramientas en la tienda','Recogiendo abono en la tienda',
            'Recogiendo tablas en el aserradero']],
 ['panadería',['Horneando pan']],
 ['compra de pan',['Comprando pan']],
 ['café',['Atendiendo el café']],
 ['bandeja',['Sirviendo comidas']],
 ['consulta',['Atendiendo consulta','Orientando en salud']],
 ['paciente',['En consulta','En consulta en el puesto','En la fila del puesto']],
 ['ayuda',['Atendiendo accidente','Asistiendo pacientes','Apoyando cuidados','Dando primeros auxilios','Ayudando a un herido']],
 ['acompañamiento',['Acompañando a un herido','Esperando ayuda para cargar']],
 ['socorro',['Pidiendo ayuda','Pidiendo ayuda a gritos','Avisando en el puesto de salud']],
 ['espera médica',['Esperando al personal de salud']],
 ['desvelo',['Desvelo']],
 ['porte',['Cargando a un herido al puesto']],
 ['caja',['Transportando mercancía','Abasteciendo tienda','Recogiendo el puesto']]
])

// Intervienen otros módulos. No añadir un segundo objeto en oficios.js.
groups(other,[
 ['agua',['Regando']],
 ['lupa',['Inspeccionando','Revisando']],
 ['azada',['Preparando terreno','Volteando compost','Tumbando monte','Manteniendo vía','En la huerta','Pagando comida con trabajo',
           'Cavando la tumba','Sacando troncos del monte','Sacando madera para la casa','Cercando la parcela','Espantando ganado ajeno']],
 ['cosecha',['Cosechando','Recogiendo leña']],
 ['siembra',['Sembrando']],
 ['juego',['En la cancha','Explorando','Juego compartido']],
 ['marcha',['En camino','Caminando','Volviendo a casa','Camino a la escuela','Saliendo por la carretera',
            'Corriendo a avisar al puesto','Acudiendo a un herido','En camino a un herido']],
 ['transporte',['En ruta escolar','Conduciendo colectivo','En colectivo','Conduciendo Bus','En Bus',
                'Conduciendo Mototaxi','En Mototaxi','Ambulancia en camino']],
 ['traslado',['Trasladado al puesto de salud']],
 ['reposo',['Descansando','En reposo','Descanso voluntario','Pausa fisiológica','Siesta','Durmiendo',
            'Recuperándose','Recuperándose de una caída','Esperando auxilio','Esperando traslado','Inconsciente']],
 ['interior',['Cocinando','Cuidando','Despertando']],
 ['ausencia',['Fuera del pueblo']],
 ['bebé',['Buscando contacto','Pidiendo alimento']],
 ['espera',['Libre','En espera','Tiempo libre']]
])

export const activity=action=>active.get(action)
const carries=action=>typeof action==='string'&&action.startsWith('Llevando ')
export const occupation=action=>carries(action)?'carretilla':activity(action)||other.get(action)||null

const vocal=new Set(['diálogo','asamblea','socorro','saludo'])
const free=new Set(['ritmo','fiesta','público','encuentro','saludo','asamblea','diálogo',
 'paciente','acompañamiento','socorro','espera médica','porte','desvelo'])
export const speaking=action=>vocal.has(activity(action))
export const openHands=action=>free.has(activity(action))
export const usesHands=action=>active.has(action)&&action!=='Escuchando música'||carries(action)
