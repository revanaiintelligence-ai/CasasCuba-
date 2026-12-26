# Extrae los artículos estáticos de tests/fixtures/blog a un JSON con bloques (subtítulo / párrafo).
# Los enlaces se convierten a [texto](url). Sin etiquetas en línea adicionales.
import re, glob, json, html, sys
from datetime import datetime, timedelta, timezone

def texto_de(fragmento):
    def enlace(m):
        href = re.search(r'href="([^"]+)"', m.group(1)).group(1)
        etiqueta = html.unescape(re.sub(r'<[^>]+>', '', m.group(2)))
        return '[' + etiqueta + '](' + href + ')'
    t = re.sub(r'<a\s([^>]*)>(.*?)</a>', enlace, fragmento, flags=re.S)
    t = re.sub(r'<[^>]+>', '', t)
    return re.sub(r'\s+', ' ', html.unescape(t)).strip()

def bloques(cuerpo):
    out = []
    for m in re.finditer(r'<(h2|p)(\s[^>]*)?>(.*?)</\1>|<hr\s*/?>', cuerpo, re.S):
        if m.group(0).startswith('<hr'):
            continue
        clase = m.group(2) or ''
        if 'lang-tag' in clase:
            continue
        tipo = 'subtitulo' if m.group(1) == 'h2' else 'parrafo'
        t = texto_de(m.group(3))
        if t:
            out.append({'tipo': tipo, 'texto': t})
    return out

arts = []
base = datetime(2026, 12, 25, 12, 0, tzinfo=timezone.utc)
for n, f in enumerate(sorted(glob.glob('tests/fixtures/blog/*/index.html'))):
    slug = f.split('/')[2]
    if slug == '':
        continue
    s = open(f, encoding='utf-8').read()
    m = re.search(r'<article class="articulo">(.*?)</article>', s, re.S)
    if not m:
        continue
    cuerpo = m.group(1)
    titulo = texto_de(re.search(r'<h1[^>]*>(.*?)</h1>', cuerpo, re.S).group(1))
    lang = re.search(r'lang-tag">([^<·]+)', cuerpo)
    idioma = 'en' if lang and 'English' in lang.group(1) else 'es'
    desc = re.search(r'<meta name="description" content="([^"]*)"', s)
    arts.append({
        'slug': slug, 'titulo': titulo, 'idioma': idioma,
        'meta_descripcion': html.unescape(desc.group(1)) if desc else '',
        'cuerpo': bloques(cuerpo.split('</h1>', 1)[1]),
        'publicado_at': (base - timedelta(minutes=n)).isoformat(),
    })
json.dump(arts, open('/tmp/articulos.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(arts), 'articulos;', sum(len(a['cuerpo']) for a in arts), 'bloques;', sum(1 for a in arts if a['idioma']=='en'), 'en ingles')
print('sin titulo:', [a['slug'] for a in arts if not a['titulo']])
print('enlaces:', sum(t['texto'].count('](') for a in arts for t in a['cuerpo']))
