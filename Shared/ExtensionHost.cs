using System.Diagnostics;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace Shiro.Extensions;

internal sealed class ExtensionHost:IDisposable {
    readonly Form window;
    readonly CoreWebView2 browser;
    readonly string host;
    readonly Registry registry;
    readonly bool safe,testing;
    readonly System.Windows.Forms.Timer timer=new(){Interval=1800};
    readonly Dictionary<string,ScriptWorker> workers=[];
    readonly Dictionary<string,string> errors=[];
    Dictionary<string,Package> packages=[];
    string stamp="";
    bool busy,disposed,processing;
    int generation;
    public ExtensionHost(Form form,CoreWebView2 web,string app,bool safeMode,bool test){
        window=form;browser=web;host=app;safe=safeMode||test;testing=test;
        registry=new Registry(Path.Combine(test?Path.GetTempPath():Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            test?"ShiroExtensionsChecks":"Shiro","Extensions"));
        window.FormClosed+=(_,_)=>Dispose();
        timer.Tick+=async (_,_)=>{
            if(busy||disposed)return;
            try{
                if(stamp!=registry.Stamp())await Perform("list",default);
                foreach(var item in workers.Values.ToArray())if(!item.Alive)Fault(item,"扩展进程已退出。");
            }catch{}
        };
    }
    public void Dispose(){
        disposed=true;timer.Dispose();
        foreach(var w in workers.Values)w.Dispose();
        workers.Clear();
    }
    public async Task Inspect(string dest){
        if(!testing)throw new InvalidOperationException();
        await Task.Delay(2400);
        var opened=await browser.ExecuteScriptAsync("document.getElementById('openExtensions').click();window.ShiroExtensions.isOpen()");
        await Task.Delay(350);
        var status=await browser.ExecuteScriptAsync("Array.from(document.body.children).find(n=>n.shadowRoot?.querySelector('#count'))?.shadowRoot.querySelector('#count').textContent");
        File.WriteAllText(Path.Combine(dest,"extensions.txt"),opened+" "+status);
        using var f=File.Create(Path.Combine(dest,"extensions.png"));
        await browser.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
    }
    void Send(object result){
        if(!disposed&&!window.IsDisposed)browser.PostWebMessageAsString("ext:"+JsonSerializer.Serialize(result));
    }
    void Status(string note=""){
        var items=packages.Values.Select(p=>new{
            p.manifest,p.digest,enabled=p.enabled.Contains(host),running=workers.ContainsKey(p.Id),
            error=errors.GetValueOrDefault(p.Id)
        }).ToArray();
        Send(new{type="list",host,safe,items,generation,note,issues=registry.Problems});
    }
    void Fault(ScriptWorker w,string message){
        string id=w.Package.Id;
        if(!workers.TryGetValue(id,out var current)||current!=w)return;
        workers.Remove(id);w.Dispose();errors[id]=message;generation++;
        try{
            registry.Change(id,w.Package.digest,p=>p! with{enabled=p.enabled.Where(h=>h!=host).ToArray()});
            packages=registry.Read();
        }catch{}
        Status("已停止 "+w.Package.manifest.name+" · "+message);
    }
    async Task Sync(bool restart=false){
        stamp=registry.Stamp();var fresh=registry.Read();generation++;
        foreach(string id in errors.Keys.ToArray())if(!fresh.TryGetValue(id,out var p)||packages.GetValueOrDefault(id)?.digest!=p.digest)errors.Remove(id);
        packages=fresh;
        foreach(var (id,w) in workers.ToArray()){
            if(restart||!packages.TryGetValue(id,out var p)||p.digest!=w.Package.digest||!p.enabled.Contains(host)){
                workers.Remove(id);w.Dispose();
            }
        }
        if(safe)return;
        foreach(var p in packages.Values.ToArray()){
            if(disposed)return;
            if(!p.enabled.Contains(host)||workers.ContainsKey(p.Id)||errors.ContainsKey(p.Id))continue;
            ScriptWorker? worker=null;
            try{
                if(workers.Count>=12)throw new InvalidOperationException("当前程序最多同时运行 12 个扩展。");
                worker=new ScriptWorker(p);
                await worker.Start(host);
                if(disposed){worker.Dispose();return;}
                workers[p.Id]=worker;
            }catch(Exception ex){
                worker?.Dispose();
                errors[p.Id]=ex.Message;
                try{registry.Change(p.Id,p.digest,q=>q! with{enabled=q.enabled.Where(h=>h!=host).ToArray()});}catch{}
            }
        }
    }
    static string Label(string host)=>host=="editor"?"制作工坊":"直播助手";
    bool Confirm(string question)=>MessageBox.Show(window,question,"Shiro · 扩展管理",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes;
    static string Access(Package p,string host)=>string.Join("、",p.manifest.permissions.Where(a=>a.StartsWith(host+".")).Select(a=>a switch{
        "editor.read"=>"读取图层和参数信息","editor.actions"=>"提交待确认的编辑操作","studio.read"=>"读取面捕参数","studio.write"=>"修改直播动作","studio.expression"=>"切换表情",_=>"未知"
    }).DefaultIfEmpty("无额外权限"));
    string Install(){
        using var picker=new OpenFileDialog{Title="选择本地扩展包或开发目录中的 shiro.json",Filter="Shiro 扩展|*.shiroext;*.zip;shiro.json|扩展清单|shiro.json",RestoreDirectory=true};
        if(picker.ShowDialog(window)!=DialogResult.OK)return "";
        var p=Package.Read(picker.FileName);
        var old=packages.GetValueOrDefault(p.Id);
        var m=p.manifest;
        var context=string.Join("\n",m.hosts.Select(h=>Label(h)+"　"+Access(p,h)));
        if(!Confirm($"{(old==null?"安装":"替换")} {m.name}   {m.version}？\n{m.id}\n\n{context}\n\n只安装可信来源的扩展。安装后默认关闭。"+(old==null?"":"\n旧版本会被替换，两个程序都需要重新启用。")))return "";
        registry.Change(p.Id,old?.digest,_=>p);
        errors.Remove(p.Id);return "已安装 "+m.name+"，请在需要的程序中启用。";
    }
    public void Receive(string message){
        if(disposed||message.Length>1400000)return;
        try{
            var m=JsonSerializer.Deserialize<JsonElement>(message);
            string action=m.GetProperty("op").GetString()!;
            if(action=="frame"){_=Frame(m);return;}
            if(!busy)_=Perform(action,m);
            else Send(new{type="notice",note="正在处理上一个操作，请稍后重试。"});
        }catch{Status("扩展请求无效。");}
    }
    async Task Perform(string action,JsonElement request){
        busy=true;
        try{
            string message="";
            if(action=="list"||action=="reload"){
                if(action=="reload")errors.Clear();
                await Sync(action=="reload");timer.Start();Status();return;
            }
            if(testing)return;
            if(action=="folder"){
                Directory.CreateDirectory(registry.Folder);
                Process.Start(new ProcessStartInfo(registry.Folder){UseShellExecute=true});
                Status();return;
            }
            if(action=="install")message=Install();
            else{
                var id=request.GetProperty("id").GetString()!;
                if(!packages.TryGetValue(id,out var p)||p.digest!=request.GetProperty("digest").GetString())throw new InvalidDataException("扩展已经变更，请刷新。");
                if(action=="remove"){
                    if(Confirm("要从两个程序中卸载「"+p.manifest.name+"」吗？\n原始安装包和角色工程会保留。")){
                        registry.Change(id,p.digest,_=>null);errors.Remove(id);message="已卸载 "+p.manifest.name;
                    }
                }else if(action=="enable"||action=="disable"){
                    if(!p.manifest.hosts.Contains(host))throw new InvalidDataException("此扩展不适用于当前程序。");
                    var on=action=="enable";
                    if(on&&safe)throw new InvalidDataException("安全模式下不能启用扩展。");
                    if(on&&workers.Count>=12&&!workers.ContainsKey(id))throw new InvalidDataException("当前程序最多同时运行 12 个扩展。");
                    if(!on||Confirm($"允许「{p.manifest.name}」在{Label(host)}中运行吗？\n\n{Access(p,host)}\n\n仅启用你信任的代码。")){
                        registry.Change(id,p.digest,q=>q! with{enabled=on?q.enabled.Append(host).Distinct().ToArray():q.enabled.Where(h=>h!=host).ToArray()});
                        errors.Remove(id);
                    }
                }else if(action=="run"){await Command(p,request);return;}
                else throw new InvalidDataException("未知操作。");
            }
            await Sync();Status(message);
        }catch(Exception e){Status(e is JsonException?"扩展清单格式错误或存在未知字段。":e.Message);}
        finally{busy=false;}
    }
    async Task Command(Package p,JsonElement request){
        var key=request.GetProperty("command").GetString()!;
        if(!workers.TryGetValue(p.Id,out var worker)||!p.manifest.commands.Any(x=>x.host==host&&x.id==key))throw new InvalidDataException("该命令不可用。");
        object context=new{};
        if(p.Has(host+".read")&&request.TryGetProperty("context",out var ctx))context=ctx;
        try{
            var result=await worker.Call(new{kind="command",id=key,context});
            if(disposed||!workers.ContainsKey(p.Id))return;
            var note=result.TryGetProperty("message",out var m)?m.GetString()??"":"";
            if(note.Length>1000)throw new InvalidDataException("命令消息超过长度限制。");
            object? actions=null;int? expression=null;
            if(result.TryGetProperty("actions",out var a)){
                if(host!="editor"||!p.Has("editor.actions")||a.ValueKind!=JsonValueKind.Array||a.GetArrayLength()>50)throw new InvalidDataException("没有编辑权限或操作过多。");
                actions=a;
            }
            if(result.TryGetProperty("expression",out var x)){
                if(host!="studio"||!p.Has("studio.expression"))throw new InvalidDataException("没有表情权限。");
                expression=x.GetInt32();
            }
            Send(new{type="result",id=p.Id,note,actions,expression,token=request.GetProperty("token").GetInt32()});
        }catch(Exception e){Fault(worker,e.Message);}
    }
    static float Bound(string key,float x)=>key switch{
        "AngleX" or "AngleZ"=>Math.Clamp(x,-30,30),"AngleY"=>Math.Clamp(x,-20,20),
        "EyeLOpen" or "EyeROpen" or "MouthOpenY"=>Math.Clamp(x,0,1),
        "EyeBallX" or "EyeBallY" or "MouthForm" or "BrowLY" or "BrowRY"=>Math.Clamp(x,-1,1),
        _=>throw new InvalidDataException("未知面捕通道。")
    };
    async Task Frame(JsonElement msg){
        if(host!="studio"||processing||safe)return;
        processing=true;
        try{
            var ticket=msg.GetProperty("token").GetInt32();
            var input=msg.GetProperty("pose").EnumerateObject().ToDictionary(p=>p.Name,p=>Bound(p.Name,p.Value.GetSingle()));
            var output=new Dictionary<string,float>();
            int epoch=generation;
            foreach(var worker in workers.Values.Where(w=>w.Package.manifest.frame).OrderBy(w=>w.Package.Id,StringComparer.Ordinal).ToArray()){
                if(epoch!=generation||disposed)break;
                try{
                    var result=await worker.Call(new{kind="frame",pose=input},450);
                    if(!worker.Package.Has("studio.write"))continue;
                    foreach(var p in result.EnumerateObject()){
                        var v=p.Value.GetSingle();
                        if(!float.IsFinite(v))throw new InvalidDataException("动作数值无效。");
                        output[p.Name]=input[p.Name]=Bound(p.Name,v);
                    }
                }catch(Exception e){Fault(worker,e.Message);}
            }
            if(epoch==generation)Send(new{type="frame",token=ticket,generation,output});
        }catch{}finally{processing=false;}
    }
}
