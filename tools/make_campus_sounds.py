"""Stage 17. Rebuild nine one-shots and four periodic, stereo soundscapes.
Requires NumPy and FFmpeg with libmp3lame. No downloaded samples."""
from pathlib import Path
import os
import subprocess
import numpy as np

SR = 48000
TAU = 2*np.pi
root = Path(__file__).resolve().parents[1]/'assets'/'audio'
rng = np.random.default_rng(1717)
R = rng.uniform

def time(seconds):
    return np.arange(round(SR*seconds))/SR

def write(name, sound, peak=.43):
    stereo = sound.ndim == 2
    folder = 'ambient' if stereo else 'sfx'
    path = root/folder/(name+'.mp3')
    path.parent.mkdir(parents=True,exist_ok=True)
    sound = sound*peak/np.max(np.abs(sound))
    proc = [os.getenv('FFMPEG','ffmpeg'),'-hide_banner','-loglevel','error','-y','-f','f32le',
            '-ar',str(SR),'-ac',str(2 if stereo else 1),'-i','pipe:0','-c:a','libmp3lame',
            '-b:a','192k' if stereo else '160k',str(path)]
    subprocess.run(proc,input=sound.astype('<f4').tobytes(),check=True)
    print(name,len(sound)/SR,'seconds',round(10*np.log10(np.mean(sound**2)),1),'dB RMS')

def env(t,d,rise,fall):
    return np.sin(np.clip(t/rise,0,1)*np.pi/2)**2*np.sin(np.clip((d-t)/fall,0,1)*np.pi/2)**2

def strike(t,start,f,tail,partials=((1,1),(2.005,.24),(3.02,.09)),attack=.005):
    x = np.maximum(t-start,0)
    return sum(vol*np.sin(TAU*f*k*x)*np.exp(-x*(.85+.15*k)/tail)
               for k,vol in partials)*np.minimum(x/attack,1)*np.clip((t[-1]-t)/.035,0,1)

def bell(name,d,notes,decay,peak):
    t=time(d)
    y=sum(strike(t,a,f,decay,attack=.009)*(1 if i==0 else .90)
          for i,(a,f) in enumerate(notes))
    write(name,y,peak)

bell('class_bell_start',3.12,[(.02,659.26),(.37,830.61),(.71,987.77),(1.12,1318.51),
                            (1.58,987.77),(1.96,1318.51)],.27,.43)
bell('class_bell_end',2.98,[(.02,1046.5),(.46,880),(.73,783.99),(1.19,659.26),(1.73,523.25)],.32,.38)
bell('dorm_lights_out',1.72,[(.015,739.99),(.38,554.37),(.79,440)],.225,.37)
for name,length,starts,pitches,width in [
    ('dorm_curfew',1.26,[.025,.53],[622,554],.355),
    ('ebike_beep',.77,[.02,.335],[970,1150],.21)]:
    t=time(length)
    y=np.zeros_like(t)
    for start,pitch in zip(starts,pitches):
        x=t-start
        phase=TAU*pitch*(x-.0015*np.sin(26*x))
        y+=(np.sin(phase)+.12*np.sin(2*phase))*env(x,width,.016,width*.57)
    write(name,y,.28)

def noise(t,lo,hi):
    # FFT bins span an exact integer number of cycles across the buffer.
    f=np.fft.rfftfreq(len(t),1/SR)
    filt=(1-np.exp(-(f/lo)**2))*np.exp(-(f/hi)**2)
    y=np.fft.irfft(np.fft.rfft(rng.normal(size=len(t)))*filt,n=len(t))
    return y/np.std(y)

t=time(.96)
wobble=1+.012*np.sin(TAU*29*t)+.003*noise(t,20,65)
phase=TAU*np.cumsum((2790+110*np.tanh(22*(t-.07))-125*np.maximum(t-.6,0))*wobble)/SR
whistle=(np.sin(phase)+.54*np.sin(phase*1.071)+.14*noise(t,1800,6800))*(.79+.21*np.sin(TAU*29*t))
write('pe_whistle',whistle*env(t,.935,.06,.16),.25)

t=time(1.32)
partials=((1,1),(1.007,.49),(1.526,.35),(2.433,.23),(3.97,.07))
write('bike_bell',strike(t,.015,1440,.197,partials,.0008)+strike(t,.262,1485,.21,partials,.001),.42)

