"""Original non-musical, short game effects. No source music or recordings."""
from pathlib import Path
import numpy as np, subprocess
from scipy.signal import butter,sosfilt
from scipy.io.wavfile import write
import sys
SR=44100
OUT=Path(sys.argv[1] if len(sys.argv)>1 else "public/audio/sfx")
OUT.mkdir(parents=True,exist_ok=True)
COUNTS={'blade':3,'dagger':3,'hammer':3,'arrow':2,'magic':3,'lightning':2,'light':2,'heal':2,'shield':2,'critical':2,'cast':3,'charge':1,'fall':1,'finale':1,'victory':1}
LENGTH={'blade':.64,'dagger':.48,'hammer':.82,'arrow':.53,'magic':1.10,'lightning':.98,'light':.85,'heal':1.10,'shield':.85,'critical':.55,'cast':.48,'charge':.55,'fall':.76,'finale':1.35,'victory':1.20}
TARGET={'blade':-14.0,'dagger':-15.5,'hammer':-13.0,'arrow':-15.5,'magic':-14.5,'lightning':-14.0,'light':-16.5,'heal':-19.0,'shield':-16.5,'critical':-14.0,'cast':-22.0,'charge':-21.0,'fall':-16.0,'finale':-13.5,'victory':-17.0}
def tvec(d):return np.arange(round(d*SR))/SR
def env(t,attack,decay):return (1-np.exp(-t/max(.0005,attack)))*np.exp(-t/decay)
def band(r,t,lo,hi):
    x=sosfilt(butter(2,[lo,hi],fs=SR,btype='bandpass',output='sos'),r.standard_normal(len(t)))
    return x/max(.001,np.sqrt(np.mean(x*x)))
def puff(r,d,lo,hi,attack,decay):
    t=tvec(d);return band(r,t,lo,hi)*env(t,attack,decay)
def resonances(r,d,frequencies,decays,amps,attack=.002,drop=.07):
    t=tvec(d);y=np.zeros(len(t))
    for freq,decay,amp in zip(frequencies,decays,amps):
        f=freq*r.uniform(.93,1.07)
        phase=2*np.pi*f*(t+drop*decay*(1-np.exp(-t/decay)))+r.uniform(-.3,.3)
        y+=amp*np.sin(phase)*env(t,attack,decay)
    return y
def body(r,d,f=122,weight=1):
    # More substantial contact plus multiple body/room resonances. Sustain the
    # mids audibly rather than producing only a narrow digital tick.
    y=resonances(r,d,[f,f*1.74,f*2.37,f*3.78],[.13,.15,.105,.060],[.76,.53,.34,.14],drop=.20)
    y+=.42*puff(r,d,120,1520,.008,.097)+.11*puff(r,d,700,2500,.002,.022)
    return weight*y
def mix(d,*layers):
    y=np.zeros(round(d*SR))
    for a,g,at in layers:
        i=round(at*SR);n=min(len(a),len(y)-i)
        if n>0:y[i:i+n]+=g*a[:n]
    return y
def sweep(r,d,f0,f1,attack,decay):
    t=tvec(d);k=(f1-f0)/max(d,.001)
    return np.sin(2*np.pi*(f0*t+k*t*t/2)+r.uniform(0,np.pi*2))*env(t,attack,decay)
def air(r,d,lo,hi,attack,decay):
    t=tvec(d);a=band(r,t,lo,hi);taper=env(t,attack,decay)
    # Slowly changing pressure without a repeating hiss.
    return a*taper*(.8+.2*np.sin(2*np.pi*(6+r.uniform(-1.4,1.4))*t+r.uniform(0,6)))
def chime_texture(r,d,base,attack,decay):
    # Inharmonic sparkling texture rather than a melody or chord progression.
    y=resonances(r,d,[base,base*1.37,base*1.91,base*2.63],[decay,decay*.83,decay*.58,decay*.32],[.38,.24,.16,.065],attack=attack,drop=-.045)
    return y+.12*air(r,d,1000,4200,attack,decay*.7)
