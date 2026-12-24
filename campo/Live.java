import BESA.Kernel.Agent.*;
import BESA.Kernel.Agent.Event.*;
import BESA.Kernel.System.AdmBESA;
import com.google.gson.*;
import java.util.*;
import java.util.concurrent.*;

/** One BESA agent per resident. No priorities are computed by the viewer. */
public class Live {
    static final Gson json = new Gson();
    static final Gson output = new GsonBuilder().addSerializationExclusionStrategy(new ExclusionStrategy(){
        public boolean shouldSkipClass(Class<?> type){return false;}
        public boolean shouldSkipField(FieldAttributes field){
            return field.getName().equals("last") || field.getName().equals("seen");
        }
    }).create();
    static class Plot {
        int district,tenant;
        double x, y;
        String crop;
        int version,community,owner,ownerHome;
        boolean blocked, fenced;
        double priceIndex;
        double growth;
        boolean alert, dry, urgent;
    }
    record Choice(int first,int second,double temperature,double pSecond,double draw,boolean switched){}
    // Oferta efímera enviada al agente. El inventario y la contabilidad viven en Python.
    static class Signals {
        double load,trust,civic,organize;
        boolean assembly;
        double desire,belong,reward,thanks,willingness;
        String cause,chosen;
        boolean ballot,join,carer,producer,member,worry,delegate;
        String need,vote;
        void respond(double connection,double hunger){
            if(assembly){
                willingness=.52*desire+.21*belong+.12*reward+.11*thanks+.2*(1-connection/100)-.002*load-.001*hunger;
                if(willingness>.30)chosen=cause;
            }
            if(join){
                member=civic+.06*(trust-.5)+.0003*(connection-50)>.967;
                delegate=organize+.04*(trust-.5)>.94;
            }
            if(ballot && civic+.4*trust>.55)
                vote=carer || load>52 ? "Cuidados" : producer && hunger<52 ? "Producción" : "Equidad";
        }
    }
    static class Rhythm {
        String activity;
        boolean staff,accepted,declined,sleeping,snack,company;
        double x,y;
    }
    static class Travel {
        String vehicle,choice,mode,ride,line;
        boolean parked,rescue,returning;
        Rescue.Trip ambulance;
        double[][] barriers;
        double px,py,origin,stop;
        boolean shop,driver,volunteer,passenger,ticket;
        double need,skill,reserve,fuel,condition,x,y,distance;
        int kinds; // AX11: clases de vía recorridas en vehículo este minuto (bit = clase)
        void choose(Mind m,Perception p){
            if(p.absent || ride!=null || rescue)return;
            if(shop && m.stress<80 && need>=8){
                if(need>=18 && skill>=.45 && p.cash>=90)choice="Moto";
                else if(p.cash>=32)choice="Bicicleta";
            }
            volunteer=driver && m.energy>=28 && m.stress<80 && !p.careDuty && (p.houseTask==0 || p.duty>=.35);
            boolean taxi="Mototaxi".equals(line);
            boolean wants=line==null?m.energy<85:returning || (m.energy<80 || p.curiosity>.45);
            ticket=passenger && p.cash>=reserve+(taxi?.38:.12) && wants && !p.careDuty && (p.houseTask==0 || line!=null && returning);
        }
    }
    /** Percepción de un accidente (AX1) y salida de la decisión (AX3, AX9). Python solo transporta. */
    static class Aid {
        String event,role,severity,choice,call,channel,answer,callee;
        double x,y,distance,tie,firstAid,postX,postY,selfX,selfY;
        boolean seen,heard,identified,medicComing,called,phone,signal,unconscious,errand,arrived,transfer,postEmpty;
        int carriers;
        int witnesses,helpersHere,age;
        Entry[] contacts;
    }
    static class Entry { String uid; double tie; boolean medic; }
    static class StoreBid {
        boolean owner, eligible;
        double gap,ambition,risk,skill,score,ask,margin,offer,previous,remaining,sold;
        String choice;
        void choose(double cash, double stress){
            score=.55*ambition+.45*risk-.002*stress+.14*gap;
            ask=Math.round(100*(.6+.35*skill+.22*ambition))/100.;
            margin=owner?Math.max(.05,Math.min(.25,previous+(sold>0 && remaining<.01?.012:-.025))):.06+.07*risk;
            offer=Math.round((.80+.35*risk+.09*gap)*100)/100.;
            if(owner) choice="manage";
            else if(eligible && cash>=32 && score>=.62 && stress<80) choice="open";
            else choice=stress<85?"work":"rest";
        }
    }
    static class RepairBid {
        double damage, trust, score, stress;
        int aid, wait;
        boolean example;
        String choice;
        void choose(double cash, double currentStress) {
            stress=currentStress;
            score=damage+Math.min(10,wait)*1.5+trust*4+(example?3:0)-stress*.05;
            choice=cash<11-aid?"Ahorrar":score<13?"Observar":"Contratar";
        }
    }
    static class RealtyBid {
        String kind, choice;
        int cost, lot;
        double risk, ambition, score;
        void choose(double cash,double stress) {
            double free=Math.floor(cash*100+1e-7)-500;
            score=.55*ambition+.45*risk-.002*stress;
            if (stress>=85 || cost<=0) return;
            switch(kind) {
                case "invest" -> { if (free>=cost*2 && score>=.55) choice="invest"; }
                case "build" -> { if (free>=cost && score>=.35) choice="build"; }
                case "residence" -> {
                    if (free>=cost*1.25) choice="buy";
                    else if (free>=Math.ceil(cost*.25) && risk>=.38) choice="mortgage";
                    else if (free>=cost) choice="buy";
                }
            }
        }
    }
    static class Quote {
        int offer, ask;
        double distance;
    }
    static class Mind extends StateBESA {
        StoreBid storeBid;
        Travel travel;
        Signals signals;
        Rhythm rhythm;
        RepairBid repairBid;
        RealtyBid realtyBid;
        Quote quote;
        transient Resident resident;
        transient Care request;
        Aid aid;
        double[] avoid;
        String uid;
        boolean invest; double budget, cash; int proposal=-1;
        int district, id, goal = -1, visits, progress, focus = -1, revision;
        transient Paths.Route route;
        transient boolean placed;
        // Pasos que encontró ocupados hace poco (celda, minuto en que lo olvida). Solo lo que vio.
        transient long[][] shut;
        String passage,yieldTo;
        int waiting;
        boolean stranded; int alternatives; int runnerUp=-1;
        double[] winner, alternate;
        double pressure;
        Choice choice;
        Ebdi.Agenda decision;
        transient long selectionNs;
        boolean emergency;
        String rule;
        double helpX,helpY;
        int helpHome;
        long[] last;
        int[] seen;
        double x,y,energy=90,hunger=12,fatigue=10,motivation=85,risk;
        double joy=45, stress=15, connection=48, relief;
        double productivity=1; // factor de productividad de la tesis (emociones.py, opción `productividad`)
        String emotion="Calma", trigger="Inicio de jornada";
        int knowledge, sleepMinutes, community, slot, titles, employer;
        int[] reports,passes;
        double curiosity, duty, resilience, friction;
        boolean absent,limited,personal;
        String assignment="";
        double destX,destY;
        boolean regional,careDuty;
        int home,houseTask;
        double meal,siteX,siteY;
        String outing="";
        double homeX,homeY;
        boolean need;
        double solidarity;
        boolean indoors;
        String task = "Esperando", action = "Libre", reason = "Sin cultivos";
        String effect = "";
    }
    static class Perception extends DataBESA {
        Aid aid;
        StoreBid storeBid;
        Travel travel;
        Signals signals;
        Rhythm rhythm;
        RepairBid repairBid;
        RealtyBid realtyBid;
        Quote quote;
        Ebdi.Agenda agenda;
        BitSet candidates;
        long choiceSeed; double variability, emotionWeight;
        Plot[] plots;
        long tick;
        int price,fencePrice;
        int minute;
        boolean[] reserved;
        int[] occupied;
        boolean invest; double budget, cash;
        int capacity, titles, employer;
        int[] reports,passes;
        double curiosity, duty, resilience, friction;
        boolean absent,limited,personal;
        String assignment="";
        double destX,destY;
        boolean regional,careDuty;
        int home,houseTask;
        double meal,siteX,siteY;
        String outing="";
        double homeX,homeY;
        double helpX,helpY;
        int helpHome;
        boolean hasNeighbors;
        int community;
        boolean need;
        double solidarity;
    }
    static Paths roads;
    // Una instantánea por paso. El índice solo descarta casos imposibles.
    static final class LandIndex {
        final Map<Integer,BitSet> district=new HashMap<>(), title=new HashMap<>(), home=new HashMap<>();
        final BitSet all=new BitSet();
        final boolean full;
        LandIndex(Plot[] plots,boolean full){
            this.full=full;
            for(int i=0;i<plots.length;i++){
                Plot z=plots[i];all.set(i);
                if(full || z.crop.equals("empty"))continue;
                district.computeIfAbsent(z.district,k->new BitSet()).set(i);
                if(z.owner>0)title.computeIfAbsent(z.owner,k->new BitSet()).set(i);
                if(z.tenant>0)title.computeIfAbsent(z.tenant,k->new BitSet()).set(i);
                if(z.ownerHome>0)home.computeIfAbsent(z.ownerHome,k->new BitSet()).set(i);
            }
        }
        void include(BitSet result,BitSet group){if(group!=null)result.or(group);}
        BitSet forAgent(Mind m,Perception p){
            if(full || m.id<=0)return all;
            BitSet mask=new BitSet();
            include(mask,district.get(m.district));
            include(mask,title.get(m.id));
            include(mask,title.get(p.employer));
            include(mask,home.get(p.home));
            if(p.passes!=null)for(int i:p.passes)if(i>=0&&i<p.plots.length)mask.set(i);
            return mask;
        }
    }
    static Plot[] previous;
    static long sequence;
    static class World {
        long plotSequence,plotBase;
        Map<Integer,Plot> changes;
        boolean exhaustive;
        Map<String,Ebdi.Agenda> agendas;
        long choiceSeed; double variability, emotionWeight;
        boolean limited,personal,routing,avoidance,patience;
        double[][] walls,vehicles,incoming;
        Plot[] plots;
        long tick;
        int price,fencePrice;
        int minute;
        Mind[] farmers;
        Resident[] residents;
        boolean registryOnly;
        Dialogue[] dialogues;
        String[] medics,postStaff;
        Civic[] civic;
        double half; boolean modal;
    }
    static final BlockingQueue<Mind> replies = new LinkedBlockingQueue<>();

