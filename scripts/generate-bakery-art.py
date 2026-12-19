"""Generate the original bakery illustrations used by the storefront."""
from pathlib import Path
import math
import random

OUT = Path(__file__).resolve().parents[1] / "public/store/illustrations"
OUT.mkdir(parents=True, exist_ok=True)
defs = """<defs>
<linearGradient id="bread" x2=".2" y2="1"><stop stop-color="#ffe0a0"/><stop offset=".48" stop-color="#d8913f"/><stop offset="1" stop-color="#934818"/></linearGradient>
<linearGradient id="cookie" x2=".3" y2="1"><stop stop-color="#ffe2a1"/><stop offset=".55" stop-color="#d89a4b"/><stop offset="1" stop-color="#a45b27"/></linearGradient>
<linearGradient id="cake" x2="0" y2="1"><stop stop-color="#fff3d5"/><stop offset="1" stop-color="#e7b57f"/></linearGradient>
<linearGradient id="choc" x2=".8" y2="1"><stop stop-color="#945037"/><stop offset="1" stop-color="#482318"/></linearGradient>
<linearGradient id="gold" x2=".2" y2="1"><stop stop-color="#fff0ae"/><stop offset=".5" stop-color="#d99a3d"/><stop offset="1" stop-color="#a55b25"/></linearGradient>
<filter id="shadow" x="-30%" y="-40%" width="160%" height="190%"><feGaussianBlur stdDeviation="7"/></filter>
</defs>"""

def shadow(x,y,rx,ry):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="#542a16" opacity=".19" filter="url(#shadow)"/>'

def biscuit(x,y,s=1,angle=0):
    rng=random.Random(23)
    chips=[]
    for _ in range(24):
        a=rng.random()*math.tau; r=math.sqrt(rng.random())*46
        cx=math.cos(a)*r; cy=math.sin(a)*r*.72
        chips.append(f'<path d="M{cx-4:.1f} {cy-3:.1f}l6 -2 3 5 -5 3 -4 -2z" fill="#60301d"/><circle cx="{cx+1:.1f}" cy="{cy-2:.1f}" r="1.2" fill="#ad7351"/>')
    return f'<g transform="translate({x} {y}) rotate({angle}) scale({s})"><ellipse cy="7" rx="54" ry="39" fill="#9a5426"/><ellipse rx="54" ry="39" fill="url(#cookie)" stroke="#a75e28" stroke-width="1.5"/><ellipse rx="48" ry="34" fill="none" stroke="#f4c477" stroke-width="2" opacity=".7"/>' + ''.join(chips) + '</g>'

def loaf(x,y,s=1,angle=0):
    scores=''.join(f'<path d="M{a} -30 q-14 18 -10 39 q7 -14 23 -28 q7 -10 0 -15z" fill="#f6c47a" stroke="#b46c2c" stroke-width="2"/>' for a in [-48,-16,16,48])
    return f'<g transform="translate({x} {y}) rotate({angle}) scale({s})"><path d="M-88 10 C-87 -26 -53 -45 0 -44 C55 -44 87 -20 91 11 Q80 37 0 39 Q-75 36 -88 10Z" fill="url(#bread)" stroke="#a15b25" stroke-width="2"/>{scores}<path d="M-72 17 Q0 40 73 15" fill="none" stroke="#e8aa58" stroke-width="3" opacity=".7"/></g>'

def cake(x,y,s=1):
    return f'''<g transform="translate({x} {y}) scale({s})">
    <ellipse cy="43" rx="72" ry="19" fill="#e6c9a1"/><ellipse cy="39" rx="70" ry="17" fill="#fff5df"/>
    <path d="M-54 -25 L-54 24 Q-51 43 0 44 Q50 42 54 24 L54 -25Z" fill="url(#cake)"/>
    <path d="M-54 4 Q0 25 54 4 L54 13 Q0 35 -54 13Z" fill="#a65838"/>
    <ellipse cy="-25" rx="54" ry="20" fill="#fff1d2" stroke="#e3b88c"/>
    <path d="M-54 -25 Q-47 -15 -43 -9 Q-37 -1 -32 -13 Q-23 -16 -17 -9 Q-10 -1 -5 -11 Q4 -16 12 -9 Q22 0 27 -13 Q37 -17 42 -12 Q51 -7 54 -25 Q0 -4 -54 -25Z" fill="#fff2d6"/>
    <g fill="#b9472a" stroke="#91361f" stroke-width="1.5"><path d="M-22 -35 q-13 -13 0 -18 q13 0 10 9z"/><path d="M0 -40 q-12 -15 0 -20 q14 2 12 10z"/><path d="M19 -31 q-10 -15 2 -20 q13 2 10 12z"/></g>
    <g fill="#69823b"><path d="M-24 -52 l-4 -6 9 4 4 -5 -1 8z"/><path d="M-1 -59 l-5 -7 8 4 7 -5 -3 9z"/><path d="M20 -51 l-4 -6 9 4 5 -5 -2 8z"/></g></g>'''

