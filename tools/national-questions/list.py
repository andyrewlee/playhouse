"""Lists every released question of the national test (NAEP) for Grades 4 and 8 into nqt.json, in the folder it is run in."""
import json,subprocess,time,sys
B='https://www.nationsreportcard.gov/nqt/api/'
def call(path,body=None):
    a=['curl','-sS','--max-time','90','-b','jar','-c','jar']
    if body is not None: a+=['-H','content-type: application/json','--data-binary','@-']
    r=subprocess.run(a+[B+path],input=json.dumps(body) if body is not None else None,capture_output=True,text=True)
    time.sleep(1)
    try: return json.loads(r.stdout)
    except Exception: return {'bad':r.stdout[:400],'err':r.stderr[:200]}
out={}
for sub in ['MAT','SCI','CIV','GEO','HIS']:
    for g in ['4','8']:
        info=call('querypanel/subjectgradeinfo',{'SubjectCode':sub,'GradeStr':g,'SystemID':1,'SelectedYearSamples':[]})
        if sub=='MAT' and g=='4': print({k:(v if not isinstance(v,(list,dict)) else type(v).__name__) for k,v in info.items()}); print(json.dumps(info.get('yearsInfo'))[:700])
        ys=info.get('yearsInfo') or []
        for y in ys: y['isSelected']=True
        def sel(o):
            if isinstance(o,dict):
                if 'isSelected' in o: o['isSelected']=True
                for v in o.values(): sel(v)
            elif isinstance(o,list):
                for v in o: sel(v)
        cc=info.get('contentClassifications'); it=info.get('itemTypes'); di=info.get('difficultyInfo'); sel(cc); sel(it); sel(di); sel(ys)
        sg=[s for s in info.get('subjectGradeInfo',[]) if s.get('subject')==sub]
        def tolist(x): return x.get('childList') if isinstance(x,dict) and 'childList' in x else x
        body={'SubjectCode':sub,'GradeStr':g,'SystemID':1,'SubjectGradeInfo':sg,'YearsInfo':tolist(ys),'LimitToOnlineItems':False,'ContentClassifications':cc,'ItemTypes':tolist(it),'DifficultyInfo':tolist(di),'CalculatorInfo':info.get('calculatorInfo')}
        r=call('queryresults/getTabular',body)
        out[sub+g]=r
        n=r.get('itemCount') if isinstance(r,dict) else None
        print(sub,g,n, list(r.keys())[:12] if n is None else '', str(r)[:200] if 'bad' in r else '')
json.dump(out,open('nqt.json','w'))
r=out['MAT4']; print(json.dumps(r)[:2500])
