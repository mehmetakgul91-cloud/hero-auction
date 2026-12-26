# Rebuilds the CC0 hit takes in public/audio/sfx from Kenney's Impact Sounds and
# RPG Audio packs. Unzip both packs and set KENNEY_IMPACT and KENNEY_RPG to their Audio folders.
# Usage: python3 tools/build-arena-hit-sounds.py public/audio/sfx
import subprocess,sys,re,os
A=os.environ.get("KENNEY_IMPACT","kenney_impact-sounds/Audio")+"/";R=os.environ.get("KENNEY_RPG","kenney_rpg-audio/Audio")+"/";OUT=sys.argv[1]
# (start offset s, gain) per layer; offsets put each transient at t=0
KS=(R+'knifeSlice.ogg',.075);KS2=(R+'knifeSlice2.ogg',.005);CH=(R+'chop.ogg',.045)
def I(n,s=.0):return (A+n+'.ogg',s)
TAKES={
 'blade-1':([(KS,1),(I('impactPunch_medium_000',.005),.8)],.42),
 'blade-2':([(KS2,1),(I('impactPunch_medium_001',.005),.8)],.42),
 'blade-3':([(CH,1),(I('impactPunch_medium_003',.005),.8),(I('impactMetal_light_000'),.35)],.38),
 'dagger-1':([(KS2,.9),(I('impactSoft_heavy_000'),.8)],.28),
 'dagger-2':([(CH,.9),(I('impactSoft_heavy_001'),.8)],.28),
 'dagger-3':([(KS,.9),(I('impactSoft_medium_000'),.9)],.26),
 'hammer-1':([(I('impactPunch_heavy_000',.01),1),(I('impactPlate_heavy_000'),.45)],.5),
 'hammer-2':([(I('impactPunch_heavy_001',.005),1),(I('impactPlate_heavy_001'),.45)],.5),
 'hammer-3':([(I('impactPunch_heavy_002',.005),1),(I('impactSoft_heavy_000'),.6)],.5),
 'arrow-1':([(I('impactWood_light_000'),1),(I('impactSoft_medium_000'),.8)],.26),
 'arrow-2':([(I('impactWood_light_001'),1),(I('impactSoft_heavy_001'),.5)],.3),
 'critical-1':([(I('impactPunch_heavy_003',.005),1),(I('impactPlate_heavy_000'),.6),(CH,.5)],.5),
 'critical-2':([(I('impactPunch_heavy_004',.005),1),(I('impactPlate_heavy_001'),.6),(KS2,.5)],.5),
}
def run(cmd):return subprocess.run(cmd,capture_output=True,text=True,check=True)
for name,(layers,length) in TAKES.items():
    args=[];chains=[]
    for k,((path,start),gain) in enumerate(layers):
        args+=['-i',path];chains.append(f'[{k}:a]atrim=start={start},asetpts=PTS-STARTPTS,aresample=44100,aformat=channel_layouts=mono,volume={gain}[a{k}]')
    mix=''.join(f'[a{k}]' for k in range(len(layers)))+f'amix=inputs={len(layers)}:normalize=0:duration=longest,atrim=0:{length},afade=t=out:st={length-.09:.3f}:d=0.09[m]'
    wav=f'/tmp/sfxbuild/{name}.wav'
    run(['ffmpeg','-y','-v','error',*args,'-filter_complex',';'.join(chains+[mix]),'-map','[m]','-c:a','pcm_f32le',wav])
    TARGET={'hammer':-16,'blade':-17.5,'critical':-18,'dagger':-18.5,'arrow':-19.5}[name.split('-')[0]]
    mean=float(re.search(r'mean_volume: (-?[\d.]+)',run(['ffmpeg','-hide_banner','-i',wav,'-af','volumedetect','-f','null','/dev/null']).stderr).group(1))
    # Level each take to its kind's loudness; a fast limiter keeps peaks at -1.5 dBFS.
    run(['ffmpeg','-y','-v','error','-i',wav,'-af',f'volume={TARGET-mean:.2f}dB,alimiter=limit=0.84:attack=1:release=30:level=disabled','-ac','1','-ar','44100','-c:a','libmp3lame','-b:a','80k',f'{OUT}/{name}.mp3'])
    print(name,os.path.getsize(f'{OUT}/{name}.mp3'),'gain',round(TARGET-mean,2))
