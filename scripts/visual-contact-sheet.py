"""Create before/after contact sheets from actual captures (not mockups)."""
import pathlib,sys
from PIL import Image,ImageDraw,ImageFont
root=pathlib.Path(sys.argv[1]);target=pathlib.Path(sys.argv[2]);target.mkdir(parents=True,exist_ok=True)
before,after=sys.argv[3:5] if len(sys.argv)>=5 else ("RC12","RC13")
font=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",24)
titlefont=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",34)
small=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",19)
def sheet(names,name,kind):
    # Each row contains the same screen in the baseline and current build.
    columns=2;thumbw,thumbh=(800,500) if kind=="desktop" else (320,710)
    padding=22;head=100;rowh=thumbh+55
    canvas=Image.new("RGB",(columns*thumbw+(columns+1)*padding,head+rowh*len(names)+padding),"#171819")
    d=ImageDraw.Draw(canvas);d.text((padding,12),f"Torn Companion  |  {before} → {after}",fill="#e6b76d",font=titlefont)
    d.text((padding,58),f"BEFORE · {before}",fill="#e9e7e1",font=font);d.text((thumbw+2*padding,58),f"AFTER · {after}",fill="#e9e7e1",font=font)
    for i,filename in enumerate(names):
        y=head+i*rowh;d.text((padding,y),filename.replace(".png","").replace("-"," · "),fill="#b6b4af",font=small)
        for j,phase in enumerate(("before","after")):
            im=Image.open(root/phase/filename).convert("RGB")
            im.thumbnail((thumbw,thumbh),Image.Resampling.LANCZOS)
            x=padding+j*(thumbw+padding)+(thumbw-im.width)//2
            canvas.paste(im,(x,y+30));d.rectangle((x-1,y+29,x+im.width,y+30+im.height),outline="#505257",width=1)
    canvas.save(target/name,optimize=True)
desktop=["workspace-1440-"+s+".png" for s in ["home","jump","training","money","inventory","merits","activities","inbox","settings","onboarding"]]+["hud-1440-home.png","native-1440-badge.png","native-1440-gym.png"]
mobile=[n.replace("1440","360") for n in desktop]
for i in range(0,len(desktop),4):sheet(desktop[i:i+4],f"desktop-{i//4+1}.png","desktop")
for i in range(0,len(mobile),4):sheet(mobile[i:i+4],f"narrow-{i//4+1}.png","narrow")
