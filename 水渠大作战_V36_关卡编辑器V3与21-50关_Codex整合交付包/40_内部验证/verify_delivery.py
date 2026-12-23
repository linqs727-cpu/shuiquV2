"""离线交付审计（Python 3，标准库即可；可选 jsonschema）。
验证原始资料及 V36 参考水流/队列证明，不替代当前 Codex 工程真实引擎测试。
命令：在解压后的交付根目录执行 python 40_内部验证/verify_delivery.py
"""
import hashlib
import json
import math
from pathlib import Path
from collections import deque

ROOT = Path(__file__).resolve().parent.parent
LEVEL_DIR = ROOT / "10_关卡增量"
PROTOCOL = ROOT / "30_共享协议"
PROOF = ROOT / "40_内部验证" / "level_proofs.json"
def read(p): return json.loads(p.read_text(encoding="utf-8"))
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def require(check, message):
    if not check: raise ValueError(message)
DIR = {"N": (-1,0,1,4), "E":(0,1,2,8), "S":(1,0,4,1), "W":(0,-1,8,2)}
MASKS = {10,5,3,6,12,9,7,14,13,11,15}
def replay(l,p):
    lid=l["id"]
    def ok(x,msg): require(x,f"第{lid}关：{msg}")
    n=l["n"];sh=l["shape"]
    ok(len(sh)==n and all(len(row)==n and set(row)<={"f","."} for row in sh),"地图尺寸/字符")
    b={}
    for r,c,t in l["blocks"]:
        k=(r,c)
        ok(0<=r<n and 0<=c<n and sh[r][c]=="f" and k not in b and t in {"rock","dry","tree","house","high","spring"},"地形坐标/类型")
        b[k]=t
    land={(r,c) for r in range(n) for c in range(n) if sh[r][c]=="f" and b.get((r,c)) not in {"tree","house","high"}}
    springs={k for k,t in b.items() if t=="spring"}
    placeable=land-springs-{k for k,t in b.items() if t=="rock"}
    sources=l.get("sources",[l["source"]])
    ok(bool(sources) and l["source"] in sources,"主水源")
    source_tuples=[(s["row"],s["col"],s["side"]) for s in sources]
    ok(len(set(source_tuples))==len(source_tuples),"重复源")
    for r,c,s in source_tuples:
        ok((r,c) in placeable and s in DIR and ((s=="N" and r==0) or (s=="S" and r==n-1) or (s=="W" and c==0) or (s=="E" and c==n-1)),"非法外源")
    bonus=(l["bonusRow"],n-1) if l.get("bonusRow") is not None else None
    if bonus is not None: ok(bonus in placeable and (bonus[0],bonus[1],"E") not in source_tuples,"非法奖池")
    pipes={}
    for x in l["initialPipes"]:
        k=(x["row"],x["col"])
        ok(k in placeable and k not in pipes and x["mask"] in MASKS and x["source"]=="pre","预铺无效")
        pipes[k]=x["mask"]
    ok(l["pre"]==len(pipes),"pre统计")
    queue=l["materialQueue"]
    ok(len(queue)>=4 and all(x in MASKS for x in queue),"材料队列")
    actions=p["actions"]; ok(p["id"]==lid and p["seed"]==l["seed"],"证明关联")
    ok(actions[-1]=={"op":"flow"} and all(x["op"]=="place" for x in actions[:-1]),"证明必须不依赖额外操作")
    for i,a in enumerate(actions[:-1]):
        k=(a["row"],a["col"])
        ok(i<len(queue) and queue[i]==a["mask"] and k in placeable and k not in pipes,f"动作{i+1}非法")
        pipes[k]=a["mask"]
    wet=set(springs);distance={k:0 for k in wet}
    for r,c,s in source_tuples:
        k=(r,c)
        if pipes.get(k,0)&DIR[s][2]:wet.add(k);distance[k]=0
    q=deque(wet)
    while q:
        k=q.popleft();r,c=k;mask=15 if k in springs else pipes[k]
        for dr,dc,bit,opp in DIR.values():
            nk=(r+dr,c+dc)
            if mask&bit and nk not in wet and pipes.get(nk,0)&opp:
                wet.add(nk);distance[nk]=distance[k]+1;q.append(nk)
    rate=len(wet)/len(land)
    bonus_connected=bool(bonus in wet and pipes.get(bonus,0)&2)
    zrates=[];seen=set()
    for z in l.get("zones",[]):
        r0,c0,r1,c1=z["rect"]
        ok(0<=r0<=r1<n and 0<=c0<=c1<n,"区域坐标")
        cells={(r,c) for r in range(r0,r1+1) for c in range(c0,c1+1)}
        ok(not cells&seen,"分区重叠");seen|=cells
        area=cells&land;ok(bool(area),"区域无灌溉分母")
        zrates.append(len(area&wet)/len(area))
    branch=False
    for (r,c),mask in pipes.items():
        if (r,c) not in wet:continue
        degree=0
        for side,(dr,dc,bit,opp) in DIR.items():
            if not mask&bit:continue
            nk=(r+dr,c+dc)
            if nk in wet and (nk in springs or pipes.get(nk,0)&opp):degree+=1
            elif (r,c,side) in source_tuples:degree+=1
        branch |= degree>=3
    challenge={"zones":bool(zrates) and all(x>=.8 for x in zrates),"branch":branch,"noDiscard":True,"noCross":True,"noSkill":True,"dryAll":all(k in wet for k,t in b.items() if t=="dry"),"bonus":bonus_connected}
    ok(l["challengeType"] in challenge and challenge[l["challengeType"]],"挑战未通过")
    result=p["result"];time=result["estimatedSeconds"]
    ok(result["wet"]==len(wet) and result["total"]==len(land) and math.isclose(rate,result["rate"]),"覆盖率和参考报告不一致")
    ok(len(zrates)==len(result["zoneRates"]) and all(math.isclose(a,b) for a,b in zip(zrates,result["zoneRates"])),"区域覆盖不一致")
    ok(bool(result["bonus"])==bonus_connected and result["challenge"] and result["moves"]==len(actions)-1,"参考结果不一致")
    ok(result["timeLimitSeconds"]==l["timeLimitSeconds"] and time<=l["timeLimitSeconds"]*l["threeStarTimeRatio"] and rate>=l["threeStarRate"] and result["stars"]==3,"V36参考三星不满足")
    return rate
