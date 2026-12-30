#!/usr/bin/env python3
"""Deterministic regression suite for the dashboard-design knowledge system.

Run:
  python3 tests/run_tests.py            # from the skill root (or anywhere)
  python3 run_tests.py -v               # verbose

Covers: project analysis on three stack fixtures, project-first selection across the six
product scenarios, recipe resolution, catalog validation, refresh merge safety, tokens,
reference integrity and no-embedded-source rules.
"""

import copy
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

TESTS_DIR = Path(__file__).resolve().parent
SKILL_ROOT = TESTS_DIR.parent
SCRIPTS = SKILL_ROOT / "scripts"
FIXTURES = TESTS_DIR / "fixtures"
sys.path.insert(0, str(SCRIPTS))

import catalog_loader  # noqa: E402
import catalog_validate  # noqa: E402
import catalog_enrich  # noqa: E402
import catalog_quality  # noqa: E402
import catalog_refresh  # noqa: E402
import net_guard  # noqa: E402
import project_analyzer  # noqa: E402
import component_selector  # noqa: E402
import composition_engine  # noqa: E402
import contrast_audit  # noqa: E402
import intent_extractor  # noqa: E402
import seed_data  # noqa: E402
import prompt_expander  # noqa: E402
import blueprint_engine  # noqa: E402
import provider_loader  # noqa: E402
import provider_21st  # noqa: E402
import provider_search  # noqa: E402
import provider_get  # noqa: E402
import provider_watermelon  # noqa: E402
import provider_router  # noqa: E402

sys.path.insert(0, str(SKILL_ROOT / "eval"))
import run_eval  # noqa: E402

_INVENTORY_CACHE = {}
RECIPE_NAMES = sorted(path.stem for path in (SKILL_ROOT / "recipes").glob("*.md"))


def inventory(fixture):
    key = str(fixture)
    if key not in _INVENTORY_CACHE:
        _INVENTORY_CACHE[key] = project_analyzer.analyze(FIXTURES / fixture)
    return _INVENTORY_CACHE[key]


class TestProjectAnalyzer(unittest.TestCase):
    def test_next_shadcn_fixture(self):
        inv = inventory("next-shadcn-app")
        self.assertEqual(inv["framework"]["name"], "nextjs")
        self.assertEqual(inv["framework"]["router"], "app-router")
        self.assertEqual(inv["package_manager"], "pnpm")
        self.assertTrue(inv["typescript"])
        self.assertIn("shadcn", inv["ui_system"])
        self.assertIn("radix", inv["ui_system"])
        self.assertIsNotNone(inv["styling"]["tailwind"])
        self.assertIn("lucide", inv["icons"])
        self.assertIn("recharts", inv["charts"])
        self.assertIn("tanstack", inv["tables"])
        self.assertIn("motion", inv["animation"])
        self.assertIn("zustand", inv["state"])
        self.assertIn("tanstack-query", inv["data_fetching"])
        self.assertEqual(sorted(inv["theme"]["modes"]), ["dark", "light"])
        self.assertIn("Inter", inv["fonts"]["detected"])
        self.assertIn("@beui", inv["registries"])
        names = {c["name"] for c in inv["existing_components"]}
        for expected in ("Button", "Dialog", "Badge", "DataTable", "Command", "Sidebar", "MetricCard"):
            self.assertIn(expected, names, f"expected component {expected} in inventory")
        self.assertIn("/companies", inv["routes"])

    def test_vite_mui_fixture(self):
        inv = inventory("vite-mui-app")
        self.assertEqual(inv["framework"]["name"], "vite")
        self.assertEqual(inv["framework"]["router"], "react-router")
        self.assertIn("mui", inv["ui_system"])
        self.assertNotIn("shadcn", inv["ui_system"])
        self.assertIsNone(inv["styling"]["tailwind"])
        self.assertIn("emotion", inv["styling"]["others"])
        self.assertIn("recharts", inv["charts"])
        self.assertIn("MetricCard", {c["name"] for c in inv["existing_components"]})
        self.assertIn("/billing", inv["routes"])

    def test_plain_css_fixture(self):
        inv = inventory("plain-css-app")
        self.assertIsNone(inv["styling"]["tailwind"])
        self.assertGreaterEqual(inv["theme"]["tokens"]["count"], 15)
        self.assertIsNotNone(inv["theme"]["tokens"]["dark_selector"])
        self.assertIn("Button", {c["name"] for c in inv["existing_components"]})


class TestSelector(unittest.TestCase):
    def setUp(self):
        self.inv = inventory("next-shadcn-app")

    def test_crm_project_first(self):
        result = component_selector.select(requirement="compact CRM data table", inventory=self.inv,
                                           context="dense-enterprise")
        rec = result["recommendation"]
        self.assertEqual(rec["action"], "reuse", f"expected reuse, got {rec['action']}: {rec['top']}")
        self.assertEqual(rec["top"]["source"], "project")
        self.assertEqual(rec["top"]["name"], "DataTable")

    def test_command_palette_project_first(self):
        result = component_selector.select(requirement="command palette", inventory=self.inv,
                                           context="dense-enterprise")
        self.assertEqual(result["recommendation"]["action"], "reuse")
        self.assertEqual(result["recommendation"]["top"]["name"], "Command")

    def test_dense_context_penalizes_high_intensity(self):
        result = component_selector.select(requirement="3d globe with world map", inventory=self.inv,
                                           context="dense-enterprise")
        for candidate in result["candidates"]:
            if (candidate.get("visual_intensity") or 0) > 2:
                self.assertTrue(any("over budget" in w for w in candidate["why"]),
                                f"{candidate['id']} exceeds budget but carries no penalty note")

    def test_scenarios(self):
        scenarios = json.loads((TESTS_DIR / "scenarios.json").read_text(encoding="utf-8"))["scenarios"]
        self.assertEqual(len(scenarios), 6)
        for scenario in scenarios:
            with self.subTest(scenario=scenario["id"]):
                inv = inventory(scenario["project"])
                result = component_selector.select(requirement=scenario["requirement"], inventory=inv,
                                                   context=scenario["context"], top=10)
                expectations = scenario["expect"]
                rec = result["recommendation"]
                if "action" in expectations:
                    self.assertEqual(rec["action"], expectations["action"], f"{scenario['id']}: {rec}")
                if "top_id" in expectations:
                    self.assertIsNotNone(rec["top"])
                    self.assertEqual(rec["top"]["id"], expectations["top_id"])
                if "candidate_present" in expectations:
                    ids = [c["id"] for c in result["candidates"]]
                    self.assertIn(expectations["candidate_present"], ids,
                                  f"{scenario['id']}: candidates were {ids}")
                if "candidate_capability" in expectations:
                    capability = expectations["candidate_capability"]
                    self.assertTrue(
                        any(capability in c.get("capabilities", []) for c in result["candidates"]),
                        f"{scenario['id']}: no candidate carries capability '{capability}'")
                if "top_max_visual_intensity" in expectations and rec["top"]:
                    intensity = rec["top"].get("visual_intensity")
                    if intensity is not None:
                        self.assertLessEqual(intensity, expectations["top_max_visual_intensity"],
                                             f"{scenario['id']}: top intensity {intensity} over allowance")


class TestComposition(unittest.TestCase):
    def setUp(self):
        self.inv = inventory("next-shadcn-app")

    def test_all_recipes_resolve(self):
        for name in RECIPE_NAMES:
            with self.subTest(recipe=name):
                result = composition_engine.resolve(name, inventory=self.inv)
                self.assertEqual(result["unresolved_slots"], [],
                                 f"{name}: unresolved {result['unresolved_slots']}")
                self.assertEqual(result["missing_baseline_states"], [],
                                 f"{name}: missing baseline states {result['missing_baseline_states']}")
                required = [s for s in result["sections"] if s["required"]]
                self.assertTrue(required, f"{name}: no required sections")
                for section in required:
                    self.assertIsNotNone(section["resolved"], f"{name}:{section['slot']} unresolved")

    def test_crm_table_slot_reuses_project_component(self):
        result = composition_engine.resolve("crm", inventory=self.inv)
        table = next(s for s in result["sections"] if s["slot"] == "table")
        self.assertEqual(table["resolved"]["source"], "project")
        self.assertEqual(table["resolved"]["name"], "DataTable")

    def test_recipe_attaches_pattern(self):
        result = composition_engine.resolve("crm", inventory=self.inv)
        self.assertEqual(result["pattern"]["id"], "entity-list")
        self.assertIsNotNone(result["composition_tree"])
        self.assertEqual(result["mixing_audit"]["violations"], [])


class TestRefreshMerge(unittest.TestCase):
    def _profile(self):
        return {
            "slug": "fakelib", "name": "FakeLib", "namespace": "@fakelib",
            "homepage": "https://example.com", "motion_level": 2,
            "installation": {"method": "cli", "command": "npx shadcn@latest add @fakelib/<item>"},
            "refresh": {"source": "registry-index", "index_url": "https://example.com/r/registry.json"},
        }

    def test_merge_preserves_manual_and_deprecates_missing(self):
        catalog = {"library": "fakelib", "updated": "2025-01-01", "generator": "manual", "items": [
            {"id": "fakelib/button", "name": "button", "title": "Button", "library": "fakelib", "category": "actions",
             "purpose": "manual knowledge", "capabilities": ["action"], "visual_intensity": 1, "motion_intensity": 0,
             "density": ["default"], "best_for": ["x"], "source": "https://example.com", "lifecycle": "stable",
             "manual": True, "last_verified": "2025-01-01"},
            {"id": "fakelib/gone", "name": "gone", "title": "Gone", "library": "fakelib", "category": "x",
             "purpose": "auto", "capabilities": [], "visual_intensity": 1, "motion_intensity": 0,
             "density": ["default"], "best_for": [], "source": "https://example.com", "lifecycle": "stable",
             "manual": False, "last_verified": "2025-01-01"},
        ]}
        fetched = [
            {"name": "button", "title": "Button v2", "description": "registry description", "dependencies": [], "registry_dependencies": []},
            {"name": "new-cmp", "title": "New Component", "description": "fresh from registry", "dependencies": ["motion"], "registry_dependencies": []},
        ]
        merged, report = catalog_refresh_merge(catalog, self._profile(), fetched, today="2026-09-19")
        self.assertEqual(report["added"], ["new-cmp"])
        self.assertEqual(report["deprecated"], ["gone"])
        by_name = {i["name"]: i for i in merged["items"]}
        self.assertEqual(by_name["button"]["purpose"], "manual knowledge", "manual item must not be overwritten")
        self.assertEqual(by_name["button"]["last_verified"], "2026-09-19")
        self.assertEqual(by_name["gone"]["lifecycle"], "deprecated")
        new_item = by_name["new-cmp"]
        self.assertFalse(new_item["manual"])
        self.assertEqual(new_item["install"], "npx shadcn@latest add @fakelib/new-cmp")
        required = catalog_validate.REQUIRED_ITEM
        for field in required:
            self.assertIn(field, new_item, f"skeleton item missing {field}")


def catalog_refresh_merge(catalog, profile, fetched, today=None):
    import catalog_refresh
    return catalog_refresh.merge_catalog(catalog, profile, fetched, today=today)


class TestKnowledgeSystem(unittest.TestCase):
    def test_validation_passes(self):
        result = catalog_validate.validate(SKILL_ROOT)
        self.assertEqual(result["errors"], [], "catalog validation errors:\n" + "\n".join(result["errors"]))
        self.assertGreaterEqual(result["stats"]["libraries"], 5)
        self.assertGreaterEqual(result["stats"]["items"], 500)
        self.assertGreaterEqual(result["stats"]["recipes"], 22)

    def test_all_json_parses(self):
        for path in sorted(SKILL_ROOT.rglob("*.json")):
            if any(part in {"node_modules", ".git"} for part in path.parts):
                continue
            with self.subTest(file=str(path.relative_to(SKILL_ROOT))):
                json.loads(path.read_text(encoding="utf-8"))

    def test_requirement_capabilities_have_candidates(self):
        capmap = catalog_loader.load_capability_map()
        available = set()
        for item in catalog_loader.all_items():
            available.update(item.get("capabilities", []))
        compose_only = set(capmap.get("compose_only", []))
        missing = {}
        for requirement in capmap.get("requirements", []):
            for capability in requirement.get("capabilities", []):
                if capability not in available and capability not in compose_only:
                    missing.setdefault(capability, requirement["phrases"][0])
        self.assertEqual(missing, {}, f"requirement capabilities with no catalog candidate: {missing}")

    def test_install_commands_are_registry_shaped(self):
        for item in catalog_loader.all_items():
            install = item.get("install")
            if not install:
                continue
            with self.subTest(item=item["id"]):
                self.assertTrue(install.startswith("npx shadcn@latest add "), install)
                namespace = item["_library"].get("namespace")
                if namespace and namespace != "@shadcn":
                    self.assertIn(f"{namespace}/", install)
                elif not namespace and "http" not in install:
                    self.fail(f"{item['id']}: URL-registry item must install by URL: {install}")

    def test_no_embedded_source_in_catalogs(self):
        for library in catalog_loader.load_libraries():
            for item in library["catalog"]["items"]:
                self.assertNotIn("content", item, f"{item.get('id')} embeds source")
                self.assertNotIn("source_code", item, f"{item.get('id')} embeds source")

    def test_references_resolve(self):
        import re
        text = (SKILL_ROOT / "SKILL.md").read_text(encoding="utf-8")
        pattern = re.compile(r"(references/[\w-]+\.md|recipes/[\w-]+\.md|scripts/[\w_]+\.py|assets/[\w.-]+|engine/[\w-]+\.json|engine/schemas/[\w-]+\.json|engine/README\.md|libraries/README\.md|eval/[\w.-]+)")
        for match in sorted(set(pattern.findall(text))):
            with self.subTest(path=match):
                self.assertTrue((SKILL_ROOT / match).exists(), f"missing referenced path: {match}")

    def test_token_contrast_passes(self):
        themes = contrast_audit.parse_token_file(SKILL_ROOT / "assets" / "design-tokens.css")
        results = []
        for theme, tokens in themes.items():
            if not tokens:
                continue
            results.extend(contrast_audit.audit_theme(tokens, themes["base"], theme, contrast_audit.DEFAULT_PAIRS))
        failures = [r for r in results if r["status"] == "fail"]
        self.assertEqual(failures, [], f"contrast failures: {failures}")


class TestIntentExtractor(unittest.TestCase):
    def test_crm_request(self):
        intent = intent_extractor.extract(
            "Build me a beautiful CRM where salespeople can manage companies and see which accounts need attention")
        self.assertEqual(intent["domain"], "crm")
        self.assertEqual(intent["primary_entity"], "company")
        self.assertEqual(intent["primary_pattern"], "entity-list")
        self.assertEqual(intent["density"], "compact")
        record = intent["decision_record"]
        self.assertGreater(record["visual_intensity_budget"], 0)
        self.assertTrue(record["primary_action"])
        self.assertTrue(record["workflow"])

    def test_ai_request(self):
        intent = intent_extractor.extract("AI agent dashboard with runs, tokens and cost")
        self.assertEqual(intent["domain"], "ai")
        self.assertEqual(intent["primary_pattern"], "agent-console")

    def test_monitoring_request(self):
        intent = intent_extractor.extract("monitoring dashboard for services, uptime and incidents")
        self.assertEqual(intent["domain"], "operations")
        self.assertEqual(intent["primary_pattern"], "monitoring")

    def test_billing_request(self):
        intent = intent_extractor.extract("billing portal with invoices, subscription plans and payments")
        self.assertEqual(intent["primary_pattern"], "billing")

    def test_intent_mode_resolves(self):
        result = composition_engine.resolve_intent(
            "Build a CRM where salespeople manage companies", inventory=inventory("next-shadcn-app"))
        self.assertEqual(result["mode"], "intent")
        self.assertEqual(result["pattern"]["id"], "entity-list")
        self.assertEqual(result["unresolved"], [])


class TestPatterns(unittest.TestCase):
    def test_patterns_are_valid(self):
        data = composition_engine.load_patterns()
        canonical = set(catalog_loader.load_capability_map()["canonical_capabilities"])
        ids = [p["id"] for p in data["patterns"]]
        self.assertGreaterEqual(len(ids), 18)
        self.assertEqual(len(ids), len(set(ids)), "duplicate pattern ids")
        for pattern in data["patterns"]:
            for field in ("id", "title", "archetype", "density", "budget", "layers", "states"):
                self.assertIn(field, pattern, f"{pattern.get('id')} missing {field}")
            self.assertIsInstance(pattern["budget"].get("visual"), int)
            self.assertIsInstance(pattern["budget"].get("motion"), int)
            for layer, spec in pattern["layers"].items():
                self.assertIn(layer, data["layer_order"], f"{pattern['id']} unknown layer {layer}")
                for capability in spec["capabilities"]:
                    self.assertIn(capability, canonical, f"{pattern['id']}/{layer}: {capability}")
            for state in pattern["states"]:
                self.assertIn(state, data["state_library"], f"{pattern['id']} unknown state {state}")

    def test_every_recipe_has_a_pattern(self):
        known = {p["id"] for p in composition_engine.load_patterns()["patterns"]}
        self.assertGreaterEqual(len(RECIPE_NAMES), 22)
        for name in RECIPE_NAMES:
            plan = composition_engine.load_recipe(name)
            self.assertIn(plan.get("pattern"), known, f"recipe {name} references missing pattern {plan.get('pattern')}")

    def test_all_patterns_resolve(self):
        inv = inventory("next-shadcn-app")
        for pattern in composition_engine.load_patterns()["patterns"]:
            with self.subTest(pattern=pattern["id"]):
                result = composition_engine.resolve_pattern(pattern["id"], inventory=inv)
                self.assertEqual(result["unresolved"], [], f"{pattern['id']} unresolved: {result['unresolved']}")
                self.assertIsNotNone(result["composition_tree"], f"{pattern['id']} has no composition tree")
                for section in result["sections"]:
                    if section["required"]:
                        self.assertTrue(any(c.get("id") or c.get("composed") for c in section["components"]),
                                        f"{pattern['id']}/{section['slot']} empty")


