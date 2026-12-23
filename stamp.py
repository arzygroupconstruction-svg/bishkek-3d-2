# Запускать после правок и перед публикацией: python3 stamp.py
# Ставит номер версии на все файлы карты, чтобы браузеры не смешивали старые файлы с новыми.
import glob, hashlib, json, re, time
files = sorted(f for f in glob.glob('*.js') + glob.glob('data/*') + ['style.css'] if not f.startswith('._'))
v = hashlib.sha1(b''.join(open(f, 'rb').read() for f in files)).hexdigest()[:8]
modules = [f for f in files if f in ('city.js', 'holo.js', 'silhouettes.js') or f.startswith('model-')]
THREE = 'https://cdn.jsdelivr.net/npm/three@0.180.0/'
page = open('index.html').read()
# по этому номеру Android-приложение понимает, что на сайте карта новее, чем у него
if f'?v={v}' not in page: page = re.sub(r'(name="arzy-version" content=")\d+', rf'\g<1>{int(time.time())}', page)
page = re.sub(r'(src|href)="([\w-]+\.(?:js|css))(?:\?v=\w+)?"', rf'\1="\2?v={v}"', page)
page = re.sub(r'  <script type="importmap">.*?</script>\n', '', page, flags=re.S)
table = json.dumps({'imports': {'three': THREE + 'build/three.module.js', 'three/addons/': THREE + 'examples/jsm/', **{f'./{f}': f'./{f}?v={v}' for f in modules}}})
page = page.replace('  <script src="objects.js', f'  <script type="importmap">{table}</script>\n  <script src="objects.js', 1)
open('index.html', 'w').write(page)
print('версия', v)
