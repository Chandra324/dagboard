import { describe, expect, it } from 'vitest';
import { holdsInPyodide, parseRequirement, projectDependencies, pyodideDependencies } from '../src/pyproject.ts';

const PYPROJECT = `
[build-system]
requires = ["hatchling>=1.27"]

[project]
name = "lib"
# requirements.in's packages
dependencies = [
  "numpy>=2.2.5",  # a comment
  'yfinance>=0.2.65; sys_platform != "emscripten"',
  "requests[socks]>=2.32.4",
  "Ruamel.Yaml; platform_machine == 'wasm32'",
]
optional-dependencies = { dev = ["pytest"] }

[tool.bricks]
dependencies = ["not", "these"]
`;

describe('projectDependencies', () => {
  it("reads the strings of [project]'s dependencies", () => {
    expect(projectDependencies(PYPROJECT)).toEqual([
      'numpy>=2.2.5', 'yfinance>=0.2.65; sys_platform != "emscripten"', 'requests[socks]>=2.32.4', "Ruamel.Yaml; platform_machine == 'wasm32'",
    ]);
  });

  it('reads one line, and no table or key as none', () => {
    expect(projectDependencies('[project]\ndependencies = ["a", "b"]\n')).toEqual(['a', 'b']);
    expect(projectDependencies('[project]\nname = "lib"\n[tool.x]\ndependencies = ["a"]\n')).toEqual([]);
    expect(projectDependencies('[tool.x]\ndependencies = ["a"]\n')).toEqual([]);
  });

  it("fails on what it can't read, rather than guess", () => {
    expect(() => projectDependencies('[project]\ndependencies = [other]\n')).toThrow('should be an array of strings');
    expect(() => projectDependencies('[project]\ndependencies = ["a\\"b"]\n')).toThrow("can't read");
    expect(() => projectDependencies('[project]\ndependencies = ["a"')).toThrow('has no end');
  });
});

describe('parseRequirement', () => {
  it('normalizes the name (PEP 503) and keeps the marker', () => {
    expect(parseRequirement('Ruamel.Yaml_x>=1')).toEqual({ name: 'ruamel-yaml-x', marker: undefined });
    expect(parseRequirement("yfinance>=0.2.65; sys_platform != 'emscripten'")).toEqual({
      name: 'yfinance', marker: "sys_platform != 'emscripten'",
    });
  });
});

describe('holdsInPyodide', () => {
  it('compares the markers with their values in Pyodide', () => {
    expect(holdsInPyodide("sys_platform != 'emscripten'")).toBe(false);
    expect(holdsInPyodide('sys_platform == "emscripten"')).toBe(true);
    expect(holdsInPyodide("'wasm32' == platform_machine")).toBe(true);
    expect(holdsInPyodide("sys_platform == 'linux' or (platform_system == 'Emscripten' and os_name == 'posix')")).toBe(true);
    expect(holdsInPyodide("sys_platform == 'emscripten' and os_name == 'nt'")).toBe(false);
  });

  it("fails on a marker it can't evaluate", () => {
    expect(() => holdsInPyodide("python_version >= '3.13'")).toThrow("can't evaluate");
    expect(() => holdsInPyodide("sys_platform in 'emscripten'")).toThrow("can't evaluate");
    expect(() => holdsInPyodide("sys_platform == 'emscripten' and")).toThrow("can't evaluate");
  });
});

describe('pyodideDependencies', () => {
  it('names the dependencies whose markers hold in Pyodide', () => {
    expect(pyodideDependencies(PYPROJECT)).toEqual(['numpy', 'requests', 'ruamel-yaml']);
  });
});