class TestBudgetEngine(unittest.TestCase):
    def setUp(self):
        self.inv = inventory("next-shadcn-app")

    def test_structured_penalties_explained(self):
        result = component_selector.select(requirement="shader background effects", inventory=self.inv,
                                           context="dense-enterprise", top=10)
        self.assertTrue(result["penalties"], "expected penalties for high-intensity request in dense context")
        for penalty in result["penalties"]:
            for field in ("candidate", "penalty", "reason"):
                self.assertIn(field, penalty)
            self.assertGreater(penalty["penalty"], 0)

    def test_pattern_budget_usage_reported(self):
        result = composition_engine.resolve_pattern("analytics-overview", inventory=self.inv)
        usage = result["budget_usage"]
        self.assertIsNotNone(usage["visual_budget"])
        self.assertEqual(usage["over_visual"], False, f"analytics-overview over budget: {usage}")
        self.assertTrue(usage["top_contributors"])

    def test_dense_context_penalizes_high_intensity(self):
        result = component_selector.select(requirement="3d globe with world map", inventory=self.inv,
                                           context="dense-enterprise")
        for candidate in result["candidates"]:
            if (candidate.get("visual_intensity") or 0) > 2:
                self.assertTrue(any("over budget" in w for w in candidate["why"]),
                                f"{candidate['id']} exceeds budget but carries no penalty note")


class TestImportInference(unittest.TestCase):
    def setUp(self):
        self.inv = inventory("next-shadcn-app")

    def test_inferred_capabilities_from_imports(self):
        entity_grid = next(c for c in self.inv["existing_components"] if c["name"] == "EntityGrid")
        self.assertIn("data-table", entity_grid["inferred_capabilities"])
        self.assertIn("@tanstack/react-table", entity_grid["imports"])
        data_table = next(c for c in self.inv["existing_components"] if c["name"] == "DataTable")
        self.assertIn("data-table", data_table["inferred_capabilities"])

    def test_selector_uses_inferred_capabilities(self):
        result = component_selector.select(capabilities=["data-table", "sortable"], inventory=self.inv,
                                           context="dense-enterprise")
        self.assertEqual(result["recommendation"]["top"]["source"], "project")
        matched = {c["name"] for c in result["candidates"] if c["source"] == "project"}
        self.assertIn("EntityGrid", matched, f"EntityGrid not matched via inferred capabilities: {matched}")


class TestRareUI(unittest.TestCase):
    """Rare UI integration: specialized interaction/motion layer, budget participation, refresh safety."""

    def setUp(self):
        self.inv = inventory("next-shadcn-app")
        libs = {lib["slug"]: lib for lib in catalog_loader.load_libraries()}
        self.assertIn("rare-ui", libs, "libraries/rare-ui is missing")
        self.rare = libs["rare-ui"]
        self.profile = self.rare["profile"]
        self.catalog = self.rare["catalog"]

    def _rare_candidate(self, result, item_id):
        for candidate in result["candidates"]:
            if candidate["id"] == item_id:
                return candidate
        for rejected in result["rejected"]:
            if rejected["id"] == item_id:
                return rejected
        return None

    def test_library_profile_validates(self):
        profile = self.profile
        self.assertEqual(profile["slug"], "rare-ui")
        self.assertEqual(profile["role"], "specialized-interaction-and-motion")
        self.assertTrue(str(profile["license"]).startswith("MIT"))
        self.assertEqual(profile["refresh"]["source"], "registry-index")
        self.assertEqual(profile["refresh"]["index_url"], "https://www.rareui.com/r/registry.json")
        self.assertIn("registry:ui", profile["refresh"]["item_type_filter"])
        self.assertTrue(any("LICENSE" in source for source in profile["verified"]["sources"]))
        errors = [e for e in catalog_validate.validate(SKILL_ROOT)["errors"] if "rare-ui" in e]
        self.assertEqual(errors, [], f"rare-ui validation errors: {errors}")

    def test_catalog_validates_and_is_source_verified(self):
        self.assertEqual(self.catalog["library"], "rare-ui")
        self.assertGreaterEqual(len(self.catalog["items"]), 21)
        enriched = [item for item in self.catalog["items"] if item.get("enriched")]
        self.assertEqual(len(enriched), len(self.catalog["items"]), "every shipped item must carry curated metadata")
        for item in self.catalog["items"]:
            with self.subTest(item=item["id"]):
                for field in ("source", "install", "last_verified"):
                    self.assertTrue(item.get(field), f"{item['id']} missing {field}")
                self.assertIn("swamimalode07/rare-ui/", item["install"])
                self.assertTrue(item.get("capabilities"), "capabilities must be curated")
                self.assertTrue(item.get("best_for"), "best_for must be curated")
        prop_verified = [item for item in self.catalog["items"] if item.get("props")]
        self.assertGreaterEqual(len(prop_verified), 9, "representative components must carry verified props")

    def test_refresh_works_and_is_idempotent(self):
        cfg = self.profile["refresh"]
        index = {"items": [
            {"name": "utils", "type": "registry:lib", "title": "Utils", "description": "cn helper"},
            {"name": "animated-counter", "type": "registry:ui", "title": "Animated Counter", "description": "odometer"},
            {"name": "brand-new-widget", "type": "registry:ui", "title": "Brand New Widget", "description": "fresh item"},
        ]}
        fetched = catalog_refresh.extract_items(index, cfg)
        self.assertEqual([f["name"] for f in fetched], ["animated-counter", "brand-new-widget"],
                         "registry:lib items must not enter the component catalog")
        merged1, report1 = catalog_refresh.merge_catalog(copy.deepcopy(self.catalog), self.profile, fetched, today="2026-09-19")
        self.assertIn("brand-new-widget", report1["added"])
        self.assertEqual(report1["manual_untouched"], ["animated-counter"])
        by_name = {item["name"]: item for item in merged1["items"]}
        self.assertEqual(by_name["animated-counter"]["purpose"],
                         "A number that counts to its new value on a wheel of digits, like an odometer.",
                         "manual curation must survive refresh")
        original = {item["name"]: item for item in self.catalog["items"]}
        for name, item in original.items():
            self.assertEqual(by_name[name]["capabilities"], item["capabilities"],
                             f"{name}: manual classification must survive refresh")
        new_item = by_name["brand-new-widget"]
        self.assertFalse(new_item["manual"])
        self.assertEqual(new_item["install"], "npx shadcn@latest add swamimalode07/rare-ui/brand-new-widget")
        merged2, report2 = catalog_refresh.merge_catalog(copy.deepcopy(merged1), self.profile, fetched, today="2026-09-19")
        self.assertEqual(report2["added"], [])
        self.assertEqual({i["name"]: i for i in merged2["items"]}, {i["name"]: i for i in merged1["items"]},
                         "refresh must be idempotent")

    def test_animated_counter_resolves_for_kpi(self):
        result = component_selector.select(requirement="animated counter for revenue KPI", inventory=self.inv,
                                           context="default-saas")
        self.assertIn("animated-number", result["capabilities"])
        self.assertEqual(result["recommendation"]["top"]["id"], "rare-ui/animated-counter")

    def test_notification_bell_resolves_for_notification(self):
        result = component_selector.select(requirement="notification indicator with unread count", inventory=self.inv,
                                           context="default-saas")
        self.assertEqual(result["recommendation"]["top"]["id"], "rare-ui/notification-bell")

    def test_step_player_resolves_for_workflow(self):
        result = component_selector.select(requirement="workflow steps progress", inventory=self.inv,
                                           context="default-saas")
        self.assertEqual(result["recommendation"]["top"]["id"], "rare-ui/step-player")

    def test_github_activity_resolves_for_developer_activity(self):
        result = component_selector.select(requirement="developer activity contribution history", inventory=self.inv,
                                           context="default-saas")
        self.assertEqual(result["recommendation"]["top"]["id"], "rare-ui/github-activity")

    def test_grid_reveal_resolves_for_ai_image_generation(self):
        result = component_selector.select(requirement="image generation loading", inventory=self.inv,
                                           context="ai-product")
        self.assertIn("progressive-reveal", result["capabilities"])
        self.assertEqual(result["recommendation"]["top"]["id"], "rare-ui/grid-reveal")

    def test_fluid_orb_penalized_in_dense_crm(self):
        result = component_selector.select(requirement="AI voice assistant orb", inventory=self.inv,
                                           context="dense-enterprise", explain=True)
        candidate = self._rare_candidate(result, "rare-ui/fluid-orb")
        self.assertIsNotNone(candidate, "fluid orb should still be discoverable with its penalty attached")
        reasons = " ".join(p["reason"] for p in candidate.get("penalties", []))
        self.assertIn("visual intensity 4 over budget 2", reasons)
        self.assertIn("dense-enterprise", reasons)
        top = result["recommendation"]["top"]
        if top and top["id"] == "rare-ui/fluid-orb":
            self.assertTrue(any("exceeds the dense-enterprise visual budget" in w for w in result["warnings"]),
                            f"over-budget selection must be warned: {result['warnings']}")
        else:
            self.assertNotEqual((top or {}).get("id"), "rare-ui/fluid-orb")

    def test_gravity_letters_penalized_in_enterprise_analytics(self):
        result = component_selector.select(requirement="gravity letters decorative motion", inventory=self.inv,
                                           context="dense-enterprise", explain=True)
        candidate = self._rare_candidate(result, "rare-ui/gravity-letters")
        self.assertIsNotNone(candidate)
        if "penalties" in candidate:
            self.assertIn("over budget", " ".join(p["reason"] for p in candidate["penalties"]))
        else:
            self.assertIn("below score threshold", candidate["reason"])

    def test_existing_project_component_beats_rare_ui_duplicate(self):
        inv = {"existing_components": [
            {"name": "AnimatedCounter", "file": "src/components/AnimatedCounter.tsx", "imports": [],
             "inferred_capabilities": ["animated-number", "metric", "kpi"]},
        ]}
        result = component_selector.select(requirement="animated counter", inventory=inv, context="default-saas")
        self.assertEqual(result["recommendation"]["action"], "reuse")
        self.assertEqual(result["recommendation"]["top"]["name"], "AnimatedCounter")
        self.assertEqual(result["recommendation"]["top"]["source"], "project")
        self.assertFalse(any(c["library"] == "rare-ui" for c in result["candidates"]),
                         "Rare UI duplicate must be skipped when the project has an equivalent")

    def test_utility_items_stay_within_dense_budget(self):
        counter = self._rare_candidate(
            component_selector.select(requirement="animated counter for revenue KPI", inventory=self.inv,
                                      context="dense-enterprise"), "rare-ui/animated-counter")
        self.assertIsNotNone(counter)
        for penalty in counter.get("penalties", []):
            self.assertNotIn("over budget", penalty["reason"], f"utility item wrongly penalized: {penalty}")
        bell = component_selector.select(requirement="notification indicator", inventory=self.inv,
                                         context="dense-enterprise")
        self.assertEqual(bell["recommendation"]["top"]["id"], "rare-ui/notification-bell")

    def test_motion_budget_participates(self):
        result = component_selector.select(requirement="voice assistant orb", inventory=self.inv,
                                           context="dense-enterprise")
        self.assertEqual(result["budget"], {"visual": 2, "motion": 2})
        candidate = self._rare_candidate(result, "rare-ui/fluid-orb")
        self.assertIsNotNone(candidate)
        self.assertTrue(any("motion intensity 4 over budget 2" in p["reason"] for p in candidate.get("penalties", [])),
                        f"motion budget penalty missing: {candidate.get('penalties')}")

    def test_visual_intensity_budget_participates(self):
        result = component_selector.select(requirement="voice assistant orb", inventory=self.inv,
                                           context="dense-enterprise")
        candidate = self._rare_candidate(result, "rare-ui/fluid-orb")
        self.assertIsNotNone(candidate)
        self.assertTrue(any("visual intensity 4 over budget 2" in p["reason"] for p in candidate.get("penalties", [])),
                        f"visual budget penalty missing: {candidate.get('penalties')}")

    def test_mixing_audit_catches_rare_ui_overuse(self):
        def comp(cid, library, tags=None, visual=1, motion=1, caps=None):
            return {"id": cid, "library": library, "tags": tags or [], "visual_intensity": visual,
                    "motion_intensity": motion, "capabilities": caps or []}

        spam = [{"components": [
            comp("rare-ui/gravity-letters", "rare-ui", ["decorative"], 5, 5, ["decorative-motion"]),
            comp("rare-ui/fluid-orb", "rare-ui", ["decorative"], 4, 4, ["ambient-animation"]),
        ]}]
        violations = {v["rule"] for v in composition_engine.audit_mixing(spam)["violations"]}
        self.assertIn("rare-ui-decoration-spam", violations)
        self.assertIn("rare-ui-motion-overload", violations)

        mixed = [{"components": [
            comp("rare-ui/fluid-orb", "rare-ui", ["decorative"], 4, 4, ["ambient-animation"]),
            comp("beui/message-scroller", "beui", [], 1, 1, ["chat"]),
        ]}]
        violations = {v["rule"] for v in composition_engine.audit_mixing(mixed)["violations"]}
        self.assertIn("rare-ui-library-mixing", violations)

        utilities = [{"components": [
            comp("rare-ui/animated-counter", "rare-ui", [], 1, 2, ["animated-number"]),
            comp("beui/message-scroller", "beui", [], 1, 1, ["chat"]),
        ]}]
        violations = {v["rule"] for v in composition_engine.audit_mixing(utilities)["violations"]}
        for rule in ("rare-ui-decoration-spam", "rare-ui-motion-overload", "rare-ui-library-mixing"):
            self.assertNotIn(rule, violations, "utility Rare UI items must not trip the rare-ui mixing rules")

    def test_recipes_declare_optional_rare_ui_slots(self):
        expected = {
            "ai-agent": {"metric-accent": "rare-ui/animated-counter", "run-steps": "rare-ui/step-player",
                         "generation-state": "rare-ui/grid-reveal"},
            "developer-dashboard": {"contribution-activity": "rare-ui/github-activity"},
            "project-management": {"task-checklist": "rare-ui/task-list"},
            "admin": {"row-delete": "rare-ui/delete-button"},
            "file-manager": {"folder-accent": "rare-ui/folder-component"},
            "analytics": {"metric-accent": "rare-ui/animated-counter"},
        }
        for recipe, slots in expected.items():
            with self.subTest(recipe=recipe):
                result = composition_engine.resolve(recipe, inventory=self.inv)
                by_slot = {section["slot"]: section for section in result["sections"]}
                for slot, resolved_id in slots.items():
                    self.assertIn(slot, by_slot, f"{recipe} missing optional slot {slot}")
                    self.assertFalse(by_slot[slot]["required"], f"{recipe}:{slot} must stay optional")
                    self.assertIsNotNone(by_slot[slot]["resolved"], f"{recipe}:{slot} unresolved")
                    self.assertEqual(by_slot[slot]["resolved"]["id"], resolved_id)

    def test_anti_patterns_documented(self):
        issues = json.loads((SKILL_ROOT / "engine" / "qa-issues.json").read_text(encoding="utf-8"))
        ids = {a["id"] for a in issues.get("rare_ui_anti_patterns", [])}
        self.assertEqual(ids, {"RARE_UI_DECORATION_SPAM", "RARE_UI_SIDEBAR_REPLACEMENT", "RARE_UI_MOTION_OVERLOAD",
                               "RARE_UI_ANALYTICS_NOISE", "RARE_UI_LIBRARY_MIXING", "RARE_UI_COMPONENT_DUPLICATION"})
        mixing = composition_engine.load_mixing_rules()
        rule_ids = {rule["id"] for rule in mixing.get("rules", [])}
        for rule in ("rare-ui-decoration-spam", "rare-ui-motion-overload", "rare-ui-library-mixing"):
            self.assertIn(rule, rule_ids)
        self.assertIn("rare-ui", mixing["layers"].get("interaction-motion", {}).get("libraries", []))
        rules_md = (SKILL_ROOT / "libraries" / "rare-ui" / "rules.md").read_text(encoding="utf-8")
        for anti_pattern in ids:
            self.assertIn(anti_pattern, rules_md)


