from geo.web.client import fetch


def handle(url: str) -> str:
    '''The text at a URL.'''
    return fetch(url)


input_fixtures = dict(url='https://example.com/')
# A Link Brick, which reads a key it names
brick_kind = 'link'
brick_secrets = ['GEO_API_KEY']
