import math,fitz
for i in range(3):
 n=5 if i!=1 else 6
 pts=lambda r:' '.join(f'{512+r*math.sin(2*math.pi*j/n)},{512-r*math.cos(2*math.pi*j/n)}' for j in range(n))
 green='#31e889'
 s='<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">'
 s+='<rect width="1024" height="1024" fill="#121918"/>'
 if i==0:
  s+=f'<polygon points="{pts(454)}" stroke="{green}" fill="none" stroke-width="7"/>'
  s+='<g transform="translate(66 54) scale(14)"><path d="M20 46V18h25v8H30v6h12v8H30v6H20Z" fill="#39ed8b"/><circle cx="46" cy="46" r="4" fill="#effff9"/></g>'
 if i==1:
  s+=f'<polygon points="{pts(444)}" stroke="#313b37" fill="none" stroke-width="3"/>'
  for j in range(0,6,2):
   s+=f'<g transform="rotate({60*j} 512 512)"><path d="M 129,291 L 512,70 707,183" fill="none" stroke="#27e785" stroke-width="9"/><path d="M135,318 L512,100 580,139" fill="none" stroke="#27e785" stroke-width="2"/></g>'
 if i==2:
  s+=f'<polygon points="{pts(469)}" fill="#24ca72"/>'
  for j in range(26):
   s+=f'<polygon points="{pts(457-j*17)}" fill="none" stroke="#0f4933" stroke-width="{2+j*.24}"/>'
 s+='</svg>'
 doc=fitz.open(stream=s.encode(),filetype="svg");doc[0].get_pixmap().save(f"tex{i}.png")
