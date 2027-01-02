#!/bin/bash
echo "TK START $(date)"
for i in $(seq 60); do nvidia-smi && break; sleep 10; done
command -v ollama || curl -fsSL https://ollama.com/install.sh | sh
command -v pdftotext || apt-get install -y poppler-utils || (apt-get update && apt-get install -y poppler-utils)
export HOME=/root
systemctl enable --now ollama; sleep 5
cat > /root/v.py <<'PY'
import json,re,html,time,socket,ipaddress,subprocess,unicodedata,datetime as D,urllib.parse as P,urllib.request as R
M="gemma4:26b"
import gzip,hashlib,urllib.robotparser as RP
LISTE="https://raw.githubusercontent.com/rolandgirards-cmd/tangokompass-pakete/pakete/nachpruefung-it-fr-2027-01-02/liste.jsonl.gz"
def fold(s):
    s=re.sub("[\u2010-\u2015\u2212]","-",str(s)).lower().replace("\u00e4","ae").replace("\u00f6","oe").replace("\u00fc","ue").replace("\u00df","ss")
    s=unicodedata.normalize("NFKD",s).encode("ascii","ignore").decode()
    return re.sub(r"\s+"," ",s).strip()
def public(u):
    p=P.urlsplit(u)
    if p.scheme not in("http","https") or not p.hostname: return False
    try: return all(ipaddress.ip_address(a[4][0]).is_global for a in socket.getaddrinfo(p.hostname,None))
    except Exception: return False
CACHE={}
def get(u):
    b0,_,frag=u.partition("#")
    if not public(b0): raise ValueError("kein oeffentliches Ziel")
    q=P.quote(b0,safe=":/?&=%+,;@!$()*~-._[]")
    if q not in CACHE:
        r=R.urlopen(R.Request(q,headers={"User-Agent":"Mozilla/5.0"}),timeout=25)
        if not public(r.geturl()): raise ValueError("kein oeffentliches Ziel")
        CACHE[q]=(r.headers.get_content_type(),r.headers.get_content_charset(),r.read(12000000))
    ct,cs,b=CACHE[q]
    if "pdf" in ct:
        a=["pdftotext","-layout"]; p=re.match(r"page=(\d+)",frag)
        if p: a+=["-f",p[1],"-l",p[1]]
        return subprocess.run(a+["-","-"],input=b,capture_output=True,timeout=60).stdout.decode("utf-8","ignore")[:200000]
    if "text" not in ct and "json" not in ct: raise ValueError("kein Text")
    b=b[:3000000]
    try: t=b.decode(cs or "utf-8")
    except Exception: t=b.decode("latin-1")
    ld=" ".join(re.findall(r'(?is)<script[^>]+application/ld\+json[^>]*>(.*?)</script>',t))[:6000]
    head=" ".join(re.findall(r'(?is)<title[^>]*>(.*?)</title>',t)[:1]+re.findall(r'(?i)<meta[^>]+(?:name="description"|property="og:description")[^>]+content="([^"]*)"',t))
    t=re.sub(r"(?is)<(script|style|svg|noscript)[^>]*>.*?</\1>"," ",t)
    t=re.sub(r"(?i)<(br|/p|/div|/li|/h\d|/tr)[^>]*>","\n",t)
    t=html.unescape(head+"\n"+re.sub(r"<[^>]+>"," ",t)+"\n"+ld)
    return re.sub(r"\n\s*\n+","\n",re.sub(r"[ \t\xa0]+"," ",t)).strip()[:200000]
def llm(prompt):
    q={"model":M,"prompt":prompt,"stream":False,"format":"json","think":False,"options":{"temperature":0,"num_ctx":12288,"num_predict":900}}
    for k in (1,2):
        try: return json.loads(json.load(R.urlopen(R.Request("http://127.0.0.1:11434/api/generate",json.dumps(q).encode()),timeout=600))["response"])
        except Exception as e: print("TKM llm-fehler",str(e)[:80],flush=True)
    return {}

blob=R.urlopen(LISTE,timeout=60).read()
if hashlib.sha256(blob).hexdigest()!="29c6e3166394e9f70d7f7abe0fb8c486a2ce19f6dff8ce8be3c5981ffe026ee4": raise SystemExit("TK LISTE FALSCH")
ITEMS=gzip.decompress(blob).decode()
ROBOTS={}
def erlaubt(u):
    p=P.urlsplit(u); k=p.scheme+"://"+p.netloc
    if k not in ROBOTS:
        rp=RP.RobotFileParser()
        try:
            if not public(k): raise ValueError()
            rp.parse(R.urlopen(R.Request(k+"/robots.txt",headers={"User-Agent":"Mozilla/5.0"}),timeout=15).read(500000).decode("utf-8","ignore").split("\n"))
        except Exception: rp.parse([])
        ROBOTS[k]=rp
    return ROBOTS[k].can_fetch("*",u)
