"""Fetches each multiple-choice question in nqt.json with its public school results into items.json. Slow on purpose, and it carries on where it stopped."""
import json,subprocess,time,os
B='https://www.nationsreportcard.gov/nqt/api/'
def call(p,b=None):
    a=['curl','-sS','--max-time','60','-b','jar']
    if b is not None:a+=['-H','content-type: application/json','--data-binary','@-']
    r=subprocess.run(a+[B+p],input=json.dumps(b) if b is not None else None,capture_output=True,text=True).stdout
    time.sleep(0.4)
    try:return json.loads(r)
    except Exception:return None
d=json.load(open('nqt.json')); P='items.json'
out=json.load(open(P)) if os.path.exists(P) else {}
since={'MAT':2005,'SCI':2000,'CIV':1998,'GEO':2001,'HIS':2001}
todo=[(k[:3],i) for k,r in d.items() for i in r['gridItemsList'] if i['type']=='MC' and i['difficulty']!='N/A' and i['yearAsInt']>=since[k[:3]] and i['itemTableID'] not in out]
print('to do',len(todo),flush=True); bad=0
for n,(sub,i) in enumerate(todo):
    q=call('queryresults/GetItem?tableID='+i['itemTableID'])
    p=call('queryresults/GetItemPerformanceData',{'itemTableID':i['itemTableIDAsInt'],'ndeSystemId':'1','subjectCode':sub,'jurisdictionsSelected':'NP','output':0,'showStandardError':False,'statistics':['RP'],'variablesSelected':'TOTAL'})
    if not q: bad+=1; continue
    pts={}
    try: pts={x['AxisLabel']:x['YValues'][0] for x in p['result']['series'][0]['dataPoints']}
    except Exception: bad+=1
    out[i['itemTableID']]={'sub':sub,'grade':i['grade'],'year':i['year'],'desc':i['description'].strip(),'area':i['contentArea'],'difficulty':i['difficulty'],'naepId':i['naepId'],'html':q.get('itemHTML'),'title2':q.get('titleLine2'),'np':pts,'title':(p or {}).get('result',{}).get('titles') if isinstance((p or {}).get('result'),dict) else None}
    if n%25==0: json.dump(out,open(P,'w')); print(n,bad,flush=True)
json.dump(out,open(P,'w')); print('done',len(out),'bad',bad)
