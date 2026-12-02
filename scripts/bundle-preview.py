"""Bundle a Next.js static export (out/) into ONE self-contained HTML file for the Claude preview host.
- inlines CSS (fonts as data URIs), JS chunks and the logo
- removes references the host can't serve (stylesheet/font hints in the RSC payload)
- emits head content + a tiny script that moves it into <head>, so React hydrates cleanly
  even though the host wraps the file in its own document skeleton."""
import re, os, base64, glob, sys
OUT, DEST = sys.argv[1], sys.argv[2]
os.chdir(OUT)
html = open('index.html', encoding='utf-8').read()
rd = lambda p: open(p.lstrip('/'), encoding='utf-8').read()
b64 = lambda p, mime: f'data:{mime};base64,' + base64.b64encode(open(p.lstrip('/'), 'rb').read()).decode()
def js_safe(s): return s.replace('\ufffd', '\\ufffd').replace('</script', '<\\/script').replace('<!--', '<\\!--')

head = re.search(r'<head>(.*)</head>', html, re.S).group(1)
body = re.search(r'<body[^>]*>(.*)</body>', html, re.S).group(1)
html_attrs = re.search(r'<html([^>]*)>', html).group(1)
cls = re.search(r'class="([^"]*)"', html_attrs).group(1)

# --- CSS ---
for href in re.findall(r'<link rel="stylesheet" href="(/_next/[^"]+\.css)"[^>]*/?>', head):
    css = rd(href)
    css = re.sub(r'url\((/_next/static/media/[^)]+)\)', lambda m: 'url(' + b64(m.group(1), 'font/woff2') + ')', css)
    head = re.sub(r'<link rel="stylesheet" href="' + re.escape(href) + r'"[^>]*/?>', lambda m: '<style>' + css + '</style>', head)
head = re.sub(r'<link rel="preload"[^>]*/?>', '', head)

# --- JS: collect chunk scripts from head/body, inline them at the end of body ---
srcs = []
def grab(m):
    srcs.append(m.group(1)); return ''
head = re.sub(r'<script src="(/_next/[^"]+)"[^>]*></script>', grab, head)
body = re.sub(r'<script src="(/_next/[^"]+)"[^>]*></script>', grab, body)
srcs = [s for s in srcs if 'polyfills' not in s]
runtime = [s for s in srcs if '/webpack-' in s]
eager = [s for s in srcs if s not in runtime]
skip = ('webpack-', 'main-', 'framework-', 'polyfills-')
lazy = ['/' + p for p in glob.glob('_next/static/chunks/*.js')
        if '/' + p not in eager and not os.path.basename(p).startswith(skip)]
tail = ''.join('<script>' + js_safe(rd(p)) + '</script>' for p in eager + lazy + runtime)

# --- RSC payload: drop stylesheet/font hints and the stylesheet link (CSS is inlined) ---
body = re.sub(r'\d*:HL\[[^\]]*?\]\\n', '', body)
body = re.sub(r'\[\\"\$\\",\\"link\\",\\"\d+\\",\{\\"rel\\":\\"stylesheet\\",\\"href\\":\\"/_next/static/css/[^}]*\}\]', 'null', body)

# --- images ---
logo = b64('z-logo.svg', 'image/svg+xml')
head = head.replace('/z-logo.svg', logo)
body = body.replace('/z-logo.svg', logo)
icon = b64('icon.svg', 'image/svg+xml')
head = re.sub(r'<link rel="icon" href="/icon\.svg[^"]*"', '<link rel="icon" href="' + icon + '"', head)
head = re.sub(r'<link rel="apple-touch-icon"[^>]*>', '', head)

mover = ('<script>(function(){var s=document.currentScript,h=document.head,n,a=[];'
         'for(n=s.previousSibling;n;n=n.previousSibling)a.unshift(n);'
         'a.forEach(function(x){h.appendChild(x)});'
         'var r=document.documentElement;r.lang="en";'
         + ''.join(f'r.classList.add("{c}");' for c in cls.split()) +
         's.parentNode.removeChild(s);})()</script>')

tail = tail.replace('"/z-logo.svg"', '"' + logo + '"')
page = head + mover + body + tail
open(DEST, 'w', encoding='utf-8').write(page)
left = sorted(set(re.findall(r'/_next/static/[^"\\\s)]+', page)))
print('z-logo refs left:', page.count('/z-logo.svg'))
print('eager', len(eager), 'lazy', len(lazy), 'runtime', len(runtime))
print('size MB', round(len(page) / 1e6, 2), '| fffd', page.count('\ufffd'))
print('remaining _next asset refs:', left[:10])
