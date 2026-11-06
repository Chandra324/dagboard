from geo.flat.area import handle as area


def handle(w: float, h: float, d: float = 1.0) -> float:
    '''The volume of a box, w by h by d.'''
    return area(w, h) * d


input_fixtures = dict(w=2.0, h=3.5)