class TestOxygenUI(unittest.TestCase):
    """Oxygen UI integration: domain gate, live registry, tier routing, budgets, recipes."""

    def setUp(self):
        self.inv = inventory("next-shadcn-app")
        libs = {lib["slug"]: lib for lib in catalog_loader.load_libraries()}
        self.assertIn("oxygen-ui", libs, "libraries/oxygen-ui is missing")
        self.oxy = libs["oxygen-ui"]
        self.profile = self.oxy["profile"]
        self.catalog = self.oxy["catalog"]

    def test_profile_validates(self):
        profile = self.profile
        self.assertEqual(profile["slug"], "oxygen-ui")
        self.assertEqual(profile["role"], "web3-solana-product-layer")
        self.assertIn("web3", profile["domain"])
        self.assertIn("solana", profile["domain"])
        self.assertTrue(str(profile["license"]).startswith("NOASSERTION"))
        self.assertIn("verify", str(profile["license"]).lower())
        self.assertEqual(profile["refresh"]["index_url"], "https://www.oxygenui.xyz/r/registry.json")
        self.assertEqual(profile["refresh"]["item_type_filter"], "^registry:ui$")
        sources = " ".join(profile["verified"]["sources"])
        self.assertIn("oxygenui.xyz/components", sources)
        errors = [e for e in catalog_validate.validate(SKILL_ROOT)["errors"] if "oxygen-ui" in e]
        self.assertEqual(errors, [], f"oxygen-ui validation errors: {errors}")

    def test_live_catalog_discovery(self):
        items = self.catalog["items"]
        self.assertEqual(len(items), 72, "live registry exposed 72 registry:ui items at verification time")
        names = {item["name"] for item in items}
        self.assertIn("solana-wallet-card", names)
        self.assertIn("crypto-wallet-dashboard", names)
        for not_distributable in ("balance-display", "slippage-selector", "wallet-connect-button"):
            self.assertNotIn(not_distributable, names, "page-listed but 404 at /r/<name>.json: must not be indexed")
        self.assertIn("diverge", self.profile["refresh"]["notes"])

    def test_refresh_is_idempotent(self):
        fetched = [
            {"name": item["name"], "title": item["title"], "description": item["purpose"],
             "dependencies": item.get("dependencies", []), "registry_dependencies": item.get("registry_dependencies", [])}
            for item in self.catalog["items"]
        ]
        fetched.append({"name": "new-widget", "title": "New Widget", "description": "fresh from registry",
                        "dependencies": [], "registry_dependencies": []})
        merged1, report1 = catalog_refresh.merge_catalog(copy.deepcopy(self.catalog), self.profile, fetched, today="2026-09-19")
        self.assertEqual(report1["added"], ["new-widget"])
        self.assertEqual(len(report1["manual_untouched"]), 72)
        by_name = {item["name"]: item for item in merged1["items"]}
        self.assertEqual(by_name["solana-wallet-card"]["capabilities"],
                         next(i for i in self.catalog["items"] if i["name"] == "solana-wallet-card")["capabilities"])
        merged2, report2 = catalog_refresh.merge_catalog(copy.deepcopy(merged1), self.profile, fetched, today="2026-09-19")
        self.assertEqual(report2["added"], [])
        self.assertEqual({i["name"]: i for i in merged2["items"]}, {i["name"]: i for i in merged1["items"]})

    def test_category_and_tier_mapping(self):
        valid_categories = set(self.profile["component_categories"])
        tiers = {}
        for item in self.catalog["items"]:
            with self.subTest(item=item["id"]):
                self.assertIn(item["category"], valid_categories)
                item_tiers = [t for t in item.get("tags", []) if t.startswith("tier:")]
                self.assertEqual(len(item_tiers), 1, "every item must carry exactly one tier tag")
                tiers[item_tiers[0]] = tiers.get(item_tiers[0], 0) + 1
                if item_tiers[0] in ("tier:web3", "tier:trading"):
                    self.assertTrue({"domain:web3", "domain:solana", "domain:trading"} & set(item.get("tags", [])),
                                    "web3/trading items need domain tags for the gate")
        self.assertEqual(sum(tiers.values()), 72)
        for tier in ("tier:generic", "tier:financial", "tier:web3", "tier:trading"):
            self.assertGreater(tiers.get(tier, 0), 0, f"{tier} must be represented")

    def test_wallet_query(self):
        result = component_selector.select(requirement="solana wallet dashboard", inventory=self.inv,
                                           context="default-saas", top=5)
        self.assertEqual(result["recommendation"]["top"]["id"], "oxygen-ui/solana-wallet-card")

    def test_swap_query(self):
        result = component_selector.select(requirement="swap screen with slippage and route summary", inventory=self.inv,
                                           context="default-saas", top=5)
        self.assertEqual(result["recommendation"]["top"]["id"], "oxygen-ui/crypto-swap-box")
        self.assertIn("trading", result["domains"])

    def test_order_book_query(self):
        result = component_selector.select(requirement="trading terminal with order book and order form",
                                           inventory=self.inv, context="default-saas", top=8)
        ids = [c["id"] for c in result["candidates"]]
        self.assertIn("oxygen-ui/order-book", ids, f"order book missing: {ids}")

    def test_portfolio_query(self):
        result = component_selector.select(requirement="crypto portfolio with wallet balances", inventory=self.inv,
                                           context="default-saas", top=5)
        top = result["recommendation"]["top"]
        self.assertEqual(result["recommendation"]["action"], "retrieve")
        self.assertTrue(top["id"].startswith("oxygen-ui/"), top)
        self.assertTrue({"web3", "crypto", "financial"} & set(result["domains"]))

    def test_transaction_query(self):
        result = component_selector.select(requirement="solana transaction history table", inventory=self.inv,
                                           context="default-saas", top=5)
        self.assertEqual(result["recommendation"]["top"]["id"], "oxygen-ui/txn-table")

    def test_price_chart_query(self):
        result = component_selector.select(requirement="token price chart", inventory=self.inv,
                                           context="default-saas", top=8)
        self.assertTrue(any(c["library"] == "oxygen-ui" and "price-chart" in c["capabilities"]
                            for c in result["candidates"]), "no oxygen price chart candidate")

    def test_network_status_query(self):
        result = component_selector.select(requirement="network status", inventory=self.inv,
                                           context="default-saas", top=6)
        self.assertIn("network-status", result["capabilities"])
        self.assertEqual(result["recommendation"]["action"], "compose")
        self.assertTrue(any("composed pattern" in w for w in result["warnings"]))

    def test_project_first_duplicate_precedence(self):
        inv = {"existing_components": [
            {"name": "WalletCard", "file": "src/components/WalletCard.tsx", "imports": [],
             "inferred_capabilities": ["wallet-card", "balance-display"]},
        ]}
        result = component_selector.select(requirement="solana wallet dashboard", inventory=inv,
                                           context="default-saas", top=8)
        self.assertEqual(result["recommendation"]["action"], "reuse")
        self.assertEqual(result["recommendation"]["top"]["source"], "project")
        self.assertEqual(result["recommendation"]["top"]["name"], "WalletCard")

    def test_domain_gate_detects_crypto(self):
        result = component_selector.select(requirement="crypto portfolio dashboard", inventory=self.inv,
                                           context="default-saas", top=3)
        self.assertTrue({"web3", "crypto"} & set(result["domains"]), result["domains"])
        for candidate in result["candidates"]:
            if candidate["library"] == "oxygen-ui":
                self.assertFalse(any("domain gate" in p["reason"] for p in candidate.get("penalties", [])),
                                 candidate["id"])

    def test_generic_crm_does_not_select_solana_components(self):
        result = component_selector.select(requirement="CRM company list with owner and pipeline", inventory=self.inv,
                                           context="dense-enterprise", top=12, explain=True)
        self.assertNotEqual((result["recommendation"]["top"] or {}).get("library"), "oxygen-ui")
        for candidate in result["candidates"]:
            if candidate["library"] != "oxygen-ui":
                continue
            tags = candidate.get("tags") or []
            if {"tier:web3", "tier:trading"} & set(tags):
                self.assertTrue(any("domain gate" in p["reason"] for p in candidate.get("penalties", [])),
                                f"{candidate['id']} surfaced without a domain-gate penalty")

    def test_web3_dashboard_elevates_oxygen(self):
        result = component_selector.select(requirement="crypto portfolio with wallet balances", inventory=self.inv,
                                           context="default-saas", top=5)
        self.assertIn("oxygen-ui", {c["library"] for c in result["candidates"][:2]})
        for candidate in result["candidates"]:
            if candidate["library"] == "oxygen-ui":
                self.assertFalse(any("domain gate" in p["reason"] for p in candidate.get("penalties", [])),
                                 candidate["id"])

    def test_mixing_budgets(self):
        plan = composition_engine.resolve("crypto-dashboard", inventory=self.inv)
        audit = plan["mixing_audit"]
        self.assertEqual(audit["domain_layers"], ["oxygen-ui"])
        self.assertEqual([v for v in audit["violations"] if v["rule"] == "single-domain-layer"], [])
        self.assertIsNotNone(plan["budget_usage"])
        self.assertIn("over_motion", plan["budget_usage"])

    def test_visual_intensity_budget(self):
        result = component_selector.select(requirement="trading terminal with order book and order form",
                                           inventory=self.inv, context="dense-enterprise", top=6)
        candidate = next((c for c in result["candidates"] if c["id"] == "oxygen-ui/crypto-trading-terminal"), None)
        self.assertIsNotNone(candidate)
        self.assertTrue(any("visual intensity 3 over budget 2" in p["reason"] for p in candidate["penalties"]),
                        candidate["penalties"])

    def test_motion_budget(self):
        result = component_selector.select(requirement="trading terminal with order book and order form",
                                           inventory=self.inv, context="dense-enterprise", top=6)
        candidate = next((c for c in result["candidates"] if c["id"] == "oxygen-ui/crypto-trading-terminal"), None)
        self.assertIsNotNone(candidate)
        self.assertTrue(any("motion intensity 4 over budget 2" in p["reason"] for p in candidate["penalties"]),
                        candidate["penalties"])

    def test_recipe_resolution(self):
        for name in ("crypto-dashboard", "solana-wallet", "portfolio-dashboard", "token-dashboard", "swap-interface",
                     "trading-dashboard", "transaction-monitor", "blockchain-explorer", "defi-dashboard"):
            with self.subTest(recipe=name):
                result = composition_engine.resolve(name, inventory=self.inv)
                self.assertEqual(result["unresolved_slots"], [])
                self.assertIn(result["domain"], ("web3", "trading"))
                oxygen = [s["resolved"] for s in result["sections"]
                          if s["resolved"] and s["resolved"].get("library") == "oxygen-ui"]
                self.assertTrue(oxygen, f"{name} resolved no Oxygen UI components")

    def test_catalog_source_rules(self):
        for item in self.catalog["items"]:
            with self.subTest(item=item["id"]):
                self.assertNotIn("content", item)
                self.assertNotIn("source_code", item)
                self.assertIn("https://www.oxygenui.xyz/r/", item["install"])
                self.assertIn(item["name"], item["install"])
                self.assertTrue(item.get("best_for"), "adaptation metadata missing")
                self.assertTrue(item.get("avoid_for"), "adaptation boundaries missing")
                self.assertTrue(item.get("accessibility"), "a11y note missing")

    def test_live_installation_identifier(self):
        import urllib.error
        import urllib.request
        url = "https://www.oxygenui.xyz/r/solana-wallet-card.json"
        try:
            net_guard.assert_allowed(url)
            request = urllib.request.Request(url, headers={"User-Agent": "dashboard-design-tests/1.0"})
            with urllib.request.urlopen(request, timeout=15) as response:
                payload = json.loads(response.read().decode("utf-8-sig"))
        except Exception as exc:  # noqa: BLE001 - offline runs must skip, not fail
            self.skipTest(f"network unavailable: {type(exc).__name__}")
        self.assertEqual(payload.get("name"), "solana-wallet-card")
        self.assertEqual(payload.get("type"), "registry:ui")


class TestTinyPromptExpansion(unittest.TestCase):
    def test_tiny_prompts_expand_fully(self):
        for prompt in ("Build a CRM dashboard.", "Build AI agent monitoring.", "Build crypto portfolio.", "Build analytics."):
            spec = prompt_expander.expand(prompt)
            with self.subTest(prompt=prompt):
                self.assertGreaterEqual(len(spec["likely_components"]), 3)
                self.assertEqual(len(spec["primary_questions"]), 3)
                self.assertGreaterEqual(len(spec["state_requirements"]), 5)
                self.assertGreaterEqual(len(spec["story"]), 4)
                self.assertTrue(spec["assumptions"])
                for key in ("domain", "entity", "pattern", "visual_character", "density", "states", "responsive"):
                    self.assertIn(key, spec["confidence"])
                self.assertIn("id", spec["visual_character"])
                self.assertIn(spec["domain"], {"crm", "analytics", "ai", "crypto", "financial", "operations", "generic"})

    def test_visual_character_routing(self):
        self.assertEqual(prompt_expander.expand("Build crypto portfolio.")["visual_character"]["id"], "CRYPTO_TERMINAL")
        self.assertEqual(prompt_expander.expand("Build a dashboard for my AI agents.")["visual_character"]["id"], "MODERN_AI")
        self.assertEqual(prompt_expander.expand("Build a CRM for a sales team.")["visual_character"]["id"], "PRECISION_ENTERPRISE")

    def test_eval_minimal_prompts_match_expected_patterns(self):
        prompts = json.loads((SKILL_ROOT / "eval" / "prompts.json").read_text(encoding="utf-8"))["prompts"]
        minimal = [entry for entry in prompts if entry["id"].startswith("tiny-")]
        self.assertEqual(len(minimal), 6)
        for entry in minimal:
            with self.subTest(prompt=entry["id"]):
                spec = prompt_expander.expand(entry["prompt"])
                self.assertEqual(spec["pattern"], entry["expected_pattern"])


class TestBlueprintEngine(unittest.TestCase):
    def test_every_pattern_maps_to_structure_and_story(self):
        patterns = composition_engine.load_patterns()["patterns"]
        structures = json.loads((SKILL_ROOT / "engine" / "blueprint.json").read_text(encoding="utf-8"))["structures"]
        stories = json.loads((SKILL_ROOT / "engine" / "stories.json").read_text(encoding="utf-8"))["pattern_stories"]
        for pattern in patterns:
            with self.subTest(pattern=pattern["id"]):
                self.assertIn(blueprint_engine.structure_for(pattern["id"]), structures)
                self.assertTrue(stories.get(pattern["id"]), "every pattern needs an information story")

    def test_regions_are_complete(self):
        for prompt in ("Build crypto portfolio.", "Build a CRM dashboard.", "Build an API monitoring dashboard."):
            plan = blueprint_engine.blueprint(request=prompt)
            with self.subTest(prompt=prompt):
                for region in plan["regions"]:
                    for field in ("region", "purpose", "visual_weight", "grid_span", "density", "priority", "responsive"):
                        self.assertIn(field, region)
                    self.assertIn("390", region["responsive"])
                self.assertTrue(plan["story"])

    def test_high_priority_survives_mobile(self):
        for pattern in [p["id"] for p in composition_engine.load_patterns()["patterns"]]:
            plan = blueprint_engine.blueprint(pattern=pattern)
            for region in plan["regions"]:
                if region["priority"] == "high":
                    self.assertIn("visible", region["responsive"]["390"], f"{pattern}:{region['region']}")

    def test_audit_flags_generic_structure(self):
        bad = {"regions": [
            {"region": "insight-band", "purpose": "metrics", "visual_weight": "low", "grid_span": "full",
             "density": "medium", "priority": "medium"},
        ]}
        ids = {finding["id"] for finding in blueprint_engine.audit_structure(bad)}
        self.assertIn("EQUAL_WEIGHT", ids)
        self.assertIn("KPI_ROW_DEFAULT", ids)

    def test_card_necessity_audit(self):
        repeated = [{"name": f"card{i}", "anatomy": "title+value+delta", "content_units": 3} for i in range(4)]
        ids = {finding["id"] for finding in blueprint_engine.audit_cards(repeated, region_count=4)}
        self.assertIn("REPEATED_CARD_ANATOMY", ids)
        metric_cards = [{"name": f"m{i}", "anatomy": f"unique{i}", "content_units": 1} for i in range(5)]
        ids = {finding["id"] for finding in blueprint_engine.audit_cards(metric_cards, region_count=5)}
        self.assertIn("KPI_ROW_DEFAULT", ids)
        self.assertIn("CARD_SOUP", ids)
        good = [{"name": "balance", "anatomy": "hero metric + chart", "content_units": 6},
                {"name": "positions", "anatomy": "table", "content_units": 20}]
        self.assertEqual(blueprint_engine.audit_cards(good, region_count=5), [])

    def test_blueprints_are_not_default_kpi_pages(self):
        for prompt in ("Build a CRM dashboard.", "Build crypto portfolio.", "Build analytics."):
            plan = blueprint_engine.blueprint(request=prompt)
            region_ids = [region["region"] for region in plan["regions"]]
            with self.subTest(prompt=prompt):
                self.assertTrue({"primary-surface", "search"} & set(region_ids))
                self.assertNotIn("KPI_ROW_DEFAULT", {finding["id"] for finding in plan["findings"]})

    def test_structures_have_work_surfaces(self):
        structures = json.loads((SKILL_ROOT / "engine" / "blueprint.json").read_text(encoding="utf-8"))["structures"]
        for name, structure in structures.items():
            region_ids = [region["region"] for region in structure["regions"]]
            with self.subTest(structure=name):
                self.assertTrue({"primary-surface", "search"} & set(region_ids),
                                f"{name} has no primary work surface")


