// Lectura del estado confirmado. Esta escala solo parametriza las mallas.
// Umbrales de etapa de Agronomy.stage en campo/agro.py. Los archivos de
// repetición conservan cultivo, crecimiento y sequedad, sin ciclo ni humedad.
const supported=new Set(['corn','banana','rice','yam','cassava','beans','ahuyama','palma'])
// La palma arrendada (campo/linderos.py) no es un cultivo del pueblo: se dibuja según los años del contrato.
export const seen=(z,day)=>z.use==='palma'?{...z,crop:'palma',cycle:1,dry:false,growth:Math.min(84,20+(day-z.palmSince)/16)}:z
export function phaseOf(z){
 if(!supported.has(z.crop)||z.use==='potrero'||z.prep||z.waitingSeed||
    (z.cycle!=null&&!(z.cycle>0))||!Number.isFinite(z.growth)||z.growth<=0)return -1
 return z.growth<15?0:z.growth<50?1:z.growth<85?2:3
}

export function moistureOf(z){
 return z.dry?0:Number.isFinite(z.water)?Math.min(1,Math.max(0,z.water/100)):.5
}

// Esquema visual adimensional. En plena formación se completa el porte
// mientras que las inflorescencias y el fruto cambian con su propia etapa.
export function development(growth){
 if(growth<15)return .055+.011*growth
 if(growth<50)return .22+.019*(growth-15)
 return Math.min(1,.885+.005*(growth-50))
}

// Variación de color dentro de la misma malla de maduración. Se conserva
// el porte final y el verde del plátano, también cuando está para cortar.
export function ripening(crop,growth){
 if(!(growth>85)||crop==='banana'||crop==='palma'||!supported.has(crop))return 0
 const t=Math.min(1,(growth-85)/15)
 return t*t*(3-2*t)*(crop==='rice' ? 1 : crop==='corn' ? .65 : .5)
}

// Una pequeña banda muerta evita rehacer la misma siembra al oscilar la
// cámara en un umbral. El nivel 0 se representa en el atlas del terreno.
export function cropLevel(size,previous,threshold=39,quality=1){
 const projected=size*(.56+.44*quality)
 if(projected>=4.2*threshold*(previous===3?.87:1))return 3
 if(projected>=1.52*threshold*(previous>=2?.87:1))return 2
 return projected>=(previous>=1?15:17)?1:0
}