def main():
    lfile=LEVEL_DIR/"levels_21_50.json";levels=read(lfile);proofs=read(PROOF);manifest=read(LEVEL_DIR/"manifest.json")
    require([x["id"] for x in levels]==list(range(21,51)),"ID不连续")
    require([x["id"] for x in proofs]==list(range(21,51)),"证明编号不连续")
    require(manifest["levelConfigSha256"]==sha(lfile),"批量数据hash不一致")
    schema=read(PROTOCOL/"level-config-v1.schema.json")
    demo=read(PROTOCOL/"非正式样例"/"level_21_v3.example.json")
    ext=read(PROTOCOL/"level-extension-v1.schema.json")
    try:
        import jsonschema
    except ImportError: jsonschema=None
    if jsonschema:
        jsonschema.validate(demo["base"],schema);jsonschema.validate(demo["extension"],ext)
    for l,p,m in zip(levels,proofs,manifest["levels"]):
        path=LEVEL_DIR/m["path"]
        require(path.is_file() and sha(path)==m["sha256"] and read(path)==l and l["status"]=="draft","单关配置/哈希/状态不一致")
        if jsonschema:jsonschema.validate(l,schema)
        rate=replay(l,p);print(f'{l["id"]:02d} {l["name"]} {rate:.1%} V36参考三星 PASS')
    ed=ROOT/"20_编辑器V3资料"
    assets=read(ed/"素材清单.json")
    require(len(assets)==59 and all(sha(ed/a["path"])==a["sha256"] for a in assets),"编辑器素材校验失败")
    require(demo["base"]["id"]==demo["extension"]["levelId"] and demo["base"]["levelRevision"]==demo["extension"]["levelRevision"],"示例扩展绑定")
    if (ROOT/"manifest.json").exists():
        entries=read(ROOT/"manifest.json")["files"]
        for e in entries:require((ROOT/e["path"]).is_file() and sha(ROOT/e["path"])==e["sha256"],"交付内容hash冲突："+e["path"])
    print("通过：30/30基础配置+单关/数组一致+参考队列逐步水流重放；59/59素材SHA256")
    print("JSON Schema: "+("30关及V3示例通过" if jsonschema else "未安装可选jsonschema，跳过完整Schema验证；已运行内置数据语义及证明检查"))
    print("注意：V36参考规则模拟仅审计资料，不能替代当前微信工程真实引擎、真机和人工试玩审核。")
if __name__=="__main__":main()
