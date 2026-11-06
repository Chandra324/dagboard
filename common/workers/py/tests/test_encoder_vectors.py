"""The encoder vectors (common/conformance/vectors/encoder) pass against bridge_core in this Python,
with the same known failures as faasd-worker.

The conformance runner runs them, with its bridge-core target, which starts this Python on
bridge_core. It needs Node 22.13 or later, as the npm workspace does, and nothing from npm.
"""

import os
import pathlib
import re
import shutil
import subprocess
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[4]
CLI = ROOT / "common" / "conformance" / "src" / "cli.ts"
NODE = shutil.which("node")


def node_version():
    if NODE is None:
        return None
    out = subprocess.run([NODE, "--version"], capture_output=True, text=True).stdout
    match = re.match(r"v(\d+)\.(\d+)", out)
    return (int(match[1]), int(match[2])) if match else None


@pytest.mark.skipif(not CLI.is_file(), reason="needs common/conformance")
@pytest.mark.skipif((node_version() or (0, 0)) < (22, 13), reason="needs Node 22.13 or later")
@pytest.mark.skipif(sys.platform == "emscripten", reason="Pyodide can't start Node: the bridge-core-pyodide target runs these vectors there")
def test_encoder_vectors():
    result = subprocess.run(
        [NODE, "--experimental-strip-types", "--disable-warning=ExperimentalWarning", CLI,
         "--vectors", "encoder", "--target", "bridge-core"],
        env={**os.environ, "CONFORMANCE_PYTHON": sys.executable},
        capture_output=True,
        text=True,
        timeout=600,
    )
    log = result.stdout + result.stderr
    assert result.returncode == 0, log
    # a check faasd-worker fails and bridge_core passes is a difference too
    assert "known failure passes now" not in log and "known failures pass now" not in log, log
