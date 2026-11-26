#!/usr/bin/env python3
"""Lists a region's PokeAPI locations that have wild encounters in the given game versions.

Used by build-games.py to fill places the route data is missing (e.g. post-game areas).
Output: JSON [{"n": English name, "e": [species ids], "rod": [species ids found only by fishing], "m": {species id: [encounter methods]}}] on stdout.
Usage: python3 scripts/pokeapi-locations.py <region-id> <version> [<version> ...]
"""
import json
import os
import ssl
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

API = 'https://raw.githubusercontent.com/PokeAPI/api-data/master/data/api/v2'
ctx = ssl.create_default_context(cafile=os.environ.get('SSL_CERT_FILE'))


def get(path):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(f'{API}/{path.strip("/").removeprefix("api/v2/")}/index.json', context=ctx, timeout=30) as r:
                return json.load(r)
        except Exception:
            if attempt == 3:
                raise


def url_id(url):
    return int(url.rstrip('/').split('/')[-1])


region, versions = sys.argv[1], set(sys.argv[2:])
SPECIAL = ('slot2-', 'radar-on', 'swarm-yes', 'radio-hoenn', 'radio-sinnoh')


def location(entry):
    loc = get(f'location/{url_id(entry["url"])}')
    name = next((n['name'] for n in loc['names'] if n['language']['name'] == 'en'), loc['name'])
    species, methods = [], {}
    for area in loc['areas']:
        for enc in get(f'location-area/{url_id(area["url"])}')['pokemon_encounters']:
            if any(v['version']['name'] in versions for v in enc['version_details']):
                pid = url_id(enc['pokemon']['url'])
                sid = pid if pid < 10000 else url_id(get(f'pokemon/{pid}')['species']['url'])
                if sid not in species:
                    species.append(sid)
                # Regular encounters only: not the ones that need a GBA cartridge, the Poké Radar, a swarm or the radio.
                methods.setdefault(sid, set()).update(
                    d['method']['name'] for v in enc['version_details'] if v['version']['name'] in versions for d in v['encounter_details']
                    if not any(c['name'].startswith(SPECIAL) for c in d['condition_values']))
    rod = [s for s in species if methods[s] and all(m.endswith('-rod') or m.endswith('-rod-spots') for m in methods[s])]
    return {'n': name, 'e': species, 'slug': loc['name'], 'rod': rod, 'm': {s: sorted(methods[s]) for s in species}}


with ThreadPoolExecutor(16) as ex:
    found = [l for l in ex.map(location, get(f'region/{region}')['locations']) if l['e']]
json.dump(found, sys.stdout, ensure_ascii=False)