class TestResponsiveIntelligence(unittest.TestCase):
    def test_patterns_have_full_breakpoints(self):
        for pattern in composition_engine.load_patterns()["patterns"]:
            with self.subTest(pattern=pattern["id"]):
                keys = set((pattern.get("responsive") or {}).keys())
                self.assertTrue({"768", "390"} <= keys, f"{pattern['id']} missing mobile breakpoints")

    def test_regions_define_mobile_behavior(self):
        for pattern in [p["id"] for p in composition_engine.load_patterns()["patterns"]]:
            plan = blueprint_engine.blueprint(pattern=pattern)
            for region in plan["regions"]:
                with self.subTest(pattern=pattern, region=region["region"]):
                    mapping = region["responsive"]
                    self.assertIn("390", mapping)
                    self.assertIn("768", mapping)


class TestAntiGeneric(unittest.TestCase):
    def test_rule_catalog_is_complete(self):
        anti = json.loads((SKILL_ROOT / "engine" / "anti-generic.json").read_text(encoding="utf-8"))
        ids = {issue["id"] for issue in anti["issues"]}
        required = {"KPI_ROW_DEFAULT", "REPEATED_CARD_ANATOMY", "CARD_SOUP", "EQUAL_WEIGHT", "GRADIENT_ABUSE",
                    "GIANT_RADIUS", "ICON_SQUARE_SPAM", "CENTERED_EVERYTHING", "UNIFORM_TYPE_WEIGHT",
                    "MEANINGLESS_TINY_CHARTS", "RANDOM_BADGES", "OVERSIZED_TITLE", "FAKE_DATA", "DECORATIVE_MOTION",
                    "CARD_IN_CARD", "HUGE_ROWS", "GLASS_EVERYWHERE", "UNIFORM_GRID", "SECTION_CONTAINER_SPAM"}
        self.assertEqual(required - ids, set())
        for issue in anti["issues"]:
            self.assertTrue(issue["recovery"], issue["id"])
        self.assertGreaterEqual(len(anti["recovery_playbook"]), 5)
        self.assertTrue(anti["kpi_row_justification"]["justified_when"])
        self.assertTrue(anti["kpi_row_justification"]["not_justified_when"])

    def test_recovery_is_structural_not_decorative(self):
        anti = json.loads((SKILL_ROOT / "engine" / "anti-generic.json").read_text(encoding="utf-8"))
        for issue in anti["issues"]:
            with self.subTest(issue=issue["id"]):
                for fix in issue["recovery"]:
                    self.assertFalse(fix.lower().lstrip().startswith("add "), f"{issue['id']} recovery suggests decoration")


class TestLibraryMinimization(unittest.TestCase):
    def test_multiple_effect_libraries_flagged(self):
        sections = [{"components": [
            {"id": "beui/message-scroller", "library": "beui", "visual_intensity": 1, "motion_intensity": 1, "capabilities": ["chat"]},
            {"id": "aceternity/spotlight", "library": "aceternity", "visual_intensity": 3, "motion_intensity": 3, "capabilities": ["spotlight"]},
            {"id": "react-bits/text", "library": "react-bits", "visual_intensity": 3, "motion_intensity": 4, "capabilities": ["text-animation"]},
        ]}]
        rules = {v["rule"] for v in composition_engine.audit_mixing(sections)["violations"]}
        self.assertIn("single-effect-layer", rules)

    def test_domain_plus_utility_accents_stays_valid(self):
        sections = [{"components": [
            {"id": "oxygen-ui/solana-wallet-card", "library": "oxygen-ui", "tags": ["tier:web3"], "visual_intensity": 3, "motion_intensity": 3, "capabilities": ["wallet-card"]},
            {"id": "rare-ui/animated-counter", "library": "rare-ui", "visual_intensity": 1, "motion_intensity": 2, "capabilities": ["animated-number"]},
            {"id": "shadcn/card", "library": "shadcn", "visual_intensity": 0, "motion_intensity": 0, "capabilities": ["container"]},
        ]}]
        audit = composition_engine.audit_mixing(sections)
        self.assertEqual(audit["violations"], [])
        self.assertEqual(audit["domain_layers"], ["oxygen-ui"])
        self.assertEqual(audit["interaction_motion"], ["rare-ui"])


class TestReferenceMode(unittest.TestCase):
    def test_reference_analysis_is_structural(self):
        data = json.loads((SKILL_ROOT / "engine" / "reference-analysis.json").read_text(encoding="utf-8"))
        structural = {"silhouette", "regions", "grid_ratios", "visual_hierarchy", "surface_hierarchy",
                      "spacing_rhythm", "typography_behavior", "density", "focal_point", "chart_architecture",
                      "table_density", "contextual_panels", "interaction_affordances", "restraint", "accent_usage"}
        self.assertTrue(structural <= set(data["fields"]))
        self.assertGreaterEqual(len(data["fields"]), 15)
        self.assertIn("do_not_copy", data["fields"])
        self.assertTrue(data["rules"])
        guide = (SKILL_ROOT / "references" / "design-intelligence.md").read_text(encoding="utf-8")
        self.assertIn("engine/reference-analysis.json", guide)


CATEGORY_MD_FIXTURE = """# Dashboard components

> Build robust admin panels.

200 components available.

- [Portfolio Overview](https://21st.dev/@alpha/components/portfolio-overview.md) - by Alpha
- [Execution Timeline](https://21st.dev/@beta/components/agentops/execution-timeline.md) — by Beta
- [Stats Bento](https://21st.dev/@alpha/components/stats-bento.md) - by Alpha
- [Dense Table](https://21st.dev/@gamma/components/dense-table.md) — by Gamma
"""

COMPONENT_MD_FIXTURE = """# Area Chart

> small area chart

- Author: [REAVIZ](https://21st.dev/@reaviz)
- Library: [REAVIZ](https://21st.dev/@reaviz/library/reaviz)
- License: unknown
- npm dependencies: reaviz, framer-motion
- Live preview: https://21st.dev/@reaviz/components/area-chart-1

## Install

```bash
npx shadcn@latest add "https://21st.dev/r/reaviz/area-chart-1?api_key=$API_KEY_21ST"
```
"""


def _fake_opener(routes):
    def opener(url, headers=None, timeout=None):
        for pattern, response in routes.items():
            if pattern in url:
                return response
        return 404, "not found"
    return opener


def _candidate(name="Execution Timeline", author="beta", slug="execution-timeline", **overrides):
    candidate = {
        "provider": "21st-dev",
        "provider_item_id": f"{author}/{slug}",
        "author": author,
        "slug": slug,
        "name": name,
        "description": "dense execution timeline for agent runs",
        "type": "component",
        "capabilities": ["agent-activity", "timeline"],
        "tags": ["timeline"],
        "source_available": True,
        "demo_available": True,
        "preview_url": f"https://21st.dev/@{author}/components/{slug}",
        "install_ref": f"https://21st.dev/r/{author}/{slug}",
        "dependencies": ["motion"],
        "registry_dependencies": ["utils"],
        "access": "public",
        "quality_status": "unreviewed",
        "retrieved_at": "2026-09-19T00:00:00+00:00",
    }
    candidate.update(overrides)
    return candidate


