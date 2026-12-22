"""Genera tutte le icone di Squilla da un solo disegno. Uso: python3 attrezzi/icone.py (richiede cairosvg e Pillow)."""
import cairosvg, io, os
from math import cos, sin, radians
from PIL import Image
D=os.path.join(os.path.dirname(__file__),'..','icons')
ORO,CREMA,BRONZO,BLU,NOTTE='#F5A623','#F6EBD8','#DCC59A','#1F3A5F','#16294A'
def P(rx,ry,r,a,c=64):
    a=radians(a-90); return c+rx*r*cos(a), c+ry*r*sin(a)
def d(p,chiudi=True): return 'M'+'L'.join('%.2f %.2f'%q for q in p)+('Z' if chiudi else '')
def stella(rx,ry,r1,r2,n): return d([P(rx,ry,r1 if i%2==0 else r2,i*180/n) for i in range(2*n)])
def el(rx,ry,f): return f'<ellipse cx="64" cy="64" rx="{rx}" ry="{ry}" fill="{f}"/>'
def campana(acceso=False,piccola=False):
    c=ORO if acceso else BRONZO
    if piccola: # per 16-24 px: otto punte, tratti larghi
        return el(48,58,BRONZO)+el(38,47,NOTTE)+f'<path d="{stella(38,47,1,.5,8)}" fill="{CREMA}"/>'+el(14,17,NOTTE)+el(10,12.5,ORO if acceso else CREMA)
    return el(44,54,BRONZO)+el(38,47.5,NOTTE)+f'<path d="{stella(38,47.5,.97,.5,12)}" fill="{CREMA}"/>'+el(11,13.5,BLU)+el(8,10,c)
def svg(corpo,fondo=None,r=28,scala=1):
    f=f'<rect width="128" height="128" rx="{r}" fill="{fondo}"/>' if fondo else ''
    t=f'<g transform="translate({64*(1-scala)} {64*(1-scala)}) scale({scala})">{corpo}</g>' if scala!=1 else corpo
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">{f}{t}</svg>'
def mono(): # una tinta: i vuoti sono veri vuoti
    def e(rx,ry): return f'M{64-rx} 64a{rx} {ry} 0 1 0 {2*rx} 0a{rx} {ry} 0 1 0 {-2*rx} 0Z'
    s=stella(41,51,1,.5,8)
    return f'<path fill-rule="evenodd" fill="#fff" d="{e(52,62)}{e(43,53)}"/><path fill-rule="evenodd" fill="#fff" d="{s}{e(13,16)}"/><path fill="#fff" d="{e(7,9)}"/>'
def png(s,n,nome):
    b=cairosvg.svg2png(bytestring=s.encode(),output_width=n,output_height=n)
    if nome: open(os.path.join(D,nome),'wb').write(b)
    return Image.open(io.BytesIO(b)).convert('RGBA')
def scrivi(nome,s): open(os.path.join(D,nome),'w').write(s)
def pavimento():
    rx,ry,r0,T,n=43,53,.2,4,12
    R=lambda t:r0*(1/r0)**(t/T)
    o=''
    for k in range(n):
        for s in (1,-1):
            p=[P(rx,ry,R(T*i/28),k*30+s*15*T*i/28) for i in range(29)]
            o+=f'<path class="filo" pathLength="1" style="--i:{k}" d="{d(p,False)}"/>'
    return f'<svg class="pavimento" xmlns="http://www.w3.org/2000/svg" viewBox="12 4 104 120" aria-hidden="true"><ellipse class="orlo" pathLength="1" cx="64" cy="64" rx="47" ry="57"/><g>{o}</g><ellipse class="centro" cx="64" cy="64" rx="10.4" ry="12.8"/></svg>'
if __name__=='__main__':
    N=svg(campana(),BLU); A=svg(campana(True),BLU)
    scrivi('icona.svg',N); scrivi('icona-notifica.svg',A); scrivi('icona-monocroma.svg',svg(mono(),scala=.82)); scrivi('pavimento.svg',pavimento())
    pN,pA=svg(campana(piccola=True),BLU),svg(campana(True,True),BLU)
    for n in (16,24,32): png(pN,n,f'favicon-{n}.png'); png(pA,n,f'favicon-notifica-{n}.png')
    for n in (48,96,192,256,512,1024): png(N,n,f'icona-{n}.png')
    png(A,192,'icona-notifica-192.png')
    png(svg(campana(),BLU,0,.9),180,'apple-touch-icon.png')
    png(svg(campana(),BLU,0,.74),512,'icona-maskable-512.png')
    png(svg(mono(),scala=.66),512,'icona-monocroma-512.png'); png(svg(mono()),96,'distintivo-96.png')
    im=[png(pN,n,None) for n in (16,24,32)]+[png(N,n,None) for n in (48,64,128,256)]
    im[-1].save(os.path.join(D,'squilla.ico'),sizes=[i.size for i in im],append_images=im[:-1])
    png(svg(campana(),BLU,28,1),1024,None).save(os.path.join(D,'squilla.icns'))
