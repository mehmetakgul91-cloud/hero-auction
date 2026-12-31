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

# Four isolated blade contacts recorded at a medieval battle reenactment.
CLASHES = [218996,219001,219000,219003]
def clash(index,rate,delay,gain):
    return layer(CLASHES[index],.012,.248,rate,delay,gain,(690,9600),.001,.153)

def boot(left,delay,gain,speed=1):
    return layer(384881 if left else 384886,.057 if left else .008,.407,speed,delay,gain,(85,6700))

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
    # Retain CC BY credit in each exported clip containing these recordings.
    attribution=[]
    if key.split('-')[0] in ('blade','shield','critical','rally','finale'):
        links=' '.join('https://freesound.org/s/'+str(i)+'/' for i in CLASHES)
        attribution=['-metadata','comment=SwordClash01–04, Yap_Audio_Production, edited and layered; https://creativecommons.org/licenses/by/4.0/ '+links]
    bitrate='80k' if key.startswith(('blade','dagger','arrow','bow','shield','swing','critical')) else '64k'
    subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(SR),'-ac','1',
                    '-i','pipe:','-c:a','libmp3lame','-b:a',bitrate,'-map_metadata','-1',*attribution,
                    str(OUT/(key+'.mp3'))],input=y.astype('<f4').tobytes(),check=True)

# Pre-contact motion is separate so the transient stays on the visual strike.
for i,rate in enumerate([.68,.84],1):
    mix('swing-'+str(i),.38,air(rate,0,-4),boot(i==1,0,-10,1.25),
        layer('swish_2.wav',.01,.28,rate,.068,-2,(115,6900)),
        layer('leaves01.ogg',.04,.21,1.2,.08,-14,(800,6700)),level=-22,space=.1)
mix('bow-1',.46,layer(534940,.072,.222,.89),air(1.1,.056,-13),level=-20)
mix('bow-2',.46,layer(534941,.235,.227,.95),air(1.1,.045,-12),level=-20)
for i,(at,num,offset,rate) in enumerate([(84.911,12,.15,.89),(90.052,17,.12,.96),(88.912,14,.122,.84),(176.368,8,.241,1.05)],1):
    mix('blade-'+str(i),.68,contact(at,.17,rate,0,-7),clash(i-1,.78*rate,.004,-5),
        leather(num,offset,rate,-1,.006),air(-.83,.038,-12),
        earth(1.17,.055,-15),level=-14)
for i,(at,num,offset) in enumerate([(91.6,1,.237),(176.978,5,.296),(88.49,30,.172)],1):
    mix('dagger-'+str(i),.52,contact(at,.155,1.1,0,-9),leather(num,offset,1.02),
        layer('leaves01.ogg',0,.38,1.05,.016,-8,(380,6000)),level=-16)
for i,(at,num,offset) in enumerate([(115.715,21,.185),(103.421,8,.236),(88.046,27,.233)],1):
    mix('hammer-'+str(i),.95,leather(num,offset,.75),contact(at,.16,.72,.004,-8),
        rumble(1.32,.016,-4),earth(.72,.048,-4),level=-13.8,space=.28)
for i,(name,at) in enumerate([(534956,.109),(384911,.484)],1):
    mix('arrow-'+str(i),.59,layer(name,at,.54,.88),layer(262474,0,.61,1.1,.003,-7),
        layer('leaves01.ogg',.03,.26,.82,.086,-14),level=-16)
# Fire rolls outward, storm cracks hard, light and healing flow upward.
mix('arrow-3',.55,layer(534945,.528,.5,1),layer(534949,.663,.3,.8,.013,-5),earth(1.33,.023,-14),level=-16)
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
        contact(88.49,.16,1.35,.014,-10),level=-14,space=.24)
    mix('light-'+str(i),.94,layer(262474,.002,.67,rate,.002,-5),
        water(.13+i,rate,0,-5),ember(1.53*rate,.03,-6),water(.82,-1.72,.085,-9),level=-18,space=.39)
    mix('heal-'+str(i),1.19,water(.03,rate,.0,-3),water(1.02,1.5*rate,.23,-5),
        water(.044,-.83,.04,-6),layer('cloth.wav',.02,.37,-.51,.06,-10,(400,3100),.12),
        level=-20.5,space=.65)
    mix('shield-'+str(i),.86,contact([88.49,90.706][i-1],.18,.87,0,-4),clash(i,.71,.016,-10),
        layer(588277,2.506,.116,rate,.005,-12,(880,6550),.001,.09),
        leather(2,.148,.79,-1),air(-.7,.064,-9),level=-16.5,space=.32)
    mix('critical-'+str(i),.59,contact([88.906,176.365][i-1],.17,rate,0,-5),clash(i+1,.8,.052,-7),
        earth(rate,.047,-2),rumble(1.55,.01,-5),level=-19)
mix('shield-3',.76,clash(0,.72,.015,-7),leather(21,.193,.77,-1),contact(103.657,.20,.86,.013,-3),
    boot(False,.09,-7),air(-.71,.12,-8),level=-16,space=.28)
mix('charge-1',.58,air(-.5,0,-3),ember(-2,.02,-4),level=-22)
mix('fall-1',1.,air(.62,0,-3),leather(27,.23,.72,-2,.068),earth(.7,.115,-3),
    boot(True,.155,-8,.79),level=-17)
mix('finale-1',1.52,leather(21,.18,.7),contact(115.71,.191,.84,.014,-5),clash(1,.79,.02,-7),
    layer(570351,2.65,1.57,.86,.013,-3),earth(.58,.12,-5),level=-13,space=.38)
# One opening skirmish; no audience, cheering, applause or shouted commands.
mix('rally-1',1.72,boot(True,.01,-1),boot(False,.259,-2,.89),
    layer(501720,1.14,1.86,.86,.018,-6,(160,5600),.088,.30),
    clash(2,.74,.41,-9),contact(175.82,.134,.9,.64,-10),
    boot(True,.93,-7,.86),earth(.62,.17,-10),level=-22,space=.21)
# Finish on a banner unfurling and distant thunder, not a stadium crowd.
mix('victory-1',1.78,layer(448975,16.87,1.69,.82,0,-2,(66,4400),.11,.56),
    layer('cloth-heavy.wav',.012,.34,.61,.106,-3),
    layer('cloth.wav',.008,.40,.63,.55,-7),ember(.95,.067,-5),
    rumble(.79,.23,-6),level=-18,space=.4)
