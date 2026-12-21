"""Regresiones del editor y de los ciclos parciales de semilla y terreno."""
from copy import deepcopy
from unittest import TestCase

from campo import granja, lab, preparacion, semillas, selva, via
from campo.agro import Agronomy
from campo.live import World
from test_semillas import world
from test_selva import world as forest


class Cycle(TestCase):
    def setUp(self):
        self.w = w = world()
        self.z = w["plots"][0]
        self.z.update(x=0, y=0, crop="yam", version=9, fertility=100)
        w.update(log=[])
        w["lab"]["cases"] = {}
        self.stock = w["society"]["groups"][0]["stock"]
        self.stock["corn"] = 2000.
        self.engine = object.__new__(World)
        self.engine.state = w
        self.engine.history = None
        self.engine.autosave = False
        self.engine.agro = self.a = Agronomy()
        self.a.plant(self.z)
        semillas.after_harvest(w, self.z, 14.05224439452, self.a)

    def edit(self, op):
        self.engine.edit(dict(op=op, plot=0))

    def test_besa_partial_purchase_and_morning_share_one_reserve(self):
        from campo import metasbdi
        self.w["lab"]["flags"]["metasTesis"] = True
        self.stock["corn"] = 3
        self.w["shop"]["stock"]["corn"] = 20
        a = self.w["farmers"][0]
        self.edit("corn")
        semillas.morning(self.w, self.a)
        self.assertEqual(a["cash"], 10)
        metasbdi.seeds(self.w, a)
        self.assertEqual((self.z["seedKg"], self.z["waitingSeed"]), (13, 7))
        self.assertEqual(a["cash"], 0)
        self.stock["corn"] = 7
        semillas.morning(self.w, self.a)
        metasbdi.seeds(self.w, a)
        self.assertEqual(self.w["shop"]["stock"]["corn"], 10)
        self.assertFalse({"waitingSeed", "seedCrop", "seedVersion", "seedKg"} & self.z.keys())
        self.assertGreater(self.z["cycle"], 0)

    def test_cassava_editor_respects_world_flag_and_preserves_previous_seed(self):
        from campo import yuca
        self.addCleanup(yuca.unregister)
        yuca.register()
        with self.assertRaises(ValueError):
            self.edit("cassava")
        self.w["lab"]["flags"]["yuca"] = True
        self.edit("cassava")
        self.assertTrue(self.w["yucaReady"])
        self.assertEqual(self.z["crop"], "cassava")
        self.assertGreater(self.z["cycle"], 0)
        self.assertNotIn("waitingSeed", self.z)
        self.assertAlmostEqual(self.z["savedSeed"]["yam"], 14.05224439452)
        self.assertIn("cassava", self.w["homes"][0]["pantry"])

    def test_editor_debits_only_new_crop_once(self):
        self.edit("corn")
        self.assertEqual(self.stock["corn"], 1980)
        for _ in range(2):
            semillas.morning(self.w, self.a)
        self.assertEqual(self.stock["corn"], 1980)
        self.assertNotIn("waitingSeed", self.z)
        self.assertAlmostEqual(self.z["savedSeed"]["yam"], 14.05224439452)
        self.edit("yam")
        self.assertNotIn("savedSeed", self.z)
        self.assertAlmostEqual(self.z["waitingSeed"], 1485.94775560548)
        with self.assertRaises(ValueError):
            self.edit("yam")
        self.assertAlmostEqual(self.z["seedKg"], 14.05224439452)

    def test_topups_empty_plot_and_resowing(self):
        self.stock["yam"] = 0.125
        semillas.morning(self.w, self.a)
        self.assertAlmostEqual(self.z["seedKg"], 14.17724439452)
        self.assertAlmostEqual(self.z["seedKg"] + self.z["waitingSeed"], 1500.)
        self.edit("empty")
        self.stock["yam"] = 1600.
        semillas.morning(self.w, self.a)
        self.assertEqual((self.z["cycle"], self.stock["yam"]), (0, 1600))
        self.edit("yam")
        self.assertAlmostEqual(self.stock["yam"], 114.17724439452)
        self.assertNotIn("waitingSeed", self.z)

    def test_partial_new_seed_retries_and_fills_up_once(self):
        self.stock["corn"] = 3
        self.edit("corn")
        self.assertEqual((self.z["seedKg"], self.z["waitingSeed"], self.z["cycle"]), (3, 17, 0))
        self.stock["corn"] = 20
        semillas.morning(self.w, self.a)
        self.assertEqual(self.stock["corn"], 3)
        self.assertEqual(self.z["cycle"], 120)
        self.assertFalse({"seedKg", "seedCrop", "seedVersion", "waitingSeed"} & self.z.keys())

    def test_old_reservations_updated_without_drawing_stock(self):
        for key in ("seedCrop", "seedVersion"):
            self.z.pop(key)
        self.z.update(waitingSeed=46.8449, seedKg=10.418043258)
        self.assertTrue(semillas.reconcile(self.z))
        self.assertAlmostEqual(self.z["seedKg"], 1453.1551)
        self.z["version"] += 1
        self.stock["yam"] = 100.
        semillas.morning(self.w, self.a)
        self.assertEqual(self.stock["yam"], 100.)
        self.assertAlmostEqual(self.z["savedSeed"]["yam"], 1453.1551)

    def test_stale_legacy_charge_is_not_identified_as_maize(self):
        for key in ("seedCrop", "seedVersion"):
            self.z.pop(key)
        self.z.update(crop="corn", cycle=120)
        semillas.morning(self.w, self.a)
        self.assertNotIn("waitingSeed", self.z)
        self.assertEqual(self.stock["corn"], 2000.)
        self.assertAlmostEqual(self.z["unidentifiedSeedKg"], 14.05224439452)

    def test_preparation_belongs_to_exactly_one_version(self):
        self.edit("corn")
        preparacion.mark(self.w)
        self.z["prep"] = 2020
        self.edit("banana")
        self.assertNotIn("prep", self.z)
        preparacion.mark(self.w)
        self.assertEqual(self.z["prep"], preparacion.WORK)
        granja.convert(self.w, self.w["homes"][0], 0)
        preparacion.mark(self.w)
        self.assertNotIn("prep", self.z)
        self.assertNotIn("prepared", self.z)
        self.assertEqual(self.z["stage"], "Potrero")

    def test_conversion_preserves_material_and_clears_tasks(self):
        granja.convert(self.w, self.w["homes"][0], 0)
        self.assertNotIn("waitingSeed", self.z)
        self.assertAlmostEqual(self.z["savedSeed"]["yam"], 14.05224439452)

    def test_disabling_resource_flag_preserves_existing_editor(self):
        self.w["lab"]["flags"]["sinMagia"] = False
        self.edit("corn")
        self.assertEqual((self.stock["corn"], self.z["cycle"]), (2000, 120))

    def test_drainage_is_daily(self):
        self.edit("corn")
        self.a.day(self.z, dict(rain=120, et=3, fao56=True, anegamiento=True))
        self.assertGreater(self.z["drained"], 50)
        control = deepcopy(self.z)
        control.pop("drained")
        for plot in [self.z, control]:
            self.a.day(plot, dict(rain=0, et=3, fao56=False, anegamiento=True))
        self.assertEqual(control["loss"], self.z["loss"])
        self.assertEqual(self.z["flooded"], 1)
        self.assertNotIn("drained", self.z)
        self.a.harvest(self.z)
        self.assertFalse({"drained", "taw", "thermal", "flooded"} & self.z.keys())


class Exit(TestCase):
    def test_manual_closure_waits_until_open(self):
        w = forest()
        person = w["farmers"][0]
        selva.leave(w, person, 2, "Trabajo")
        person.update(action=selva.ACTION)
        w["lab"]["flags"]["closure"] = True
        selva.observe(w)
        self.assertFalse(person.get("absent"))
        lab.configure(w, dict(key="closure", value=False))
        selva.observe(w)
        self.assertTrue(person["absent"])

    def test_switching_off_weather_keeps_manual_closure(self):
        w = forest()
        w["via"] = dict(auto=True, rain=[60.], cuts=1, closedUntil=w["day"]+1)
        w["lab"]["flags"].update(closure=True, viaLluvia=True)
        lab.configure(w, dict(key="closure", value=True))
        lab.configure(w, dict(key="viaLluvia", value=False))
        via.day(w)
        self.assertTrue(via.closed(w))
