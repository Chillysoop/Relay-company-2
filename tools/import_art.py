"""Bring the original game's own paintings into this repo. usage: import_art.py <old repo>/defold/assets
Rooms are normalised to 1366x768 painting space; the see-through part of a window becomes alpha 0."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
A, O = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'src', 'art'); os.makedirs(O, exist_ok=True)
def cover(im, w=1366, h=768, ay=.5):
    k = max(w / im.width, h / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS) if abs(k - 1) > .001 else im; x, y = (im.width - w) // 2, round((im.height - h) * ay); return im.crop((x, y, x + w, y + h))
def save(im, n, q=84): im.save(f'{O}/{n}.webp', quality=q, method=6, exact=True); return os.path.getsize(f'{O}/{n}.webp')
def hole(im, seed, lum=34, grow=2):
    a = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(2.2))) < lum; l, _ = nd.label(a); m = l == l[seed[1], seed[0]]; m = nd.binary_fill_holes(nd.binary_closing(m, iterations=6)); m = nd.binary_dilation(m, iterations=grow) if grow > 0 else nd.binary_erosion(m, iterations=-grow); return Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.8))
def poly(p): m = Image.new('L', (1366, 768)); ImageDraw.Draw(m).polygon(p, fill=255); return m.filter(ImageFilter.GaussianBlur(.8))
rooms = {'hq': ('control-room-operator-v2.png', .5), 'chart': ('overworld-observatory.png', .5), 'cockpit': ('ship-events/cockpit.png', .5), 'deck': ('crew-deck-open.png', .5), 'quarters': ('crew-quarters.png', .5), 'trade': ('trade-bay.png', .5), 'medbay': ('medbay-room-v1.png', .5), 'combo': ('combobulator-room-v1.png', .5), 'relics': ('relic-gallery-room-v1.png', .5), 'casino': ('casino/casino-room.png', .5), 'fuel': ('ship-fuel-room-v1.png', .5), 'bridge': ('ship-events/bridge.png', .25), 'pilot': ('pilot-menu/chassis.png', .5), 'advance': ('advancement/chassis-v2.png', .5), 'company': ('new-company/chassis.png', .5), 'dispatch': ('crew-expeditions/dispatch-station.png', .5)}
WIN = json.load(open(os.path.join(os.path.dirname(__file__), 'windows.json'))) if os.path.exists(os.path.join(os.path.dirname(__file__), 'windows.json')) else {}
tot = 0
for n, (f, ay) in rooms.items():
    im = cover(Image.open(f'{A}/{f}').convert('RGBA'), ay=ay)
    if n in WIN: w = WIN[n]; m = poly([tuple(p) for p in w]) if isinstance(w[0], list) else hole(im, w[:2], *w[2:]); im.putalpha(Image.fromarray(255 - np.asarray(m)))
    tot += save(im if im.getextrema()[3][0] < 255 else im.convert('RGB'), 'room-' + n)
for p in 'apocalypse canyon coast frost fungal furnace haunted thumb eclipse worldfall'.split():
    s = {'eclipse': 'planet-surface-eclipse', 'worldfall': 'planet-mellow-ultimate'}.get(p, 'planet-mellow-' + p); tot += save(Image.open(f'{A}/{s}.png').convert('RGB'), 'land-' + p, 86); tot += save(Image.open(f'{A}/planet-bazaars/bazaar-{"ultimate" if p == "worldfall" else p}.png').convert('RGB'), 'bazaar-' + p, 82)
for n in 'broadcast chorus door freight funeral knock moon quarantine sunrise teapot'.split(): im = Image.open(f'{A}/space-contacts-v2/{n}.png').convert('RGBA'); im.thumbnail((760, 460), Image.LANCZOS); tot += save(im, 'contact-' + n)
for n in 'vessel fauna anomaly'.split(): im = Image.open(f'{A}/ship-events/{n}.png').convert('RGBA'); im = im.crop(im.getbbox()); im.thumbnail((760, 460), Image.LANCZOS); tot += save(im, 'contact-' + n)
im = Image.open(f'{A}/pilot-menu/salvage-ship.png').convert('RGBA'); tot += save(im.crop(im.getbbox()), 'ship')
im = Image.open(f'{A}/advancement/p07-bust.png').convert('RGBA'); im = im.crop(im.getbbox()); im.thumbnail((300, 420), Image.LANCZOS); tot += save(im, 'p07', 88)
for n in 'compendium history items load new options quit roadmap tutorial'.split(): tot += save(Image.open(f'{A}/pilot-menu/hover-{n}.png').convert('RGBA'), 'hover-' + n, 90)
solid = lambda im: im.crop(im.getchannel('A').point(lambda v: 255 if v > 140 else 0).getbbox())
for n in ('monitor',): im = solid(Image.open(f'{A}/ui-art-pass-20261017/{n}.png').convert('RGBA')); im.thumbnail((900, 900), Image.LANCZOS); tot += save(im, 'frame-' + n, 90); print(n, im.size)
for a, b in {'battle': 'fight', 'elite': 'elite', 'worldboss': 'boss', 'survey': 'event', 'guild': 'recruit', 'cache': 'cache', 'worksite': 'bazaar', 'junction': 'medbay', 'party_pennant': 'pennant'}.items(): Image.open(f'{A}/destination-icons/{a}.png').convert('RGBA').save(f'{O}/site-{b}.webp', lossless=True); 
print(round(tot / 1e6, 1), 'MB', len(os.listdir(O)), 'files')
