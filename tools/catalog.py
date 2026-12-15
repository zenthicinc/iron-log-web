import re, json, sys
src = open('/home/user/iron-log/IronLog/Data/ExerciseCatalog.swift').read()
out = []; cat = None
i = 0
for m in re.finditer(r'static let (\w+): \[CatalogExercise\] = \[|\be\(', src):
    if m.group(1): cat = m.group(1); continue
    # parse args from m.end()
    j = m.end(); depth = 0; args = []; cur = ''; s = False
    while True:
        ch = src[j]
        if s:
            cur += ch
            if ch == '\\': cur += src[j+1]; j += 1
            elif ch == '"': s = False
        elif ch == '"': s = True; cur += ch
        elif ch in '[(': depth += 1; cur += ch
        elif ch in '])':
            if depth == 0: args.append(cur.strip()); break
            depth -= 1; cur += ch
        elif ch == ',' and depth == 0: args.append(cur.strip()); cur = ''
        else: cur += ch
        j += 1
    if len(args) < 6 or not args[0].startswith('"'): continue
    lst = lambda a: [x.strip().lstrip('.') for x in a.strip('[]').split(',') if x.strip()]
    e = {'key': json.loads(args[0]), 'name': json.loads(args[1]), 'equipment': args[2].lstrip('.'),
         'primary': lst(args[3]), 'secondary': lst(args[4]), 'cues': json.loads(args[5]),
         'tracking': 'weightReps', 'perSide': False, 'category': cat}
    for a in args[6:]:
        if a.startswith('side:'): e['perSide'] = 'true' in a
        elif a.startswith('.'): e['tracking'] = a[1:]
    out.append(e)
print(len(out), file=sys.stderr)
from collections import Counter
print(Counter(x['category'] for x in out), Counter(x['tracking'] for x in out), file=sys.stderr)
json.dump(out, open('/home/claude/web/src/data/catalog.json','w'), indent=0)