    public static class React extends GuardBESA {
        public void funcExecGuard(EventBESA event) {
            Mind m = (Mind)getAgent().getState();
            Perception p = (Perception)event.getData();
            decide(m,p);
            if(m.request!=null){
                Care c=m.request;
                m.request=null;
                c.answer=m.action.equals("Cuidando")?"atendido":m.task.equals("Cuidar")&&m.action.equals("Volviendo a casa")?"en camino":"aplazado";
                deliver(c.sender,c);
            }
            replies.add(m);
        }

        static final double STRIDE=.72, HOME_X=-7.62, HOME_Y=5.03;

        boolean walk(Mind m,double x,double y){
            if(roads!=null){
                Travel v=m.travel;
                if(v!=null && v.vehicle!=null && v.condition>=25 && !m.careDuty){
                    double d=Math.hypot(x-m.x,y-m.y);
                    boolean moto=v.vehicle.equals("Moto");
                    int n=moto && v.fuel>=.05 && d>=3 ? 3 : !moto && d>=1.5 && m.energy>25 ? 2 : 1;
                    if(n>1 && v.parked && Math.hypot(v.px-m.x,v.py-m.y)>1.4){
                        // Recoger el vehículo solo si el desvío compensa el viaje.
                        if(Math.hypot(v.px-m.x,v.py-m.y)<d*.6){
                            roads.move(m,v.px,v.py);
                            return true;
                        }
                        n=1;
                    }
                    // AX11: solo se monta si la vía del vehículo acerca al destino; si no, a pie.
                    if(n>1 && !roads.rideable(m,x,y,v.vehicle))n=1;
                    v.kinds=0;
                    if(n>1){
                        v.mode=v.vehicle;
                        boolean moving=true;
                        for(double budget=n;budget>0 && moving;){
                            double a=m.x,b=m.y;
                            moving=roads.move(m,x,y,v.vehicle);
                            if(a==m.x && b==m.y)break;
                            v.distance+=Math.min(.708,Math.hypot(a-m.x,b-m.y));
                            budget-=roads.slow(m)?2:1;
                            v.kinds|=1<<roads.kind[Paths.at(m.x,m.y)];
                        }
                        if(!moving && roads.modal && Math.hypot(x-m.x,y-m.y)>.8)moving=true;
                        if(!moto)m.energy=Math.max(0,m.energy-.025*v.distance);
                        return moving;
                    }
                }
                return roads.move(m,x,y);
            }
            m.route=null;
            double dx=x-m.x,dy=y-m.y,distance=Math.hypot(dx,dy);
            double fraction=distance>STRIDE ? STRIDE/distance : 1;
            m.x+=dx*fraction;
            m.y+=dy*fraction;
            return distance>STRIDE;
        }

        void routine(Mind m,String action,String reason,boolean goHome){
            m.focus=m.goal=-1;
            m.progress=0;
            m.task=action;
            m.reason=reason;
            if(goHome && walk(m,m.regional?m.homeX:HOME_X,m.regional?m.homeY:HOME_Y)){
                m.action="Volviendo a casa";
                m.energy=Math.max(0,m.energy-.07);
                return;
            }
            m.indoors=goHome;
            m.action=action;
            boolean sleeping=action.equals("Durmiendo");
            if(sleeping)m.sleepMinutes++;
            m.energy=Math.min(100,m.energy+(sleeping?.16:.05));
            if(action.equals("Desayunando") || action.equals("Almorzando") || action.equals("Cenando"))
                m.hunger=Math.max(0,m.hunger-2*m.meal);
        }

