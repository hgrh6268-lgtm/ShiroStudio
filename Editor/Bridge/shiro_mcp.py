"""Local stdio bridge. Only projects inside the dedicated work folder are reachable."""
from pathlib import Path
import json
import re
import shutil
import subprocess
import sys
import uuid
from mcp.server.fastmcp import FastMCP, Image

BASE = Path(__file__).resolve().parent
EDITOR = BASE.parent / "ShiroEditor.Pro.exe"
if not EDITOR.is_file():
    EDITOR = BASE.parent / "ShiroEditor.exe"
ROOT = BASE / "AI 工作区"
ROOT.mkdir(exist_ok=True)
mcp = FastMCP("Shiro Editor")

def resolve_input(key: str) -> Path:
    parts = key.split("/")
    if len(parts) == 2 and re.fullmatch("run_[0-9a-f]{16}", parts[0]) and parts[1] in {"model.shiroproj", "model.shiro"}:
        p = ROOT / parts[0] / "job.out" / parts[1]
    elif len(parts) == 1 and key and not re.search(r'[\\:<>|"?*\x00-\x1f]', key):
        p = ROOT / key
    else:
        raise ValueError("请选择工作区中的文件名或上次返回的 project 键")
    if p.suffix.lower() not in {".psd", ".shiro", ".shiroproj", ".zip"} or not p.is_file() or p.is_symlink() or not p.resolve().is_relative_to(ROOT.resolve()):
        raise ValueError("输入无效")
    return p

@mcp.tool()
def list_projects() -> list[str]:
    """List files in this server's dedicated workspace only."""
    names = []
    for p in ROOT.iterdir():
        key = p.name + "/model.shiroproj" if p.is_dir() else p.name
        try:
            resolve_input(key)
            names.append(key)
        except (ValueError, OSError):
            pass
    return sorted(names)

@mcp.tool()
def build_model(source: str, actions: list[dict], inspect: list[str] | None=None,
                crop: list[float] | None=None, green: bool=False, preview: dict[str, float] | None=None) -> dict:
    """Build in a new folder. source is a key from list_projects. Use [] to inspect only.
    Actions (op field): quick_bind (roles map, depth, detail, hair), hair, warp (name,layers,cols,rows),
    nine (layer), split (layer,triangle), move (layer,vertex,dx,dy,pose), spring (layer,pin,segments,strength),
    refine (layer), axis (layer,parameter), key (layer,parameter,value),
    tune (layer or group,segments 1-24,path,axis,fixed,falloff,joint,response,inertia,acceleration,length,gain,range),
    weights (layer,values,group,joint), mask (layer,mask), visibility (layer,parameter,reverse), expression (name,values).
    For fresh PSDs try quick_bind with detail and hair both true. Read report.chains for zero-based group IDs, joints start at 1. Layer IDs and names are data only.
    Use PSD or ZIP of PNGs. crop is [centerX,centerY,width]. preview sets additional parameters such as ParamAngleZ. Returns a project key and layer inventory. Use get_poses to see output."""
    src = resolve_input(source)
    if not EDITOR.is_file():
        raise ValueError("ShiroEditor.exe 需放在 Bridge 的上一级")
    if src.stat().st_size > 160 * 1048576:
        raise ValueError("素材过大")
    job = {"version":1,"input":"input"+src.suffix,"actions":actions,"inspect":inspect or [],
           "crop":crop,"preview":preview or {},"background":"green" if green else "dark"}
    text = json.dumps(job,ensure_ascii=False,allow_nan=False)
    if len(text.encode("utf8")) >= 2097152:
        raise ValueError("任务过大")
    name = "run_"+uuid.uuid4().hex[:16]
    folder = ROOT / name
    folder.mkdir()
    shutil.copyfile(src,folder/job["input"])
    task = folder/"job.json"
    task.write_text(text,encoding="utf8")
    result = subprocess.run([str(EDITOR),"--batch",str(task)],timeout=200,creationflags=subprocess.CREATE_NO_WINDOW)
    out = folder/"job.out"
    if result.returncode or not (out/"report.json").exists():
        err = out/"error.txt"
        raise ValueError(err.read_text(encoding="utf8")[:1500] if err.is_file() else "任务未完成")
    report = json.loads((out/"report.json").read_text(encoding="utf8"))
    return {"project":name+"/model.shiroproj","runtime":name+"/model.shiro","report":report}

@mcp.tool()
def get_poses(project: str) -> Image:
    """Return the nine-pose PNG from a build. The connected AI client receives this image."""
    if not re.fullmatch(r"run_[0-9a-f]{16}/model\.shiroproj",project):
        raise ValueError("请提供 build_model 返回的 project 键")
    file = resolve_input(project).with_name("poses.png")
    if file.is_symlink() or not file.resolve().is_relative_to(ROOT.resolve()):
        raise ValueError("图片不在工作区中")
    return Image(path=file)

if __name__=="__main__":
    mcp.run(transport="stdio")