class TestProvider21st(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def test_provider_profile_validates(self):
        providers = provider_loader.load_providers()
        self.assertIn("21st-dev", [p["slug"] for p in providers])
        self.assertTrue(all(p["profile"].get("verified_at") for p in providers))
        profile = providers[0]["profile"]
        self.assertEqual(profile["type"], "dynamic-marketplace")
        self.assertIn("live-component-discovery", profile["roles"])
        self.assertEqual(len(profile["retrieval_methods"]), 4)
        outcome = provider_loader.validate_provider(profile)
        self.assertEqual(outcome["errors"], [])
        validation = catalog_validate.validate(SKILL_ROOT)
        provider_errors = [e for e in validation["errors"] if "providers/" in e]
        self.assertEqual(provider_errors, [], provider_errors)
        self.assertGreaterEqual(validation["stats"]["providers"], 1)

    def test_cli_detection(self):
        found = provider_21st.detect_cli(which=lambda name: f"/usr/bin/{name}" if name == "21st" else None)
        self.assertTrue(found["available"])
        self.assertEqual(found["via"], "bin")
        only_npx = provider_21st.detect_cli(which=lambda name: "/usr/bin/npx" if name == "npx" else None)
        self.assertTrue(only_npx["available"])
        self.assertEqual(only_npx["via"], "npx")
        self.assertIn("@21st-dev/cli", " ".join(only_npx["command"]))
        missing = provider_21st.detect_cli(which=lambda name: None)
        self.assertFalse(missing["available"])

    def test_provider_unavailable_fallback(self):
        state = provider_21st.provider_state(which=lambda name: None, env={},
                                             session_path=self.tmp.name + "/missing.json")
        self.assertFalse(state["authenticated"])
        self.assertFalse(state["retrieval"])
        self.assertFalse(state["ai_generation"])
        self.assertTrue(state["methods"]["public_markdown"]["available"])
        with self.assertRaises(provider_21st.ProviderError) as ctx:
            provider_21st.search("zzz no category term here", state=state, env={}, use_cache=False)
        self.assertEqual(ctx.exception.code, "unauthenticated")

    def test_auth_state_env(self):
        state = provider_21st.detect_auth(env={"TWENTYFIRST_TOKEN": "21st_sk_secret"}, cli={"available": False})
        self.assertTrue(state["authenticated"])
        self.assertEqual(state["method"], "env")
        self.assertEqual(state["key_name"], "TWENTYFIRST_TOKEN")
        self.assertNotIn("21st_sk_secret", json.dumps(state))
        alt = provider_21st.detect_auth(env={"API_KEY_21ST": "21st_sk_other"}, cli={"available": False})
        self.assertEqual(alt["key_name"], "API_KEY_21ST")

    def test_auth_state_login_session(self):
        session = Path(self.tmp.name) / "auth.json"
        session.write_text(json.dumps({"token": "x"}), encoding="utf-8")
        state = provider_21st.detect_auth(env={}, session_path=str(session), cli={"available": False})
        self.assertTrue(state["authenticated"])
        self.assertEqual(state["method"], "login-session")

    def test_auth_state_cli_whoami(self):
        cli = {"available": True, "command": ["21st"], "via": "bin"}
        signed_out = provider_21st.detect_auth(
            env={}, session_path=self.tmp.name + "/missing.json", cli=cli,
            runner=lambda args: {"code": 0, "stdout": "Not logged in. Run `21st login`, or set TWENTYFIRST_TOKEN.",
                                 "stderr": ""})
        self.assertFalse(signed_out["authenticated"])
        signed_in = provider_21st.detect_auth(
            env={}, session_path=self.tmp.name + "/missing.json", cli=cli,
            runner=lambda args: {"code": 0, "stdout": "Signed in as dev@example.com (Builder)", "stderr": ""})
        self.assertTrue(signed_in["authenticated"])
        self.assertEqual(signed_in["user"], "dev@example.com")

    def test_usage_parsing(self):
        payload = provider_21st.parse_usage('{"plan":"builder","requestsRemaining":3,"aiGenerationEnabled":false}')
        self.assertEqual(payload["plan"], "builder")
        self.assertEqual(payload["requests_remaining"], 3)
        self.assertFalse(payload["ai_generation_enabled"])
        text = provider_21st.parse_usage("Plan: free\n2 retrievals remaining\nAI: disabled")
        self.assertEqual(text["requests_remaining"], 2)
        self.assertFalse(text["ai_generation_enabled"])

    def test_usage_unknown_is_unavailable(self):
        state = provider_21st.provider_state(env={"TWENTYFIRST_TOKEN": "x"}, which=lambda name: None,
                                             session_path=self.tmp.name + "/missing.json")
        self.assertFalse(state["ai_generation"])
        self.assertFalse(state["quota"]["available"])

    def test_search_result_normalization(self):
        raw = {"id": 143, "name": "Execution Timeline", "slug": "execution-timeline", "username": "beta",
               "description": "agent runs", "tags": ["timeline", "ai-chat"], "preview_url": "https://x",
               "install_ref": "https://21st.dev/r/beta/execution-timeline", "visibility": "public"}
        item = provider_21st.normalize_result(raw, "cli")
        self.assertEqual(item["provider"], "21st-dev")
        self.assertEqual(item["provider_item_id"], 143)
        self.assertEqual(item["author"], "beta")
        self.assertEqual(item["type"], "component")
        self.assertIn("agent-activity", item["capabilities"])
        self.assertEqual(item["dependencies"], [])
        self.assertEqual(item["quality_status"], "unreviewed")
        self.assertEqual(item["method"], "cli")
        self.assertIsNotNone(item["retrieved_at"])

    def test_component_type_mapping(self):
        self.assertEqual(provider_21st.normalize_result({"type": "c", "name": "X"}, "cli")["type"], "component")
        self.assertIsNone(provider_21st.normalize_result({"type": "theme", "name": "Dark"}, "cli")["visual_intensity"])
        self.assertEqual(provider_21st.normalize_result({"name": "T", "type": "template"}, "rest")["type"], "template")

    def test_public_category_parsing(self):
        entries = provider_21st._parse_category_markdown(CATEGORY_MD_FIXTURE)
        self.assertEqual(len(entries), 4)
        self.assertEqual(entries[0]["author"], "alpha")
        self.assertEqual(entries[0]["slug"], "portfolio-overview")
        self.assertEqual(entries[1]["library"], "agentops")
        self.assertEqual(entries[1]["byline"], "Beta")

    def test_component_markdown_parsing(self):
        metadata = provider_21st._parse_component_markdown(COMPONENT_MD_FIXTURE, "reaviz", "area-chart-1")
        self.assertEqual(metadata["name"], "Area Chart")
        self.assertEqual(metadata["license"], "unknown")
        self.assertEqual(metadata["dependencies"], ["reaviz", "framer-motion"])
        self.assertIn("https://21st.dev/r/reaviz/area-chart-1", metadata["install_ref"])

    def test_public_browse_and_fetch(self):
        opener = _fake_opener({"/community/components/s/dashboard.md": (200, CATEGORY_MD_FIXTURE),
                               "/@reaviz/components/area-chart-1.md": (200, COMPONENT_MD_FIXTURE)})
        browse = provider_21st.browse_public("dashboard", opener=opener, cache_root=self.tmp.name, use_cache=False)
        self.assertEqual(browse["method"], "public-markdown")
        self.assertEqual(len(browse["results"]), 4)
        fetched = provider_21st.fetch_component_markdown("reaviz", "area-chart-1", opener=opener,
                                                         cache_root=self.tmp.name)
        self.assertEqual(fetched["metadata"]["author"], "reaviz")

    def test_search_public_fallback(self):
        opener = _fake_opener({"/community/components/s/dashboard.md": (200, CATEGORY_MD_FIXTURE)})
        state = provider_21st.provider_state(which=lambda name: None, env={}, session_path=self.tmp.name + "/missing.json")
        payload = provider_21st.search("dashboard components", state=state, opener=opener, use_cache=False)
        self.assertEqual(payload["method"], "public-markdown")
        self.assertGreaterEqual(len(payload["results"]), 1)
        self.assertIn("metadata only", payload.get("notes", ""))

    def test_search_authenticated_uses_cli_and_caches(self):
        cli = {"available": True, "command": ["21st"], "via": "bin"}
        captured = {}

        def runner(args):
            captured["args"] = args
            return {"code": 0, "stdout": json.dumps({"results": [
                {"id": 1, "name": "Execution Timeline", "slug": "execution-timeline", "username": "beta",
                 "tags": ["timeline"], "install_ref": "https://21st.dev/r/beta/execution-timeline"}]}), "stderr": ""}

        state = {"available": True, "authenticated": True, "retrieval": True,
                 "methods": {"cli": {"available": True}, "rest": {"available": True}},
                 "cli": cli}
        payload = provider_21st.search("execution timeline", state=state, runner=runner, cache_root=self.tmp.name,
                                       use_cache=True, item_type="c")
        self.assertEqual(payload["method"], "cli")
        self.assertIn("--json", captured["args"])
        self.assertIn("c", captured["args"])
        cached = provider_21st.search("execution timeline", state=state, runner=runner, cache_root=self.tmp.name,
                                      use_cache=True, item_type="c")
        self.assertEqual(cached["method"], "cache")

    def test_cache_expiration_and_prune(self):
        root = Path(self.tmp.name) / "cache"
        provider_21st.cache_put("search_results", "q1", [{"a": 1}], root=root, now=datetime(2026, 9, 19, 12, 0, tzinfo=timezone.utc))
        hit = provider_21st.cache_get("search_results", "q1", root=root, now=datetime(2026, 9, 19, 12, 10, tzinfo=timezone.utc))
        self.assertIsNotNone(hit)
        miss = provider_21st.cache_get("search_results", "q1", root=root, now=datetime(2026, 9, 19, 13, 0, tzinfo=timezone.utc))
        self.assertIsNone(miss)
        provider_21st.cache_put("item_metadata", "i1", {"x": 1}, root=root, now=datetime(2026, 9, 19, 12, 0, tzinfo=timezone.utc))
        provider_21st.cache_put("component_source", "s1", {"code": "x"}, root=root, now=datetime(2026, 9, 19, 12, 0, tzinfo=timezone.utc))
        removed = provider_21st.cache_prune(root=root, now=datetime(2026, 9, 21, 12, 0, tzinfo=timezone.utc))
        self.assertGreaterEqual(removed, 1)

    def test_install_command(self):
        command = provider_21st.install_command("reaviz", "area-chart-1")
        self.assertIn('npx shadcn@latest add "https://21st.dev/r/reaviz/area-chart-1"', command["primary"])
        self.assertIn("$API_KEY_21ST", command["keyed"])
        self.assertIn("21st-dev/cli", command["cli"])
        self.assertNotIn("21st_sk_", json.dumps(command))

    def test_mcp_detection(self):
        project = Path(self.tmp.name)
        (project / ".mcp.json").write_text(json.dumps({"mcpServers": {"21st": {"url": "https://21st.dev/api/mcp"}}}),
                                           encoding="utf-8")
        detected = provider_21st.detect_mcp(project=str(project))
        self.assertTrue(detected["available"])
        self.assertFalse(provider_21st.detect_mcp(project=str(project / "nope"))["available"])

    def test_quota_exhausted_stops_retrying(self):
        cli = {"available": True, "command": ["21st"], "via": "bin"}
        calls = []

        def runner(args):
            calls.append(args)
            return {"code": 1, "stdout": "", "stderr": "retrieval quota reached"}

        state = {"available": True, "authenticated": True, "retrieval": False, "methods": {"cli": {"available": True}},
                 "cli": cli}
        payload = provider_21st.search("execution timeline", state=state, runner=runner, use_cache=False)
        self.assertTrue(payload.get("exhausted"))
        self.assertEqual(len(calls), 1)
        self.assertEqual(payload["results"], [])


class TestProviderSearch(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.inv = inventory("next-shadcn-app")

    def test_query_planning_capability_level(self):
        plan = provider_search.plan_queries(requirement="Build a premium AI agent dashboard",
                                            capabilities=["agent-activity", "timeline"], pattern="agent-console")
        self.assertGreaterEqual(len(plan), 2)
        self.assertLessEqual(len(plan), 6)
        queries = [entry["query"].lower() for entry in plan]
        for banned in ("cool", "beautiful", "modern ui", "awesome"):
            self.assertNotIn(banned, queries)
        capabilities = {entry["capability"] for entry in plan}
        self.assertIn("agent-activity", capabilities)
        self.assertIn("timeline", capabilities)
        self.assertTrue(any(entry["kind"] == "section" for entry in plan))

    def test_query_planning_suppresses_primitives(self):
        plan = provider_search.plan_queries(requirement="add a button", capabilities=["action", "input", "dialog"])
        self.assertEqual([entry for entry in plan if entry["capability"]], [])

    def test_search_decision_primitives(self):
        decision = provider_search.search_decision("action", inventory=self.inv)
        self.assertFalse(decision["search"])
        self.assertIn("primitive", decision["reason"])

    def test_search_decision_project_first(self):
        inv = {"existing_components": [{"name": "ActivityFeed", "file": "src/components/ActivityFeed.tsx",
                                        "imports": [], "inferred_capabilities": []}]}
        decision = provider_search.search_decision("timeline", inventory=inv)
        self.assertFalse(decision["search"])
        self.assertIn("project", decision["reason"].lower())

    def test_search_decision_specialist(self):
        decision = provider_search.search_decision("agent-activity", inventory=self.inv)
        self.assertTrue(decision["search"])

    def test_shortlist_diversity_and_size(self):
        candidates = [
            _candidate(author="alpha", slug="a1"), _candidate(author="alpha", slug="a2"),
            _candidate(author="alpha", slug="a3"), _candidate(author="beta", slug="b1"),
            _candidate(author="gamma", slug="g1"),
        ]
        chosen = provider_search.shortlist(candidates, capability="agent-activity", max_items=3)
        self.assertLessEqual(len(chosen), 3)
        alpha_count = sum(1 for item in chosen if item["author"] == "alpha")
        self.assertLessEqual(alpha_count, 2)

    def test_quality_gate_functional_rejection(self):
        gate = provider_search.quality_gate(
            _candidate(name="Chat Bubble", capabilities=["chat"], description="chat ui", tags=[]),
            capability="timeline")
        self.assertEqual(gate["status"], "REJECTED")

    def test_quality_gate_template_and_theme_reference_only(self):
        self.assertEqual(provider_search.quality_gate(_candidate(type="template"), capability="agent-activity")["status"],
                         "REFERENCE_ONLY")
        self.assertEqual(provider_search.quality_gate(_candidate(type="theme"), capability="agent-activity")["status"],
                         "REFERENCE_ONLY")

    def test_quality_gate_restricted_access(self):
        gate = provider_search.quality_gate(_candidate(access="restricted"), capability="agent-activity")
        self.assertEqual(gate["status"], "REFERENCE_ONLY")

    def test_quality_gate_dependency_spike(self):
        gate = provider_search.quality_gate(_candidate(dependencies=["three", "gsap", "motion"]),
                                            capability="agent-activity")
        self.assertEqual(gate["status"], "REJECTED")

    def test_quality_gate_visual_grammar_conflict(self):
        grammar = {"density": "compact", "max_visual_intensity": 2, "max_motion_intensity": 2}
        gate = provider_search.quality_gate(_candidate(visual_intensity=5), capability="agent-activity", grammar=grammar)
        self.assertEqual(gate["status"], "REJECTED")

    def test_score_coherence_and_duplicate_penalties(self):
        selected = [_candidate(author="beta", slug="first", capabilities=["timeline"])]
        same_author = provider_search.score_candidate(_candidate(author="beta", slug="second"),
                                                      capability="agent-activity", selected=selected)
        other_author = provider_search.score_candidate(_candidate(author="zeta", slug="third"),
                                                       capability="agent-activity", selected=selected)
        self.assertTrue(any("same author" in bonus for bonus in same_author["bonuses"]))
        self.assertTrue(any("new author" in penalty for penalty in other_author["penalties"]))
        duplicate = provider_search.score_candidate(_candidate(), capability="timeline", selected=selected)
        self.assertTrue(any("duplicate function" in penalty for penalty in duplicate["penalties"]))

    def test_primitive_replacement_penalty(self):
        candidate = _candidate(capabilities=["action"], name="Fancy Button", description="button")
        scored = provider_search.score_candidate(candidate, capability="action",
                                                 project_primitives={"button", "table"})
        self.assertTrue(any("replace a stable project primitive" in penalty for penalty in scored["penalties"]))

    def test_audit_search_plan_spam(self):
        queries = [{"query": "execution timeline"}, {"query": "Execution Timeline"}, {"query": "beautiful"}]
        audit = provider_search.audit_search_plan(queries, previous=["execution timeline"])
        self.assertFalse(audit["ok"])
        self.assertTrue(any(finding["id"] == "TWENTYFIRST_SEARCH_SPAM" for finding in audit["findings"]))

    def test_audit_marketplace_anti_patterns(self):
        components = [
            _candidate(author=f"author{i}", slug=f"s{i}", capabilities=["agent-activity"], dependencies=["three", "gsap"])
            for i in range(4)
        ]
        components.append(_candidate(author="alpha", slug="button", capabilities=["action"], normalized=False))
        findings = {finding["id"] for finding in provider_search.audit_marketplace(components,
                                                                                    project_primitives={"button"})}
        self.assertIn("TWENTYFIRST_COMPONENT_COLLAGE", findings)
        self.assertIn("TWENTYFIRST_DEPENDENCY_SPIKE", findings)
        self.assertIn("TWENTYFIRST_PRIMITIVE_REPLACEMENT", findings)
        self.assertIn("TWENTYFIRST_STYLE_DRIFT", findings)

    def test_run_search_skips_when_project_sufficient(self):
        result = provider_search.run_search(requirement="company data table", capabilities=["data-table"],
                                            inventory=self.inv,
                                            state={"available": True, "authenticated": False, "retrieval": False,
                                                   "methods": {}})
        self.assertFalse(result["searched"])
        self.assertFalse(result["decisions"]["data-table"]["search"])

    def test_run_search_public_fallback_with_telemetry(self):
        opener = _fake_opener({"/community/components/s/dashboard.md": (200, CATEGORY_MD_FIXTURE)})
        state = {"available": True, "authenticated": False, "retrieval": False,
                 "methods": {"public_markdown": {"available": True}}, "cli": {"available": False}}
        result = provider_search.run_search(requirement="crypto portfolio dashboard", capabilities=["portfolio"],
                                            inventory=self.inv, state=state, opener=opener, cache_root=self.tmp.name)
        self.assertTrue(result["searched"])
        self.assertTrue(result["queries"])
        self.assertIn("public-markdown", result["telemetry"]["methods"])
        self.assertGreaterEqual(result["telemetry"]["results_returned"], 1)
        for key in ("queries_issued", "results_returned", "shortlisted", "errors"):
            self.assertIn(key, result["telemetry"])

    def test_run_search_no_specialist_no_search(self):
        result = provider_search.run_search(requirement="add a button", capabilities=["action", "dialog"],
                                            inventory=self.inv,
                                            state={"available": True, "authenticated": True, "retrieval": True,
                                                   "methods": {}})
        self.assertFalse(result["searched"])
        self.assertEqual(result["queries"], [])


class TestProviderGet(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.inv = inventory("next-shadcn-app")

    def test_retrieval_requires_shortlist(self):
        with self.assertRaises(provider_21st.ProviderError) as ctx:
            provider_get.retrieve_candidate(_candidate(), shortlisted=False)
        self.assertEqual(ctx.exception.code, "retrieval_guard")

    def test_retrieval_denied_for_restricted(self):
        with self.assertRaises(provider_21st.ProviderError) as ctx:
            provider_get.retrieve_candidate(_candidate(access="restricted"), shortlisted=True)
        self.assertEqual(ctx.exception.code, "retrieval_denied")

    def test_retrieval_unauthenticated(self):
        state = {"available": True, "authenticated": False, "retrieval": False, "methods": {}}
        with self.assertRaises(provider_21st.ProviderError) as ctx:
            provider_get.retrieve_candidate(_candidate(), state=state, shortlisted=True, runner=lambda args: None)
        self.assertEqual(ctx.exception.code, "unauthenticated")

    def test_retrieval_via_rest(self):
        def opener(url, headers=None, timeout=None):
            return 200, json.dumps({"files": [{"path": "components/ui/execution-timeline.tsx", "content": "export default function X(){}"}],
                                    "dependencies": ["motion"], "registry_dependencies": ["utils"]})
        state = {"available": True, "authenticated": True, "retrieval": True,
                 "methods": {"cli": {"available": False}}, "cli": {"available": False}}
        saved = dict(os.environ)
        os.environ["TWENTYFIRST_TOKEN"] = "21st_sk_test"
        try:
            result = provider_get.retrieve_candidate(_candidate(), state=state, shortlisted=True, opener=opener)
        finally:
            os.environ.clear()
            os.environ.update(saved)
        self.assertEqual(result["kind"], "install-payload")
        self.assertEqual(result["method"], "rest")
        self.assertEqual(result["provenance"]["author"], "beta")

    def test_dependency_audit(self):
        audit = provider_get.audit_dependencies(_candidate(dependencies=["three", "gsap", "motion"]))
        self.assertFalse(audit["acceptable"])
        self.assertEqual(len(audit["heavy"]), 2)
        light = provider_get.audit_dependencies(_candidate(dependencies=["motion"]))
        self.assertTrue(light["acceptable"])

    def test_collision_audit_blocked_and_rename(self):
        blocked = provider_get.audit_collisions(_candidate(slug="button"), inventory=self.inv)
        self.assertTrue(blocked["blocked"])
        rename = provider_get.audit_collisions(_candidate(slug="execution-timeline"), inventory=self.inv)
        self.assertFalse(rename["blocked"])
        self.assertIn("components/ui/execution-timeline.tsx", rename["targets"])

    def test_style_audit(self):
        source = ('<div className="rounded-3xl bg-[#FF00AA] shadow-xl" onClick={x}>'
                  '<span style={{ fontFamily: "Comic Sans" }}>hi</span></div>')
        audit = provider_get.audit_style(source=source)
        kinds = {finding["kind"] for finding in audit["findings"]}
        self.assertIn("hardcoded_hex", kinds)
        self.assertIn("big_radius", kinds)
        self.assertTrue(audit["needs_normalization"])
        self.assertTrue(audit["a11y_review_required"])

    def test_assess_retrieved_status(self):
        payload = {"files": [{"path": "components/ui/execution-timeline.tsx"}], "dependencies": ["motion"]}
        clean = ('<ol aria-label="Executions" className="flex flex-col gap-2">{items.map(i => '
                 '<li key={i.id} tabIndex={0} onKeyDown={h} className="focus-visible:ring-2 motion-reduce:transition-none">'
                 '{i.label}</li>)}</ol>')
        result = provider_get.assess_retrieved(_candidate(), payload=payload, inventory=self.inv, source=clean)
        self.assertEqual(result["candidate"]["quality_status"], "VERIFIED_HIGH_CONFIDENCE")
        messy = provider_get.assess_retrieved(_candidate(), payload={"dependencies": ["three", "gsap"]},
                                              inventory=self.inv, source="<div onClick={x}/>")
        self.assertEqual(messy["candidate"]["quality_status"], "REJECTED")

    def test_provenance(self):
        provenance = provider_get.provenance_for(_candidate())
        self.assertEqual(provenance["provider"], "21st-dev")
        self.assertEqual(provenance["author"], "beta")
        self.assertEqual(provenance["slug"], "execution-timeline")
        self.assertIn("retrieved_at", provenance)


class TestProviderSelectorIntegration(unittest.TestCase):
    def setUp(self):
        self.inv = inventory("next-shadcn-app")

    def test_project_first_beats_provider(self):
        provider_candidate = _candidate(name="Button", slug="button", capabilities=["action"])
        result = component_selector.select(capabilities=["action"], inventory=self.inv, top=8,
                                           provider_candidates=[provider_candidate])
        self.assertEqual(result["recommendation"]["top"]["source"], "project")
        provider_entries = [c for c in result["candidates"] if c["source"] == "provider"]
        if provider_entries:
            self.assertTrue(any("project primitive" in p["reason"] for p in provider_entries[0]["penalties"]))

    def test_provider_ranks_after_static_catalog(self):
        provider_candidate = _candidate(name="Dense Data Table", slug="dense-table", capabilities=["data-table"],
                                        description="dense table")
        result = component_selector.select(capabilities=["data-table"], inventory={}, top=10,
                                           provider_candidates=[provider_candidate])
        sources = [c["source"] for c in result["candidates"]]
        if "provider" in sources and "catalog" in sources:
            self.assertLess(sources.index("catalog"), sources.index("provider"))
        untrusted = result["recommendation"]["top"]
        self.assertNotEqual(untrusted["source"], "provider")

    def test_provider_participates_in_budgets(self):
        provider_candidate = _candidate(visual_intensity=5, motion_intensity=4)
        result = component_selector.select(capabilities=["agent-activity"], inventory={}, context="dense-enterprise",
                                           top=8, provider_candidates=[provider_candidate])
        entry = next(c for c in result["candidates"] if c["source"] == "provider")
        reasons = " ".join(p["reason"] for p in entry["penalties"])
        self.assertIn("over budget", reasons)
        self.assertTrue(entry["requires_install"])
        self.assertIn("21st.dev/r/", entry["install"])

    def test_provider_templates_ignored(self):
        template = _candidate(type="template", capabilities=["agent-activity"])
        result = component_selector.select(capabilities=["agent-activity"], inventory={}, top=5,
                                           provider_candidates=[template])
        self.assertEqual([c for c in result["candidates"] if c["source"] == "provider"], [])

    def test_provider_candidate_metadata_survives(self):
        provider_candidate = _candidate(quality_status="GOOD_ADAPTATION_REQUIRED")
        result = component_selector.select(capabilities=["agent-activity"], inventory={}, top=20,
                                           provider_candidates=[provider_candidate])
        entry = next(c for c in result["candidates"] if c["source"] == "provider")
        self.assertEqual(entry["provider"], "21st-dev")
        self.assertEqual(entry["author"], "beta")
        self.assertEqual(entry["quality_status"], "GOOD_ADAPTATION_REQUIRED")
        self.assertTrue(entry["why"])

    def test_composition_marketplace_audit(self):
        sections = [{"components": [_candidate(author=f"a{i}", slug=f"s{i}", capabilities=["agent-activity"])
                                    for i in range(4)]}]
        audit = composition_engine.audit_mixing(sections)
        rules = {v["rule"] for v in audit["violations"]}
        self.assertIn("marketplace-collage", rules)
        self.assertEqual(audit["marketplace"]["components"], 4)

    def test_composition_resolves_with_provider_candidates(self):
        result = composition_engine.resolve("analytics", inventory=self.inv,
                                            provider_candidates=[_candidate()])
        self.assertEqual(result["unresolved_slots"], [])
        self.assertIsNotNone(result["mixing_audit"]["marketplace"])


class TestProviderTinyPrompts(unittest.TestCase):
    def setUp(self):
        self.inv = inventory("next-shadcn-app")

    def test_ai_dashboard_searches_specialist_only(self):
        spec = prompt_expander.expand("Build a dashboard for my AI agents.")
        self.assertEqual(spec["pattern"], "agent-console")
        specialist = provider_search.search_decision("agent-activity", inventory=self.inv)
        self.assertTrue(specialist["search"])
        for primitive in ("badge", "action", "input", "skeleton"):
            self.assertFalse(provider_search.search_decision(primitive, inventory=self.inv)["search"])

    def test_crm_does_not_trigger_provider(self):
        result = provider_search.run_search(requirement="Build a CRM dashboard.",
                                            capabilities=["data-table", "filterable", "status"],
                                            inventory=self.inv,
                                            state={"available": True, "authenticated": True, "retrieval": True,
                                                   "methods": {}})
        self.assertFalse(result["searched"])

    def test_negative_add_button(self):
        decision = provider_search.search_decision("action", inventory=self.inv)
        self.assertFalse(decision["search"])
        self.assertIn("primitive", decision["reason"])

    def test_negative_confirmation_dialog(self):
        self.assertFalse(provider_search.search_decision("dialog", inventory=self.inv)["search"])
        self.assertFalse(provider_search.search_decision("confirmation", inventory=self.inv)["search"])

    def test_negative_dense_table(self):
        decision = provider_search.search_decision("data-table", inventory=self.inv)
        self.assertFalse(decision["search"])

    def test_positive_execution_trace(self):
        self.assertTrue(provider_search.search_decision("agent-activity", inventory=self.inv)["search"])
        self.assertTrue(provider_search.search_decision("tool-call", inventory=self.inv)["search"])

    def test_settings_screen_no_search(self):
        for capability in ("form", "input", "switch", "select", "tabs"):
            self.assertFalse(provider_search.search_decision(capability, inventory=self.inv)["search"], capability)

    def test_planned_queries_by_screen(self):
        plan = provider_search.plan_queries(requirement="Build an API monitoring dashboard",
                                            capabilities=["monitoring", "activity-feed", "timeline"],
                                            pattern="monitoring")
        self.assertTrue(plan)
        self.assertTrue(all(entry["query"] for entry in plan))
        self.assertLessEqual(len(plan), 6)


WM_HEADERS = {"RateLimit-Limit": "120", "RateLimit-Remaining": "119", "RateLimit-Reset": "60",
              "RateLimit-Policy": "120;w=60"}
WM_SUMMARY = {"product": "Watermelon UI", "totalEntries": 850,
              "counts": {"components": 516, "animated-components": 131, "blocks": 189, "dashboards": 11,
                         "templates": 1, "showcases": 2}}
WM_ENTRY_DASH = {
    "kind": "dashboards", "slug": "astrix-dashboard", "title": "Astrix Dashboard",
    "description": "A trade compliance workspace with AI classification metrics, a live pipeline, HS code stream review, and light and dark themes.",
    "category": "dashboard", "path": "src/data/contents/dashboards/astrix-dashboard/astrix-dashboard.mdx",
    "image": "https://assets.watermelon.sh/components/astrix-dashboard-thumbnail.png",
    "previewUrl": "https://ui.watermelon.sh/dashboard/astrix-dashboard",
    "registryUrl": "https://registry.watermelon.sh/r/astrix-dashboard.json",
    "installCommand": "npx shadcn@latest add https://registry.watermelon.sh/r/astrix-dashboard.json",
    "dependencies": ["lucide-react"],
}
WM_ENTRY_BLOCK = {
    "kind": "blocks", "slug": "announcement-1", "title": "Announcement 1",
    "description": "Announcement are temporary UI components used to communicate important information.",
    "category": "Announcement", "path": "src/data/contents/blocks/announcement/announcement-1/announcement-1.mdx",
    "previewUrl": "https://ui.watermelon.sh/block/announcement-1",
    "registryUrl": "https://registry.watermelon.sh/r/announcement-1.json",
    "installCommand": "npx shadcn@latest add https://registry.watermelon.sh/r/announcement-1.json",
    "dependencies": ["react-icons", "clsx", "tailwind-merge"],
}
WM_ENTRY_RICH = {
    "kind": "showcases", "slug": "analytics-showcase", "title": "Analytics Showcase",
    "description": "Analytics dashboard with a revenue trend chart, cashflow breakdown, KPI strip, transactions table and a recent activity sidebar.",
    "category": "analytics", "path": "src/data/contents/showcases/analytics-showcase.mdx",
    "previewUrl": "https://ui.watermelon.sh/showcase/analytics-showcase",
}
WM_TOOLS = [
    {"name": "search", "description": "Search the complete Watermelon UI catalog",
     "inputSchema": {"type": "object", "properties": {"query": {"type": "string"}, "kinds": {"type": "array"},
                                                      "category": {"type": "string"}, "limit": {"type": "integer"}},
                     "required": ["query"]}},
    {"name": "get_component", "description": "Get an entry with preview and dependencies",
     "inputSchema": {"type": "object", "properties": {"slug": {"type": "string"}, "kind": {"type": "string"}},
                     "required": ["slug"]}},
    {"name": "get_inspiration", "description": "Return visually relevant options",
     "inputSchema": {"type": "object", "properties": {"prompt": {"type": "string"}, "kinds": {"type": "array"},
                                                      "limit": {"type": "integer"}}, "required": ["prompt"]}},
    {"name": "compose_page", "description": "Create a source-backed page plan",
     "inputSchema": {"type": "object", "properties": {"prompt": {"type": "string"}, "sections": {"type": "array"}},
                     "required": ["prompt"]}},
    {"name": "list_categories", "description": "List categories and counts",
     "inputSchema": {"type": "object", "properties": {"kind": {"type": "string"}}}},
    {"name": "catalog_summary", "description": "Top-level catalog counts",
     "inputSchema": {"type": "object", "properties": {}}},
    {"name": "list_catalog_entries", "description": "Compatibility alias for listing entries",
     "inputSchema": {"type": "object", "properties": {"kind": {"type": "string"}, "category": {"type": "string"},
                                                      "query": {"type": "string"}, "limit": {"type": "integer"}},
                     "required": ["kind"]}},
    {"name": "get_catalog_entry", "description": "Compatibility alias for one entry",
     "inputSchema": {"type": "object", "properties": {"kind": {"type": "string"}, "slug": {"type": "string"}},
                     "required": ["kind", "slug"]}},
]
WM_SEARCH_TEXT = ("- Bionis Dashboard (dashboards): https://ui.watermelon.sh/dashboard/bionis-dashboard\n"
                  "- Astrix Dashboard (dashboards): https://ui.watermelon.sh/dashboard/astrix-dashboard\n"
                  "- Agndex Dashboard (dashboards): https://ui.watermelon.sh/dashboard/agndex-dashboard\n")
WM_COMPOSE_TEXT = ("hero metrics: hero 1 (https://ui.watermelon.sh/block/hero-1)\n"
                   "trend chart: Navigation-4 (https://ui.watermelon.sh/block/navigation-4)\n"
                   "transactions table: Navigation-4 (https://ui.watermelon.sh/block/navigation-4)\n")
WM_GET_COMPONENT_TEXT = ("Announcement 1\n"
                         "Announcement are temporary UI components used to communicate important information.\n"
                         "Preview: https://ui.watermelon.sh/block/announcement-1\n"
                         "Install: npx shadcn@latest add https://registry.watermelon.sh/r/announcement-1.json\n"
                         "Note: Registry returned HTTP 404.\n")


def wm_opener(routes, default_status=404):
    def opener(url, headers=None, timeout=None):
        for pattern, response in routes.items():
            if pattern in url:
                return response
        return default_status, json.dumps({"error": "api_not_found", "message": "missing",
                                           "hint": "use /api/docs", "status": default_status}), dict(WM_HEADERS)
    return opener


def wm_mcp_post(texts=None, tools=WM_TOOLS, server=None):
    def post(url, payload, headers=None, timeout=None):
        method = payload.get("method")
        if method == "initialize":
            return {"jsonrpc": "2.0", "id": payload.get("id"), "result": {
                "protocolVersion": "2025-06-18",
                "capabilities": {"tools": {"listChanged": True}},
                "serverInfo": server or {"name": "watermelon-mcp", "version": "2.0.0"}}}
        if method == "tools/list":
            return {"jsonrpc": "2.0", "id": payload.get("id"), "result": {"tools": tools}}
        if method == "tools/call":
            tool = payload["params"]["name"]
            text = (texts or {}).get(tool)
            if text is None:
                return {"jsonrpc": "2.0", "id": payload.get("id"),
                        "error": {"code": -32601, "message": f"unknown tool {tool}"}}
            return {"jsonrpc": "2.0", "id": payload.get("id"),
                    "result": {"content": [{"type": "text", "text": text}]}}
        return {"jsonrpc": "2.0", "id": payload.get("id"), "error": {"code": -32700, "message": "bad request"}}
    return post


class TestWatermelonAPI(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def test_provider_schema(self):
        providers = {provider["slug"]: provider for provider in provider_loader.load_providers()}
        self.assertIn("watermelon", providers)
        profile = providers["watermelon"]["profile"]
        self.assertEqual(profile["type"], "curated-composition-provider")
        outcome = provider_loader.validate_provider(profile)
        self.assertEqual(outcome["errors"], [])
        errors = [e for e in catalog_validate.validate(SKILL_ROOT)["errors"] if "watermelon" in e]
        self.assertEqual(errors, [])
        self.assertGreaterEqual(catalog_validate.validate(SKILL_ROOT)["stats"]["providers"], 2)

    def test_api_status(self):
        state = provider_watermelon.api_state(opener=wm_opener({}), mcp_opener=wm_mcp_post(), use_cache=False)
        self.assertTrue(state["available"])
        self.assertEqual(state["api"]["version"], "v1")
        self.assertTrue(state["api"]["canonical_base"].endswith("/api/v1"))
        self.assertFalse(state["api"]["auth_required"])
        self.assertEqual(state["api"]["kinds"], ["components", "animated-components", "blocks", "dashboards",
                                                 "templates", "showcases"])

    def test_no_auth_behavior(self):
        profile = provider_loader.load_provider("watermelon")["profile"]
        self.assertFalse(profile["authentication"]["env_vars"])
        self.assertIsNone(profile["authentication"]["login_session"])
        self.assertFalse(profile["retrieval_methods"][0]["requires_auth"])
        opener = wm_opener({"/catalog/summary": (401, json.dumps({"error": "unauthorized"}), dict(WM_HEADERS))})
        with self.assertRaises(provider_watermelon.WatermelonError) as ctx:
            provider_watermelon.summary(opener=opener, use_cache=False)
        self.assertEqual(ctx.exception.code, "unauthorized")

    def test_v1_summary(self):
        opener = wm_opener({"/catalog/summary": (200, json.dumps(WM_SUMMARY), dict(WM_HEADERS))})
        payload = provider_watermelon.summary(opener=opener, use_cache=False)
        self.assertEqual(payload["totalEntries"], 850)
        self.assertEqual(payload["counts"]["dashboards"], 11)
        self.assertEqual(payload["rate_limit"]["limit"], 120)
        self.assertEqual(payload["api_version"], "v1")

    def test_kind_listing(self):
        entries = {"kind": "blocks", "limit": 12, "count": 1, "entries": [WM_ENTRY_BLOCK]}
        opener = wm_opener({"/catalog/entries": (200, json.dumps(entries), dict(WM_HEADERS))})
        payload = provider_watermelon.list_entries("blocks", opener=opener, use_cache=False)
        self.assertEqual(payload["count"], 1)
        self.assertEqual(payload["entries"][0]["slug"], "announcement-1")

    def test_query_and_category_filtering(self):
        captured = {}
        base = wm_opener({"/catalog/entries": (200, json.dumps({"kind": "blocks", "count": 1, "entries": [WM_ENTRY_BLOCK]}),
                                               dict(WM_HEADERS))})

        def opener(url, headers=None, timeout=None):
            captured["url"] = url
            return base(url, headers, timeout)
        provider_watermelon.list_entries("blocks", category="Announcement", query="pricing", limit=5,
                                         opener=opener, use_cache=False)
        self.assertIn("category=Announcement", captured["url"])
        self.assertIn("query=pricing", captured["url"])
        self.assertIn("limit=5", captured["url"])

    def test_limit_handling(self):
        entries = {"kind": "blocks", "limit": 50, "count": 50, "entries": [WM_ENTRY_BLOCK]}
        opener = wm_opener({"/catalog/entries": (200, json.dumps(entries), dict(WM_HEADERS))})
        payload = provider_watermelon.list_entries("blocks", limit=500, opener=opener, use_cache=False)
        self.assertEqual(payload["requested_limit"], 500)
        self.assertTrue(payload["clamped"])
        self.assertLessEqual(payload["limit"], 50)

    def test_invalid_kind(self):
        with self.assertRaises(provider_watermelon.WatermelonError) as ctx:
            provider_watermelon.list_entries("widgets", opener=wm_opener({}), use_cache=False)
        self.assertEqual(ctx.exception.code, "invalid_kind")
        self.assertIn("dashboards", ctx.exception.hint)
        error = {"error": "invalid_kind", "message": "bad kind", "hint": "Use one of: components, blocks",
                 "status": 400}
        opener = wm_opener({"/catalog/entries": (400, json.dumps(error), dict(WM_HEADERS))})
        with self.assertRaises(provider_watermelon.WatermelonError) as ctx:
            provider_watermelon.list_entries("blocks", opener=opener, use_cache=False)
        self.assertEqual(ctx.exception.status, 400)
        self.assertIn("Use one of", ctx.exception.hint)

    def test_missing_slug(self):
        error = {"error": "entry_not_found", "message": "No blocks entry exists for slug \"nope\".",
                 "hint": "Check /api/catalog/entries", "status": 404}
        opener = wm_opener({"/catalog/entries/blocks/nope": (404, json.dumps(error), dict(WM_HEADERS))})
        payload = provider_watermelon.get_entry("blocks", "nope", opener=opener, use_cache=False)
        self.assertFalse(payload["found"])
        self.assertEqual(payload["error"]["error"], "entry_not_found")

    def test_rate_limit_metadata(self):
        parsed = provider_watermelon.rate_from_headers(WM_HEADERS)
        self.assertEqual(parsed["limit"], 120)
        self.assertEqual(parsed["remaining"], 119)
        self.assertEqual(parsed["reset_seconds"], 60)
        self.assertEqual(parsed["policy"], "120;w=60")
        opener = wm_opener({"/catalog/summary": (429, json.dumps({"error": "rate_limited"}), dict(WM_HEADERS))})
        with self.assertRaises(provider_watermelon.WatermelonError) as ctx:
            provider_watermelon.summary(opener=opener, use_cache=False)
        self.assertEqual(ctx.exception.code, "rate_limited")

    def test_version_metadata_and_no_alias_usage(self):
        captured = []
        base = wm_opener({"/catalog/summary": (200, json.dumps(WM_SUMMARY), dict(WM_HEADERS))})

        def opener(url, headers=None, timeout=None):
            captured.append(url)
            return base(url, headers, timeout)
        provider_watermelon.summary(opener=opener, use_cache=False)
        self.assertTrue(captured)
        for url in captured:
            self.assertIn("/api/v1/", url)
            self.assertNotIn("/api/catalog", url)
        source = (SKILL_ROOT / "scripts" / "provider_watermelon.py").read_text(encoding="utf-8")
        self.assertIn('API_BASE = f"{ORIGIN}/api/v1"', source)
        self.assertNotIn('{ORIGIN}/api/catalog', source)

    def test_structured_errors_pass_through(self):
        error = {"error": "invalid_kind", "message": "Query parameter kind is required", "hint": "Use one of: blocks",
                 "status": 400}
        opener = wm_opener({"/catalog/entries": (400, json.dumps(error), dict(WM_HEADERS))})
        with self.assertRaises(provider_watermelon.WatermelonError) as ctx:
            provider_watermelon.list_entries("nope", opener=opener, use_cache=False)
        self.assertEqual(ctx.exception.code, "invalid_kind")
        self.assertIn("Use one of", ctx.exception.hint)

    def test_compatibility_alias_avoidance_documented(self):
        profile = provider_loader.load_provider("watermelon")["profile"]
        notes = profile["retrieval_methods"][0]["notes"]
        self.assertIn("compatibility aliases", notes)
        self.assertIn("Deprecation", notes)
        rules = (SKILL_ROOT / "providers" / "watermelon" / "rules.md").read_text(encoding="utf-8")
        self.assertIn("never used by new code", rules)


class TestWatermelonMCP(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def test_mcp_availability_detection(self):
        state = provider_watermelon.mcp_state(opener=wm_mcp_post(), use_cache=False)
        self.assertTrue(state["available"])
        self.assertEqual(state["server"], "watermelon-mcp")
        self.assertEqual(state["version"], "2.0.0")
        self.assertFalse(state["auth_required"])
        failing = provider_watermelon.api_state(opener=wm_opener({}), mcp_opener=lambda *a, **k: (_ for _ in ()).throw(
            provider_watermelon.WatermelonError("network_error", "offline")), use_cache=False)
        self.assertFalse(failing["mcp"]["available"])

    def test_mcp_tool_discovery(self):
        state = provider_watermelon.mcp_state(opener=wm_mcp_post(), use_cache=False)
        names = [tool["name"] for tool in state["tools"]]
        self.assertEqual(set(names), {"search", "get_component", "get_inspiration", "compose_page", "list_categories",
                                      "catalog_summary", "list_catalog_entries", "get_catalog_entry"})
        search = next(tool for tool in state["tools"] if tool["name"] == "search")
        self.assertIn("query", search["params"])
        self.assertEqual(search["required"], ["query"])

    def test_mcp_graceful_fallback(self):
        def broken_post(url, payload, headers=None, timeout=None):
            raise provider_watermelon.WatermelonError("mcp_http_error", "MCP down", status=503, retryable=True)
        state = provider_watermelon.api_state(opener=wm_opener({}), mcp_opener=broken_post, use_cache=False)
        self.assertFalse(state["mcp"]["available"])
        self.assertTrue(state["available"])

    def test_no_invented_authentication(self):
        profile = provider_loader.load_provider("watermelon")["profile"]
        self.assertEqual(profile["authentication"]["env_vars"], [])
        self.assertFalse(profile["mcp"]["auth_required"])
        source = (SKILL_ROOT / "scripts" / "provider_watermelon.py").read_text(encoding="utf-8").lower()
        self.assertNotIn("api_key", source)
        self.assertNotIn("bearer", source)

    def test_tool_result_normalization(self):
        poster = wm_mcp_post({"search": WM_SEARCH_TEXT, "get_inspiration": WM_SEARCH_TEXT,
                              "compose_page": WM_COMPOSE_TEXT, "get_component": WM_GET_COMPONENT_TEXT})
        search = provider_watermelon.mcp_search("analytics", kinds=["dashboards"], opener=poster)
        self.assertEqual(len(search["references"]), 3)
        self.assertEqual(search["references"][0]["slug"], "bionis-dashboard")
        inspiration = provider_watermelon.mcp_inspiration("dense analytics", kinds=["dashboards"], opener=poster)
        self.assertTrue(inspiration["references"])
        compose = provider_watermelon.mcp_compose_page("analytics", ["hero metrics", "trend chart"], opener=poster)
        self.assertEqual(compose["plan"][0]["section"], "hero metrics")
        self.assertTrue(compose["advisory"])
        component = provider_watermelon.mcp_get_component("announcement-1", kind="blocks", opener=poster)
        self.assertFalse(component["registry_available"])
        self.assertIn("404", component["note"])
        self.assertIn("registry.watermelon.sh", component["install_command"])


class TestWatermelonKinds(unittest.TestCase):
    def test_animated_component_is_component_scope(self):
        self.assertEqual(provider_watermelon.classify_intended_use("animated-components", registry_available=True),
                         "IMPLEMENTATION")
        candidate = provider_watermelon.normalize_implementation(
            {"kind": "animated-components", "slug": "aave-swap-component", "title": "Aave Swap Component"},
            registry_available=True)
        self.assertEqual(candidate["source_type"], "provider")
        self.assertEqual(candidate["provider"], "watermelon")
        self.assertIsNone(candidate["visual_intensity"])

    def test_block_is_section_reference(self):
        reference = provider_watermelon.normalize_reference(WM_ENTRY_BLOCK)
        self.assertEqual(reference["role"], "COMPOSITION_REFERENCE")
        self.assertNotIn("capabilities", reference)
        kind_map = json.loads((SKILL_ROOT / "providers" / "watermelon" / "kind-map.json").read_text(encoding="utf-8"))
        self.assertEqual(kind_map["kinds"]["blocks"]["scope"], "section")

    def test_dashboard_is_screen_reference(self):
        self.assertEqual(provider_watermelon.classify_intended_use("dashboards", registry_available=True),
                         "COMPOSITION_REFERENCE")
        kind_map = json.loads((SKILL_ROOT / "providers" / "watermelon" / "kind-map.json").read_text(encoding="utf-8"))
        self.assertEqual(kind_map["kinds"]["dashboards"]["scope"], "screen")

    def test_template_context_matters(self):
        self.assertEqual(provider_watermelon.classify_intended_use("templates", project_context="existing"),
                         "TEMPLATE_REFERENCE")
        self.assertEqual(provider_watermelon.classify_intended_use("templates", project_context="new", user_intent="start"),
                         "IMPLEMENTATION")

    def test_showcase_is_composition_reference(self):
        reference = provider_watermelon.normalize_reference(WM_ENTRY_RICH)
        self.assertEqual(reference["role"], "COMPOSITION_REFERENCE")
        kind_map = json.loads((SKILL_ROOT / "providers" / "watermelon" / "kind-map.json").read_text(encoding="utf-8"))
        self.assertEqual(kind_map["kinds"]["showcases"]["scope"], "screen")

    def test_kinds_never_collapse(self):
        kind_map = json.loads((SKILL_ROOT / "providers" / "watermelon" / "kind-map.json").read_text(encoding="utf-8"))
        scopes = {kind: spec["scope"] for kind, spec in kind_map["kinds"].items()}
        self.assertEqual(scopes["components"], "component")
        self.assertEqual(scopes["animated-components"], "component")
        self.assertEqual(scopes["blocks"], "section")
        self.assertEqual(scopes["dashboards"], "screen")
        self.assertEqual(scopes["templates"], "application")
        self.assertEqual(scopes["showcases"], "screen")
        implementation = provider_watermelon.normalize_implementation(WM_ENTRY_BLOCK, registry_available=True)
        reference = provider_watermelon.normalize_reference(WM_ENTRY_BLOCK)
        self.assertNotEqual(set(implementation.keys()), set(reference.keys()))
        self.assertNotIn("role", implementation)
        self.assertNotIn("capabilities", reference)


class TestWatermelonSelection(unittest.TestCase):
    def test_project_first_for_primitives(self):
        result = provider_router.route(capability="action")
        self.assertEqual(result["scope"], "primitive")
        self.assertEqual(result["preferred"][0], "project")
        self.assertEqual(result["live_providers"], [])

    def test_watermelon_does_not_replace_button(self):
        result = provider_router.route(requirement="styled button", capability="button")
        self.assertNotIn("watermelon", result["live_providers"])
        self.assertIn("project", result["preferred"])

    def test_screen_level_prefers_composition_references(self):
        result = provider_router.route(requirement="dense analytics composition")
        self.assertEqual(result["scope"], "screen")
        self.assertTrue(result["preferred"][0].startswith("watermelon:"))
        self.assertEqual(result["primary_live_provider"], "watermelon")

    def test_section_level_prefers_blocks(self):
        plan = provider_watermelon.plan_reference_queries(scope="section", sections=["activity", "pricing"])
        self.assertTrue(plan)
        for entry in plan:
            self.assertEqual(entry["kinds"], ["blocks"])
        result = provider_router.route(requirement="activity panel")
        self.assertEqual(result["scope"], "section")

    def test_component_level_prefers_component_kinds(self):
        plan = provider_watermelon.plan_reference_queries(scope="component")
        strategy = json.loads((SKILL_ROOT / "providers" / "watermelon" / "query-strategy.json").read_text(encoding="utf-8"))
        self.assertEqual(strategy["scope_kinds"]["component"], ["components", "animated-components"])
        result = provider_router.route(capability="carousel")
        self.assertEqual(result["scope"], "component")
        self.assertIn("21st-dev", result["live_providers"])

    def test_domain_catalog_outranks(self):
        result = provider_router.route(capability="wallet-card", domain="web3")
        self.assertEqual(result["preferred"][0], "oxygen-ui")
        self.assertNotIn("watermelon", result["live_providers"])

    def test_router_minimizes_providers(self):
        result = provider_router.route(requirement="analytics dashboard")
        self.assertEqual(result["primary_live_provider"], "watermelon")
        self.assertEqual(result["minimization"]["max_live_providers_per_capability"], 1)
        plan = provider_router.query_plan([
            {"primary_live_provider": "watermelon", "scope": "screen", "need": "a"},
            {"primary_live_provider": "watermelon", "scope": "screen", "need": "b"},
            {"primary_live_provider": None, "scope": "screen", "need": "c"},
        ])
        self.assertEqual(len(plan), 1)


class TestWatermelonComposition(unittest.TestCase):
    def test_grammar_extraction(self):
        grammar = provider_watermelon.extract_grammar(WM_ENTRY_RICH)
        self.assertIn("primary-analytic-story", grammar["major_regions"])
        self.assertIn("supporting-breakdown", grammar["major_regions"])
        self.assertIn("metric-strip", grammar["major_regions"])
        self.assertIn("detail-work-surface", grammar["major_regions"])
        self.assertIn("context-rail", grammar["major_regions"])
        self.assertEqual(grammar["derived_from"], "catalog-description")

    def test_focal_point_extraction(self):
        grammar = provider_watermelon.extract_grammar(WM_ENTRY_RICH)
        self.assertEqual(grammar["focal_point"], "primary-analytic-story")
        self.assertEqual(grammar["primary_surface"], "primary-analytic-story")

    def test_visual_weight_extraction(self):
        grammar = provider_watermelon.extract_grammar(WM_ENTRY_RICH)
        weights = grammar["visual_weight_distribution"]
        self.assertTrue(weights)
        self.assertIn("primary-analytic-story", weights.get("high") or [])
        self.assertIn("detail-work-surface", weights.get("medium") or [])

    def test_grid_and_asymmetry_extraction(self):
        grammar = provider_watermelon.extract_grammar(WM_ENTRY_RICH)
        self.assertTrue(grammar["context_rail"])
        self.assertEqual(grammar["grid_ratio"], "8/4")
        no_rail = provider_watermelon.extract_grammar(
            {"kind": "dashboards", "slug": "x", "title": "Ops", "description": "revenue chart and transactions table"})
        self.assertIsNone(no_rail["grid_ratio"])

    def test_context_rail_recognition(self):
        self.assertTrue(provider_watermelon.extract_grammar(WM_ENTRY_RICH)["context_rail"])
        self.assertFalse(provider_watermelon.extract_grammar(WM_ENTRY_DASH)["context_rail"])

    def test_grammar_is_honest_about_confidence(self):
        rich = provider_watermelon.extract_grammar(WM_ENTRY_RICH)
        self.assertEqual(rich["confidence"], "medium")
        sparse = provider_watermelon.extract_grammar({"kind": "dashboards", "slug": "x", "title": "Thing",
                                                      "description": "a dashboard"})
        self.assertEqual(sparse["confidence"], "low")
        self.assertIsNone(sparse["focal_point"])

    def test_responsive_transformation_extraction(self):
        explicit = provider_watermelon.extract_grammar(
            {"kind": "showcases", "slug": "x", "title": "Responsive showcase", "description": "responsive layout with mobile navigation"})
        self.assertEqual(explicit["responsive_transformation"], "explicit")
        self.assertEqual(provider_watermelon.extract_grammar(WM_ENTRY_RICH)["responsive_transformation"], "unknown")

    def test_card_necessity_learning(self):
        settings_grammar = provider_watermelon.extract_grammar(
            {"kind": "showcases", "slug": "settings", "title": "Settings", "description": "settings preferences and configuration sections"})
        self.assertIn("settings", settings_grammar["major_regions"])
        harvested = provider_watermelon.harvest_patterns([{**settings_grammar, "_source": {"kind": "showcases", "slug": "settings"}}])
        pattern = next(item for item in harvested if item["id"] == "SECTION_WITHOUT_CARD_CONTAINER")
        self.assertTrue(pattern["corroboration"]["sources"])

    def test_learned_patterns_are_abstract(self):
        grammar = provider_watermelon.extract_grammar(WM_ENTRY_RICH)
        grammar_a = {**grammar, "_source": {"kind": "dashboards", "slug": "one"}}
        grammar_b = {**grammar, "_source": {"kind": "dashboards", "slug": "two"}}
        harvested = provider_watermelon.harvest_patterns([grammar_a, grammar_b])
        rail = next(item for item in harvested if item["id"] == "PRIMARY_ANALYTIC_CONTEXT_RAIL")
        self.assertEqual(rail["status"], "observed")
        self.assertEqual(len(rail["corroboration"]["sources"]), 2)
        self.assertTrue(rail["abstraction"])
        blob = json.dumps(harvested)
        for forbidden in ("className", "<div", "#", "px;", "font-family"):
            self.assertNotIn(forbidden, blob)

    def test_composition_critique_checks(self):
        good = {"regions": [
            {"region": "identity", "visual_weight": "low", "grid_span": "full", "responsive": {"390": "visible", "768": "visible"}, "priority": "high"},
            {"region": "insight-band", "visual_weight": "high", "grid_span": "full", "responsive": {"390": "visible", "768": "visible"}, "priority": "high"},
            {"region": "primary-surface", "visual_weight": "high", "grid_span": "2/3", "responsive": {"390": "visible", "768": "visible"}, "priority": "high"},
            {"region": "context-rail", "visual_weight": "medium", "grid_span": "1/3", "responsive": {"390": "drawer", "768": "visible"}, "priority": "medium"},
        ]}
        self.assertEqual(blueprint_engine.critique_composition(good), [])
        flat = {"regions": [
            {"region": "insight-band", "visual_weight": "low", "grid_span": "full", "responsive": {"768": "visible"}, "priority": "medium"},
            {"region": "context-rail", "visual_weight": "low", "grid_span": "full", "responsive": {"390": "visible", "768": "visible"}, "priority": "medium"},
        ]}
        ids = {finding["id"] for finding in blueprint_engine.critique_composition(flat)}
        self.assertIn("PRIMARY_SURFACE_EXISTS", ids)
        self.assertIn("VISUAL_WEIGHTS_DIFFER", ids)
        self.assertIn("METRICS_SEMANTICALLY_CONNECTED", ids)
        self.assertIn("RESPONSIVE_TRANSFORMATION_DEFINED", ids)
        loud_detail = {"regions": [
            {"region": "primary-surface", "visual_weight": "high", "grid_span": "full", "responsive": {"390": "visible", "768": "visible"}, "priority": "high"},
            {"region": "detail-surface", "visual_weight": "high", "grid_span": "full", "responsive": {"390": "visible", "768": "visible"}, "priority": "medium"},
        ]}
        detail_ids = {finding["id"] for finding in blueprint_engine.critique_composition(loud_detail)}
        self.assertIn("DETAILS_RECEDING", detail_ids)

    def test_apply_references_boosts_confidence_without_copying(self):
        plan = blueprint_engine.blueprint(request="Build crypto portfolio.")
        grammar = provider_watermelon.extract_grammar(WM_ENTRY_RICH)
        reference = provider_watermelon.normalize_reference(WM_ENTRY_RICH, grammar=grammar)
        applied = blueprint_engine.apply_references(plan, [reference])
        self.assertGreater(applied["composition_confidence"], 0.4)
        self.assertTrue(applied["corroborating_references"])
        self.assertEqual(applied["regions"], plan["regions"])
        conflict_reference = provider_watermelon.normalize_reference(
            {"kind": "dashboards", "slug": "conflict", "title": "Settings-first composition"},
            grammar={"primary_surface": "detail-work-surface", "context_rail": False, "confidence": "high",
                     "major_regions": ["settings", "navigation"]})
        conflicted = blueprint_engine.apply_references(plan, [conflict_reference])
        self.assertTrue(conflicted["conflicts"])


class TestWatermelonQuality(unittest.TestCase):
    def setUp(self):
        self.inv = inventory("next-shadcn-app")

    def test_animation_budget(self):
        components = [{"kind": "animated-components", "slug": "one", "motion_intensity": 3},
                      {"kind": "animated-components", "slug": "two", "motion_intensity": 3}]
        findings = provider_watermelon.audit_animation_budget(components, motion_budget=2)
        self.assertEqual([f["id"] for f in findings], ["WATERMELON_ANIMATION_SPAM"] * 2)
        calm = [{"kind": "animated-components", "slug": "one", "motion_intensity": 2}]
        self.assertEqual(provider_watermelon.audit_animation_budget(calm, motion_budget=2), [])

    def test_visual_intensity_gate(self):
        candidate = provider_watermelon.normalize_implementation(WM_ENTRY_DASH, registry_available=True)
        candidate["visual_intensity"] = 5
        gate = provider_search.quality_gate(candidate, grammar=provider_search.design_grammar())
        self.assertEqual(gate["status"], "REJECTED")

    def test_style_normalization_required(self):
        command = provider_watermelon.install_command(WM_ENTRY_BLOCK, registry={"available": True})
        self.assertIn("adapt after install", command["notes"])
        audit = provider_get.audit_style(source='<div className="rounded-3xl bg-[#00AAFF]" onClick={x}/>')
        self.assertTrue(audit["needs_normalization"])
        self.assertTrue(audit["a11y_review_required"])

    def test_collision_detection(self):
        candidate = {"slug": "announcement-1", "author": None, "registry_url": "https://registry.watermelon.sh/r/announcement-1.json"}
        clean = provider_get.audit_collisions(candidate, inventory=self.inv)
        self.assertFalse(clean["blocked"])
        inventory_with_collision = {"existing_components": [
            {"name": "Announcement1", "file": "src/components/ui/announcement-1.tsx"}]}
        collision = provider_get.audit_collisions(candidate, inventory=inventory_with_collision)
        self.assertTrue(collision["collisions"])
        self.assertEqual(collision["resolutions"][0]["action"], "rename-or-merge")
        primitive = provider_get.audit_collisions({"slug": "button"}, inventory=self.inv)
        self.assertTrue(primitive["blocked"])

    def test_dependency_audit(self):
        spike = provider_get.audit_dependencies({"dependencies": ["three", "gsap", "lucide-react"]})
        self.assertFalse(spike["acceptable"])
        fine = provider_get.audit_dependencies({"dependencies": ["lucide-react"]})
        self.assertTrue(fine["acceptable"])

    def test_accessibility_audit(self):
        source = '<button><svg/></button><div onKeyDown={x}>text</div>'
        audit = provider_get.audit_style(source=source)
        self.assertTrue(audit["a11y_review_required"])
        accessible = provider_get.audit_style(
            source='<button aria-label="Close" className="focus-visible:ring-2 motion-reduce:transition-none"/>')
        self.assertFalse(accessible["a11y_review_required"])

    def test_block_collage_detection(self):
        references = [
            provider_watermelon.normalize_reference({"kind": "blocks", "slug": f"b{i}", "category": f"Cat{i}",
                                                      "title": f"Block {i}"})
            for i in range(3)
        ]
        findings = provider_watermelon.audit_references(references)
        self.assertIn("WATERMELON_BLOCK_COLLAGE", {finding["id"] for finding in findings})

    def test_template_overwrite_detection(self):
        template = provider_watermelon.normalize_reference({"kind": "templates", "slug": "landing-page-01",
                                                            "title": "Landing Page 01"},
                                                           role="TEMPLATE_REFERENCE")
        findings = provider_watermelon.audit_references([template], project_context="existing")
        self.assertIn("WATERMELON_TEMPLATE_OVERWRITE", {finding["id"] for finding in findings})
        fresh = provider_watermelon.audit_references([template], project_context="new")
        self.assertNotIn("WATERMELON_TEMPLATE_OVERWRITE", {finding["id"] for finding in fresh})

    def test_provider_spam_and_reference_as_component(self):
        audit = provider_watermelon.audit_queries(
            [{"query": "analytics dashboard"}, {"query": "Analytics Dashboard"}, {"query": "cool"}],
            previous=["analytics dashboard"])
        self.assertFalse(audit["ok"])
        self.assertTrue(any(finding["id"] == "WATERMELON_PROVIDER_SPAM" for finding in audit["findings"]))
        clean = provider_watermelon.audit_queries([{"query": "dense analytics dashboard"}])
        self.assertTrue(clean["ok"])
        misclassified = [{"kind": "dashboards", "slug": "x", "role": "IMPLEMENTATION"}]
        findings = provider_watermelon.audit_references(misclassified)
        self.assertIn("WATERMELON_REFERENCE_AS_COMPONENT", {finding["id"] for finding in findings})

    def test_registry_gating(self):
        command = provider_watermelon.install_command(
            WM_ENTRY_BLOCK, registry={"available": False, "status": 404})
        self.assertFalse(command["available"])
        self.assertFalse(command["verified"])
        forced = provider_watermelon.install_command(WM_ENTRY_BLOCK, registry={"available": False}, allow_unverified=True)
        self.assertTrue(forced["available"])
        self.assertFalse(forced["verified"])
        no_source = provider_watermelon.install_command({"slug": "x"})
        self.assertFalse(no_source["available"])

    def test_registry_check_live_guard(self):
        ok = provider_watermelon.registry_check(
            "https://registry.watermelon.sh/r/x.json",
            opener=wm_opener({"/r/x.json": (200, json.dumps({"name": "x", "type": "registry:ui"}), {})}),
            use_cache=False)
        self.assertTrue(ok["available"])
        missing = provider_watermelon.registry_check(
            "https://registry.watermelon.sh/r/x.json", opener=wm_opener({}), use_cache=False)
        self.assertFalse(missing["available"])
        self.assertEqual(missing["status"], 404)


class TestWatermelonTinyPrompts(unittest.TestCase):
    def test_tiny_prompt_routing(self):
        expectations = {
            "Build analytics.": ("screen", "watermelon", True),
            "Build me a CRM.": ("screen", "watermelon", True),
            "Build AI agent operations.": ("screen", "watermelon", True),
            "Build a finance dashboard.": ("screen", "watermelon", True),
            "Build a crypto dashboard.": ("screen", "watermelon", True),
            "Build SaaS settings.": ("screen", "watermelon", True),
        }
        for prompt, (scope, provider, watermelon_used) in expectations.items():
            with self.subTest(prompt=prompt):
                result = provider_router.route(requirement=prompt)
                if scope:
                    self.assertEqual(result["scope"], scope)
                if watermelon_used:
                    self.assertEqual(result["primary_live_provider"], provider)
                    self.assertTrue(result["preferred"][0].startswith("watermelon:"))
                else:
                    self.assertNotIn("watermelon", result["live_providers"])
                plan = provider_watermelon.plan_reference_queries(scope=result["scope"], domain="analytics")
                self.assertLessEqual(len(plan), 4)

    def test_tiny_prompts_expand_and_route(self):
        for prompt in ("Build analytics.", "Build me a CRM.", "Build AI agent operations.",
                       "Build a finance dashboard.", "Build a crypto dashboard.", "Build SaaS settings."):
            spec = prompt_expander.expand(prompt)
            with self.subTest(prompt=prompt):
                self.assertTrue(spec["pattern"])
                self.assertTrue(spec["story"])
                result = provider_router.route(requirement=prompt)
                self.assertIn(result["scope"], provider_router.SCOPES)

    def test_provider_only_queried_when_useful(self):
        primitive = provider_router.route(capability="action")
        self.assertEqual(primitive["primary_live_provider"], None)
        screen = provider_router.route(requirement="premium analytics dashboard")
        self.assertEqual(screen["primary_live_provider"], "watermelon")
        plan = provider_watermelon.plan_reference_queries(scope=screen["scope"], domain="analytics")
        kinds = {kind for entry in plan for kind in entry["kinds"]}
        self.assertTrue(kinds <= {"dashboards", "showcases"})


class TestSeedData(unittest.TestCase):
    def test_crm_invariants(self):
        data = seed_data.generate("crm", rows=12, seed=7)
        companies = data["companies"]
        self.assertEqual(len(companies), 12)
        for company in companies:
            low, high = seed_data.STAGE_BANDS[company["stage"]]
            self.assertGreaterEqual(company["probability"], low)
            self.assertLessEqual(company["probability"], high)
            self.assertIn(company["segment"], seed_data.SEGMENTS)
            self.assertGreaterEqual(company["pipeline_value"], 0)
            self.assertLessEqual(company["weighted_value"], company["pipeline_value"])
        enterprise = [c["pipeline_value"] for c in companies if c["segment"] == "Enterprise"]
        smb = [c["pipeline_value"] for c in companies if c["segment"] == "SMB"]
        if enterprise and smb:
            self.assertGreater(sum(enterprise) / len(enterprise), sum(smb) / len(smb))

    def test_analytics_invariants(self):
        data = seed_data.generate("analytics", rows=12, seed=7)
        for kpi in data["kpis"]:
            expected = round((kpi["current"] - kpi["previous"]) / kpi["previous"] * 100, 1)
            self.assertAlmostEqual(kpi["change_pct"], expected, delta=0.15)
        for series in data["series"]:
            self.assertEqual(len(series["points"]), 12)

    def test_ai_invariants(self):
        data = seed_data.generate("ai", rows=8, seed=7)
        costs = []
        for agent in data["agents"]:
            expected_cost = round(agent["tokens_in"] * 3.0 / 1_000_000 + agent["tokens_out"] * 15.0 / 1_000_000, 2)
            self.assertAlmostEqual(agent["cost_usd"], expected_cost, delta=0.02)
            expected_rate = round((agent["runs"] - agent["failed_runs"]) / agent["runs"] * 100, 1)
            self.assertAlmostEqual(agent["success_rate"], expected_rate, delta=0.15)
            costs.append(agent["cost_usd"])
        self.assertEqual(costs, sorted(costs, reverse=True))

    def test_financial_invariants(self):
        data = seed_data.generate("financial", rows=12, seed=7)
        previous = None
        for point in data["cashflow"]:
            if previous is not None:
                self.assertEqual(point["balance"], previous + point["inflow"] - point["outflow"])
            previous = point["balance"]
        for transaction in data["transactions"]:
            self.assertNotEqual(transaction["amount"], 0)

    def test_operations_invariants(self):
        data = seed_data.generate("operations", rows=10, seed=7)
        severity_map = {"operational": "none", "degraded": "sev3", "partial-outage": "sev2"}
        for service in data["services"]:
            self.assertEqual(service["severity"], severity_map[service["status"]])
        for incident in data["incidents"]:
            if incident["state"] == "resolved":
                self.assertIsNotNone(incident["resolved_at"])
            else:
                self.assertIsNone(incident["resolved_at"])

    def test_crypto_invariants(self):
        data = seed_data.generate("crypto", rows=12, seed=7)
        tokens = data["tokens"]
        token_total = sum(token["value"] for token in tokens)
        for token in tokens:
            self.assertAlmostEqual(token["value"], round(token["balance"] * token["price"], 2), delta=0.02)
        self.assertAlmostEqual(sum(token["allocation_pct"] for token in tokens), 100.0, delta=0.2)
        sol_price = next(token["price"] for token in tokens if token["symbol"] == "SOL")
        self.assertAlmostEqual(
            data["wallet"]["balance_usd"],
            round(token_total + data["wallet"]["balance_sol"] * sol_price, 2),
            delta=0.05,
        )
        dropped = sum(1 for txn in data["transactions"] if txn["status"] == "dropped")
        self.assertEqual(data["network"]["status"], "degraded" if dropped >= 3 else "healthy")
        self.assertEqual(data["network"]["dropped_recent"], dropped)
        for txn in data["transactions"]:
            self.assertEqual(len(txn["signature"]), 64)
            if txn["status"] == "dropped":
                self.assertTrue(txn["reason"])
            else:
                self.assertIsNone(txn["reason"])
            self.assertEqual(txn["confirmation_state"], txn["status"])
        for position in data["positions"]:
            self.assertGreater(position["value"], 0)
            expected_risk = "high" if position["apy"] > 25 else ("medium" if position["apy"] > 10 else "low")
            self.assertEqual(position["risk"], expected_risk)


class TestCatalogQuality(unittest.TestCase):
    def test_quality_report_and_priority_coverage(self):
        data = catalog_quality.report()
        self.assertGreaterEqual(data["totals"]["items"], 500)
        self.assertEqual(data["priority_gaps"], [], f"priority gaps: {data['priority_gaps']}")
        by_slug = {m["slug"]: m for m in data["libraries"]}
        for slug in ("shadcn", "beui", "beautiful-ui"):
            self.assertGreaterEqual(by_slug[slug]["enriched_pct"], 40, f"{slug} under-enriched")

    def test_enrichment_patches_valid(self):
        patches = catalog_enrich.load_patches(SKILL_ROOT)
        errors, _ = catalog_enrich.check(patches, SKILL_ROOT)
        self.assertEqual(errors, [], f"enrichment errors: {errors}")


class TestRetrievalQueries(unittest.TestCase):
    def test_semantic_queries(self):
        queries = json.loads((TESTS_DIR / "retrieval_queries.json").read_text(encoding="utf-8"))["queries"]
        inv = inventory("next-shadcn-app")
        for entry in queries:
            with self.subTest(query=entry["id"]):
                result = component_selector.select(requirement=entry["query"], inventory=inv,
                                                   context=entry["context"], top=10)
                if "expect_capability" in entry:
                    self.assertIn(entry["expect_capability"], result["capabilities"],
                                  f"{entry['id']}: expansion was {result['capabilities']}")
                if "expect_action" in entry:
                    self.assertEqual(result["recommendation"]["action"], entry["expect_action"],
                                     f"{entry['id']}: {result['recommendation']}")
                if entry.get("expect_reuse"):
                    self.assertEqual(result["recommendation"]["top"]["source"], "project")
                for candidate in result["candidates"]:
                    self.assertTrue(candidate.get("why"), f"{entry['id']}: {candidate['id']} has no explanation")


class TestEvalHarness(unittest.TestCase):
    def test_self_test_passes(self):
        self.assertEqual(run_eval.self_test(), 0)

    def test_good_sample_scores_clean(self):
        samples = SKILL_ROOT / "eval" / "samples"
        good = run_eval.scan_metrics(samples / "good")
        self.assertEqual(good["hallucinated_imports"], [])
        self.assertEqual(good["placeholders"], [])
        self.assertEqual(good["hardcoded_hex"], [])


class TestSecurityHardening(unittest.TestCase):
    """The audit-facing guarantees: no shell expansion of user text, no off-allowlist hosts."""

    def test_safe_arg_accepts_normal_queries(self):
        for value in ("execution timeline", "area-chart-1", "reaviz/area-chart", "finance, ops", "a.b_c-d@e"):
            with self.subTest(value=value):
                self.assertEqual(provider_21st.safe_arg(value), value.strip())

    def test_safe_arg_rejects_shell_metacharacters(self):
        for value in ("a && rm -rf /", "a; shutdown /s", "a | cat /etc/passwd", "a`whoami`", "a$(id)",
                      'a" & calc', "a%PATH%", "a\nb", "a\tb", "a>b", "a<b", "a^b", "a&b", "", "x" * 201):
            with self.subTest(value=value):
                with self.assertRaises(provider_21st.ProviderError) as ctx:
                    provider_21st.safe_arg(value, "search query")
                self.assertEqual(ctx.exception.code, "invalid_argument")

    def test_cli_search_sanitizes_before_running(self):
        calls = []

        def runner(args, timeout=45, env=None):
            calls.append(args)
            return {"code": 0, "stdout": json.dumps({"results": []}), "stderr": ""}

        cli = {"available": True, "command": ["21st"], "via": "bin", "notes": ""}
        provider_21st._search_cli("safe query", 5, None, None, cli, runner)
        self.assertEqual(calls[0][2], "safe query")
        with self.assertRaises(provider_21st.ProviderError):
            provider_21st._search_cli("x; rm -rf /", 5, None, None, cli, runner)
        self.assertEqual(len(calls), 1, "unsafe query must never reach the runner")

    def test_runner_never_uses_shell_for_real_executables(self):
        captured = {}

        def fake_run(argv, **kwargs):
            captured["argv"] = argv
            captured["shell"] = kwargs.get("shell")

            class Done:
                returncode = 0
                stdout = ""
                stderr = ""

            return Done()

        original = provider_21st.subprocess.run
        provider_21st.subprocess.run = fake_run
        try:
            provider_21st._default_runner(["python", "-c", "pass"])
        finally:
            provider_21st.subprocess.run = original
        self.assertFalse(captured["shell"], "shell must stay off for real executables")

    def test_net_guard_blocks_non_allowlisted_hosts(self):
        for url in ("http://ui.shadcn.com/r/index.json", "https://evil.example.com/x.json",
                    "https://127.0.0.1/x.json", "file:///etc/passwd", "https://shadcn.com.evil.dev/x"):
            with self.subTest(url=url):
                with self.assertRaises(net_guard.NetworkBlocked):
                    net_guard.assert_allowed(url)

    def test_net_guard_allows_official_registries(self):
        for url in ("https://ui.shadcn.com/r/index.json", "https://beui.dev/registry.json",
                    "https://21st.dev/api/v1/components/search?q=x", "https://ui.watermelon.sh/api/v1/search",
                    "https://www.oxygenui.xyz/r/solana-wallet-card.json"):
            with self.subTest(url=url):
                self.assertTrue(net_guard.assert_allowed(url).hostname)

    def test_net_guard_allowlist_is_extensible_by_env(self):
        os.environ[net_guard.ENV_KEY] = "registry.internal.example"
        try:
            self.assertTrue(net_guard.assert_allowed("https://registry.internal.example/r/x.json").hostname)
        finally:
            os.environ.pop(net_guard.ENV_KEY, None)

    def test_install_command_is_printed_not_executed(self):
        payload = provider_21st.install_command("reaviz", "area-chart-1")
        self.assertIn("npx shadcn@latest add", payload["primary"])
        self.assertIn("collision audit", payload["notes"])


def main():
    loader = unittest.TestLoader()
    suite = loader.loadTestsFromModule(sys.modules[__name__])
    runner = unittest.TextTestRunner(verbosity=2 if "-v" in sys.argv else 1)
    result = runner.run(suite)
    print("\nSUMMARY: %d tests, %d failures, %d errors, %d skipped" % (
        result.testsRun, len(result.failures), len(result.errors), len(result.skipped)))
    return 0 if result.wasSuccessful() else 1


if __name__ == "__main__":
    sys.exit(main())
