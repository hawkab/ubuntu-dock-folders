# SPDX-License-Identifier: GPL-3.0-or-later
"""Keep Shell, native builders and publication targets in sync."""

import json
from pathlib import Path
import sys
import tomllib
import unittest

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import debian_target


class SupportedSeriesTests(unittest.TestCase):
    def test_shell_versions_and_build_matrix(self):
        releases = {"noble": ("24.04", "46"), "resolute": ("26.04", "50"), "stonking": ("26.10", "51")}
        metadata = json.loads((ROOT / "extension/metadata.json").read_text())
        self.assertCountEqual(metadata["shell-version"], [shell for _, shell in releases.values()])
        self.assertEqual(set(debian_target.TARGETS), set(releases))
        settings = tomllib.loads((ROOT / "packaging/release.toml").read_text())
        self.assertCountEqual(settings["launchpad_targets"], [
            {"suite": suite, "version_suffix": f"1ubuntu{version}.1"}
            for suite, (version, _) in releases.items()])
        workflow = yaml.safe_load((ROOT / ".github/workflows/check.yml").read_text())
        matrix = workflow["jobs"]["check"]["strategy"]["matrix"]["include"]
        self.assertCountEqual(matrix, [{"suite": suite, "ubuntu": version}
                                       for suite, (version, _) in releases.items()])