        static final double R_CONTACT=.5, R_NOTICE=100/111.0, THETA=.35;
        static double gravity(String s){return "grave".equals(s)?1:"moderado".equals(s)?.6:.2;}
        static double noise(long seed,String uid,String event){
            return new SplittableRandom(seed^((long)uid.hashCode()<<21)^event.hashCode()).nextDouble(-.1,.1);
        }
        /** B-Witness, B-Victim y personal médico avisado. Devuelve true si ocupa el minuto. */
        boolean aid(Mind m,Perception p){
            Aid a=p.aid;
            double g=gravity(a.severity);
            boolean grave=g>=.6, contact=a.distance<=R_CONTACT;
            if(a.role.equals("victim")){
                m.focus=m.goal=-1;m.progress=0;m.rule="Accidente";m.task=m.reason="Accidente";m.indoors=false;
                if(a.transfer){
                    // Va cargado: avanza al mismo paso que quienes lo llevan, si son al menos dos.
                    if(a.carriers>=2 && p.tick%2==0){if(roads!=null)roads.move(m,a.postX,a.postY);else walk(m,a.postX,a.postY);}
                    a.choice="trasladado";m.action=a.carriers>=2?"Trasladado al puesto de salud":"Esperando traslado";return true;
                }
                if(a.unconscious){a.choice="inconsciente";m.action="Inconsciente";return true;}
                if(!grave){a.choice="esperar";m.action="Recuperándose de una caída";return true;}
                if(!a.medicComing && !a.called && a.phone && a.signal && a.contacts!=null && a.contacts.length>0){
                    Entry best=null;
                    for(Entry n:a.contacts){
                        double score=(n.medic?1:0)+n.tie;
                        if(best==null || score>(best.medic?1:0)+best.tie)best=n;
                    }
                    a.call=best.uid;a.channel="teléfono";a.choice="llamar";m.action="Llamando por ayuda";return true;
                }
                a.choice="gritar";
                m.action=a.medicComing?"Esperando al personal de salud":"Pidiendo ayuda a gritos";
                return true;
            }
            if(a.transfer && (a.role.equals("medic") || a.role.equals("helper"))){
                // Traslado a pie, cargando entre dos o más: medio paso por minuto.
                m.focus=m.goal=-1;m.progress=0;m.rule="Emergencia vial";m.task=m.reason="Traslado de un herido";
                a.arrived=true;
                if(a.carriers<2){a.choice="atender";m.action="Esperando ayuda para cargar";return true;}
                // Quien carga sigue al herido, que marca el paso hacia el puesto.
                if(a.distance>R_CONTACT){if(roads!=null)roads.move(m,a.x,a.y);else walk(m,a.x,a.y);}
                a.choice="trasladar";m.action="Cargando a un herido al puesto";
                m.energy=Math.max(0,m.energy-.12);return true;
            }
            if(a.role.equals("medic")){
                m.focus=m.goal=-1;m.progress=0;m.rule="Emergencia vial";m.task=m.reason="Auxilio vial";
                // Llegar a la celda accesible más cercana cuenta como estar junto al herido.
                boolean moving=!contact && walk(m,a.x,a.y);
                a.arrived=!moving;
                a.choice=moving?"en camino":"atender";
                m.action=moving?"En camino a un herido":"Atendiendo accidente";
                m.energy=Math.max(0,m.energy-.07);return true;
            }
            boolean committed=a.role.equals("helper");
            if(committed && m.energy<10){a.choice="seguir";return false;}
            if(!committed){
                double cost=(p.careDuty?1:!p.assignment.isEmpty()?1:!p.outing.isEmpty()?.5:0);
                double diffusion=a.witnesses/(1.0+a.witnesses)*(1-.5*g);
                double help=.5*g+.4*a.tie+.3*p.solidarity-.2*Math.min(1,a.distance/R_NOTICE)
                    -.3*cost-.2*m.fatigue/100-.3*diffusion+noise(p.choiceSeed,m.uid,a.event);
                boolean canCall=a.phone && a.signal && !a.called && !a.medicComing && callable(a)!=null;
                if(p.careDuty || help<=THETA){
                    if(grave && canCall && (p.careDuty || help>THETA-.15)){
                        a.call=callable(a);a.channel="teléfono";a.choice="llamar";return false;
                    }
                    a.choice="seguir";return false;
                }
            }
            m.focus=m.goal=-1;m.progress=0;m.rule="Auxilio";m.task=m.reason="Auxilio a un herido";
            if(a.errand && !a.postEmpty && !a.medicComing && !a.called){
                if(Math.hypot(m.x-a.postX,m.y-a.postY)<=R_CONTACT+.5 || !walk(m,a.postX,a.postY)){
                    a.call="PUESTO";a.channel="en persona";a.choice="avisar en persona";m.action="Avisando en el puesto de salud";
                }else{a.choice="avisar en persona";m.action="Corriendo a avisar al puesto";}
                return true;
            }
            if(!contact && walk(m,a.x,a.y)){
                a.choice="acudir";m.action="Acudiendo a un herido";m.energy=Math.max(0,m.energy-.07);return true;
            }
            a.arrived=true;
            if(grave && !a.medicComing && !a.called){
                String number=a.phone && a.signal?callable(a):null;
                if(number!=null){a.call=number;a.channel="teléfono";a.choice="llamar";m.action="Llamando al personal de salud";return true;}
                // Quien ya encontró el puesto vacío se queda con el herido en vez de volver enseguida.
                if(!a.postEmpty && (a.helpersHere>0 || !a.unconscious)){
                    a.choice="avisar en persona";m.action="Corriendo a avisar al puesto";walk(m,a.postX,a.postY);return true;
                }
            }
            boolean stabilize=!grave || g<1 && a.firstAid>=.3;
            a.choice=stabilize?"primeros auxilios":"acompañar";
            m.action=stabilize?"Dando primeros auxilios":"Acompañando a un herido";
            return true;
        }
        static String callable(Aid a){
            if(a.contacts==null)return null;
            for(Entry n:a.contacts)if(n.medic)return n.uid;
            return null;
        }

