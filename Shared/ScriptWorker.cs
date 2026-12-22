using System.Diagnostics;
using System.Text;
using System.Text.Json;
using Jint;

namespace Shiro.Extensions;

// One process per active package. Only bounded, serialized values cross this boundary.
internal sealed class ScriptWorker:IDisposable {
    readonly Process proc;
    readonly SemaphoreSlim serial=new(1);
    bool closed;
    public readonly Package Package;
    public ScriptWorker(Package p,string? executable=null){
        Package=p;
        proc=Process.Start(new ProcessStartInfo(executable??Environment.ProcessPath!,"--extension-worker"){
            UseShellExecute=false,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden,
            RedirectStandardInput=true,RedirectStandardOutput=true,
            StandardInputEncoding=new UTF8Encoding(false),StandardOutputEncoding=new UTF8Encoding(false)
        })??throw new InvalidOperationException("无法启动扩展进程。");
    }
    public bool Alive=>!closed&&!proc.HasExited;
    public Task<JsonElement> Start(string host,object settings,JsonElement storage)=>Call(new{host,source=Package.source,frame=host=="studio"&&Package.manifest.frame,commands=Package.manifest.commands.Any(x=>x.host==host),settings,storage},8000);
    public async Task<JsonElement> Call(object value,int timeout=1600){
        await serial.WaitAsync();
        try{
            if(!Alive)throw new InvalidOperationException("扩展进程已停止。");
            var json=JsonSerializer.Serialize(value);
            if(json.Length>1048576)throw new InvalidOperationException("扩展输入过大。");
            async Task<string?> Exchange(){
                await proc.StandardInput.WriteLineAsync(json);
                await proc.StandardInput.FlushAsync();
                return await proc.StandardOutput.ReadLineAsync();
            }
            var line=await Exchange().WaitAsync(TimeSpan.FromMilliseconds(timeout));
            if(line==null||line.Length>180000)throw new InvalidDataException("扩展进程未返回有效结果。");
            var r=JsonSerializer.Deserialize<JsonElement>(line);
            if(r.TryGetProperty("error",out var message))throw new InvalidDataException(message.GetString());
            return r.GetProperty("result");
        }catch(TimeoutException){throw new InvalidOperationException("扩展运行超时。");}
        finally{serial.Release();}
    }
    public void Dispose(){
        if(closed)return;closed=true;
        try{
            if(!proc.HasExited){
                try{
                    proc.StandardInput.WriteLine("{\"kind\":\"dispose\",\"context\":{}}");
                    proc.StandardInput.Flush();
                    proc.WaitForExit(120);
                }catch{}
            }
        }catch{}
        try{if(!proc.HasExited)proc.Kill();}catch{}
        proc.Dispose();
    }
    public static void Run(){
        using var reader=new StreamReader(Console.OpenStandardInput(),new UTF8Encoding(false));
        using var writer=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)){AutoFlush=true};
        try{
            var init=JsonSerializer.Deserialize<JsonElement>(reader.ReadLine()!);
            string host=init.GetProperty("host").GetString()!;
            if(host!="studio"&&host!="editor")throw new InvalidDataException();
            using var js=new Engine(o=>o.Strict().LimitRecursion(48).LimitMemory(16_000_000).MaxStatements(150000).TimeoutInterval(TimeSpan.FromMilliseconds(300)));
            // No CLR interop, host objects, DOM, modules or file/network bindings.
            js.SetValue("shiroHost",host);
            js.Execute(init.GetProperty("source").GetString()!);
            if(init.GetProperty("commands").GetBoolean()&&!js.Evaluate("typeof onCommand==='function'").AsBoolean())throw new InvalidDataException("缺少 onCommand 函数。");
            if(init.GetProperty("frame").GetBoolean()&&!js.Evaluate("typeof onFrame==='function'").AsBoolean())throw new InvalidDataException("缺少 onFrame 函数。");
            var invoke=js.Evaluate(@"(line)=>{
                const m=JSON.parse(line),c=m.context||{};
                let f=null,args;
                if(m.kind==='command'){f=typeof onCommand==='function'?onCommand:null;args=[m.id,c];}
                else if(m.kind==='frame'){f=typeof onFrame==='function'?onFrame:null;args=[m.pose,c];}
                else if(m.kind==='settings'){f=typeof onSettings==='function'?onSettings:null;args=[m.values,c];}
                else if(m.kind==='state'){f=typeof onState==='function'?onState:null;args=[m.state,c];}
                else if(m.kind==='init'){f=typeof onInit==='function'?onInit:null;args=[m.info,c];}
                else if(m.kind==='dispose'){f=typeof onDispose==='function'?onDispose:null;args=[c];}
                const value=f?f(...args):{};
                if(value!=null&&(typeof value!=='object'||typeof value.then==='function'||Array.isArray(value)))throw Error('请同步返回对象');
                return JSON.stringify(value??{});
            }");
            var settings=init.TryGetProperty("settings",out var st)&&st.ValueKind==JsonValueKind.Object?st.Clone():Package.Empty();
            var storage=init.TryGetProperty("storage",out var sg)&&sg.ValueKind==JsonValueKind.Object?sg.Clone():Package.Empty();
            string first="{}";
            if(js.Evaluate("typeof onInit==='function'").AsBoolean()){
                first=js.Invoke(invoke,JsonSerializer.Serialize(new{kind="init",info=new{host,settings},context=new{settings,storage}})).AsString();
            }
            writer.WriteLine(JsonSerializer.Serialize(new{result=JsonSerializer.Deserialize<JsonElement>(first)}));
            using var current=Process.GetCurrentProcess();
            int calls=0;
            while(reader.ReadLine() is string request){
                var result=js.Invoke(invoke,request).AsString();
                if((++calls&31)==0)current.Refresh();
                if(result.Length>163840||current.PrivateMemorySize64>320L*1024*1024)throw new InvalidDataException("扩展资源占用过大。");
                var response=JsonSerializer.Deserialize<JsonElement>(result);
                if(response.ValueKind!=JsonValueKind.Object)throw new InvalidDataException("扩展应返回对象。");
                writer.WriteLine(JsonSerializer.Serialize(new{result=response}));
            }
        }catch(Exception e){
            string msg=e.Message;
            writer.WriteLine(JsonSerializer.Serialize(new{error=msg[..Math.Min(180,msg.Length)]}));
        }
    }
}
