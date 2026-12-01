"""Builds yc-2018.json … yc-2025.json and yc-top50.json from YC's public directory.

Source: the yc-oss mirror of YC's company directory (https://yc-oss.github.io/api/companies/all.json).
Run:  curl -s -o all.json https://yc-oss.github.io/api/companies/all.json
      curl -s -o meta.json https://yc-oss.github.io/api/meta.json
      python3 -I build_yc.py all.json meta.json <out dir>

"Top" means best outcome so far, using what the directory publishes (it has no revenue or valuation):
  1. shut-down companies are left out;
  2. YC's own Top Companies list first (YC picks these by valuation and revenue);
  3. then by team size, the best public sign of scale;
  4. ties: public, then acquired, then active; then by name.

It also writes yc-calibration.json: what the whole directory says about the two things the factory model cannot take from
50 companies: how much bigger the biggest companies get (the tail), and how often a company that reached real size is later
sold, listed or shut down. Team size stands in for size, because the directory has no revenue.
"""
import json
import math
import re
import sys

SRC = 'https://yc-oss.github.io/api/companies/all.json'
STATUS_ORDER = {'Public': 0, 'Acquired': 1, 'Active': 2}
YEARS = range(2018, 2026)
N = 50


def score(c):
    return (0 if c['top_company'] else 1, -(c['team_size'] or 0), STATUS_ORDER.get(c['status'], 3), c['name'].lower())


def record(c, rank):
    year = int(c['batch'][-4:])
    return {
        'rank': rank,
        'name': c['name'],
        'batch': c['batch'],
        'year': year,
        'status': c['status'],
        'team': c['team_size'] or 0,
        'what': (c['one_liner'] or '').strip(),
        'industry': c['industry'] or '',
        'topCompany': bool(c['top_company']),
        'website': c['website'] or '',
        'yc': c['url'],
    }


def write(path, title, description, rows, as_of):
    doc = {
        'format': 'factory-companies',
        'version': 1,
        'title': title,
        'description': description,
        'source': SRC,
        'asOf': as_of,
        'ranking': 'Shut-down companies left out. YC Top Companies first, then by team size; ties go public, acquired, active, then by name. '
                   'Team size is self-reported in YC\'s directory and can be stale. The directory has no revenue or valuation.',
        'companies': [record(c, k + 1) for k, c in enumerate(rows)],
    }
    with open(path, 'w') as f:
        json.dump(doc, f, indent=1, ensure_ascii=False)
        f.write('\n')


STRONG_BAR = 51   # people: the bar for the Strong profile in engine.js (ycTier), for a company at least 7 years old
SIZE_BAR = 20     # people: a company that has raised a Series A and hired


def year_of(c):
    m = re.search(r'(\d{4})$', c.get('batch') or '')
    return int(m.group(1)) if m else 0


def calibration(allc, as_of):
    def group(lo, hi):
        cs = [c for c in allc if lo <= year_of(c) <= hi]
        team = lambda c: c['team_size'] or 0
        big = [team(c) / STRONG_BAR for c in cs if team(c) >= STRONG_BAR and c['status'] != 'Inactive']
        sized = [c for c in cs if team(c) >= SIZE_BAR]
        st = lambda k: round(100 * sum(1 for c in sized if c['status'] == k) / len(sized), 1)
        return {
            'batches': f'{lo}–{hi}', 'companies': len(cs),
            'reachedStrongBar': len(big), 'reachedStrongBarPct': round(100 * len(big) / len(cs), 1),
            # of the companies at or above the Strong bar, the share that are k times that size
            'timesTheBarPct': {str(k): round(100 * sum(1 for x in big if x >= k) / len(big), 1) for k in (2, 5, 10, 20)},
            'medianTimesTheBar': round(sorted(big)[len(big) // 2], 1), 'largestTimesTheBar': round(max(big)),
            # exponent of the power law above the bar (Hill estimator): P(size ≥ x × bar) ≈ x^-a
            'tailExponent': round(len(big) / sum(math.log(x) for x in big), 2),
            'reached20People': len(sized),
            'of20PeoplePct': {'soldOrListed': round(st('Acquired') + st('Public'), 1), 'shutDown': st('Inactive'), 'stillPrivate': st('Active')},
        }
    return {
        'title': 'What YC\'s directory says about tails and exits', 'source': SRC, 'asOf': as_of,
        'note': 'Team size stands in for company size; it is self-reported and can be stale. A shut-down company keeps its last team size. '
                'Younger batches have had less time to grow or be sold, so the older group shows where the younger one is heading.',
        'strongBarPeople': STRONG_BAR, 'sizeBarPeople': SIZE_BAR,
        'groups': [group(2014, 2017), group(2018, 2019), group(2020, 2021), group(2018, 2020)],
    }


def main(all_path, meta_path, out):
    allc = json.load(open(all_path))
    as_of = json.load(open(meta_path))['last_updated'][:10]
    pool = [c for c in allc if c.get('batch') and re.search(r'(\d{4})$', c['batch']) and int(c['batch'][-4:]) in YEARS and c['status'] != 'Inactive']
    for y in YEARS:
        rows = sorted((c for c in pool if int(c['batch'][-4:]) == y), key=score)[:N]
        batches = sorted({c['batch'] for c in allc if c.get('batch', '').endswith(str(y))})
        write(f'{out}/yc-{y}.json', f'YC {y}: top {N}', f'The {N} best-performing companies from YC\'s {y} batches ({", ".join(batches)}).', rows, as_of)
        print(y, len(rows), 'top:', ', '.join(c['name'] for c in rows[:5]))
    rows = sorted(pool, key=score)[:N]
    write(f'{out}/yc-top50.json', f'YC 2018–2025: top {N}', f'The {N} best-performing companies from all YC batches 2018–2025.', rows, as_of)
    print('top50 by year:', {y: sum(1 for c in rows if c['batch'].endswith(str(y))) for y in YEARS})
    cal = calibration(allc, as_of)
    with open(f'{out}/yc-calibration.json', 'w') as f:
        json.dump(cal, f, indent=1, ensure_ascii=False)
        f.write('\n')
    for g in cal['groups']:
        print('calibration', g['batches'], 'tail', g['timesTheBarPct'], 'exponent', g['tailExponent'], 'of 20+ people', g['of20PeoplePct'])


if __name__ == '__main__':
    main(*sys.argv[1:4])
