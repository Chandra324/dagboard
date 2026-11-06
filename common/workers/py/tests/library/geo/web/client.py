# A helper that a browser couldn't run, so pyproject.toml's browser-exclude leaves out geo.web


def fetch(url):
    raise ConnectionError(url)
