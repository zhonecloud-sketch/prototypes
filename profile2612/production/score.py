"""Compose 'Between Islands' and print the 72-second stems for the player."""
import json
import sys
import wave
from pathlib import Path

import numpy as np

work = Path(sys.argv[1])
rate = 24000
length = rate * 72
rng = np.random.default_rng(2612)
tau = np.pi * 2
music = np.zeros((length, 2))
fx = np.zeros_like(music)


def add(stem, start, sound, pan=0):
    i = round(start * rate) % length
    signal = sound[:, None] * np.sqrt([[.5-pan*.5, .5+pan*.5]])
    count = min(len(signal), length-i)
    stem[i:i+count] += signal[:count]
    stem[:len(signal)-count] += signal[count:]


def clock(seconds):
    return np.arange(round(seconds*rate)) / rate


def envelope(t, attack, release):
    return np.minimum(t/attack, 1)*np.minimum((t[-1]-t)/release, 1)


def note(at, key, gain, span, pan, kind):
    t = clock(span)
    f = 440 * 2**((key-69)/12)
    phase = tau * f * t
    if kind == 'strings':
        wavelet = sum(np.sin(phase*(1+d)+.38*np.sin(5*t+key+d*432))
                      for d in (-.004, 0, .003)) / 3
        wavelet += .22*np.sin(phase*2.004)+.075*np.sin(phase*3)
        wavelet *= envelope(t, .88, 1.48)
    elif kind == 'bass':
        wavelet = (np.sin(phase)+.23*np.sin(phase*2))*envelope(t,.046,.62)
    else:
        wavelet = np.sin(phase+1.46*np.exp(-t*9)*np.sin(phase*2.006))
        wavelet += .36*np.sin(phase*2.001)*np.exp(-t*3.4)
        wavelet += .105*np.sin(phase*4.028)*np.exp(-t*4)
        wavelet *= envelope(t,.006,.19)*np.exp(-t*(1.35 if kind=='felt' else 3.4))
    add(music, at, wavelet*gain, pan)


def sweep(at, f, end, span, gain, pan, noise=0, stem=fx):
    t = clock(span)
    phase = tau * (f*t+(end-f)*t*t/(2*span))
    tone = (1-noise)*np.sin(phase)
    if noise:
        air = rng.normal(0, 1, len(t))
        tone += noise*np.convolve(air, np.ones(7)/4, mode='same')
    add(stem, at, tone*gain*envelope(t,.004,.009)*np.exp(-t*4/span), pan)


# 24 bars at 80 bpm. The upper three notes return in different octaves.
chords = [
    (38,57,62,64,69),(34,53,57,62,65),(41,53,60,64,69),(36,55,60,62,67),
    (38,57,60,65,69),(34,53,57,62,65),(31,53,58,62,69),(33,52,55,61,64),
    (38,53,57,62,64),(36,55,60,64,67),(34,53,57,62,69),(36,52,55,60,62),
    (38,57,62,65,69),(41,53,57,60,67),(36,55,60,64,67),(34,53,57,62,65),
    (31,50,55,58,62),(33,52,57,62,64),(34,53,57,62,65),(41,53,60,64,69),
    (36,55,60,62,64),(38,53,57,62,69),(34,53,57,62,65),(36,55,60,62,69)
]
for bar,(root,*harmony) in enumerate(chords):
    a=bar*3
    drive = 3 <= bar <= 16
    for j,k in enumerate(harmony):
        note(a-.54+j*.07,k,.056,4.81,(j-1.5)*.45,'strings')
    note(a,root,.116,3.03,0,'bass')
    sequence = (0,2,3,1,2,1,3,2) if drive else (0,2,3,1)
    for j,h in enumerate(sequence):
        if bar in (4,5,7,8) and j%2: continue
        t = a+j*3/len(sequence)
        note(t,harmony[h]+(12 if j in (2,6) else 0),
             .064 if drive else .096,2.43,.53*np.sin(t*1.2),
             'felt' if bar>=17 else 'harp')
    if drive:
        for j in (0,2,3) if 10<=bar<=14 else (0,2):
            t=clock(.48)
            kick=np.sin(tau*(48*t+1.44*(1-np.exp(-41*t))))
            add(music,a+j*.75,kick*.163*envelope(t,.002,.01)*np.exp(-t*8))
        for j in range(4):
            sweep(a+.375+j*.75,600,240,.083,.031,(-1)**j*.41,.97,music)
for t,k in [(0,74),(.75,76),(2.25,81),(9,74),(9.75,76),(10.5,79),
            (18,74),(19.5,76),(26.25,81),(27,76),(28.5,74),(36,74),
            (36.75,76),(38.25,81),(51,74),(52.5,76),(54,77),(55.5,76),
            (57,72),(60,67),(61.5,72),(63,74),(64.5,76),(66,81),(70.5,76)]:
    note(t,k,.106,3.6,-.21,'felt')

# Pulses, focus motor, interrupted signal, relays and the handover.
sweep(.11,1250,372,.35,.117,-.3)
for t in [4.63,10.52,19.53,28.65,36.61,43.5,53.63,63.6,71.51]:
    wind=clock(1.05)
    air=np.convolve(rng.normal(0,1,len(wind)),np.ones(48)/7,mode='same')
    add(fx,t-.34,air*.048*np.sin(wind/1.05*np.pi)**2,.2)
for i in range(8):
    sweep(5.47+.278*i,1700+i*80,115,.12,.068,i/7-.5,.46)
for t in [13.75,14.12,21.78,22.12,23.42,23.54]:
    sweep(t,368,173,.173,.087,.4,.53)
for t in [16.18,18.84,25.13,26.49,35.34,42.24,48.02,52.89,60.21,68.92]:
    sweep(t,880,880,.529,.072,-.28)
    sweep(t+.114,1320,1320,.79,.043,.34)
for i in range(18):
    sweep(30.13+i*.292,392+54*i,196,.117,.055,.52*np.sin(i),.41)
for i in range(17):
    for j in range(5):
        sweep(37.4+i*.27+j*.065*(1-i/17),690+j*170,275,.082,
              .041,(j-2)*.36,.3)
for stem in (music,fx):
    dry=stem.copy()
    for delay,gain in [(.119,.13),(.281,.094),(.562,.084),(.846,.05),(.982,.036)]:
        stem+=np.roll(dry[:,::-1],round(delay*rate),axis=0)*gain

cues=json.loads(Path("media/cues.json").read_text())
for start,end,_ in cues:
    i,j=round((start-.29)*rate),round((end+.37)*rate)
    t=np.arange(j-i)/rate
    music[i:j]*=(1-.51*envelope(t,.29,.37))[:,None]
music*=.69/np.abs(music).max()
fx*=.255/np.abs(fx).max()


def write(name, data):
    print(name, 'peak', np.max(np.abs(data)), 'wrap', np.max(abs(data[-1]-data[0])))
    with wave.open(str(work / (name+'.wav')), 'wb') as file:
        file.setparams((2, 2, rate, 0, 'NONE', ''))
        file.writeframes((np.clip(data,-1,1)*32767).astype('<i2').tobytes())


write("music",music)
write("effects",fx)
with wave.open(str(work / 'voice.wav')) as file:
    voice=np.frombuffer(file.readframes(length),dtype='<i2').astype(float)/32768
write("mix",.82*(music+fx+voice[:,None]))
