# Rebuilds the CC0 hit takes in public/audio/sfx from Kenney's Impact Sounds and
# RPG Audio packs. Unzip both packs and set KENNEY_IMPACT and KENNEY_RPG to their Audio folders.
# Usage: python3 tools/build-arena-hit-sounds.py public/audio/sfx
import subprocess,sys,re,os
A=os.environ.get("KENNEY_IMPACT","kenney_impact-sounds/Audio")+"/";R=os.environ.get("KENNEY_RPG","kenney_rpg-audio/Audio")+"/";OUT=sys.argv[1]
# (start offset s, gain) per layer; offsets put each transient at t=0
KS=(R+'knifeSlice.ogg',.075);KS2=(R+'knifeSlice2.ogg',.005);CH=(R+'chop.ogg',.045)
def I(n,s=.0):return (A+n+'.ogg',s)
RPG=lambda n,s:(R+n+'.ogg',s)
# Pitch (rate factor) and EQ per layer: recorded takes slowed a little sound
# heavier, and the 350-700 Hz band is where a hit turns into a door knock.
DEEP=lambda p:f'asetrate=44100*{p},aresample=44100,volume=2.2,asoftclip=type=atan,volume=0.55'
# (the soft clip adds 150-350 Hz harmonics of the thud, so phone speakers can play it)
KNOCK='equalizer=f=560:t=o:w=1:g=-5'
AIR='highpass=f=1800'
TAKES={
 'blade-1':([(KS,1),(I('impactPunch_medium_000',.005),.8)],.42),
 'blade-2':([(KS2,1),(I('impactPunch_medium_001',.005),.8)],.42),
 'blade-3':([(CH,1),(I('impactPunch_medium_003',.005),.8),(I('impactMetal_light_000'),.35)],.38),
 # Non-sword hits: a deep body thud first, leather or cloth on top, no woody knocks.
 'dagger-1':([(KS2,.75),(I('impactSoft_heavy_004'),1,DEEP(.86)),(RPG('cloth4',.085),.45)],.42,True),
 'dagger-2':([(KS2,.65),(I('impactSoft_heavy_002'),1,DEEP(.84)),(RPG('dropLeather',.11),.55)],.42,True),
 'dagger-3':([(KS,.6),(I('impactSoft_heavy_003'),1,DEEP(.88)),(RPG('cloth2',.095),.45)],.4,True),
 'hammer-1':([(I('impactSoft_heavy_000'),1,DEEP(.78)),(I('impactPunch_heavy_000',.01),.55,DEEP(.88)+','+KNOCK),(RPG('dropLeather',.11),.5),(I('impactPlate_heavy_000'),.55,AIR)],.68,True),
 'hammer-2':([(I('impactSoft_heavy_002'),1,DEEP(.76)),(I('impactPunch_heavy_001',.005),.55,DEEP(.88)+','+KNOCK),(RPG('dropLeather',.11),.5),(I('impactPlate_heavy_001'),.55,AIR)],.68,True),
 'hammer-3':([(I('impactSoft_heavy_003'),1,DEEP(.8)),(I('impactPunch_heavy_002',.005),.5,DEEP(.9)+','+KNOCK),(RPG('cloth3',.055),.4),(I('impactMetal_heavy_001'),.55,AIR)],.66,True),
 'arrow-1':([(I('impactSoft_heavy_004'),1,DEEP(.9)),(RPG('clothBelt',.075),.5),(RPG('cloth4',.085),.35)],.36,True),
 'arrow-2':([(I('impactSoft_heavy_001'),1,DEEP(.92)),(RPG('clothBelt2',.095),.5)],.36,True),
 'critical-1':([(I('impactSoft_heavy_000'),1,DEEP(.74)),(I('impactPunch_heavy_003',.005),.5,DEEP(.84)+','+KNOCK),(RPG('dropLeather',.11),.55),(I('impactPlate_heavy_000'),.55,AIR),(KS2,.35)],.78,True),
 'critical-2':([(I('impactSoft_heavy_001'),1,DEEP(.75)),(I('impactPunch_heavy_004',.005),.5,DEEP(.84)+','+KNOCK),(RPG('dropLeather',.11),.5),(I('impactMetal_heavy_000'),.55,AIR),(CH,.3)],.78,True),
}
def run(cmd):return subprocess.run(cmd,capture_output=True,text=True,check=True)
for name,(layers,length,*body) in TAKES.items():
    args=[];chains=[]
    for k,((path,start),gain,*fx) in enumerate(layers):
        extra=''.join(','+f for f in fx)
        args+=['-i',path];chains.append(f'[{k}:a]atrim=start={start},asetpts=PTS-STARTPTS,aresample=44100,aformat=channel_layouts=mono{extra},volume={gain}[a{k}]')
    mix=''.join(f'[a{k}]' for k in range(len(layers)))+f'amix=inputs={len(layers)}:normalize=0:duration=longest,atrim=0:{length},afade=t=out:st={length-.09:.3f}:d=0.09'+(',highpass=f=40,bass=g=3:f=120,equalizer=f=220:t=o:w=1:g=2,'+KNOCK if body else '')+'[m]'
    wav=f'/tmp/sfxbuild/{name}.wav'
    run(['ffmpeg','-y','-v','error',*args,'-filter_complex',';'.join(chains+[mix]),'-map','[m]','-c:a','pcm_f32le',wav])
    TARGET={'hammer':-15,'blade':-17.5,'critical':-16.5,'dagger':-17.5,'arrow':-18.5}[name.split('-')[0]]
    mean=float(re.search(r'mean_volume: (-?[\d.]+)',run(['ffmpeg','-hide_banner','-i',wav,'-af','volumedetect','-f','null','/dev/null']).stderr).group(1))
    # Level each take to its kind's loudness; a fast limiter keeps peaks at -1.5 dBFS.
    run(['ffmpeg','-y','-v','error','-i',wav,'-af',f'volume={TARGET-mean:.2f}dB,alimiter=limit=0.84:attack=1:release=30:level=disabled','-ac','1','-ar','44100','-c:a','libmp3lame','-b:a','80k',f'{OUT}/{name}.mp3'])
    print(name,os.path.getsize(f'{OUT}/{name}.mp3'),'gain',round(TARGET-mean,2))
