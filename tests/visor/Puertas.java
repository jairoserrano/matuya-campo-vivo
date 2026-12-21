import com.google.gson.Gson;
import java.io.InputStreamReader;

/** Prueba aislada del movimiento real de Paths desde el hogar hasta el puesto y la tienda. */
final class Puertas {
    double half;
    double[][] walls, trips;
    static int steps(Paths grid, Live.Mind m, double x, double y) {
        int n = 0;
        while (grid.move(m, x, y)) {
            if (++n > 512 || m.stranded) throw new AssertionError("Entrada aislada en " + x + ", " + y);
        }
        return n;
    }

    public static void main(String[] args) {
        Gson gson = new Gson();
        var plan = gson.fromJson(new InputStreamReader(System.in), Puertas.class);
        var grid = new Paths(plan.walls, plan.half, true);
        var result = new double[plan.trips.length][];
        for (int i=0; i<result.length; i++) {
            var p = plan.trips[i];
            if (grid.cost[Paths.at(p[2],p[3])] != 0 || grid.cost[Paths.at(p[4],p[5])] == 0)
                throw new AssertionError("Revisar la huella o la puerta de la fábrica " + i);
            Live.Mind m = new Live.Mind();
            m.x=p[0]; m.y=p[1];
            int work = steps(grid,m,p[4],p[5]);
            if (m.x!=p[4] || m.y!=p[5]) throw new AssertionError("No llegó a la puerta");
            int delivery = steps(grid,m,p[6],p[7]);
            result[i] = new double[]{work,delivery,m.x,m.y};
        }
        System.out.println(gson.toJson(result));
    }
}
