# What a ranking title is about, what to search for, and which results are really about it. Only words here, so it can be tested without a video.
import re
FILLER=set('vs ranking rank ranked top best worst funniest funny most the a an of in on at to and or with ever all time moments moment videos video clips clip shorts short compilation try not laugh you your my this that these those when who caught camera hilarious epic crazy insane wildest dumbest cutest favorite 1 2 3 4 5 10'.split())
GENERIC=set('fail fails failed failing people person guy guys man men woman women thing things ever what could go goes going wrong instant'.split())
SAME={'cat':'cats? kitten kittens kitty','dog':'dogs? doggo pupp(?:y|ies)','kid':'kids? child children toddlers? bab(?:y|ies)','baby':'bab(?:y|ies) toddlers? infant','child':'child children kids? toddlers?','gym':'gyms? workouts? treadmills? weightlift\\w* crossfit squats? deadlift\\w* bench','wedding':'weddings? brides? grooms? bouquet','fall':'fall\\w* fell slip\\w* trip\\w* tumbl\\w*','falling':'fall\\w* fell slip\\w* trip\\w* tumbl\\w*','animal':'animals? pets? cats? dogs? monkeys? goats?','prank':'pranks? pranked','drunk':'drunk\\w* tipsy','car':'cars? driv\\w* parking','driver':'driv\\w* cars? parking','school':'schools? students? teachers? class\\w*','football':'football\\w* soccer','soccer':'soccer football\\w*','work':'work\\w* jobs? office','bike':'bikes? bicycles? cycl\\w*','boat':'boats? canoe\\w* kayak\\w*','kitchen':'kitchens? cook\\w*','cooking':'cook\\w* kitchens? bak\\w*','dance':'danc\\w*','dancing':'danc\\w*','monkey':'monkeys? apes? chimp\\w*'}
OFF=re.compile(r'\b(ai|a\.i|animated|animation|cartoon|anime|gameplay|minecraft|roblox|fortnite|gta|sims|trailer|official|full movie|movie|episode|season|sitcom|seinfeld|lyrics|karaoke|song|news|review|podcast|interview|tutorial|how to|explained|election|live stream)\b',re.I)
FUN=re.compile(r'fail|funn|hilarious|prank|laugh|comedy|epic|blooper|oops|regret|gone wrong|caught on|idiot|win',re.I)
clean=lambda s:re.sub(r'\s+',' ',re.sub(r"[^\w\s'-]",' ',s or '',flags=re.U)).strip()
def one(w):
    w=w.lower().strip("'-")
    if len(w)>4 and w.endswith('ies'): return w[:-3]+'y'
    return w[:-1] if len(w)>3 and w.endswith('s') and not w.endswith('ss') else w
def subject(title):
    """the words that say what it is about, without 'Ranking FUNNIEST ... Moments'"""
    w=[x for x in clean(title).split() if x.lower() not in FILLER]; return w or [x for x in clean(title).split() if x.lower() not in ('ranking','top')]
def mains(title):
    """the words a clip must be about. 'fails' or 'people' alone say nothing, so they only count when there is nothing else"""
    w=[one(x) for x in subject(title)]; m=[x for x in w if x not in GENERIC and one(x) not in GENERIC]; return m or w
def about(title):
    """a test for the title of a found video"""
    L=[re.compile(r'\b(?:'+'|'.join((SAME.get(m) or re.escape(m)+r'(?:s|es|ing|ed|er|ers)?').split())+r')\b',re.I) for m in mains(title)]
    own=clean(title)
    def ok(t):
        t=t or ''; n=sum(bool(r.search(t)) for r in L)
        if n<(len(L) if len(L)<3 else len(L)-1): return False
        o=OFF.search(t); return not(o and not re.search(r'\b'+re.escape(o.group(1))+r'\b',own,re.I))
    return ok
def queries(title):
    s=' '.join(x.lower() for x in subject(title)); f=re.search(r'fail|prank|fall|regret|wrong',s); base=s if f else s+' fails'
    out=[f'funny {base}',f'{base} compilation',f'funny {s} compilation',f'{s} try not to laugh',f'{s} funny moments']; m=' '.join(mains(title))
    if m!=s: out.append(f'funny {m} fails compilation')
    return list(dict.fromkeys(re.sub(r'\b(\w+)( \1\b)+',r'\1',q) for q in out))
def good_source(title,v):
    """higher is a better place to look: funny words, seen by more people, upright, not too long"""
    import math
    t=v.get('title') or ''; s=2.*bool(FUN.search(t))+1.*bool(re.search(r'compilation|try not|of the week|best',t,re.I))+math.log10(1+(v.get('views_total') or 0))*.8
    if (v.get('aspect_ratio') or 1)<.8: s+=.6
    if (v.get('created_time') or 0)>1546300800: s+=.6      # 2019 and later: better pictures
    return s
