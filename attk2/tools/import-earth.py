"""Convert QGIS's world_map.gpkg state layer to compact Equal Earth polygons."""
import json
import math
from pathlib import Path
import sqlite3
import struct
import sys


def read_polygons(data):
    envelope_bytes = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}
    offset = 8 + envelope_bytes[(data[3] >> 1) & 7]

    def read(fmt):
        nonlocal offset
        result = struct.unpack_from(fmt, data, offset)
        offset += struct.calcsize(fmt)
        return result

    def header(expected):
        order = '<' if read('B')[0] == 1 else '>'
        kind, count = read(order + 'II')
        if kind != expected:
            raise ValueError(f'Expected geometry {expected}, got {kind}')
        return order, count

    _, count = header(6)
    for _ in range(count):
        order, rings = header(3)
        yield [[read(order + 'dd') for _ in range(read(order + 'I')[0])] for _ in range(rings)]


def project(longitude, latitude):
    t = math.asin(math.sqrt(3) / 2 * math.sin(math.radians(latitude)))
    t2 = t * t
    t6 = t2 ** 3
    a, b, c, d = 1.340264, -.081106, .000893, .003796
    x = math.radians(longitude) * math.cos(t) / (math.sqrt(3) / 2 * (a + 3*b*t2 + t6*(7*c + 9*d*t2)))
    y = t * (a + b*t2 + t6*(c + d*t2))
    return round((600 + 195*x) * 100), round((315 - 195*y) * 100)


def encode_polygon(polygon):
    rings = []
    for index, ring in enumerate(polygon):
        vertices = []
        for point in map(lambda p: project(*p), ring[:-1]):
            if not vertices or vertices[-1] != point:
                vertices.append(point)
        if vertices and vertices[0] == vertices[-1]:
            vertices.pop()
        if len(vertices) < 3:
            if index == 0:
                return []
            continue
        edges = list(zip(vertices, vertices[1:] + vertices[:1]))
        area = sum(x * ny - nx * y for (x,y), (nx,ny) in edges)
        if not area:
            if index == 0:
                return []
            continue
        if (area > 0) != (index == 0):
            vertices.reverse()
        previous = (0,0)
        packed = []
        for x,y in vertices:
            packed.extend((x - previous[0], y - previous[1]))
            previous = (x,y)
        rings.append(packed)
    return rings


def main(input_path, output_path):
    connection = sqlite3.connect(Path(input_path).resolve().as_uri() + '?mode=ro', uri=True)
    rows = connection.execute(
        "SELECT fid, iso_a2, name, geom FROM states_provinces "
        "WHERE iso_a2 != 'AQ' ORDER BY fid"
    )
    features = []
    for fid, country, name, data in rows:
        polygons = [polygon for ring in read_polygons(data) if (polygon := encode_polygon(ring))]
        if polygons:
            features.append([f'E-{country}-{fid}', name, polygons])
    result = {'source': 'QGIS world_map.gpkg, Natural Earth Admin 1 v4.1.0', 'provinces': features}
    Path(output_path).write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'Imported {len(features)} first-level areas')


if __name__ == '__main__':
    main(*sys.argv[1:])