HEUTE=D.date.today().strftime("%d.%m.%Y")
TAGE={"Mo":"montag|montags|mo\\.|monday|maandag|lundi|luned|mandag|lunes","Di":"dienstag|dienstags|di\\.|tuesday|dinsdag|mardi|marted|tisdag|tirsdag|martes","Mi":"mittwoch|mittwochs|mi\\.|wednesday|woensdag|mercredi|mercoled|onsdag|miercoles","Do":"donnerstag|donnerstags|do\\.|thursday|donderdag|jeudi|gioved|torsdag|jueves","Fr":"freitag|freitags|fr\\.|friday|vrijdag|vendredi|venerd|fredag|viernes","Sa":"samstag|samstags|sonnabend|sa\\.|saturday|zaterdag|samedi|sabato|lordag|sabado","So":"sonntag|sonntags|so\\.|sunday|zondag|dimanche|domenica|sondag|domingo"}
FREMD={"Lun":"Mo","Mar":"Di","Mer":"Mi","Gio":"Do","Jeu":"Do","Ven":"Fr","Sab":"Sa","Sam":"Sa","Dom":"So","Dim":"So"}
def tage_in(s):
    kurz=set(re.findall(r"(?<![A-Za-z])(Mo|Di|Mi|Do|Fr|Sa|So|Lun|Mar|Mer|Gio|Ven|Sab|Dom|Jeu|Sam|Dim)(?![a-z])(?=\.?\s*(?:\d|[,+&/\u2013-]|ab |von ))",str(s)))
    kurz={FREMD.get(k,k) for k in kurz}
    f=fold(s); return kurz|{k for k,p in TAGE.items() if re.search(r"(?<![a-z])(?:%s|%s(?![a-z]))"%(p,k.lower()+r"\."),f)}
def zeiten(s):
    f=fold(s); f=re.sub(r"\d{1,2}\.\d{1,2}\.(\d{2,4})?"," ",f); out=set()
    for h,m in re.findall(r"(?<!\d)([01]?\d|2[0-4])\s?(?:[:.]|h|u(?=\d))\s?([0-5]\d)(?!\d)",f): out.add("%02d:%s"%(int(h)%24,m))
    for h in re.findall(r"(?<![\d:.])([01]?\d|2[0-4])\s?(?:uhr|h(?![a-z0-9])|uur)",f): out.add("%02d:00"%(int(h)%24))
    for h,m,x in re.findall(r"(?<![\d:.])(1[0-2]|0?\d)(?::([0-5]\d))?\s?(am|pm)(?![a-z])",f): out.add("%02d:%s"%(int(h)%12+(12 if x=="pm" else 0),m or "00"))
    for h in re.findall(r"(?:(?<![a-z])(?:ore|alle|dalle)\s|(?<![\d:.])(?=\d{1,2}\s?(?:-|a|alle)\s?\d{1,2}\s?h))\s?([01]?\d|2[0-3])(?![:.h\d])",f): out.add("%02d:00"%int(h))
    return out
def drin(q,t): return len(fold(q))>=4 and fold(q) in fold(t)
def auszug(t,e):
    if len(t)<=16000: return t
    f=t.lower(); keys=[w for w in re.findall(r"\w{5,}",(e["name"]+" "+e["angebot"]).lower())]
    for k in tage_in(e["wt"]+","): keys+=TAGE.get(k,"").replace("\\.","").split("|")[:4]
    p=sorted({m.start() for k in set(keys) if len(k)>3 for m in re.finditer(re.escape(k),f)})
    s=t[:3000]; end=3000
    for x in p:
        a,b=max(x-600,end),x+900
        if b>a: s+="\n[...]\n"+t[a:b]; end=b
        if len(s)>15000: break
    return s[:16000]
