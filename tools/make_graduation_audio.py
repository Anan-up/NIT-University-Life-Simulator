"""Stage 18. Original procedural effects. Requires NumPy and FFmpeg with libmp3lame."""
import numpy as np
import os,subprocess
from pathlib import Path

root=Path(__file__).resolve().parents[1]/'assets/audio'
sr=48000
rng=np.random.default_rng(1818)
U=rng.uniform
def axis(d):
    return np.arange(round(sr*d))/sr

def write(folder,name,x,peak):
    x=x*peak/np.max(abs(x))
    path=root/folder/(name+'.mp3')
    path.parent.mkdir(exist_ok=True,parents=True)
    subprocess.run([os.getenv('FFMPEG','ffmpeg'),'-loglevel','error','-y','-f','f32le','-ar',str(sr),
                    '-ac',str(x.ndim),'-i','pipe:0','-codec:a','libmp3lame','-b:a','192k',str(path)],
                   input=x.astype('<f4').tobytes(),check=True)
    print(name,len(x)/sr,'s',round(20*np.log10(np.std(x)),1),'dB RMS')

def noise(t,hz,width):
    f=np.fft.rfftfreq(len(t),1/sr)
    wave=np.fft.irfft(np.fft.rfft(rng.normal(size=len(t)))*np.exp(-.5*((f-hz)/width)**2),len(t))
    return wave/(wave.std()+1e-8)
def edge(t,a,b):
    return np.sin(np.clip(t/a,0,1)*np.pi/2)**2*np.sin(np.clip((t[-1]-t)/b,0,1)*np.pi/2)**2
def add(x,at,y,pan):
    k=round(sr*at)
    l=min(len(x)-k,len(y))
    if l>0:x[k:k+l]+=y[:l,None]*np.sqrt([1-pan,1+pan])

# 镜片弹簧、帘幕、反光板回落与小幅回弹
t=axis(.32)
x=noise(t,3700,1600)*.015*edge(t,.025,.14)
for at,vol,hz,tau in [(.014,.48,1560,.008),(.025,1,680,.015),(.051,.42,2400,.008),
                     (.123,.78,540,.018),(.133,.64,3100,.01),(.156,.25,1650,.011),(.195,.12,850,.017)]:
    u=np.maximum(0,t-at)
    click=.44*noise(t,hz,hz*.55)+.2*noise(t,5600,2100)+.38*np.sin(2*np.pi*(hz*u-350*u*u))
    x+=vol*click*np.exp(-u/tau)*np.minimum(u/.00028,1)
write('sfx','camera_shutter',x*edge(t,.002,.04),.63)

# 无词元音群。每人有独立的音高、呼吸、起止和口腔共振。
def voice(t,f,formants,cheer=False):
    n=6
    wobble=np.interp(t,np.linspace(0,t[-1],n),U(-.055,.055,n))
    curve=1
    if cheer:
        peak=U(.17,.61)
        curve=np.interp(t/t[-1],[0,peak,.75,1],[U(.63,.97),U(1.07,1.38),U(.94,1.16),U(.72,1.0)])
    jitter=np.interp(t,t[::144],rng.normal(0,.016,len(t[::144])))
    pitch=f*curve*(1+jitter+wobble+.012*np.sin(2*np.pi*U(4,7)*t))
    phase=np.cumsum(pitch)*2*np.pi/sr
    sig=0
    for k in range(1,1+int(3800/f)):
        scale=.055
        for fc,w,v in formants:
            scale+=v*np.exp(-.5*((k*pitch-fc)/w)**2)
        sig+=scale*np.sin(k*phase+U(0,6.28))/k**.87
    breath=noise(t,650,240)*.65+noise(t,1700,570)*.44+noise(t,3600,1100)*.20
    return sig/(sig.std()+1e-6)*(.82 if cheer else .50)+breath*(.62 if cheer else .96)

def chatter(x,count,cheer=False):
    d=len(x)/sr
    for i in range(count):
        start=U(.01,.61) if cheer else U(0,d)
        dur=U(.61,1.84) if cheer else U(.13,.57)
        t=axis(dur)
        pitch=U(240,540) if cheer else U(100,258)
        v=voice(t,pitch,[(U(420,850),100,1),(U(900,1550),150,.77),(2600,270,.38)],cheer)
        v*=edge(t,dur*.21,dur*.43)*(.72+.28*np.sin(2*np.pi*U(2,5)*t))
        add(x,start,v*U(.04,.12),U(-.85,.85))

t=axis(2.72)
x=np.zeros((len(t),2))
chatter(x,22,True)
for _ in range(7):
    start=U(.1,.68)
    pan=U(-.9,.9)
    for at in np.arange(start,U(1.82,2.58),U(.18,.34)):
        u=axis(.135)
        clap=noise(u,U(900,1550),480)+.72*noise(u,3600,1550)
        add(x,at+U(-.038,.038),U(.09,.22)*clap*edge(u,.001,.018)*np.exp(-u/.026),pan)
x+=np.stack([noise(t,940,700),noise(t,970,700)],axis=1)*.024
write('sfx','graduation_cheer',np.tanh(x*1.3)*edge(t,.1,.55)[:,None],.47)

t=axis(15)
x=np.stack([noise(t,520,370),noise(t,480,350)],axis=1)*.12
chatter(x,370)
# 按语句起伏的远景底噪，打散合成元音的共振。
for i in range(2):
    x[:,i]+=.055*noise(t,1750,850)+.024*noise(t,3600,1100)
for at in [2.6,7.1,11.9]:
    for j in range(4):
        u=axis(.144)
        v=voice(u,U(235,290)-j*13,[(670,100,1),(1360,175,.8)])
        add(x,at+j*.171,.174*v*edge(u,.037,.079),.32)
for at in U(.12,14.8,52):
    u=axis(.28)
    glass=U()<.28
    f=U(1250,2620) if glass else U(480,1200)
    y=noise(u,4100,1400)*np.exp(-u/.008)
    for m in [1,1.59,2.42]:
        y+=np.sin(2*np.pi*u*f*m)*np.exp(-u/(.073 if glass else .013))/m
    add(x,at,y*edge(u,.00045,.045)*U(.077,.215),U(-.88,.88))
for dt in [.026,.043,.079,.128]:
    k=int(dt*sr)
    x[k:]+=x[:-k,::-1]*.14
write('ambient','farewell_dinner_ambience',np.tanh(x)*edge(t,.48,.95)[:,None],.36)