def build(kind,take):
    r=np.random.default_rng(20261231+sum(ord(c) for c in kind)*100+take*763)
    d=LENGTH[kind];v=r.uniform(.94,1.06)
    if kind=='blade':
        # A genuinely audible sword pass, forceful contact and pressure tail.
        # Ring is restricted to a short low-mid resonance, no scraping noise.
        return mix(d,(body(r,.54,126*v),.78,0),
          (air(r,.53,230,2400,.020,.142),.56,0),
          (puff(r,.27,450,3100,.007,.081),.30,.012),
          (resonances(r,.34,[380*v,690*v,1060*v],[.12,.09,.06],[.19,.14,.07]),.62,.012),
          (air(r,.26,170,1150,.021,.118),.25,.175))
    if kind=='dagger':
        return mix(d,(body(r,.39,159*v),.65,.006),
          (air(r,.42,270,2400,.012,.105),.62,0),
          (puff(r,.16,400,2350,.006,.052),.25,.009),
          (air(r,.25,180,1080,.02,.09),.20,.14))
    if kind=='hammer':
        return mix(d,(body(r,.76,88*v,1.1),1,0),
          (puff(r,.67,115,1180,.009,.19),.58,0),
          (resonances(r,.62,[127*v,225*v,405*v],[.22,.175,.11],[.32,.25,.12]),.72,.008),
          (body(r,.38,70*v),.27,.095),(air(r,.49,140,1150,.027,.15),.38,.22))
    if kind=='arrow':
        return mix(d,(body(r,.40,184*v),.50,.025),
          (air(r,.38,400,3000,.012,.11),.57,0),
          (sweep(r,.29,880*v,390*v,.008,.105),.16,0),
          (puff(r,.27,270,1700,.008,.092),.38,.035))
    if kind=='magic':
        # Expansive burst -> moving air and a descending, sustained spell
        # texture. Strong enough through the first 600 ms to read on a phone.
        return mix(d,(body(r,.54,106*v),.55,0),
          (air(r,.95,120,2150,.019,.28),.68,0),
          (sweep(r,.88,510*v,110*v,.014,.33),.46,0),
          (chime_texture(r,.91,460*v,.075,.285),.60,.035),
          (air(r,.69,450,3300,.048,.215),.36,.08),
          (sweep(r,.58,285*v,130*v,.034,.23),.22,.27))
    if kind=='lightning':
        # Electric attack is rolling rather than a thin sharp click. Multiple
        # restruck pressure pulses are tied to the same impact, no blade SFX.
        crack=mix(.31,*[(puff(r,.085,780,4200,.004,.027),g,at) for g,at in [(1,0),(.52,.056),(.28,.13)]])
        return mix(d,(body(r,.52,95*v),.58,.01),(crack,.36,0),
          (air(r,.91,130,2200,.022,.27),.69,0),
          (sweep(r,.75,620*v,105*v,.008,.255),.39,.01),
          (body(r,.50,84*v),.34,.17),(air(r,.57,300,1700,.05,.18),.21,.26))
    if kind=='light':
        return mix(d,(puff(r,.32,550,2700,.015,.105),.44,0),
          (chime_texture(r,d,680*v,.02,.27),.86,0),(body(r,.32,155*v),.27,0),
          (air(r,.61,400,2400,.05,.20),.28,.14))
    if kind=='heal':
        return mix(d,(chime_texture(r,d,650*v,.07,.33),.83,0),(air(r,d,300,2400,.085,.30),.42,0),
          (chime_texture(r,.67,920*v,.075,.23),.32,.16))
    if kind=='shield':
        return mix(d,(body(r,.52,124*v),.48,0),
          (chime_texture(r,.78,490*v,.016,.24),.72,0),
          (puff(r,.45,320,1800,.014,.14),.50,0),(air(r,.62,210,1750,.055,.22),.29,.15))
    if kind=='critical':
        return mix(d,(body(r,d,112*v),.91,0),(puff(r,.31,250,2200,.009,.095),.47,0),
          (body(r,.34,87*v),.31,.057),(air(r,.40,155,1150,.014,.14),.34,.06))
    if kind in ('cast','charge'):
        tt=tvec(d);a=band(r,tt,210,2700)
        swell=(np.sin(np.pi*np.minimum(1,tt/d))**1.35)*np.exp(-tt*.15)
        tone=sweep(r,d,155*v,420*v,.045,.37)
        return a*swell*.32+tone*swell*.24
    if kind=='fall':
        return mix(d,(body(r,.60,82*v),.80,0),(puff(r,.56,130,1550,.009,.18),.47,0),
          (air(r,.55,150,940,.06,.19),.32,.09))
    if kind=='finale':
        return mix(d,(body(r,.78,73*v),.96,0),(puff(r,1.15,95,1400,.014,.32),.52,0),
          (air(r,d,120,1700,.04,.41),.37,.04),
          (resonances(r,1.15,[85*v,137*v,216*v],[.41,.30,.24],[.36,.27,.15]),.60,.03))
    if kind=='victory':
        return mix(d,(chime_texture(r,d,550*v,.075,.36),.8,0),
          (air(r,d,220,3000,.08,.38),.31,0),(chime_texture(r,.83,810*v,.08,.28),.35,.17))
    raise ValueError(kind)
def master(x,kind):
    # Gentle, very short reflections create depth without a noisy long tail.
    y=x.copy()
    for delay,gain in [(.021,.13),(.058,.11),(.112,.07),(.193,.042)]:
        n=round(delay*SR)
        if n<len(x): y[n:]+=gain*x[:-n]
    # High passes avoid wasting headroom below phone reproduction. Tame sharp
    # edges and stop smoothly to avoid MP3 click artifacts.
    y=sosfilt(butter(2,[65,7600],fs=SR,btype='bandpass',output='sos'),y)
    n=min(round(.075*SR),len(y)//3);y[-n:]*=np.linspace(1,0,n)**1.5
    y[:min(round(.001*SR),len(y))]*=np.linspace(0,1,min(round(.001*SR),len(y)))
    window=round(.025*SR);power=np.convolve(y*y,np.ones(window)/window,'same')
    gain=10**(TARGET[kind]/20)/max(.0001,np.sqrt(power.max()))
    z=y*gain
    # Soft ceiling avoids digitally clipping loud transients and preserves the
    # differences between lightweight and heavy events.
    z=.88*np.tanh(z/.88)
    return z
def encode(name,x):
    path=OUT/(name+'.wav');write(path,SR,np.int16(x*32767))
    mp3=OUT/(name+'.mp3')
    subprocess.run(['ffmpeg','-y','-v','error','-i',str(path),'-c:a','libmp3lame','-b:a','96k',str(mp3)],check=True)
    path.unlink()
    return mp3

for kind,count in COUNTS.items():
    for take in range(1,count+1):
        name=f'{kind}-{take}';x=master(build(kind,take),kind);encode(name,x)
        print(name,f'{len(x)/SR:.2f}s',f'{20*np.log10(np.max(np.abs(x))):.1f}dB peak')