PROMPT="""Heute ist der HEUTE. Die Seite ist meist italienisch oder franzoesisch, der EINTRAG oft deutsch beschrieben. Pruefe NUR anhand des Seitentexts, ob ein regelmaessiges Tango-Angebot noch so stattfindet wie im EINTRAG. Nichts erfinden. Zitate woertlich aus dem Text kopieren (hoechstens 120 Zeichen), sonst leer.
gefunden: genau dieses Angebot (Kurs, Milonga oder Practica) steht auf der Seite. tag_zitat: Stelle mit Wochentag oder Rhythmus dieses Angebots. zeit_zitat: Stelle mit der Uhrzeit dieses Angebots. ort_zitat: Stelle mit Adresse oder Ort. beendet: nur true, wenn der Text klar sagt, dass dieses Angebot dauerhaft eingestellt ist. Ferien, Sommerpause, Feiertage oder ein einzelner Ausfall sind NICHT beendet. beendet_zitat: diese Stelle. geaendert: "tag", "uhrzeit", "rhythmus", "ort" oder "" - nur wenn die Seite fuer genau dieses Angebot AKTUELL etwas anderes nennt als der EINTRAG. Andere Kurse derselben Seite zaehlen nicht. Im Zweifel "". neu_zitat: die Stelle mit der neuen Angabe.
JSON: {"gefunden":true,"tag_zitat":"","zeit_zitat":"","ort_zitat":"","beendet":false,"beendet_zitat":"","geaendert":"","neu_zitat":""}
"""
def zeit_ok(a,b,s): return zeiten(a+" "+b) & s
STAND=re.compile(r"2026\s?[/\u2013-]\s?(?:20)?27|2027|\d{1,2}[./](?:09|10|11|12)[./](?:20)?26|(?:septemb|octob|novemb|decemb|d\u00e9cemb|settemb|ottob|dicemb)\w*\s+2026",re.I)
def urteil(x,e,t):
    if not x: return "PRUEFFEHLER","",""
    q=lambda k:str(x.get(k) or "") if drin(str(x.get(k) or ""),t) else ""
    tz,zz,oz,bz,nz=q("tag_zitat"),q("zeit_zitat"),q("ort_zitat"),q("beendet_zitat"),q("neu_zitat")
    soll_t=tage_in(e["wt"]+","); soll_z=zeiten(e["zeit"].split("-")[0].split("\u2013")[0])
    tag=bool(soll_t & tage_in(tz+" "+zz)) if soll_t else bool(zeit_ok(zz,tz,soll_z)); zeit=bool(zeiten(zz+" "+tz) & soll_z)
    marke="tag=%d zeit=%s ort=%d"%(tag,int(zeit) if soll_z else "-",bool(oz))
    if x.get("beendet") is True and bz: return "BEENDET",marke,bz
    art=str(x.get("geaendert") or "")
    if art and nz:
        neu=(art=="tag" and tage_in(nz)-soll_t) or (art=="uhrzeit" and zeiten(nz)-soll_z) or (art in("rhythmus","ort") and not drin(nz,e["angebot"]+" "+e["adresse"]))
        if neu: return "GEAENDERT ("+art+")",marke,nz
    if x.get("gefunden") is True and tag and (zeit or not soll_z): return ("STIMMT" if STAND.search(t) else "STIMMT OHNE STAND"),marke,zz or tz
    return "NICHT BELEGBAR",marke,zz or tz

if subprocess.run(["ollama","pull",M],capture_output=True).returncode: print("TK PULLFEHLER",M,flush=True); raise SystemExit
T0=time.time()
for line in ITEMS.split("\n"):
    e=json.loads(line); u=e["url"]; marke=zit=""
    try:
        if re.search(r"(facebook|instagram)\.com",u): raise ValueError("Login-Sperre")
        if not erlaubt(u.partition("#")[0]): raise ValueError("robots-Sperre")
        t=get(u)
        if len(t)<200: raise ValueError("fast leer")
        s=auszug(t,e)
        ein="EINTRAG: %s in %s | %s | Wochentag: %s | Adresse: %s"%(e["name"],e["stadt"],e["angebot"]+" "+e["zeit"]+" ("+e["rh"]+")",e["wt"],e["adresse"])
        res,marke,zit=urteil(llm(PROMPT.replace("HEUTE",HEUTE)+ein+"\nURL: "+u+"\nTEXT:\n"+s),e,s)
    except Exception as ex: res="NICHT LESBAR ("+str(ex)[:40]+")"
    c=lambda v,n:str(v).replace("|","/").replace("\n"," ").replace("\t"," ")[:n]
    print("TKN %04d|%s|"%(e["n"],e["z"])+"|".join((c(res,55),c(marke,30),c(zit,120))),flush=True)
    time.sleep(1)
print("TKM ende sekunden",round(time.time()-T0),flush=True)
print("TK FERTIG NACHPRUEFUNG",flush=True)
PY
python3 -u /root/v.py
shutdown -h +5
