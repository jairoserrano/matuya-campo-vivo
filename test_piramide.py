"""Pirámide dinámica y BDI sin niveles excluyentes."""

import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from campo import piramide


def compiler():
    # En macOS existe un `javac` de relleno que falla si no hay JDK.
    return shutil.which("javac") and subprocess.run(["javac", "-version"], capture_output=True).returncode == 0


def world(food, relatives=(), **person):
    a = dict(id=1, uid="C1", home=1, stress=20, energy=90, **person)
    return dict(day=100, farmers=[a], homes=[dict(id=1, relatives=list(relatives), pantry=dict(yam=food), food=dict(need=3.0, missing=0))],
                lab=dict(flags=dict(piramide=True, bdiIntegral=True))), a


def options():
    return [dict(id="PlantCropGoal", tier=2, base=.98), dict(id="GetTrainingGoal", tier=2, base=.8),
            dict(id="SpendFamilyTimeGoal", tier=3, base=.7), dict(id="LeisureActivitiesGoal", tier=3, base=.5)]


def tiers(w, a):
    o = options()
    piramide.reorder(w, a, o)
    return {x["id"]: x["tier"] for x in o}, o


class Piramide(unittest.TestCase):
    def test_scarcity_raises_food_goals_and_says_why(self):
        t, o = tiers(*world(3.0))
        self.assertEqual((t["PlantCropGoal"], t["GetTrainingGoal"]), (1, 3))
        self.assertEqual((o[0]["tierBase"], o[0]["shift"]), (2, "falta comida en la casa"))

    def test_the_same_pantry_worries_more_with_more_mouths(self):
        kids = [dict(uid=f"F{i}", age=8) for i in range(6)]
        self.assertEqual(tiers(*world(12.0))[0]["PlantCropGoal"], 2)
        self.assertEqual(tiers(*world(12.0, kids))[0]["PlantCropGoal"], 1)

    def test_a_covered_home_works_less_and_a_tired_person_rests(self):
        t, _ = tiers(*world(300.0))
        self.assertEqual((t["PlantCropGoal"], t["SpendFamilyTimeGoal"]), (3, 2))
        w, a = world(30.0)
        a["stress"] = 80
        self.assertEqual(tiers(w, a)[0]["LeisureActivitiesGoal"], 2)

    def test_mourning_puts_family_first_for_nine_days(self):
        w, a = world(30.0)
        w["cementerio"] = dict(graves=[dict(home=1, day=95)])
        self.assertEqual(tiers(w, a)[0]["SpendFamilyTimeGoal"], 1)
        w["cementerio"]["graves"][0]["day"] = 80
        self.assertEqual(tiers(w, a)[0]["SpendFamilyTimeGoal"], 3)

    def test_off_changes_nothing(self):
        w, a = world(3.0)
        w["lab"]["flags"]["piramide"] = False
        self.assertEqual(tiers(w, a)[1], options())

    @unittest.skipUnless(compiler(), "sin compilador de Java")
    def test_without_barriers_a_strong_wish_can_beat_a_weak_duty(self):
        source = """
public class Prueba {
  static Ebdi.Option o(String id,int tier,double base){ Ebdi.Option x=new Ebdi.Option(); x.id=id; x.family="obligación"; x.tier=tier; x.base=base; return x; }
  static String pick(double[] weights,double duty,double wish){
    Ebdi.Agenda a=new Ebdi.Agenda(); a.weights=weights; a.options=new Ebdi.Option[]{o("deber",1,duty),o("gusto",3,wish)};
    return a.choose(7,0,0,0).id;
  }
  public static void main(String[] x){
    double[] w={1,.85,.7};
    System.out.print(pick(null,.2,.95)+" "+pick(w,.2,.95)+" "+pick(w,.8,.95));
  }
}
"""
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "Prueba.java"
            path.write_text(source)
            root = Path(__file__).parent
            subprocess.run(["javac", "-encoding", "UTF-8", "-d", tmp, str(Path(__file__).with_name("campo") / "Ebdi.java"),
                            str(path)], check=True, capture_output=True)
            out = subprocess.run(["java", "-cp", tmp, "Prueba"], capture_output=True, text=True)
        self.assertEqual(out.stdout, "deber gusto deber", out.stderr[:400])


if __name__ == "__main__":
    unittest.main()
