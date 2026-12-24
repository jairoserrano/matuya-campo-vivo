import java.util.SplittableRandom;

/** Deliberación pura invocada por la guardia React del residente. */
final class Ebdi {
    static final class Option {
        String id, action, family, metric;
        Double alignment, priorBase, target, prob, benefit, cost, risk, social, observed;
        Integer workHome, samples;
        Integer plot, peer; // parcela u hogar de la meta (metasbdi.py)
        Double recall, socialSignal, adjustment;
        Double lambda; // susceptibilidad emocional de la meta (tesis, SMCS ec. 10)
        String witness, conversation;
        int tier;
        boolean active;
        double base, x, y, factor, score, probability;
    }
    static final class Agenda {
        double happiness, security, hope;
        boolean fuzzy; double phi; // opción `difuso`: ϕ del operador de 13 reglas (emociones.py)
        double[] weights; // opción `bdiIntegral`: el nivel pesa, ya no excluye (piramide.py)
        Option[] options;
        double temperature, draw, stressBefore;
        String selected, fallback;
        /** Sin niveles excluyentes todas las metas forman un solo grupo. */
        private int group(Option o){ return weights==null ? o.tier : 0; }
        Option choose(long seed, double variability, double emotion, double stress) {
            stressBefore=stress;
            int tier=4;

            Option best=null;
            for (Option o:options) {
                double raw=switch(o.family) {
                    case "ocioYFamilia" -> happiness>.2 && security>-.2 ? 1.3 : .4;
                    case "productiva","recursosYHabilidades" ->
                        hope>.1 && happiness>-.2 ? 1.25 : hope<-.5 || happiness<-.5 ? .65 : 1;
                    default -> 1;
                };
                if(fuzzy){
                    // Tesis: c̃ = (1−λ)c + λϕ. Sin peso emocional, λ = 0 para todas (ablación limpia).
                    double lam=emotion>0 && o.lambda!=null ? o.lambda : 0;
                    o.factor=1;
                    o.score=(1-lam)*o.base+lam*phi;
                }else{
                    o.factor=1+emotion*(raw-1);
                    o.score=o.base*o.factor;
                }
                if(o.tier>1 && o.recall!=null){
                    o.adjustment=.18*o.recall+.06*(o.socialSignal==null?0:o.socialSignal);
                    o.score=Math.max(0,o.score+o.adjustment);
                }
                if(weights!=null)o.score*=weights[Math.min(weights.length,Math.max(1,o.tier))-1];
                o.active=weights!=null || o.tier!=2 || o.score>=.45;
                if(o.active)tier=Math.min(tier,group(o));
            }
            for(Option o:options) if(o.active && group(o)==tier && (best==null || o.score>best.score)) best=o;
            // Con `difuso` la emoción entra solo por λ y ϕ: la temperatura no depende de ella.
            temperature=fuzzy ? variability*.18 : variability*(.18+.24*emotion*stress/100);
            double total=0;
            for(Option o:options) {
                o.probability=!o.active || group(o)!=tier ? 0 : temperature==0 ? (o==best ? 1 : 0)
                    : Math.exp((o.score-best.score)/temperature);
                total+=o.probability;
            }
            draw=new SplittableRandom(seed).nextDouble();
            double sum=0;
            Option result=best;
            for(Option o:options) {
                o.probability/=total;
                if(sum<=draw && draw<sum+o.probability) result=o;
                sum+=o.probability;
            }
            selected=result.id;
            Option second=null;
            if(result.recall!=null && result.tier>1 && result.metric==null && result.workHome==null){
                for(Option o:options){
                    if(o==result || !o.active || group(o)!=tier || o.metric!=null || o.workHome!=null) continue;
                    if(second==null || o.score>second.score) second=o;
                }
            }
            fallback=second==null?null:second.id;
            return result;
        }
    }
}