        void plan(Mind m, Perception p) {
            m.decision=null;m.selectionNs=0;
            m.regional=p.regional;
            m.meal=p.regional?p.meal:1;
            m.homeX=p.homeX; m.homeY=p.homeY;
            m.titles=p.titles;
            m.employer=p.employer;
            m.community=p.community;
            m.need=p.need;
            m.solidarity=p.solidarity;
            m.effect = "";
            m.indoors=false;
            m.stranded=false;m.alternatives=0;m.runnerUp=-1;
            m.winner=m.alternate=null;m.choice=null;
            m.emergency=false;
            m.rule="Horario";
            int t=p.minute;
            if(p.absent){
                m.rule="Ausencia";
                m.indoors=true;m.focus=m.goal=-1;m.progress=0;
                m.reason="Trabajo temporal";m.action="Fuera del pueblo";
                m.energy=Math.min(100,m.energy+.02);
                m.hunger=Math.max(0,m.hunger-.05);return;
            }
            if(p.aid!=null && aid(m,p))return;
            if(m.travel!=null && m.travel.rescue){
                Travel v=m.travel;
                m.focus=m.goal=-1;m.progress=0;m.rule="Emergencia vial";m.task=m.reason="Auxilio vial";
                if(roads!=null)roads.respond(m,v);
                else m.action=walk(m,v.x,v.y)?"En camino a un herido":"Atendiendo accidente";
                m.energy=Math.max(0,m.energy-.07);return;
            }
            if(m.travel!=null && m.travel.ride!=null){
                m.rule="Ruta colectiva";m.action=m.task=m.travel.ride;
                m.reason="Trayecto reservado";m.focus=m.goal=-1;m.progress=0;
                m.x=m.travel.x;m.y=m.travel.y;m.indoors=true;m.route=null;
                m.energy=Math.max(0,m.energy-.045);m.hunger=Math.min(100,m.hunger+.09);
                return;
            }
            if(p.assignment.equals("Reposo")){
                m.rule="Salud";
                routine(m,"En reposo","Salud",true);return;
            }
            m.hunger=Math.min(100,m.hunger+.09);
            m.risk=0;
            for(int i=p.candidates.nextSetBit(0);i>=0;i=p.candidates.nextSetBit(i+1)){
                Plot z=p.plots[i];
                if(access(m,p,z,i) && (z.district==m.district || z.owner==m.id || z.tenant==m.id) && p.occupied[i]==0 && !z.crop.equals("empty"))
                    m.risk=Math.max(m.risk,z.urgent?100:alert(p,z,i)?65:near(m,p,z)&&z.dry?30:0);
            }
            boolean emergency=m.emergency=m.risk==100 && (m.energy>=35 || (m.reason.equals("Alerta urgente") && m.energy>=15));
            if((p.careDuty || p.houseTask!=0) && !emergency){
                m.rule="Responsabilidad doméstica";
                m.focus=m.goal=-1;
                m.progress=0;
                m.reason=p.careDuty?"Cuidado familiar":"Labor doméstica";
                m.task=p.careDuty?"Cuidar":p.houseTask==1?"Cocinar":"Huerta";
                m.indoors=!walk(m,p.helpHome>0?p.helpX:m.homeX,p.helpHome>0?p.helpY:m.homeY);
                m.action=!m.indoors?"Volviendo a casa":p.careDuty?"Cuidando":p.houseTask==1?"Cocinando":"En la huerta";
                m.energy=Math.max(0,m.energy-.065);
                return;
            }
            if(!emergency && p.signals!=null && p.signals.need!=null &&
                    p.assignment.isEmpty() && p.outing.isEmpty() &&
                    (p.rhythm==null || p.rhythm.activity==null && (!p.rhythm.sleeping || p.signals.need.equals("Desvelo")))){
                String need=p.signals.need;
                m.rule="Autorregulación";
                if(need.equals("Siesta") || need.equals("Desvelo")){
                    routine(m,need,"Presión de sueño",true);
                    if(m.action.equals("Siesta"))m.energy=Math.min(100,m.energy+.09);
                }else{
                    m.action=m.task=need;m.reason="Necesidad fisiológica";m.focus=m.goal=-1;
                }
                return;
            }
            if(!emergency && p.rhythm!=null && !p.careDuty){
                Rhythm r=p.rhythm;
                if(r.sleeping && p.assignment.isEmpty() && p.outing.isEmpty()){
                    m.rule="Horario individual";
                    routine(m,"Durmiendo","Descanso programado",true);return;
                }
                if(r.activity!=null && p.assignment.isEmpty() && p.outing.isEmpty()){
                    if(!r.accepted){
                        r.accepted=r.staff ? m.energy>=22 && m.stress<90 :
                            m.energy>=30 && m.stress<80 &&
                            (m.connection<65 || p.curiosity>.42 || m.hunger>=32);
                    }
                    if(!r.accepted || m.energy<16)r.declined=true;
                    else{
                        m.focus=m.goal=-1;m.progress=0;
                        m.rule=r.staff?"Turno nocturno":"Salida voluntaria";
                        m.reason=r.staff?"Ingreso por turno":m.hunger>=32?"Hambre":m.connection<65?"Compañía":"Curiosidad";
                        m.task=r.activity;
                        m.action=walk(m,r.x,r.y)?"En camino":r.activity;
                        m.energy=Math.max(0,m.energy-(r.staff?.085:.055));
                        return;
                    }
                }
            }
            if(!emergency && !p.assignment.isEmpty() && m.energy>=18){
                m.rule="Compromiso programado";
                m.focus=m.goal=-1;m.progress=0;
                m.reason=p.assignment;m.task=p.assignment;
                m.action=walk(m,p.destX,p.destY)?"En camino":p.assignment;
                m.energy=(m.action.equals("Descanso voluntario") || m.action.equals("Pausa fisiológica"))?Math.min(100,m.energy+.14):Math.max(0,m.energy-.06);return;
            }
            if(!emergency && !p.outing.isEmpty() && m.energy>=15){
                m.rule="Salida programada";
                m.focus=m.goal=-1;
                m.progress=0;
                m.reason=m.task=p.outing;
                boolean traveling=walk(m,p.siteX,p.siteY);
                m.indoors=!traveling && p.outing.equals("Tiempo libre");
                m.action=traveling?"En camino":p.outing;
                m.energy=Math.max(0,Math.min(100,m.energy+(traveling?-.07:p.outing.equals("En la cancha")?-.04:.02)));
                return;
            }
            if(!emergency){
                if(p.rhythm==null && (t<300 || t>=1260)){ routine(m,"Durmiendo","Descanso nocturno",true); return; }
                if(t<330){ routine(m,"Despertando","Inicio del día",true); return; }
                if(t<360){ routine(m,"Desayunando","Desayuno y planificación",true); return; }
                if(t>=1080){
                    routine(m,t<1140?"Descansando":t<1170?"Cenando":"En familia","Fin de jornada",true);
                    return;
                }
                if(t>=720 && t<840){
                    routine(m,t<765?"Almorzando":"Descansando","Pausa de mediodía",false);
                    return;
                }
                if(m.energy<(p.regional && m.stress>55?21:15) || (m.action.equals("Recuperándose") && m.energy<25)){
                    m.rule="Fatiga"; routine(m,"Recuperándose","Fatiga",false); return;
                }
            }
            if(!emergency && p.agenda!=null && m.energy>=18 && m.goal<0){
                m.decision=p.agenda;
                long start=System.nanoTime();
                Ebdi.Option o=p.agenda.choose(p.choiceSeed ^ Long.rotateLeft(p.tick,23)
                    ^ m.uid.hashCode()*0xD1342543DE82EF95L,p.variability,p.emotionWeight,m.stress);
                m.selectionNs=System.nanoTime()-start;
                m.rule="Deliberación eBDI";
                m.focus=m.goal=-1;m.progress=0;
                m.reason=m.task=m.assignment=o.action;
                m.action=walk(m,o.x,o.y)?"En camino":o.action;
                m.energy=(m.action.equals("Descanso voluntario") || m.action.equals("Pausa fisiológica"))?Math.min(100,m.energy+.14):Math.max(0,m.energy-.06);
                return;
            }
            m.energy=Math.max(0,m.energy-.095-m.hunger*.0003);
            m.rule=emergency?"Emergencia":"Selección de parcela";
            int target = -1;
            String otherTask=null,otherReason=null;
            double best = -1e9,second=-1e9;
            String task = "Esperando", reason = "Sin parcelas disponibles";
            for(int i=p.candidates.nextSetBit(0);i>=0;i=p.candidates.nextSetBit(i+1)){
                Plot z = p.plots[i];
                if(!access(m,p,z,i) || p.reserved[i] || z.crop.equals("empty")) continue;
                boolean local = z.community==m.community;
                boolean family=p.regional && z.ownerHome==p.home && p.home>0;
                boolean visible=near(m,p,z),notice=alert(p,z,i);
                boolean irrigation=visible && z.dry && !z.blocked;
                boolean mature=visible && z.growth>=100;
                boolean permit=contains(p.passes,i);
                boolean own=z.owner==m.id || z.tenant==m.id, hired=m.employer>0 && z.owner==m.employer;
                if(z.district!=m.district && !own && !family && !hired && !permit)continue;
                if(p.regional && !z.urgent && z.owner!=0 && !permit && !family && !own && !hired)continue;
                if(!permit && !family && !own && !hired && !local && m.solidarity==0 && !z.urgent && p.hasNeighbors) continue;
                boolean fresh = m.seen[i] != z.version;
                // Se cubre una parcela por vez antes de asignar auxiliares.
                boolean lead = p.occupied[i]==0;
                double rank = !lead ? 1 : z.urgent ? 6 : notice ? 5 : irrigation ? 4 : mature ? 3 : fresh ? 2 : 1;
                double distance = Math.hypot(z.x-m.x,z.y-m.y);
                double score = -10000*p.occupied[i]+rank*1000 + Math.min(150,(p.tick-m.last[i])*.25)
                               - distance*(3-m.motivation/100) + (m.goal==i ? 60 : 0);
                // Ante necesidades equivalentes, pesan la reserva local y la confianza.
                if(local) score+=8;
                if(p.regional && m.connection<22 && family)score+=45;
                else if(notice || irrigation || mature) score+=24*m.solidarity;
                if(mature)score+=12*z.priceIndex+(local && m.need ? 35 : 0);
                if(p.personal && fresh)score+=55*p.curiosity;
                if(p.personal && notice && !own && !z.urgent)score+=52*p.duty-35*p.friction;
                if(p.regional && !z.urgent && (own || hired))score+=12000;
                if(p.regional && z.urgent && lead)score+=20000;
                if(family && !own && !hired && m.employer==0 && m.titles==0)score+=lead?2400:40;
                if(permit && notice)score+=14000;
                m.alternatives++;
                if(score<=second)continue;
                double[] terms={score,rank*1000,-10000*p.occupied[i],Math.min(150,(p.tick-m.last[i])*.25),
                    -distance*(3-m.motivation/100),m.goal==i?60:0,local?8:0,
                    p.regional && m.connection<22 && family?45:(notice||irrigation||mature?24*m.solidarity:0),
                    mature?12*z.priceIndex+(local && m.need?35:0):0,
                    p.personal && fresh?55*p.curiosity:0,
                    p.personal && notice && !own && !z.urgent?52*p.duty-35*p.friction:0,
                    p.regional && !z.urgent && (own || hired)?12000:0,
                    p.regional && z.urgent && lead?20000:0,
                    family && !own && !hired && m.employer==0 && m.titles==0?(lead?2400:40):0,
                    permit && notice?14000:0};
                String nextTask = !lead ? "Revisar" : notice ? "Inspeccionar" : irrigation ? "Regar" : mature ? "Cosechar" : "Revisar";
                String nextReason = !lead ? "Vigilancia por sector" : z.urgent ? "Alerta urgente" : notice ? "Alerta de plaga" : irrigation ? "Suelo seco" :
                         mature ? "Cultivo maduro" : fresh ? "Cultivo nuevo" : t<480 ? "Inspección matinal" : t>=1020 ? "Última ronda" : "Ronda de vigilancia";
                if(score<=best){
                    second=score;m.runnerUp=i;m.alternate=terms;
                    otherTask=nextTask;otherReason=nextReason;
                    continue;
                }
                second=best;m.runnerUp=target;m.alternate=m.winner;m.winner=terms;
                otherTask=task;otherReason=reason;
                best=score;target=i;task=nextTask;reason=nextReason;
            }
            // Una sola elección al iniciar una tarea. No interrumpe el recorrido.
            if(p.variability>0 && m.goal<0 && !emergency && m.runnerUp>=0 &&
               !p.plots[target].urgent && !p.plots[m.runnerUp].urgent &&
               m.winner[1]==m.alternate[1] && m.winner[2]==m.alternate[2] && best-second<=120){
                double temp=p.variability*(65+40*p.curiosity+p.emotionWeight*.7*m.stress);
                double prob=1/(1+Math.exp((best-second)/temp));
                double draw=new SplittableRandom(p.choiceSeed ^ Long.rotateLeft(p.tick,29)
                    ^ (long)m.uid.hashCode()*0x9E3779B97F4A7C15L).nextDouble();
                m.choice=new Choice(target,m.runnerUp,temp,prob,draw,draw<prob);
                if(draw<prob){
                    int first=target;target=m.runnerUp;m.runnerUp=first;
                    double[] terms=m.winner;m.winner=m.alternate;m.alternate=terms;
                    task=otherTask;reason=otherReason;
                }
            }
            if(p.regional && target>=0 && !p.plots[target].urgent && !alert(p,p.plots[target],target)){
                int title=p.plots[target].owner;
                reason=p.plots[target].tenant==m.id?"Parcela arrendada":title==0?"Faena comunal":title==m.id?"Finca propia":title==m.employer?"Jornal para C"+title:"Trabajo familiar";
            }
            int slot=target<0 ? -1 : p.occupied[target];
            if(slot!=m.slot)m.progress=0;
            m.slot=slot;
            if(target != m.goal || !task.equals(m.task) || (target>=0 && m.revision!=p.plots[target].version)) m.progress = 0;
            m.goal = m.focus = target;
            m.task = task;
            m.reason = reason;
            if(target < 0){ m.action = "En espera"; return; }
            Plot z = p.plots[target]; m.revision = z.version;
            double dx=p.capacity==1?0:((slot&1)==0?-.43:.43);
            double dy=p.capacity==1?0:(slot<2?-.40:.40);
            if(walk(m,z.x+dx,z.y+dy)){
                m.action = "Caminando";
                return;
            }
            m.action = task.equals("Regar") ? "Regando" : task.equals("Inspeccionar") ?
                       "Inspeccionando" : task.equals("Cosechar") ? "Cosechando" : "Revisando";
            // La tesis acorta o alarga cada tarea según el factor de productividad (1,12 a 0,90).
            int minutes=10+(m.signals==null?0:(int)(m.signals.load/24));
            if(++m.progress >= Math.max(1,Math.round(minutes/(m.productivity>0?m.productivity:1)))){
                m.effect = slot>0 ? "visit" : alert(p,z,target) ? "inspect" : z.dry && !z.blocked ? "water" : z.growth>=100 ? "harvest" : "visit";
                m.last[target]=p.tick;
                m.seen[target]=z.version;
                m.visits++;
                if(m.seen[target]>0) m.knowledge=(int)Arrays.stream(m.seen).filter(v->v>0).count();
                m.progress=0;
                m.goal=-1;
            }
        }
        boolean near(Mind m, Perception p,Plot z){
            return !p.limited || Math.abs(z.x-m.x)<=4 && Math.abs(z.y-m.y)<=4;
        }
        boolean contains(int[] list,int i){
            if(list!=null)for(int n:list)if(n==i)return true;
            return false;
        }
        boolean alert(Perception p,Plot z,int i){
            return p.limited ? contains(p.reports,i) : z.alert;
        }
        boolean access(Mind m,Perception p,Plot z,int i){
            if(contains(p.passes,i))return true;
            if(z.tenant!=0)return z.tenant==m.id || z.urgent && z.owner==m.id;
            return !z.fenced || z.owner==0 || z.owner==m.id || z.ownerHome==p.home || z.owner==p.employer;
        }
        // Una decisión diaria antes de contratar jornaleros.
        int investment(Mind m,Perception p){
            if(p.minute!=355 || !p.invest || p.budget<p.fencePrice || m.stress>65)return -1;
            int best=-1;
            double distance=Double.MAX_VALUE;
            for(int i=0;i<p.plots.length;i++){
                Plot z=p.plots[i];
                if(z.owner==m.id && !z.fenced)return i;
                if(z.owner!=0 || m.district!=z.district || p.titles>=3 ||
                   p.budget<p.price+(z.fenced?p.fencePrice:0))continue;
                double d=Math.hypot(z.x-p.homeX,z.y-p.homeY);
                if(d<distance){best=i;distance=d;}
            }
            return best;
        }
        double bounds(double n){ return Math.max(0,Math.min(100,n)); }