t=time(1.64)
hiss=noise(t,1800,7800)*env(t,.99,.065,.55)*.102
slide=noise(t,120,540)*env(t-.18,.91,.15,.13)*.083
door=hiss+slide+.66*strike(t,.99,88,.079)+.21*strike(t,1.086,169,.056)
door+=.18*noise(t,95,2400)*env(t-.992,.079,.003,.07)
write('bus_door_close',door,.5)
t=time(2.82)
phase=TAU*np.cumsum(46+14*np.sin(2.7*t)+24*t+2*np.sin(19*t))/SR
motor=sum(np.sin(phase*k)/k**.84 for k in range(1,8))
motor+=.086*np.sin(phase*10.3)+.26*noise(t,60,430)+.07*noise(t,500,3400)
write('bus_start',(motor*env(t,2.81,.34,1.19)+.48*strike(t,.043,110,.07)),.52)

# Spot sounds are mixed modulo the loop length, including their natural tails.
T=time(30)
def bed(low,high):
    return np.column_stack([noise(T,low,high) for _ in range(2)])
def mix(y,a,s,pan=None):
    if pan is None:pan=R(-.78,.78)
    index=(int(a*SR)+np.arange(len(s)))%len(T)
    y[index]+=s[:,None]*np.sqrt([1-pan,1+pan])
def murmur(n):
    y=bed(110,570)*.18
    for _ in range(n):
        d=R(.35,1.45)
        t=time(d)
        # Nonverbal bands with shifting formants, no speech recordings.
        f=R(210,550)
        base=noise(t,65,f)+.34*noise(t,f,1250)
        swell=.62+.27*np.sin(TAU*t*R(2,5))+.11*np.sin(TAU*t*R(5,9))
        mix(y,R(0,30),base*env(t,d,d*.29,d*.32)*swell*R(.08,.18))
    return y
y=bed(820,7100)*.22+bed(120,1200)*.145
y*=(.93+.048*np.cos(TAU*T/15)+.035*np.sin(TAU*T/6))[:,None]
for _ in range(3900):
    t=time(.052)
    mix(y,R(0,30),R(.075,.57)*strike(t,0,R(530,6700),.008,attack=.0006))
write('ambient_rain_loop',y,.37)

y=murmur(670)+bed(800,3300)*.065
for _ in range(32):
    a=R(0,30)
    for i in range(rng.integers(1,4)):
        t=time(.24)
        metal=strike(t,.001,R(780,2950),R(.024,.061),((1,1),(1.71,.37),(2.65,.18)),.001)
        mix(y,a+i*R(.077,.165),R(.22,.61)*metal)
for _ in range(11):
    t=time(.54)
    mix(y,R(0,30),noise(t,330,2900)*.15*env(t,.54,.15,.25)+.46*strike(t,.414,173,.035))
write('ambient_canteen_loop',y,.34)

y=bed(55,620)*.155+bed(325,1800)*.045+murmur(95)*.29
y*=(.84+.11*np.sin(TAU*T/6)+.066*np.cos(TAU*T/10))[:,None]
for _ in range(6):
    a=R(0,30)
    pace=R(.275,.396)
    for i in range(15):
        t=time(.185)
        step=.5*strike(t,.013,R(88,162),.035)+noise(t,290,2300)*.18*env(t,.15,.018,.119)
        mix(y,a+i*pace+R(-.019,.019),step*np.sin(i*np.pi/15),i/10-.7)
write('ambient_playground_loop',y,.34)

y=bed(95,590)*.074+bed(400,1700)*.034
for _ in range(7):
    a=R(0,30)
    t=time(.94)
    page=noise(t,1050,6200)*(.9+.1*np.sin(TAU*21*t))
    mix(y,a,page*(.077*env(t,.61,.19,.41)+.123*env(t-.5,.36,.1,.26)))
for _ in range(8):
    a=R(0,30)
    for i in range(rng.integers(4,14)):
        t=time(.069)
        key=.24*strike(t,.002,R(276,570),.012,attack=.0006)+noise(t,1000,3400)*.052*env(t,.029,.002,.023)
        mix(y,a,key*R(.58,1.06),.32)
        a+=R(.068,.22)
for a in [6.3,24.1]:
    t=time(.76)
    mix(y,a,(.15*np.sin(TAU*(169*t+24*t*t))+.097*noise(t,100,730))*env(t,.66,.226,.28))
write('ambient_library_loop',y,.14)
