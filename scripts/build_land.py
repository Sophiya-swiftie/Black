"""BLACKOUT land-dot preprocessing.

Fetches world-atlas land 110m TopoJSON (derived from Natural Earth, public
domain; world-atlas is ISC licensed) and samples a deterministic set of
surface dots for the dotted-globe render. Keeps the existing
dot file when offline.

Output: src/data/landDots.json -> {"dots": [[lon, lat], ...], "source": ...}
Manifest entry belongs in docs/DATA_SOURCES.md.
"""
from __future__ import annotations

import json
import math

import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src" / "data" / "landDots.json"
URLS = [
    "https://cdn.jsdelivr.net/npm/world-atlas@2/land-110m.json",
    "https://unpkg.com/world-atlas@2/land-110m.json",
]


def fetch(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "BLACKOUT-data-build/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def sample_geom(geoms: list) -> list:
    """Scan polygon interiors on constant latitude rows with even surface spacing."""
    dots = []
    for geom in geoms:
        polygons = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for polygon in polygons:
            if not polygon:
                continue
            rows = {}
            for ring in polygon:
                for (x, y), (u, v) in zip(ring, ring[1:]):
                    for row in range(math.ceil(min(y, v)), math.ceil(max(y, v))):
                        rows.setdefault(row, []).append(x + (row-y)*(u-x)/(v-y))
            for lat, xs in rows.items():
                xs.sort()
                step = 1 / max(0.02, math.cos(math.radians(lat)))
                for start, end in zip(xs[::2], xs[1::2]):
                    for column in range(math.ceil(start/step), math.ceil(end/step)):
                        dots.append([round(column*step, 2), lat])
    return dots

def topo_to_geoms(topo: dict) -> list:
    # Minimal TopoJSON decoder: transform + arcs, no quantization surprises.
    tf = topo.get("transform")
    scale = tf["scale"] if tf else [1.0, 1.0]
    trans = tf["translate"] if tf else [0.0, 0.0]
    arcs = topo["arcs"]

    def point(p):
        return [p[0] * scale[0] + trans[0], p[1] * scale[1] + trans[1]]

    def arc(i: int):
        idx = i if i >= 0 else ~i
        pts = []
        x = y = 0
        for dx, dy in arcs[idx]:
            x += dx
            y += dy
            pts.append(point([x, y]))
        return pts if i >= 0 else pts[::-1]

    geoms = []
    for obj in topo["objects"].values():
        for geom in obj.get("geometries", [obj]):
            t = geom["type"]
            a = geom["arcs"]
            if t == "Polygon":
                geoms.append({"type": t, "coordinates": [[p for j in ring for p in arc(j)] for ring in a]})
            elif t == "MultiPolygon":
                geoms.append(
                    {
                        "type": t,
                        "coordinates": [
                            [[p for j in ring for p in arc(j)] for ring in poly] for poly in a
                        ],
                    }
                )
    return geoms


def main() -> int:
    topo = None
    used = None
    for url in URLS:
        try:
            topo = fetch(url)
            used = url
            break
        except Exception as e:  # noqa: BLE001 - offline fallback below
            print(f"fetch failed ({url}): {e}")
    if topo is None:
        print("Offline. Keeping existing dots.")
        OUT.parent.mkdir(parents=True, exist_ok=True)
        return 1
    geoms = topo_to_geoms(topo)
    dots = sample_geom(geoms)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "dots": dots,
                "count": len(dots),
                "source": used,
                "license": "Natural Earth (public domain) via world-atlas@2 (ISC). See docs/DATA_SOURCES.md.",
            }
        )
    )
    print(f"wrote {OUT} with {len(dots)} dots from {used}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
