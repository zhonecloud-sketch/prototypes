"""End-to-end recovery from numeric files, including the displayed equation."""

import json
import tempfile
import unittest
from pathlib import Path

import numpy as np

from dataset import evaluate_expression, generate_dataset, make_table, read_dataset, write_dataset
from engine import Search, check_equation


class RegressionTests(unittest.TestCase):
    def fit_and_test(self, formula, count=180, noise=0):
        data = generate_dataset(formula, -3, 3, count, "Random", 42, noise)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "measurements.csv"
            write_dataset(path, data)
            search = Search(read_dataset(path))
        final = list(search.rounds)[-1]
        self.assertTrue(final.final)
        model = final.model
        fresh = generate_dataset(formula, -3, 3, 1000, "Random", 179, 0)
        exported = evaluate_expression(model.equation, dict(zip(fresh.inputs, fresh.features.T)))
        predicted = model.predict(fresh.features if search.multi else fresh.x)
        np.testing.assert_allclose(exported, predicted, atol=1e-9, rtol=1e-9)
        return np.sqrt(np.mean((exported - fresh.y)**2)), model.equation

    def test_blind_recovery(self):
        cases = json.loads(Path(__file__).with_name("regression-cases.json").read_text())
        for case in cases:
            with self.subTest(case=case["description"]):
                error, equation = self.fit_and_test(case["formula"])
                self.assertLess(error, 1e-9, equation)

    def test_repeated_inputs_and_constant_column(self):
        x = np.repeat(np.linspace(-3, 3, 60), 2)
        y = np.sin(2.3*x) * np.exp(-0.4*x) + 0.2*x**2
        search = Search(make_table((x, np.ones_like(x), y), ("t", "fixed", "out"), "repeats"))
        np.testing.assert_array_equal(search.validation_mask[::2], search.validation_mask[1::2])
        model = list(search.rounds)[-1].model
        np.testing.assert_allclose(model.predict(search.data.features), y, atol=1e-9)

    def test_entered_equation_scored_without_refitting(self):
        data = make_table(([0, 1, -1], [1, 2, 3], [11, 23, 28]), ("v", "u", "score"), "values")
        summary = check_equation(data, r"score = 1e1 \* u + 2 * v")
        self.assertIsNone(summary.validation)
        self.assertAlmostEqual(summary.all_rows.rmse, np.sqrt(2/3))
        self.assertAlmostEqual(summary.mae, 2/3)
        self.assertEqual(summary.rounded, 1)
        self.assertEqual(summary.maximum, 1)
        self.assertAlmostEqual(summary.r2, 1 - 2 / np.sum((data.y - data.y.mean())**2))
        with self.assertRaisesRegex(ValueError, "Use score"):
            check_equation(data, "z = u")
        with self.assertRaises(ValueError):
            check_equation(data, "1/(u-2)")

    def test_weak_fit_and_constant_target(self):
        data = make_table(([-1, 1], [-1, 1]), ("x", "y"), "values")
        weak = check_equation(data, "0.04*x")
        self.assertEqual(weak.verdict, "Weak fit")
        self.assertEqual(weak.rounded, 0)
        self.assertAlmostEqual(weak.all_rows.gain, .04)
        self.assertEqual(check_equation(data, "-x").r2, -3)
        constant = make_table(([0, 1], [0.5, 0.5]), ("x", "y"), "constant")
        exact = check_equation(constant, "0.5")
        self.assertIsNone(exact.r2)
        self.assertIsNone(exact.rounded)
        self.assertIsNone(exact.all_rows.gain)
        self.assertEqual(exact.verdict, "Matches the data")
        self.assertEqual(list(Search(data).rounds)[-1].summary.verdict, "Training fit only")

    def test_validation_and_all_row_errors_use_separate_baselines(self):
        data = make_table((range(6), [1, 2, 4, 4, 5, 6]), ("x", "y"), "sample")
        search = Search(data)
        steps = list(search.rounds)
        final = steps[-1]
        check = final.summary.validation
        self.assertEqual(check.rows, 1)
        self.assertAlmostEqual(check.baseline, 0.4)
        self.assertTrue(any(trial.model and trial.model.validation_rmse == check.rmse for trial in steps[:-1]))
        self.assertAlmostEqual(final.summary.all_rows.baseline, np.std(data.y))
        self.assertAlmostEqual(final.summary.all_rows.rmse,
                               np.sqrt(np.mean((final.model.predict(data.x) - data.y)**2)))

    def test_noisy_mixed_inputs(self):
        error, equation = self.fit_and_test("exp(-0.35*t)*sin(2.1*x+0.4) + 0.2*t^2", 260, 0.03)
        self.assertLess(error, 0.02, equation)


if __name__ == "__main__":
    unittest.main()
