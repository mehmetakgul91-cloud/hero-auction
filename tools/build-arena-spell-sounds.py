# Rebuilds the CC0 spell takes in public/audio/sfx (magic, lightning, light, heal,
# shield and the cast swell) from recorded CC0 packs. See public/audio/sfx/CREDITS.md.
#   SPELLS : "150 Combat Sound Effects" (OpenGameArt, untamedpixels), folder 04_magic_spells
#   SKILL  : "Skill hit" (OpenGameArt, pauliuw), folder with skill_hit.mp3
#   KENNEY_IMPACT : Kenney "Impact Sounds", Audio folder
# Usage: SPELLS=... SKILL=... KENNEY_IMPACT=... python3 tools/build-arena-spell-sounds.py public/audio/sfx
# Needs numpy and ffmpeg.
import os,sys,subprocess,re
import numpy as np
SR=44100;OUT=sys.argv[1]
S=os.environ.get('SPELLS','150gameeffectsounds/04_magic_spells')+'/'
SK=os.environ.get('SKILL','skill-hit')+'/'
K=os.environ.get('KENNEY_IMPACT','kenney_impact-sounds/Audio')+'/'

def load(path,fx=''):
    af=['-af',fx] if fx else []
    raw=subprocess.run(['ffmpeg','-v','error','-i',path,*af,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout
    a=np.frombuffer(raw,np.float32).astype(np.float64);return a-a.mean()
def onset(a,threshold=.3):
    # First moment the 10 ms envelope reaches `threshold` of its peak: the hit.
    n=int(SR*.01);env=np.sqrt(np.convolve(a*a,np.ones(n)/n,'same'))
    return int(np.argmax(env>=env.max()*threshold))

# A layer: (file, gain, options). Impact layers are cut so their first transient
# lands at t=0 (the moment the spell touches its target); `at` delays a layer,
# `seg` takes a fixed slice instead (the swell before an impact), `fx` is an
# ffmpeg filter applied first (slowing a thud down makes it heavier).
DEEP=lambda p:f'asetrate={SR}*{p},aresample={SR}'
def L(path,gain,**o):return (path,gain,o)
SP=lambda n:S+n+'_s06.wav'
HEAL=lambda n:S+f'Healing Spell Impact {n}_s08.wav'
THUD=lambda n:K+f'impactSoft_heavy_00{n}.ogg'

TAKES={
 # Mage bolts: a recorded fire burst on a slowed body thud, so it lands and is felt.
 'magic-1':([L(SP('Fire Spell Impact 3'),1),L(THUD(0),.55,fx=DEEP(.78))],1.15),
 'magic-2':([L(SP('Fire Spell Impact 4'),1),L(THUD(2),.45,fx=DEEP(.8))],1.05),
 'magic-3':([L(SP('Fire Spell Impact 5'),1),L(THUD(3),.5,fx=DEEP(.78))],1.15),
 # Lightning: a sharp electric crack first, the recorded strike and its rumble behind it.
 'lightning-1':([L(S+'HeavyZap_s01.wav',.55),L(SP('Lightning Spell Impact 3'),1,threshold=.5),L(THUD(1),.45,fx=DEEP(.72))],1.6),
 'lightning-2':([L(S+'ElectroZap_s01.wav',.6),L(SP('Lightning Spell Impact 1'),1,threshold=.6),L(THUD(4),.45,fx=DEEP(.72))],1.6),
 # Light (support and healer attacks): a bright holy burst with a short contact hit.
 'light-1':([L(HEAL(10),1),L(SK+'skill_hit.mp3',.45)],1.0),
 'light-2':([L(HEAL(4),1),L(SK+'skill_hit.mp3',.4,fx=DEEP(.9))],1.0),
 # Heal: soft recorded healing shimmers, no hit at all.
 'heal-1':([L(HEAL(2),1)],1.4),
 'heal-2':([L(S+'Healing Spell impact 8_s08.wav',1)],1.4),
 # Shield: armour taking the weight under a crystalline barrier.
 'shield-1':([L(SP('Ice Spell Impact 5'),1),L(K+'impactPlate_medium_000.ogg',.5)],1.0),
 'shield-2':([L(HEAL(9),1),L(K+'impactPlate_medium_002.ogg',.45)],1.0),
 # Cast: the swell that rises before each recorded impact, played as the spell leaves the caster.
 'cast-1':([L(SP('Fire Spell Impact 1'),1,seg=(.05,.47))],.45),
 'cast-2':([L(S+'Wind Spell Impact 4_s07.wav',1,seg=(.42,.86))],.45),
 'cast-3':([L(SP('Lightning Spell Impact 2'),1,seg=(.28,.69))],.42),
}
# Loudness per kind (dB RMS over the loudest 50 ms), so spells sit with the weapon takes.
TARGET={'magic':-15.5,'lightning':-14.5,'light':-17,'heal':-19.5,'shield':-17.5,'cast':-22}
for name,(layers,length) in TAKES.items():
    mix=np.zeros(int(SR*length))
    for path,gain,o in layers:
        a=load(path,o.get('fx',''))
        if 'seg' in o:
            b=a[int(o['seg'][0]*SR):int(o['seg'][1]*SR)].copy()
            f=min(len(b)//2,int(SR*.12));b[:f]*=np.linspace(0,1,f)**2  # swell in
        else:
            b=a[max(0,onset(a,o.get('threshold',.3))-int(SR*.004)):]
        b=b/np.abs(b).max()*gain;k=int(o.get('at',0)*SR)
        n=min(len(b),len(mix)-k);mix[k:k+n]+=b[:n]
    f=int(SR*(.04 if name.startswith('cast') else min(.35,length*.3)))
    mix[-f:]*=np.linspace(1,0,f)**1.5
    n=int(SR*.05);rms=np.sqrt(np.convolve(mix*mix,np.ones(n)/n,'same').max())
    mix*=10**(TARGET[name.split('-')[0]]/20)/rms
    wav=f'/tmp/{name}.f32'
    mix.astype(np.float32).tofile(wav)
    # A fast limiter keeps peaks at about -1.5 dBFS; mono MP3 at 64 kbps (the weapon takes use 80) to stay in the sound budget.
    subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(SR),'-ac','1','-i',wav,'-af','alimiter=limit=0.84:attack=1:release=40:level=disabled','-c:a','libmp3lame','-b:a','64k',f'{OUT}/{name}.mp3'],check=True)
    os.remove(wav);print(name,os.path.getsize(f'{OUT}/{name}.mp3'))
