# Builds the studio's music shelf: chosen Kevin MacLeod tracks (CC BY 4.0, credited in every description), evened out in loudness, plus a short sample of each.
import json,re,subprocess,sys,urllib.request,urllib.parse,os
W={'mystery':['Investigations','Deliberate Thought','Thinking Music','Cipher','Echoes of Time v2','Lightless Dawn'],'tense':['Anxiety','Volatile Reaction','Hitman','Impact Moderato','Crypto','Satiate Percussion'],'dark':['Darkest Child','Unseen Horrors','Ossuary 6 - Air','The Descent','Dark Fog','Come Play with Me'],
 'sad':['Heartbreaking','Sad Trio','Evening Fall Harp','Bittersweet','Ever Mindful','Dreamy Flashback'],'warm':['Inspired','Meditation Impromptu 01','Clean Soul','Almost in F - Tranquillity','Touching Moments Four - Melody','Healing'],'funny':['Sneaky Snitch','Monkeys Spinning Monkeys','Fluffing a Duck','Scheming Weasel (faster version)','Carefree','Quirky Dog'],
 'epic':['Heroic Age','Five Armies','Lost Frontier','Prelude and Action','Clash Defiant','Strength of the Titans'],'upbeat':['Funkorama','Wallpaper','Vibe Ace','Digital Lemonade','Motivator','Local Forecast - Elevator']}
U=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers={'user-agent':'reelwright'}),timeout=90).read()
D={re.sub(r'[^a-z0-9]','',p['title'].lower()):p for p in json.loads(U('https://incompetech.com/music/royalty-free/pieces.json'))}; os.makedirs('out/samples',exist_ok=True); L=[]
for mood,T in W.items():
    k=0
    for t in T:
        p=D.get(re.sub(r'[^a-z0-9]','',t.lower()))
        if not p: print('no',t); continue
        if k>=4: break
        i=re.sub(r'-+','-',re.sub(r'[^a-z0-9]+','-',p['title'].lower())).strip('-')
        try: open('in.mp3','wb').write(U('https://incompetech.com/music/royalty-free/mp3-royaltyfree/'+urllib.parse.quote(p['filename'])))
        except Exception as e: print('failed',t,e); continue
        subprocess.run(['ffmpeg','-v','error','-y','-i','in.mp3','-t','200','-af','silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-20:TP=-2:LRA=9','-ar','44100','-b:a','112k',f'out/{i}.mp3'],check=True)
        s=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'out/{i}.mp3'],capture_output=True,text=True).stdout)
        a=min(12,max(0,s-16)); subprocess.run(['ffmpeg','-v','error','-y','-ss',str(a),'-t','14','-i',f'out/{i}.mp3','-af','afade=t=in:st=0:d=0.3,afade=t=out:st=12.8:d=1.2,volume=5dB,alimiter=limit=0.9','-ac','1','-ar','44100','-b:a','64k',f'out/samples/{i}.mp3'],check=True)
        L.append(dict(id=i,title=p['title'],mood=mood,seconds=round(s),bpm=p.get('bpm'),feel=p.get('feel'))); k+=1
json.dump(L,open('out/list.json','w'),indent=1); print(json.dumps(L))
