// El calendario es el de campo/clima.py. Orientación visual +X hacia el
// este y +Y hacia el norte. El punto de referencia es el C.E. Rural Mixto
// de Matuya, redondeado a centésimas. No se consulta el reloj del equipo.
const latitude=9.94*Math.PI/180,longitude=-75.30,zone=-5
const epoch=Date.UTC(2025,0,1),ms=86400000
const {sin,cos,PI}=Math
const north=sin(latitude),vertical=cos(latitude)

// Aproximación de NOAA para declinación y ecuación del tiempo.
// https://gml.noaa.gov/grad/solcalc/solareqns.PDF
export function solar(day,hour){
 const stamp=epoch+(Number.isSafeInteger(day)&&day>0&&day<9e7?day-1:0)*ms
 const year=new Date(stamp).getUTCFullYear()
 const start=Date.UTC(year,0,1)
 const days=Date.UTC(year+1,0,1)-start
 const g=2*PI*((stamp-start)+(hour-12)*ms/24)/days
 const eq=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g))
 const d=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g)
 const h=(hour*60+eq+4*longitude-60*zone-720)*PI/720
 const projected=cos(d)*cos(h)
 return {x:-cos(d)*sin(h),y:sin(d)*vertical-projected*north,z:sin(d)*north+projected*vertical}
}

// La radiación y la lluvia son acumulados diarios. Modulan nubosidad y
// difusión, sin suponer una tormenta ni cambiar el régimen de la parcela.
export function overcast(weather){
 const clamp=x=>Math.max(0,Math.min(1,x))
 const rain=clamp((weather?.rain||0)/55)
 const cloud=Number.isFinite(weather?.rad)?clamp((6.5-weather.rad)/4.5):.25
 return clamp(.08+.66*cloud+.25*rain)
}
