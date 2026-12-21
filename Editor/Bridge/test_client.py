"""Run against the local stdio server using the supplied practice material."""
import asyncio
from pathlib import Path
import sys
from mcp import ClientSession,StdioServerParameters
from mcp.client.stdio import stdio_client
import json
async def verify():
    p=StdioServerParameters(command=sys.executable,args=[str(Path(__file__).with_name("shiro_mcp.py"))])
    async with stdio_client(p) as (rx,tx):
        async with ClientSession(rx,tx) as client:
            await client.initialize()
            tools=await client.list_tools()
            print("Tools:", [t.name for t in tools.tools])
            projects=await client.call_tool("list_projects",{})
            assert not projects.isError
            async def build(source,actions):
                result=await client.call_tool("build_model",{"source":source,"actions":actions})
                assert not result.isError, result.content[0].text
                return json.loads(result.content[0].text)
            original=await build("芽芽.psd",[{"op":"quick_bind","detail":True},{"op":"spring","layer":"03 叶芽","pin":"bottom","segments":8}])
            assert original["report"]["meshCount"]==8
            out=await build(original["project"],[{"op":"tune","layer":"03 叶芽","joint":7,"gain":1.3},{"op":"expression","name":"眨眼","values":{"ParamEyeLOpen":0}}])
            assert "眨眼" in out["report"]["expressions"]
            assert out["report"]["chains"][0]["outputs"][6][2]==1.3
            print("OK: two builds,",out["report"]["poses"]["count"],"poses")
            im=await client.call_tool("get_poses",{"project":out["project"]})
            assert im.content[0].type=="image"
            print("OK: PNG",len(im.content[0].data))
            bad=await client.call_tool("build_model",{"source":"../anything.psd","actions":[]})
            assert bad.isError
            print("OK: refused path outside dedicated folder")
if __name__=="__main__":
    asyncio.run(verify())