        // Tres escalas persistentes y un recuerdo positivo que se atenúa cada minuto.
        void feel(Mind m){
            boolean company=(m.rhythm!=null && m.action.equals(m.rhythm.activity) && m.rhythm.company) || m.action.startsWith("En encuentro") || m.action.equals("En familia") ||
                            m.action.equals("En la cancha") || m.action.equals("Cuidando");
            boolean asleep=m.action.equals("Durmiendo");
            boolean alarm=m.reason.equals("Alerta urgente");
            boolean harvest=m.effect.equals("harvest"), solved=m.effect.equals("inspect");
            m.relief=bounds(m.relief*.986+(harvest?42:solved?26:0));
            m.connection=bounds(m.connection+(company?.52:asleep?0:-.026));
            double load=42*m.pressure+.58*m.hunger+.38*m.fatigue+(alarm?60:0)+(m.cash<4?10:0);
            m.stress=bounds(m.stress+((asleep?4:load)-m.stress)*.025-(company?.38:0)-(solved?12:0));
            double equilibrium=37+.37*m.connection-.34*m.stress+(company?28:0)+m.relief;
            m.joy=bounds(m.joy+.02*(equilibrium-m.joy)+(harvest?18:solved?10:0));
            if(alarm && !solved){m.emotion="Alarma";m.trigger="Alerta urgente";}
            else if(m.relief>15){m.emotion="Satisfacción";m.trigger=harvest?"Cosecha":solved?"Inspección completada":m.trigger;}
            else if(m.stress>54){m.emotion="Preocupación";m.trigger=m.pressure>.25?"Incidente cercano":m.hunger>60?"Hambre":m.cash<4?"Poco dinero":"Cansancio";}
            else if(company){m.emotion="Alegría";m.trigger=m.action;}
            else if(m.connection<22){m.emotion="Soledad";m.trigger="Poco contacto social";}
            else if(m.joy>63){m.emotion="Entusiasmo";m.trigger="Bienestar reciente";}
            else {m.emotion="Calma";m.trigger=asleep?"Descanso nocturno":"Rutina cotidiana";}
        }
        void decide(Mind m, Perception p){
            m.signals=p.signals;
            if(m.signals!=null)m.signals.respond(m.connection,m.hunger);
            m.rhythm=p.rhythm;
            if(m.rhythm!=null && m.rhythm.snack)m.hunger=Math.max(0,m.hunger-15);
            m.aid=p.aid;
            m.travel=p.travel;
            if(m.travel!=null)m.travel.choose(m,p);
            m.storeBid=p.storeBid;
            if(m.storeBid!=null && !p.absent)m.storeBid.choose(p.cash,m.stress);
            m.repairBid=p.repairBid;
            if(m.repairBid!=null)m.repairBid.choose(p.cash,m.stress);
            m.realtyBid=p.realtyBid;
            if(m.realtyBid!=null && !p.absent)m.realtyBid.choose(p.cash,m.stress);
            m.quote=p.quote;
            if (m.quote!=null && !p.absent && m.energy>=18 && m.stress<85) {
                int travel=(int)Math.ceil(m.quote.distance/5);
                int fatigue=m.energy<40?5:0;
                int discount=(p.cash<8?3:0)+(p.duty>.65?2:0);
                m.quote.ask=m.quote.offer+Math.max(0,travel+fatigue-discount);
            }
            m.cash=p.cash;
            m.reports=p.reports;m.passes=p.passes;m.absent=p.absent;m.helpHome=p.helpHome;
            m.assignment=p.assignment;
            m.proposal=investment(m,p);
            plan(m,p);
            m.fatigue=100-m.energy;
            if(p.regional)feel(m);
            if(p.personal)m.stress=bounds(m.stress-.06*p.resilience+.11*p.friction);
            if(m.signals!=null)m.stress=bounds(m.stress+.00035*m.signals.load+(m.signals.worry?.012:0));
            m.motivation=bounds(100-.55*m.fatigue-.35*m.hunger+(p.regional?.25*(m.joy-50)-.16*m.stress:0));
        }
    }

