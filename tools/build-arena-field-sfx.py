"""Rebuild the field recordings pack. No network or music. See public/audio/sfx/CREDITS.md.
Run: python3 tools/build-arena-field-sfx.py SOURCE_DIR OUTPUT_DIR
"""
from pathlib import Path
from functools import lru_cache
import sys
import subprocess
import numpy as np
from scipy import signal

SOURCE, OUT = map(Path, sys.argv[1:])
OUT.mkdir(exist_ok=True, parents=True)
SR = 32000
rng = np.random.default_rng(20270101)

@lru_cache(None)
def recording(name):
    path = SOURCE / (str(name)+'.mp3' if isinstance(name,int) else name)
    pcm = subprocess.check_output(['ffmpeg','-v','error','-xerror','-i',str(path),
                                   '-ar',str(SR),'-ac','1','-f','f32le','-'])
    return np.frombuffer(pcm,'<f4').astype(float)

def filtered(x,lo,hi):
    return signal.sosfilt(signal.butter(3,[lo,hi],fs=SR,btype='bandpass',output='sos'),x)

def fade(x,start,end):
    for times,data in [(start,x),(end,x[::-1])]:
        n=min(len(x),round(times*SR))
        data[:n] *= np.sin(np.linspace(0,np.pi/2,n))**2
    return x

def layer(name, offset, seconds, rate=1, delay=0, gain=0, band=(45,12200), attack=.002, tail=None):
    # Each recording keeps its own envelope. No shared tonal body or bell.
    a=round(offset*SR)
    x=recording(name)[a:a+round(seconds*SR)]
    if rate<0:x=x[::-1]
    x=signal.resample_poly(x,100,round(100*abs(rate)))
    x=filtered(x,*band)
    fade(x,attack,tail if tail is not None else min(.13,len(x)/SR*.38))
    peak=max(abs(x))
    return round(delay*SR), x*(10**(gain/20)/max(.00001,peak))

def contact(at,length=.29,speed=1,delay=0,gain=-6):
    # Actual clash from a weekly Viking reenactment practice in Denmark.
    return layer(376646,at,length,speed,delay,gain,(135,7700),.001,length*.55)

def leather(number,at,rate=.9,gain=-2,delay=0):
    return layer(f'hit{number:02}.mp3.flac',at,.44,rate,delay,gain,(46,7300))

def rumble(rate,delay,gain):
    return layer(721072,.818,1.55,rate,delay,gain,(43,730),.009,.44)

def earth(rate,delay,gain):
    return layer('gravel.ogg',0,.61,rate,delay,gain,(90,4500),.006,.24)

def ember(rate,delay,gain):
    return layer(244926,.17,1.32,rate,delay,gain,(80,8400),.022,.31)

def water(at,rate,delay,gain):
    return layer(181890,at,.84,rate,delay,gain,(330,9800),.015,.12)

def air(rate,delay,gain):
    return layer('cloth-heavy.wav',0,.37,rate,delay,gain,(130,5100),.02,.12)

def mix(key,seconds,*layers,level=-17,space=.2):
    x=np.zeros(round(seconds*SR))
    for offset,take in layers:
        n=min(len(x)-offset,len(take))
        x[offset:offset+n]+=take[:n]
    # Diffuse, short, non-periodic courtyard reflections. No metallic delay loop.
    t=np.arange(int(SR*.79))/SR
    ir=filtered(rng.normal(size=len(t)),160,4700)*np.exp(-t/.128)
    ir[t<.031]=0
    wet=signal.fftconvolve(x,ir)[:len(x)]/np.linalg.norm(ir)
    y=filtered(x+space*wet,46,13000)
    y=fade(y,.001,min(seconds*.28,.29))
    # Loudest 120 ms window sets level, not silence at the end of a recording.
    energy=np.cumsum(np.r_[0.,y*y])
    n=round(.12*SR)
    rms=np.sqrt(max(energy[n:]-energy[:-n])/n)
    y=.88*np.tanh(y*10**(level/20)/(.88*rms))
    subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(SR),'-ac','1',
                    '-i','pipe:','-c:a','libmp3lame','-b:a','80k','-map_metadata','-1',
                    str(OUT/(key+'.mp3'))],input=y.astype('<f4').tobytes(),check=True)

# Pre-contact motion is separate so the transient stays on the visual strike.
for i,rate in enumerate([.68,.84],1):
    mix('swing-'+str(i),.38,air(rate,0,-4),
        layer('swish_2.wav',.01,.28,rate,.068,-2,(115,6900)),
        layer('leaves01.ogg',.04,.21,1.2,.08,-14,(800,6700)),level=-22,space=.1)
