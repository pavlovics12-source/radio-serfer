"""Records the names from list.json as voice/*.mp3 with the free Piper voices Irina (Russian) and LJ Speech (English).
pip install piper-tts numpy; needs lame. Run once per language: python3 voice-record.py ../voice 0 ru   (0 = all, or the first N)
Recordings that exist already are kept. The models are looked for in models/, see M below."""
import json,os,sys,subprocess,numpy as np
from multiprocessing import Pool
LG=sys.argv[3]; OUT=sys.argv[1]; N=int(sys.argv[2]) or None
M={'ru':'models/vits-piper-ru_RU-irina-medium/ru_RU-irina-medium','en':'models/vits-piper-en_US-ljspeech-medium/en_US-ljspeech-medium'}
E={}
def init():
    import onnxruntime as ort
    from piper import PiperVoice
    so_=ort.SessionOptions(); so_.intra_op_num_threads=1; so_.inter_op_num_threads=1
    real=ort.InferenceSession
    import piper.voice as pv
    pv.onnxruntime.InferenceSession=lambda p,sess_options=None,providers=None:real(p,sess_options=so_,providers=['CPUExecutionProvider'])
    E[LG]=PiperVoice.load(M[LG]+'.onnx')
from piper.config import SynthesisConfig
CFG=SynthesisConfig(length_scale=1.15,noise_scale=.4,noise_w_scale=.4) if LG=='ru' else None
def one(x):
    p=f"{OUT}/{x['k'] if x['k'][0:2]=='c-' else x['k'][:2]+'/'+x['k'][2:]}.mp3"
    if os.path.exists(p): return 0
    try:
        t=x['t'].replace('&',' и ' if LG=='ru' else ' and ')+'.'
        s=np.concatenate([c.audio_float_array for c in E[LG].synthesize(t,CFG)]).astype(np.float32)
        if len(s)<1500: return x['t']
        on=np.where(np.abs(s)>.004)[0]
        if len(on)==0: return x['t']
        s=s[max(0,on[0]-1800):on[-1]+2500]; s=s*(.9/max(.05,np.abs(s).max()))
        os.makedirs(os.path.dirname(p),exist_ok=True)
        subprocess.run(['lame','--quiet','-r','-s','22.05','-m','m','--bitwidth','16','-b','24','-t','-',p+'.tmp'],input=(s*32767).astype('<i2').tobytes(),check=True); os.rename(p+'.tmp',p); return len(s)/22050
    except Exception as e: return x['t']+' '+str(e)
L=[x for x in json.load(open('list.json')) if x['l']==LG]
if N: L=L[:N]+L[-N//4:]
with Pool(4,init) as p:
    r=list(p.imap_unordered(one,L,8))
bad=[x for x in r if isinstance(x,str)]; ok=[x for x in r if not isinstance(x,str)]
print('done',len(ok),'sec audio',sum(ok),'bad',len(bad),bad[:15])