    // Los eventos domésticos no contienen parcelas ni información financiera.
    static class Resident extends DataBESA {
        Signals signals;
        String uid,caregiver,interest,action,reason,answer;
        int age,minute,target,served;
        long tick;
        double companyBias;
        double pressure,hunger=15,energy=80,connection=55;
        boolean busOffer,board,bus,customSleep,asleep;
        boolean school,spontaneous,commuting,leavingSchool;
        double homeX,homeY;
        int patio;
        Double mapX,mapY;
        String gait,passage,yieldTo;
        int waiting;
        transient int pace;
        transient double aimX,aimY;
        transient boolean circuit;
        double security=.5;
        /** Cobertura de comida del hogar (sinMagia). Null: sin descuento. */
        Double meal;
        Aid aid;
        transient CountDownLatch ready;
    }
    static class Care extends DataBESA {
        String sender,receiver,answer;
        long tick;
        transient CountDownLatch done;
        Care(Resident r){
            sender=r.uid;receiver=r.caregiver;tick=r.tick;done=r.ready;
        }
    }
    static void deliver(String uid,Care msg){
        try {agents.get(uid).sendEvent(new EventBESA(Contact.class.getName(),msg));}
        catch(Exception ex){throw new IllegalStateException("Entrega fallida a "+uid,ex);}
    }
    public static class Contact extends GuardBESA {
        public void funcExecGuard(EventBESA event){
            Mind m=(Mind)getAgent().getState();
            Care c=(Care)event.getData();
            if(c.answer==null){
                if(!m.uid.equals(c.receiver)||m.request!=null)throw new IllegalStateException("Turno repetido");
                m.request=c;
            }else{
                Resident r=m.resident;
                if(!m.uid.equals(c.sender)||r.tick!=c.tick)throw new IllegalStateException("Respuesta fuera de turno");
                r.answer=c.answer;
                if("atendido".equals(c.answer)){
                    r.served++;
                    r.connection=Math.min(100,r.connection+.35);
                    if(r.age<2)r.hunger=Math.max(0,r.hunger-.32);
                }
            }
            c.done.countDown();
        }
    }
    public static class Domestic extends GuardBESA {
        public void funcExecGuard(EventBESA event){
            Mind m=(Mind)getAgent().getState();
            Resident r=(Resident)event.getData();
            m.resident=r;
            if(r.signals!=null)r.signals.respond(r.connection,r.hunger);
            int t=r.minute;
            boolean sleep=r.customSleep?r.asleep:t<360||t>=(r.age<12?1200:1260);
            if(r.signals!=null && "Desvelo".equals(r.signals.need))sleep=false;
            boolean school=r.school&&r.age>=5&&r.age<18&&t>=420&&t<720;
            boolean meal=t>=360&&t<390||t>=780&&t<810||t>=1140&&t<1170;
            r.answer=null;
            r.board=r.busOffer && r.age>=5 && r.age<18 && !sleep;
            if(r.bus){r.action="En ruta escolar";r.reason="Cupo en el colectivo";r.commuting=true;}
            else if(sleep){r.action="Durmiendo";r.reason="Descanso nocturno";}
            else if(school){r.action="En la escuela";r.reason="Jornada escolar de 07:00 a 12:00";}
            else if(r.commuting){
                r.action="Camino a la escuela";r.reason="Salida escolar del hogar";
                r.circuit=true;r.aimX=17;r.aimY=8.5;
            }
            else if(!meal && r.signals!=null && r.signals.need!=null){r.action=r.signals.need;r.reason="Autorregulación";}
            else if(r.age<2){
                r.action=r.hunger>55?"Pidiendo alimento":r.energy<38?"Siesta":"Buscando contacto";
                r.reason=r.hunger>55?"Hambre":r.energy<38?"Fatiga":"Necesidad de compañía";
            }else if(meal){r.action="Comiendo";r.reason="Horario de comida";}
            else if(r.energy<25){r.action="Descansando";r.reason="Fatiga";}
            else if(r.age>=12&&r.age<18&&t>=900&&t<990){
                r.action=r.interest==null?"Estudios":r.interest;r.reason="Interés formativo";
            }else if(r.age<18){
                r.action=t>=1080?"En familia":r.connection<45+r.companyBias?"Juego compartido":"Explorando";
                r.reason=t>=1080?"Fin de jornada":r.connection<45+r.companyBias?"Necesidad de compañía":"Curiosidad";
            }else if(r.age>=60){
                r.action=r.connection<45+r.companyBias?"Buscando compañía":t>=1080?"En familia":"Compartiendo saberes";
                r.reason="Participación familiar";
            }else{r.action=r.interest==null?"En familia":r.interest;r.reason="Plan personal";}
            boolean rest=sleep||r.action.equals("Siesta")||r.action.equals("Descansando");
            r.hunger=Math.max(0,Math.min(100,r.hunger+(meal&&r.age>=2?-.9*(r.meal==null?1:r.meal):sleep?.015:.075)));
            r.energy=Math.max(0,Math.min(100,r.energy+(rest?.16:(school?-.07:-.055)-.04*r.pressure)));
            boolean company=school||r.action.equals("En familia")||r.action.equals("Juego compartido");
            r.connection=Math.max(0,Math.min(100,r.connection+(company?.09:sleep?0:-.04)));
            // El agente doméstico decide el recorrido. El planificador arbitra el suelo.
            int seed=Math.floorMod(r.uid.hashCode(),997);
            boolean play=r.action.equals("Explorando")||r.action.equals("Juego compartido");
            boolean stroll=r.age>=60&&(r.action.equals("Buscando compañía")||r.action.equals("Compartiendo saberes"));
            if(!school && !r.leavingSchool && (play||stroll) && r.age>=2 && r.energy>26 && r.caregiver==null){
                boolean run=play&&r.age>=4&&r.age<=14&&r.energy>43&&(t/9+seed)%4!=0;
                r.pace=run?1:stroll?3:2;
                r.circuit=true;
                int leg=(t+seed)/(run?8:stroll?26:14);
                double range=r.age<5?1:stroll?3:2.5;
                r.aimX=r.homeX+(leg%2==0?range:-range);
                r.aimY=r.homeY-(leg%4<2?1.5:2);
                // Paseos en la plaza y carreras entre jardines para hogares cercanos.
                if(Math.hypot(r.homeX,r.homeY)<18 && r.age>=6 && (t>=465&&t<650||t>=855&&t<1010)){
                    r.aimX=leg%2==0?6.5:-6.5;
                    r.aimY=(seed%2==0?1:-1)*(stroll?5.5:2+seed%2*3);
                    if(run)r.aimX=((t+seed)/28%2==0?6.5:-6.5);
                }
            }
            if(r.aid!=null){
                // B-Witness doméstico: desde los 8 años se grita o se avisa; desde los 12, primeros auxilios leves.
                Aid a=r.aid;a.choice="seguir";
                if(!sleep && r.age>=8 && (a.seen||a.heard)){
                    double g=React.gravity(a.severity);
                    double help=.5*g+.4*a.tie+.15-.3*a.witnesses/(1.0+a.witnesses)*(1-.5*g);
                    if(help>React.THETA){
                        if(r.age>=12 && "leve".equals(a.severity) && a.distance<=React.R_CONTACT){
                            a.choice="primeros auxilios";r.action="Ayudando a un herido";
                        }else{a.choice="gritar";r.action="Pidiendo ayuda";}
                        r.reason="Vio un accidente";
                    }
                }
            }
            boolean ask=!r.spontaneous || (r.age<2&&(r.hunger>=45||r.connection<35+10*(.5-r.security)));
            if(ask&&!sleep&&!school&&!r.commuting&&r.caregiver!=null&&r.served<r.target&&
               (r.mapX==null||Math.hypot(r.mapX-r.homeX,r.mapY-r.homeY)<=2.5)){
                deliver(r.caregiver,new Care(r));
            }else r.ready.countDown();
        }
    }
    /** Protocolo P-Aid (AX4, AX9): aviso por teléfono o en persona. El receptor decide en su guarda. */
    static class Call extends DataBESA {
        String event,caller,receiver,channel,answer;
        double tie; boolean medic; long seed,tick;
        transient CountDownLatch done;
    }
    static void ring(String uid,Call c){
        try {agents.get(uid).sendEvent(new EventBESA(Ring.class.getName(),c));}
        catch(Exception e){throw new IllegalStateException("Llamada no entregada a "+uid,e);}
    }
    public static class Ring extends GuardBESA {
        public void funcExecGuard(EventBESA event){
            Call c=(Call)event.getData();
            Mind m=(Mind)getAgent().getState();
            if(c.answer==null){
                if(!m.uid.equals(c.receiver))throw new IllegalStateException("Llamada a destino equivocado");
                boolean asleep="Durmiendo".equals(m.action)||"Siesta".equals(m.action);
                boolean engaged=m.aid!=null && ("medic".equals(m.aid.role) || "helper".equals(m.aid.role) && !m.aid.event.equals(c.event));
                boolean busy=engaged || m.careDuty || m.assignment!=null && !m.assignment.isEmpty();
                double draw=new SplittableRandom(c.seed^((long)m.uid.hashCode()<<17)^c.tick*31^c.event.hashCode()).nextDouble();
                double answer=c.channel.equals("en persona")?1:asleep?.1:busy?.3:.8;
                if(draw>=answer)c.answer="sin respuesta";
                else if(engaged)c.answer="ocupado";
                else if(c.medic)c.answer="en camino";
                else c.answer=m.careDuty||m.energy<15||c.tie<.2&&m.solidarity<.5?"ocupado":"en camino";
                ring(c.caller,c);
            }else{
                if(!m.uid.equals(c.caller)||m.aid==null)throw new IllegalStateException("Respuesta sin llamada");
                m.aid.answer=c.answer;m.aid.callee=c.receiver;
                c.done.countDown();
            }
        }
    }
    static void calls(World w)throws Exception{
        List<Call> list=new ArrayList<>();
        Set<String> medics=w.medics==null?Set.of():Set.of(w.medics);
        for(Mind f:w.farmers){
            Aid a=f.aid;
            if(a==null||a.call==null)continue;
            String receiver=a.call;
            double tie=0;
            if(receiver.equals("PUESTO")){
                receiver=null;
                if(w.postStaff!=null)for(String u:w.postStaff)if(!u.equals(f.uid)){receiver=u;break;}
            }else if(a.contacts!=null)for(Entry n:a.contacts)if(n.uid.equals(receiver))tie=n.tie;
            if(receiver==null||!agents.containsKey(receiver)){a.answer="sin respuesta";a.callee=a.call;continue;}
            Call c=new Call();
            c.event=a.event;c.caller=f.uid;c.receiver=receiver;c.channel=a.channel;c.tie=tie;
            c.medic=medics.contains(receiver);c.seed=w.choiceSeed;c.tick=w.tick;
            list.add(c);
        }
        if(list.isEmpty())return;
        CountDownLatch done=new CountDownLatch(list.size());
        for(Call c:list){c.done=done;ring(c.receiver,c);}
        if(!done.await(3,TimeUnit.SECONDS))throw new IllegalStateException("Llamadas sin respuesta del protocolo");
    }
    /** Decisiones cívicas (AX8, AX7, AX10): postularse, votar, repartir y pagar el predial. */
    static class Option { String uid; double tie,retro; boolean same; int[] agenda; }
    static class Civic extends DataBESA {
        String key,uid,kind,vote;
        long seed;
        double social,duty,civic,trust,cash,reserve,due,works,pay;
        boolean affected; int item;
        double[] salience,own,told,report,petitions,estimate,floor,shares;
        int[] agenda;
        Option[] options;
        boolean run;
        transient CountDownLatch done;
    }
    public static class Deliberate extends GuardBESA {
        static final double RUN=.75, BALLOT=.55;
        static double jitter(Civic c,double span){
            return new SplittableRandom(c.seed^((long)c.uid.hashCode()<<13)^c.key.hashCode()).nextDouble(-span,span);
        }
        static int[] top2(double[] s){
            int a=0;for(int i=1;i<s.length;i++)if(s[i]>s[a])a=i;
            int b=a==0?1:0;for(int i=0;i<s.length;i++)if(i!=a&&s[i]>s[b])b=i;
            return new int[]{a,b};
        }
        public void funcExecGuard(EventBESA event){
            Civic c=(Civic)event.getData();
            Mind m=(Mind)getAgent().getState();
            if(!m.uid.equals(c.uid))throw new IllegalStateException("Decisión cívica fuera de destino");
            switch(c.kind){
                case "candidacy" -> {
                    double top=0;for(double x:c.salience)top=Math.max(top,x);
                    c.run=.5*c.social+.5*c.duty+.3*top+jitter(c,.1)>RUN;
                    c.agenda=top2(c.salience);
                }
                case "vote" -> {
                    // R1: la movilidad reducida (c.due) resta a la disposición de ir a votar.
                    if(c.civic+.4*c.trust-.3*c.due+jitter(c,.1)<=BALLOT){c.vote=null;break;}
                    double best=-1e9;
                    for(Option o:c.options){
                        double match=(c.salience[o.agenda[0]]+c.salience[o.agenda[1]])/2;
                        double u=.4*match+.25*o.tie+.15*(o.same?1:0)+.2*o.retro
                            +new SplittableRandom(c.seed^o.uid.hashCode()^c.uid.hashCode()).nextDouble(0,.05);
                        if(u>best){best=u;c.vote=o.uid;}
                    }
                }
                case "allocate" -> {
                    int n=c.own.length;
                    double[] score=new double[n];double sum=0,fl=0;
                    for(int i=0;i<n;i++){
                        double agenda=(i==c.agenda[0]||i==c.agenda[1])?1:0;
                        double seen=.4*c.own[i]+.3*c.told[i]+.3*c.report[i];
                        score[i]=(.35*agenda+.25*c.petitions[i]+.4*seen+.02)*(.5+c.estimate[i]);
                        sum+=score[i];fl+=c.floor[i];
                    }
                    c.shares=new double[n];
                    double rest=Math.max(0,1-fl);
                    for(int i=0;i<n;i++)c.shares[i]=c.floor[i]+rest*score[i]/sum;
                }
                case "tax" -> {
                    double capacity=Math.max(0,c.cash-c.reserve);
                    double will=.5*c.civic+.3*c.trust+.2*c.works;
                    c.pay=capacity>=c.due && will>=.4 ? c.due : will>=.25 ? Math.min(capacity,c.due*will) : 0;
                }
                case "assembly" -> {
                    // Asistir: afectación, civismo, confianza y saliencia, menos la distancia a la plaza.
                    double s=c.salience[c.item];
                    c.run=.4*(c.affected?1:0)+.3*c.civic+.2*c.trust+.3*s-.2*c.due+jitter(c,.1)>.45;
                    c.vote=c.affected||s>.2||c.civic>.6?"sí":"no";
                }
                case "course" -> {
                    c.run=.3*c.salience[c.item]+.3*c.duty+.2*c.social-.4*c.due+jitter(c,.1)>.35;
                }
                default -> throw new IllegalArgumentException("Decisión cívica desconocida "+c.kind);
            }
            c.done.countDown();
        }
    }
    static void civicBatch(Civic[] tasks)throws Exception{
        CountDownLatch done=new CountDownLatch(tasks.length);
        for(Civic t:tasks){
            if(!agents.containsKey(t.uid))throw new IllegalArgumentException("Persona inexistente "+t.uid);
            t.done=done;
            agents.get(t.uid).sendEvent(new EventBESA(Deliberate.class.getName(),t));
        }
        if(!done.await(10,TimeUnit.SECONDS))throw new IllegalStateException("Decisión cívica incompleta");
        System.out.println("LIVE "+output.toJson(tasks));
    }
    /** Intercambio acotado. Solo el emisor evalúa su presupuesto y el receptor su reserva. */
    static class Dialogue extends DataBESA {
        String key,source,target,kind,status,reason;
        int phase,offer,reserve,budget,price,ageA,ageB;
        double initiative,openness,threshold;
        boolean counter;
        transient CountDownLatch done;
    }
    static void sendDialogue(String uid,Dialogue d){
        try {agents.get(uid).sendEvent(new EventBESA(Converse.class.getName(),d));}
        catch(Exception e){throw new IllegalStateException("Error de entrega "+d.key,e);}
    }
    public static class Converse extends GuardBESA {
        public void funcExecGuard(EventBESA event){
            Dialogue d=(Dialogue)event.getData();
            Mind m=(Mind)getAgent().getState();
            if(!m.uid.equals(d.phase%2==0?d.source:d.target))throw new IllegalStateException("Destino incorrecto");
            if(d.phase==0){
                if((d.kind.equals("noviazgo")||d.kind.equals("hogar")||d.kind.equals("asesoría"))&&(d.ageA<18||d.ageB<18)){
                    d.status="omitida";d.reason="Requiere dos adultos";d.done.countDown();return;
                }
                if(d.initiative<d.threshold||d.offer>d.budget){
                    d.status="omitida";d.reason="Iniciativa o saldo insuficiente";d.done.countDown();return;
                }
                d.phase=1;sendDialogue(d.target,d);return;
            }
            if(d.phase==1){
                if(d.openness<d.threshold){
                    d.status="rechazada";d.reason="Disposición inferior al umbral";
                }else{
                    d.counter=d.reserve>d.offer;
                    d.price=Math.max(d.offer,d.reserve);
                    d.status="propuesta";
                }
                d.phase=2;sendDialogue(d.source,d);return;
            }
            if(d.phase==2){
                if(d.status.equals("propuesta")){
                    boolean agree=d.price<=d.budget;
                    d.status=agree?"aceptada":"rechazada";
                    d.reason=!agree?"Contraoferta superior al presupuesto":d.counter?"Contraoferta aceptada":"Acuerdo mutuo";
                }
                d.phase=3;sendDialogue(d.target,d);return;
            }
            d.done.countDown();
        }
    }
    static void dialogueBatch(Dialogue[] tasks)throws Exception{
        CountDownLatch done=new CountDownLatch(tasks.length);
        for(Dialogue task:tasks){
            if(task.source.equals(task.target)||!agents.containsKey(task.source)||!agents.containsKey(task.target))
                throw new IllegalArgumentException("Participante inexistente");
            task.done=done;sendDialogue(task.source,task);
        }
        if(!done.await(5,TimeUnit.SECONDS))throw new IllegalStateException("Conversación incompleta");
        System.out.println("LIVE "+output.toJson(tasks));
    }
    static class Human extends AgentBESA {
        final Mind mind;
        Human(Mind m, StructBESA s) throws Exception {
            super("Persona"+m.uid,m,s,.91);
            mind=m;
        }
        public void setupAgent() {}
        public void shutdownAgent() {}
    }
    static final Map<String,Human> agents=new ConcurrentHashMap<>();
    static void register(World w) throws Exception {
        Map<String,Mind> live=new LinkedHashMap<>();
        for(Mind m:w.farmers){
            if(m.uid==null)m.uid="C"+m.id;
            if(live.put(m.uid,m)!=null)throw new IllegalArgumentException("uid duplicado "+m.uid);
        }
        if(w.residents!=null)for(Resident r:w.residents){
            Mind m=new Mind();m.uid=r.uid;
            if(live.put(m.uid,m)!=null)throw new IllegalArgumentException("uid duplicado "+m.uid);
        }
        for(String uid:new ArrayList<>(agents.keySet())){
            if(!live.containsKey(uid))AdmBESA.getInstance().killAgent(agents.remove(uid).getAid(),.91);
        }
        for(Mind m:live.values()){
            Human human=agents.get(m.uid);
            if(human==null){
                StructBESA s=new StructBESA();
                s.addBehavior("Vida");
                s.bindGuard("Vida",React.class);
                s.bindGuard("Vida",Domestic.class);
                s.bindGuard("Vida",Contact.class);
                s.bindGuard("Vida",Converse.class);
                s.bindGuard("Vida",Ring.class);
                s.bindGuard("Vida",Deliberate.class);
                human=new Human(m,s);
                synchronized(human){human.start();}
                agents.put(m.uid,human);
            }
            Mind current=human.mind;
            if(m.id!=0&&current.id==0){
                // Adultez. Cambian las capacidades dentro del mismo agente.
                current.id=m.id;current.x=m.x;current.y=m.y;
                current.district=m.district;
                current.energy=m.energy;current.hunger=m.hunger;current.connection=m.connection;
                current.resident=null;
            }
            if(m.id!=0&&current.last==null){
                current.last=new long[w.plots.length];current.seen=new int[w.plots.length];
            }
            // Una parcela recién abierta (campo/selva.py) amplía lo que cada quien puede recordar.
            if(current.last!=null&&current.last.length<w.plots.length){
                current.last=Arrays.copyOf(current.last,w.plots.length);
                current.seen=Arrays.copyOf(current.seen,w.plots.length);
            }
        }
    }
    static void household(World w)throws Exception{
        CountDownLatch ready=new CountDownLatch(w.residents.length);
        for(Resident r:w.residents){
            r.tick=w.tick;r.minute=w.minute;r.ready=ready;
            agents.get(r.uid).sendEvent(new EventBESA(Domestic.class.getName(),r));
        }
        if(!ready.await(3,TimeUnit.SECONDS))throw new IllegalStateException("Sin respuesta doméstica");
    }
    static class Batch {
        Mind[] farmers;
        Resident[] residents;
        Set<String> registry;
        long agendaNs;
        Batch(World w){for(Mind f:w.farmers)agendaNs+=f.selectionNs;farmers=w.farmers;residents=w.residents;registry=agents.keySet();}
    }
    static void step(World w) throws Exception {
        if(w.dialogues!=null){dialogueBatch(w.dialogues);return;}
        if(w.civic!=null){civicBatch(w.civic);return;}
        if(w.changes!=null){
            if(previous==null || w.plotBase!=sequence || w.plotSequence!=sequence+1){
                System.out.println("LIVE {\"resync\":true}");
                return;
            }
            w.plots=previous.clone();
            for(var entry:w.changes.entrySet())w.plots[entry.getKey()]=entry.getValue();
        }
        if(!w.registryOnly){
            previous=w.plots;sequence=w.plotSequence;
        }
        if(!w.registryOnly&&!w.routing)roads=null;
        else if(w.walls!=null)roads=new Paths(w.walls,w.half,w.modal);
        register(w);
        if(w.registryOnly){
            System.out.println("LIVE "+output.toJson(agents.keySet()));
            return;
        }
        if(w.residents!=null)household(w);
        if(roads!=null)roads.begin(w);
        CountDownLatch finished=new CountDownLatch((int)agents.values().stream().filter(a->a.mind.request!=null).count());
        LandIndex index=new LandIndex(w.plots,w.exhaustive);
        boolean mixed=w.farmers.length>0 && Arrays.stream(w.farmers).anyMatch(a->a.community!=w.farmers[0].community);
        Perception p=new Perception();
        p.choiceSeed=w.choiceSeed;p.variability=w.variability;p.emotionWeight=w.emotionWeight;
        p.tick=w.tick;
        p.minute=w.minute;
        p.plots=w.plots;
        p.reserved=new boolean[w.plots.length];
        p.occupied=new int[w.plots.length];
        p.capacity=Math.max(w.plots.length>13?2:1,(w.farmers.length+w.plots.length-1)/w.plots.length);
        // Rotar cada hora el primer turno de elección cuando se comparten parcelas.
        int start = p.capacity==1 || w.farmers.length==0 ? 0 : (int)(((w.tick-1)/60*w.plots.length)%w.farmers.length);
        for(int turn=0;turn<w.farmers.length;turn++){
            int i=(start+turn)%w.farmers.length;
            Mind m=w.farmers[i];
            Mind current=agents.get(m.uid).mind;
            current.passage=null;current.yieldTo=null;
            if(roads==null||!roads.traffic)current.waiting=0;
            if(current.request!=null)current.request.done=finished;
            p.regional=w.plots.length>13;
            p.reports=m.reports;p.passes=m.passes;p.absent=m.absent;
            p.limited=w.limited;p.personal=w.personal;
            p.friction=m.friction;p.curiosity=m.curiosity;p.duty=m.duty;p.resilience=m.resilience;
            p.helpHome=m.helpHome;p.helpX=m.helpX;p.helpY=m.helpY;
            p.signals=m.signals;
            p.rhythm=m.rhythm;
            p.travel=m.travel;
            p.storeBid=m.storeBid;
            p.repairBid=m.repairBid;
            p.realtyBid=m.realtyBid;
            p.quote=m.quote;
            p.agenda=w.agendas==null?null:w.agendas.get(m.uid);
            p.assignment=m.assignment;p.destX=m.destX;p.destY=m.destY;
            // Incorporar encuentros de proximidad registrados tras el paso anterior.
            current.pressure=m.pressure;
            current.productivity=m.productivity;
            current.connection=m.connection;
            p.cash=m.cash; p.invest=m.invest; p.budget=m.budget;
            p.price=w.price; p.fencePrice=w.fencePrice;
            p.outing=m.outing; p.siteX=m.siteX; p.siteY=m.siteY;
            p.careDuty=w.residents==null?m.careDuty:current.request!=null &&
                (m.careDuty || (current.energy>=18 && m.houseTask==0 && m.assignment.isEmpty() && m.outing.isEmpty()));
            current.careDuty=p.careDuty;
            p.home=m.home; p.houseTask=m.houseTask; p.meal=m.meal;
            p.homeX=m.homeX; p.homeY=m.homeY;
            p.titles=m.titles;
            p.employer=m.employer;
            p.community=m.community;
            p.solidarity=m.solidarity;
            p.need=m.need;
            p.hasNeighbors=mixed;
            p.candidates=index.forAgent(current,p);
            p.aid=m.aid;
            current.avoid=m.avoid;
            agents.get(m.uid).sendEvent(new EventBESA(React.class.getName(),p));
            Mind r=replies.poll(3,TimeUnit.SECONDS);
            if(r==null || r.id!=m.id) throw new IllegalStateException("Sin respuesta BESA");
            if(roads!=null)roads.finish(r);
            if(r.focus>=0) p.reserved[r.focus]= ++p.occupied[r.focus]>=p.capacity;
            w.farmers[i]=r;
        }
        if(!finished.await(3,TimeUnit.SECONDS))throw new IllegalStateException("Sin confirmar cuidado");
        calls(w);
        System.out.println("LIVE "+output.toJson(w.residents==null?w.farmers:new Batch(w)));
    }
    public static void main(String[] args){
        try{
            Scanner in=new Scanner(System.in);
            while(in.hasNextLine())step(json.fromJson(in.nextLine(),World.class));
            System.exit(0);
        }catch(Throwable e){e.printStackTrace();System.exit(1);}
    }
}