mix('bow-1',.46,layer(534940,.072,.222,.89),air(1.1,.056,-13),level=-20)
for i,(at,num,offset,rate) in enumerate([(84.911,12,.15,.89),(90.052,17,.12,.96),(88.912,14,.122,.84)],1):
    mix('blade-'+str(i),.68,contact(at,.215,rate,0,-4),
        leather(num,offset,rate,-1,.006),air(-.83,.038,-12),
        earth(1.17,.055,-15),level=-14)
for i,(at,num,offset) in enumerate([(35.89,1,.237),(21.609,5,.296),(18.787,30,.172)],1):
    mix('dagger-'+str(i),.52,contact(at,.155,1.1,0,-9),leather(num,offset,1.02),
        layer('leaves01.ogg',0,.38,1.05,.016,-8,(380,6000)),level=-16)
for i,(at,num,offset) in enumerate([(115.715,21,.185),(124.19,8,.236),(103.421,27,.233)],1):
    mix('hammer-'+str(i),.95,leather(num,offset,.75),contact(at,.28,.72,.004,-8),
        rumble(1.32,.016,-4),earth(.72,.048,-4),level=-13.8,space=.28)
for i,(name,at) in enumerate([(534956,.109),(384911,.484)],1):
    mix('arrow-'+str(i),.59,layer(name,at,.54,.88),layer(262474,0,.61,1.1,.003,-7),
        layer('leaves01.ogg',.03,.26,.82,.086,-14),level=-16)
# Fire rolls outward, storm cracks hard, light and healing flow upward.
for i,rate in enumerate([.94,1.15,.8],1):
    mix('magic-'+str(i),1.24,layer(186374,1.325,.9,rate,0,-.5),
        ember(rate,.016,-1),rumble(1.48*rate,.078,-7),
        layer(186374,1.62,2.3,1.6,.12,-12,(730,7900)),level=-15,space=.32)
    mix('cast-'+str(i),.49,layer(244926,.122,.49,-rate,.018,-6,(155,5200),.095,.043),
        layer(186374,1.335,.38,-1.02,0,-3,(65,3000),.08,.035),
        water(.12+i*.6,-1.18,.03,-13),level=-22,space=.11)
for i,rate in enumerate([1.13,.94],1):
    mix('lightning-'+str(i),1.31,layer(570351,2.608,1.52,rate,0,0,(44,11300)),
        layer(721072,.816,1.52,1.27*rate,.008,-1),
        contact(19.684,.21,1.35,.014,-9),level=-14,space=.24)
    mix('light-'+str(i),.94,layer(262474,.002,.67,rate,.002,-5),
        water(.13+i,rate,0,-5),ember(1.53*rate,.03,-6),water(.82,-1.72,.085,-9),level=-18,space=.39)
    mix('heal-'+str(i),1.19,water(.03,rate,.0,-3),water(1.02,1.5*rate,.23,-5),
        water(.044,-.83,.04,-6),layer('cloth.wav',.02,.37,-.51,.06,-10,(400,3100),.12),
        level=-20.5,space=.65)
    mix('shield-'+str(i),.86,contact([48.31,19.689][i-1],.255,.87,0,-4),
        layer(588277,2.506,.116,rate,.005,-12,(880,6550),.001,.09),
        leather(2,.148,.79,-1),air(-.7,.064,-9),level=-16.5,space=.32)
    mix('critical-'+str(i),.59,contact([153.809,165.709][i-1],.265,rate,0,-5),
        earth(rate,.047,-2),rumble(1.55,.01,-5),level=-19)
mix('charge-1',.58,air(-.5,0,-3),ember(-2,.02,-4),level=-22)
mix('fall-1',1.,air(.62,0,-3),leather(27,.23,.72,-2,.068),earth(.7,.115,-3),
    contact(19.7,.31,.69,.208,-9),level=-17)
mix('finale-1',1.52,leather(21,.18,.7),contact(115.71,.68,.84,.014,-4),
    layer(570351,2.65,1.57,.86,.013,-3),earth(.58,.12,-5),level=-13,space=.38)
mix('rally-1',2.13,layer(376646,1.76,1.35,.92,0,-1,(100,3700),.09,.32),
    layer(376646,87.72,1.55,.97,.51,-5,(130,4300),.29,.41),
    earth(.79,.12,-14),level=-23,space=.32)
mix('victory-1',2.04,layer(376646,4.88,1.53,.94,.04,-10,(130,3500),.14,.41),
    layer(397434,1.44,2.4,.83,0,-1,(130,3700),.08,.6),
    rumble(.72,0,-8),level=-17,space=.36)