def chocolate(x,y,s=1,angle=0):
    pieces=''
    for i in range(3):
        for j in range(3):
            a=-45+i*30; b=-42+j*27
            pieces+=f'<g transform="translate({a} {b})"><rect width="27" height="24" rx="3" fill="#4b2519"/><rect x="2" y="1" width="23" height="19" rx="2" fill="url(#choc)" stroke="#a46645"/><path d="M5 15V5h15" fill="none" stroke="#b87b54" opacity=".7"/></g>'
    return f'<g transform="translate({x} {y}) rotate({angle}) scale({s})">{pieces}</g>'

def gift(x,y,s=1):
    return f'''<g transform="translate({x} {y}) scale({s})"><path d="M-56 -18 L-56 43 L0 59 L56 41 L56 -18 L0 -34Z" fill="#a85a30"/><path d="M0 -5 L56 -22 V41 L0 59Z" fill="#854422"/><path d="M-61 -26 L0 -43 L61 -26 L0 -9Z" fill="#d9924b"/><path d="M-61 -26 L0 -9 V5 L-61 -12Z" fill="#be7339"/><path d="M0 -9 L61 -26 V-12 L0 5Z" fill="#a96330"/><path d="M-12 -39 L3 -43 L19 -38 L4 -33 L4 57 L-10 53 L-10 -35Z" fill="#f3c568"/><path d="M-41 -31 L-28 -35 L33 -18 L20 -14Z" fill="#f6d17e"/><path d="M0 -39 C-38 -44 -31 -68 -12 -58 Q-2 -51 0 -39 C8 -68 36 -63 26 -49 Q19 -40 0 -39Z" fill="none" stroke="#e5ad4c" stroke-width="6"/></g>'''

def write(name,bg,art,w=360,h=230):
    (OUT/f"{name}.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img">{defs}<rect width="{w}" height="{h}" fill="{bg}"/>{art}</svg>')

write("biscuits","#f6dfb8", shadow(180,174,100,15)+biscuit(138,129,.94,-18)+biscuit(205,143,1.04,12))
write("cakes","#f3d7c5", shadow(180,179,79,12)+cake(180,123,1.18))
write("chocolates","#e6c5ad", shadow(181,173,90,14)+chocolate(170,125,1.18,-18)+chocolate(222,151,.55,17))
write("breads","#eed5aa", shadow(180,174,104,15)+loaf(176,128,1.08,-8))
write("gifts","#eddbb8", shadow(180,179,82,13)+gift(180,132,1.15))
write("snacks","#e4dfb9", shadow(180,174,98,14)+biscuit(130,139,.72,-15)+loaf(196,120,.77,16)+biscuit(213,153,.61,12))
hero = """<path d="M0 0H820V420H0Z" fill="#edc47e"/><circle cx="520" cy="180" r="210" fill="#f5d79d"/><path d="M0 350 Q170 300 340 355 T820 330 V420 H0Z" fill="#d9a35c"/>
<path d="M35 380 Q200 341 354 384 T810 365" fill="none" stroke="#c28c46" stroke-width="2" opacity=".6"/>"""
hero+=shadow(435,342,300,37)+loaf(372,202,1.8,-15)+cake(646,213,1.85)+chocolate(535,293,1.12,20)+biscuit(267,303,1.14,-18)+biscuit(343,321,1.15,10)+biscuit(192,326,.77,-5)
hero+='''<g fill="none" stroke="#a87939" stroke-width="3" opacity=".8"><path d="M68 291 Q112 223 141 172"/><path d="M79 297 Q118 250 163 209"/></g>'''
for x,y in [(104,236),(114,220),(124,203),(134,187),(117,263),(132,247),(147,230)]:
    hero+=f'<path d="M{x} {y} q-18 -5 -17 -18 q15 2 17 18 M{x} {y} q17 -1 20 -15 q-14 0 -20 15" fill="#b98a41"/>'
write("hero","#edc47e",hero,820,420)
