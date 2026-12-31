"""Read the paired records with Python's standard library."""
import csv
import gzip
import hashlib
import json
import math
import statistics
from collections import Counter
from pathlib import Path


def save(file, rows):
    with open(file, 'w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


frozen = json.loads(Path('freeze.json').read_text())
for file, expected in frozen['hashes'].items():
    assert digest(file) == expected, file
for file, expected in json.loads(Path('provenance.json').read_text())['hashes'].items():
    assert digest('lab/' + file) == expected.lower(), file
hashes = json.loads(Path('games.json').read_text())
ids = Path('test-ids.txt').read_text().splitlines()
assert len(set(ids)) == len(ids) == 100000
rows, pairs, distributions = [], [], []
for key in 'pu':
    games = {}
    for policy in ['dynamic', 'v1', 'exact', 'nearest']:
        file = f'games/{policy}-{key}.csv.gz'
        assert digest(file) == hashes[file]
        with gzip.open(file, 'rt', newline='') as f:
            group = list(csv.DictReader(f))
        assert [g['id'] for g in group] == ids
        games[policy] = group
        for g in group:
            if g['result'] == 'missing':
                assert policy == 'exact' and not g['p'] and not g['u']
                assert len(g['path']) == 2*(int(g['first_miss'])-1)
                continue
            g['p'], g['u'], g['trust'] = float(g['p']), float(g['u']), int(g['trust'])
            if g['forecast_p']:
                fp, fu = float(g['forecast_p']), float(g['forecast_u'])
                assert int(g['violation']) == int(not 1 <= fp <= 3) + 2*(fu > 5.9)
            if g['result'] == 'won':
                assert 1 <= g['p'] <= 3 and g['u'] <= 5.9 and g['trust'] >= 35
                assert g['violation'] == '0' and len(g['path']) == 24
        complete = [g for g in group if g['result'] != 'missing']
        n = len(complete)
        counts = Counter(g['result'] for g in complete)
        won = counts.pop('won', 0)
        info = dict(priority=key, policy=policy, attempts=len(ids), complete=n,
                    missing=len(ids)-n, won=won, lost=n-won, win_pct=100*won/n,
                    wins_per_100_attempts=100*won/len(ids),
                    violations=sum(g['violation'] not in ('', '0') for g in complete),
                    causes=json.dumps(counts, sort_keys=True),
                    substitutions=sum(int(g['misses']) for g in group) if policy=='nearest' else 0,
                    paths=len({g['path'] for g in complete}),
                    rate_paths=len({g['path'][::2] for g in complete}))
        for metric in ['p', 'u', 'trust']:
            a = [g[metric] for g in complete]
            info[metric] = statistics.fmean(a)
            q = statistics.quantiles(a, n=100, method='inclusive')
            distributions.append(dict(priority=key, policy=policy, metric=metric,
                mean=info[metric], sd=statistics.stdev(a), minimum=min(a), p05=q[4],
                median=q[49], p95=q[94], maximum=max(a)))
        rows.append(info)
        print(key, policy, n, won, n-won, info['p'], info['u'], info['paths'])
    for a, b in zip(games['exact'], games['nearest']):
        if a['result'] == 'missing':
            assert b['path'].startswith(a['path']) and b['first_miss']==a['first_miss']
        else:
            assert a == b
    for other in ['v1','exact','nearest']:
        matched = [(a,b) for a,b in zip(games['dynamic'], games[other])
                   if b['result'] != 'missing']
        wins = [(a,b) for a,b in matched if a['result'] == b['result'] == 'won']
        x = sum(a['result']=='won' and b['result']!='won' for a,b in matched)
        y = sum(a['result']!='won' and b['result']=='won' for a,b in matched)
        info = dict(priority=key, comparator=other, paired=len(matched),
                    only_dynamic_won=x, only_other_won=y, both_won=len(wins))
        for k in 'pu':
            diff = [a[k]-b[k] for a,b in matched]
            delta = statistics.fmean(diff)
            margin = 1.96*statistics.stdev(diff)/math.sqrt(len(diff))
            info.update({k+'_dynamic':statistics.fmean(a[k] for a,b in matched),
                         k+'_other':statistics.fmean(b[k] for a,b in matched),
                         k+'_delta':delta,k+'_low':delta-margin,k+'_high':delta+margin,
                         k+'_joint_win_delta':statistics.fmean(a[k]-b[k] for a,b in wins),
                         k+'_lower':sum(d<0 for d in diff),k+'_higher':sum(d>0 for d in diff)})
        pairs.append(info)
save('results.csv',rows)
save('paired.csv',pairs)
save('distribution.csv',distributions)
print('Checked 800,000 ordered rows, input hashes and exact-search prefixes.')
