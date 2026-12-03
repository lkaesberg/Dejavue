"""Select a signed Dependabot fix for a reviewed advisory in a deployed component."""
import json
import os
from pathlib import PurePosixPath
import re
import subprocess
from urllib.parse import urlencode

repo = os.environ["GITHUB_REPOSITORY"]
targets = json.loads(os.environ["BUILD_TARGETS"])
manifests = {"package.json","package-lock.json","pnpm-lock.yaml","requirements.txt",
             "pyproject.toml","uv.lock","go.mod","go.sum"}


def api(path):
    p = subprocess.run(["gh","api",path],check=True,capture_output=True,text=True,timeout=25)
    return json.loads(p.stdout)


def advisories(ecosystem, name, version):
    query = urlencode({"type":"reviewed","ecosystem":ecosystem,"affects":name+"@"+version,"per_page":100})
    rows = api("advisories?"+query)
    if len(rows) == 100: raise RuntimeError("Advisory query requires pagination")
    return {r["ghsa_id"] for r in rows if not r["withdrawn_at"]}


def eligible(pr):
    if pr["draft"] or pr["user"]["login"] != "dependabot[bot]" or pr["head"]["repo"]["full_name"] != repo:
        return
    fields = pr["head"]["ref"].split("/")
    if len(fields) < 3 or fields[0] != "dependabot":return
    ecosystem = {"npm_and_yarn":"npm","pip":"pip","uv":"pip","go_modules":"go","gomod":"go"}.get(fields[1])
    if not ecosystem:return
    base = "repos/"+repo+"/pulls/"+str(pr["number"])
    commits = api(base+"/commits?per_page=100")
    if not commits or len(commits)>=100 or any((c.get("author") or {}).get("login")!="dependabot[bot]"
        or not c["commit"]["verification"]["verified"] for c in commits):return
    if commits[-1]["sha"]!=pr["head"]["sha"]:return
    title = commits[-1]["commit"]["message"].splitlines()[0]
    m = re.search(r"\bbump (\S+) from (\d+\.\d+\.\d+) to (\d+\.\d+\.\d+)(?:\s|$)",title,re.I)
    if not m:return
    package,old,new=m.groups()
    before=tuple(map(int,old.split(".")));after=tuple(map(int,new.split(".")))
    if before[0]!=after[0] or after<=before:return
    files = api(base+"/files?per_page=100")
    if not files or len(files)>=100:return
    directories=set()
    for f in files:
        path=PurePosixPath(f["filename"])
        if f["status"]!="modified" or path.name not in manifests or str(path.parent) not in targets:return
        directories.add(str(path.parent))
    reviews=api(base+"/reviews?per_page=100")
    if len(reviews)>=100 or any(r["state"]=="CHANGES_REQUESTED" for r in reviews):return
    prior=advisories(ecosystem,package,old)
    if not prior:return
    remaining=advisories(ecosystem,package,new)
    if not prior-remaining or remaining-prior:return
    info=api(base)
    if info["head"]["sha"]!=pr["head"]["sha"] or info["mergeable"] is not True or info.get("mergeable_state") not in ("clean","unstable"):return
    current=api("repos/"+repo+"/git/ref/heads/main")["object"]["sha"]
    builds=sorted({tuple(v) for d in directories for v in targets[d]})
    return {"number":pr["number"],"base":current,"head":info["head"]["sha"],
            "builds":[{"dockerfile":f,"directory":d} for f,d in builds],
            "advisories":sorted(prior-remaining)}


def main():
    pulls=api("repos/"+repo+"/pulls?state=open&base=main&per_page=100")
    for pr in reversed(pulls):
        result=eligible(pr)
        if result:
            print("Eligible PR",result["number"],"fixes",", ".join(result["advisories"]))
            break
    else:result=None
    output=os.getenv("GITHUB_OUTPUT")
    if output:
        with open(output,"a") as out:
            print("found="+("true" if result else "false"),file=out)
            if result:
                for k,v in result.items():
                    print(k+"="+(json.dumps(v,separators=(",",":")) if isinstance(v,list) else str(v)),file=out)
    else:print(json.dumps(result))


if __name__=="__main__":main()
