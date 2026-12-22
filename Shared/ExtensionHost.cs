using System.Diagnostics;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace Shiro.Extensions;

internal sealed class ExtensionHost:IDisposable {
    const int MaxWorkers=16;
    readonly Form window;
    readonly CoreWebView2 browser;
    readonly string host;
    readonly Registry registry;
    readonly bool safe,testing;
    readonly System.Windows.Forms.Timer timer=new(){Interval=1800};
    readonly Dictionary<string,ScriptWorker> workers=[];
    readonly Dictionary<string,JsonElement> stores=[];
    readonly Dictionary<string,string> errors=[];
    // v0.13.0: latest studio.render payload per running extension. The renderer page polls
    // GET /ext-render and receives the merged object, so plugin shaders never travel through the
    // small face-tracking state message.
    readonly Dictionary<string,Dictionary<string,object>> renders=[];
    Dictionary<string,Package> packages=[];
    string stamp="";
    bool busy,disposed,processing,stateBusy;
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
        workers.Clear();renders.Clear();
    }
    public string MergedRender(){
        var merged=new Dictionary<string,object>();
        foreach(var id in renders.Keys.OrderBy(x=>x,StringComparer.Ordinal))
            foreach(var kv in renders[id])merged[kv.Key]=kv.Value;
        return JsonSerializer.Serialize(merged);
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
            error=errors.GetValueOrDefault(p.Id),settings=Package.Effective(p)
        }).ToArray();
        Send(new{type="list",host,safe,items,generation,note,issues=registry.Problems});
    }
    // ---- API 2 storage: one JSON object per extension, at most 32 KiB ----
    string DataFile(string id)=>Path.Combine(registry.Folder,"data",id+".json");
    JsonElement LoadStore(string id){
        try{
            var file=DataFile(id);
            if(!File.Exists(file))return Package.Empty();
            var bytes=File.ReadAllBytes(file);
            if(bytes.Length>32768)return Package.Empty();
            using var doc=JsonDocument.Parse(bytes);
            return doc.RootElement.ValueKind==JsonValueKind.Object?doc.RootElement.Clone():Package.Empty();
        }catch{return Package.Empty();}
    }
    bool SaveStore(string id,JsonElement value){
        try{
            var bytes=JsonSerializer.SerializeToUtf8Bytes(value);
            if(bytes.Length>32768)return false;
            var file=DataFile(id);Directory.CreateDirectory(Path.GetDirectoryName(file)!);
            var temp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
            File.WriteAllBytes(temp,bytes);File.Move(temp,file,true);return true;
        }catch{return false;}
    }
    Dictionary<string,object?> BaseContext(Package p){
        var d=new Dictionary<string,object?>();
        if(p.manifest.api>=2){
            d["settings"]=Package.Effective(p);
            if(p.Has("storage"))d["storage"]=stores.TryGetValue(p.Id,out var s)?s:Package.Empty();
        }
        return d;
    }
    void Capture(Package p,JsonElement result){
        if(p.manifest.api<2||!p.Has("storage")||result.ValueKind!=JsonValueKind.Object)return;
        if(!result.TryGetProperty("storage",out var s))return;
        if(s.ValueKind!=JsonValueKind.Object)throw new InvalidDataException("storage 必须是 JSON 对象。");
        if(JsonSerializer.SerializeToUtf8Bytes(s).Length>32768)throw new InvalidDataException("storage 超过 32 KiB。");
        if(!SaveStore(p.Id,s))throw new InvalidDataException("扩展数据保存失败。");
        stores[p.Id]=s.Clone();
    }
    void Fault(ScriptWorker w,string message){
        string id=w.Package.Id;
        if(!workers.TryGetValue(id,out var current)||current!=w)return;
        workers.Remove(id);w.Dispose();stores.Remove(id);renders.Remove(id);errors[id]=message;generation++;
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
                workers.Remove(id);w.Dispose();stores.Remove(id);renders.Remove(id);
            }
        }
        if(safe)return;
        foreach(var p in packages.Values.ToArray()){
            if(disposed)return;
            if(!p.enabled.Contains(host)||workers.ContainsKey(p.Id)||errors.ContainsKey(p.Id))continue;
            ScriptWorker? worker=null;
            try{
                if(workers.Count>=MaxWorkers)throw new InvalidOperationException("当前程序最多同时运行 "+MaxWorkers+" 个扩展。");
                worker=new ScriptWorker(p);
                var storage=p.Has("storage")?LoadStore(p.Id):Package.Empty();
                if(p.Has("storage"))stores[p.Id]=storage;
                var init=await worker.Start(host,Package.Effective(p),storage);
                if(disposed){worker.Dispose();return;}
                Capture(p,init);
                SetRender(p,init,true);
                workers[p.Id]=worker;
            }catch(Exception ex){
                worker?.Dispose();
                errors[p.Id]=ex.Message;
                stores.Remove(p.Id);
                try{registry.Change(p.Id,p.digest,q=>q! with{enabled=q.enabled.Where(h=>h!=host).ToArray()});}catch{}
            }
        }
    }
    static string Label(string host)=>host=="editor"?"制作工坊":"直播助手";
    bool Confirm(string question)=>MessageBox.Show(window,question,"Shiro · 扩展管理",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes;
    static string Access(Package p,string host){
        var parts=p.manifest.permissions.Where(a=>a.StartsWith(host+".")).Select(a=>a switch{
            "editor.read"=>"读取图层和参数信息","editor.actions"=>"提交待确认的编辑操作","studio.read"=>"读取面捕参数","studio.write"=>"修改直播动作","studio.expression"=>"切换表情","studio.render"=>"提交后处理着色器与画面增强参数","studio.ui"=>"调整顶部按钮与布局","storage"=>"保存扩展数据",_=>"未知"
        }).ToList();
        if(p.Has("storage")&&!parts.Contains("保存扩展数据"))parts.Add("保存扩展数据（≤32 KiB）");
        return string.Join("、",parts.DefaultIfEmpty("无额外权限"));
    }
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
            if(action=="state"){_=StateEvent(m);return;}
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
                    if(Confirm("要从两个程序中卸载「"+p.manifest.name+"」吗？\n原始安装包、角色工程和扩展数据会保留。")){
                        registry.Change(id,p.digest,_=>null);errors.Remove(id);message="已卸载 "+p.manifest.name;
                    }
                }else if(action=="enable"||action=="disable"){
                    if(!p.manifest.hosts.Contains(host))throw new InvalidDataException("此扩展不适用于当前程序。");
                    var on=action=="enable";
                    if(on&&safe)throw new InvalidDataException("安全模式下不能启用扩展。");
                    if(on&&workers.Count>=MaxWorkers&&!workers.ContainsKey(id))throw new InvalidDataException("当前程序最多同时运行 "+MaxWorkers+" 个扩展。");
                    if(!on||Confirm($"允许「{p.manifest.name}」在{Label(host)}中运行吗？\n\n{Access(p,host)}\n\n仅启用你信任的代码。")){
                        registry.Change(id,p.digest,q=>q! with{enabled=on?q.enabled.Append(host).Distinct().ToArray():q.enabled.Where(h=>h!=host).ToArray()});
                        errors.Remove(id);
                    }
                }else if(action=="settings"){message=await SaveSettings(p,request);}
                else if(action=="run"){await Command(p,request);return;}
                else throw new InvalidDataException("未知操作。");
            }
            await Sync();Status(message);
        }catch(Exception e){Status(e is JsonException?"扩展清单格式错误或存在未知字段。":e.Message);}
        finally{busy=false;}
    }
    // v0.13.0: onInit / onSettings may also return "render"; store it and push straight to the page.
    void SetRender(Package p,JsonElement result,bool notify=false){
        if(host!="studio"||!p.Has("studio.render")||result.ValueKind!=JsonValueKind.Object||!result.TryGetProperty("render",out var r))return;
        var render=ReadRender(r);
        renders[p.Id]=render;
        if(notify)Send(new{type="render",id=p.Id,render});
    }
    async Task<string> SaveSettings(Package p,JsonElement request){
        if(p.manifest.api<2||p.manifest.settings is not {Length:>0})throw new InvalidDataException("该扩展未声明设置项。");
        if(!request.TryGetProperty("values",out var raw)||raw.ValueKind!=JsonValueKind.Object)throw new InvalidDataException("设置值无效。");
        var values=Package.Effective(p);
        foreach(var kv in raw.EnumerateObject()){
            var def=p.manifest.settings.FirstOrDefault(s=>s.key==kv.Name)??throw new InvalidDataException("未知设置项："+kv.Name);
            if(!Package.ValidValue(def,kv.Value))throw new InvalidDataException("设置值无效："+kv.Name);
            values[kv.Name]=kv.Value.Clone();
        }
        registry.Change(p.Id,p.digest,q=>q! with{settings=values});
        packages=registry.Read();
        if(workers.TryGetValue(p.Id,out var worker)){
            var fresh=packages[p.Id];
            var result=await worker.Call(new{kind="settings",values,context=BaseContext(fresh)},1200);
            Capture(fresh,result);
            SetRender(fresh,result,true);
        }
        return "";
    }
    async Task Command(Package p,JsonElement request){
        var key=request.GetProperty("command").GetString()!;
        if(!workers.TryGetValue(p.Id,out var worker)||!p.manifest.commands.Any(x=>x.host==host&&x.id==key))throw new InvalidDataException("该命令不可用。");
        var ctx=new Dictionary<string,object?>();
        if(p.manifest.api>=2)foreach(var kv in BaseContext(p))ctx[kv.Key]=kv.Value;
        if(p.Has(host+".read")&&request.TryGetProperty("context",out var rc)&&rc.ValueKind==JsonValueKind.Object)
            foreach(var prop in rc.EnumerateObject())ctx[prop.Name]=prop.Value.Clone();
        try{
            var result=await worker.Call(new{kind="command",id=key,context=ctx});
            if(disposed||!workers.ContainsKey(p.Id))return;
            var note=result.TryGetProperty("message",out var m)?m.GetString()??"":"";
            if(note.Length>1000)throw new InvalidDataException("命令消息超过长度限制。");
            object? actions=null;int? expression=null;object? render=null;
            // v0.13.0: a command may also carry "render"; keep the merged table in sync even when
            // the payload is unchanged, so /ext-render matches the extension page.
            if(result.TryGetProperty("actions",out var a)){
                if(host!="editor"||!p.Has("editor.actions")||a.ValueKind!=JsonValueKind.Array||a.GetArrayLength()>50)throw new InvalidDataException("没有编辑权限或操作过多。");
                actions=a;
            }
            if(result.TryGetProperty("expression",out var x)){
                if(host!="studio"||!p.Has("studio.expression"))throw new InvalidDataException("没有表情权限。");
                expression=x.GetInt32();
            }
            if(result.TryGetProperty("render",out var r)){
                if(host!="studio"||!p.Has("studio.render"))throw new InvalidDataException("没有画面增强权限。");
                render=ReadRender(r);
                renders[p.Id]=(Dictionary<string,object>)render;
            }
            Capture(p,result);
            Send(new{type="result",id=p.Id,note,actions,expression,render,token=request.GetProperty("token").GetInt32()});
        }catch(Exception e){Fault(worker,e.Message);}
    }
    static double Num(JsonElement v,double lo,double hi){
        if(v.ValueKind!=JsonValueKind.Number||!v.TryGetDouble(out var x)||!double.IsFinite(x)||x<lo||x>hi)throw new InvalidDataException("画面参数超出范围。");
        return x;
    }
    static Dictionary<string,object> ReadRender(JsonElement r){
        if(r.ValueKind!=JsonValueKind.Object)throw new InvalidDataException("render 必须是对象。");
        var d=new Dictionary<string,object>();
        foreach(var p in r.EnumerateObject()){
            switch(p.Name){
                case "ss":d["ss"]=Num(p.Value,1,2);break;
                case "sr":d["sr"]=Num(p.Value,1,3);break;
                // v0.13.0 plugin post chain: { passes: [ { frag: "<GLSL>", uniforms: { name: number } } ] }
                case "post":d["post"]=ReadPost(p.Value);break;
                case "sharpen":d["sharpen"]=Num(p.Value,0,1);break;
                case "contrast":d["contrast"]=Num(p.Value,.8,1.25);break;
                case "saturation":d["saturation"]=Num(p.Value,.5,1.5);break;
                // v0.4.0 Neural Style grade
                case "intensity":d["intensity"]=Num(p.Value,0,1);break;
                case "structure":d["structure"]=Num(p.Value,0,1);break;
                case "tone":d["tone"]=Num(p.Value,0,1);break;
                case "exposure":d["exposure"]=Num(p.Value,.6,1.6);break;
                case "temperature":d["temperature"]=Num(p.Value,-1,1);break;
                case "shadows":d["shadows"]=Num(p.Value,-1,1);break;
                case "highlights":d["highlights"]=Num(p.Value,-1,1);break;
                case "clarity":d["clarity"]=Num(p.Value,0,1);break;
                case "glow":d["glow"]=Num(p.Value,0,.8);break;
                case "vignette":d["vignette"]=Num(p.Value,0,1);break;
                case "grain":d["grain"]=Num(p.Value,0,.3);break;
                case "fxaa":
                    if(p.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False))throw new InvalidDataException("fxaa 应为布尔值。");
                    d["fxaa"]=p.Value.GetBoolean();break;
                // Deprecated since v0.3.0: accepted so older packages keep loading; the renderer ignores them.
                case "tm":
                    if(p.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False))throw new InvalidDataException("tm 应为布尔值。");
                    d["tm"]=p.Value.GetBoolean();break;
                case "nn":
                    if(p.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False))throw new InvalidDataException("nn 应为布尔值。");
                    d["nn"]=p.Value.GetBoolean();break;
                default:throw new InvalidDataException("未知画面参数："+p.Name);
            }
        }
        return d;
    }
    static readonly System.Text.RegularExpressions.Regex UniformName=new(@"\A[A-Za-z_][A-Za-z0-9_]{0,31}\z",System.Text.RegularExpressions.RegexOptions.NonBacktracking);
    static Dictionary<string,object> ReadPost(JsonElement v){
        if(v.ValueKind!=JsonValueKind.Object)throw new InvalidDataException("post 必须是对象。");
        var d=new Dictionary<string,object>();
        foreach(var q in v.EnumerateObject()){
            if(q.Name!="passes")throw new InvalidDataException("未知 post 字段："+q.Name);
            if(q.Value.ValueKind!=JsonValueKind.Array||q.Value.GetArrayLength()>4)throw new InvalidDataException("后处理通道应为 1–4 个。");
            var list=new List<Dictionary<string,object>>();
            foreach(var pass in q.Value.EnumerateArray()){
                if(pass.ValueKind!=JsonValueKind.Object)throw new InvalidDataException("后处理通道格式无效。");
                string? frag=null;Dictionary<string,double>? uniforms=null;
                foreach(var kv in pass.EnumerateObject()){
                    if(kv.Name=="frag"){
                        if(kv.Value.ValueKind!=JsonValueKind.String)throw new InvalidDataException("着色器源码应为字符串。");
                        var s=kv.Value.GetString()!;
                        if(s.Length<16||s.Length>65536)throw new InvalidDataException("着色器源码长度超出限制。");
                        frag=s;
                    }else if(kv.Name=="uniforms"){
                        if(kv.Value.ValueKind!=JsonValueKind.Object)throw new InvalidDataException("uniforms 应为对象。");
                        uniforms=new Dictionary<string,double>();int n=0;
                        foreach(var u in kv.Value.EnumerateObject()){
                            if(++n>32)throw new InvalidDataException("通道参数过多。");
                            if(!UniformName.IsMatch(u.Name))throw new InvalidDataException("通道参数名无效："+u.Name);
                            uniforms[u.Name]=Num(u.Value,double.MinValue,double.MaxValue);
                        }
                    }else throw new InvalidDataException("未知通道字段："+kv.Name);
                }
                if(frag==null)throw new InvalidDataException("后处理通道缺少着色器源码。");
                list.Add(new Dictionary<string,object>{{"frag",frag},{"uniforms",uniforms??new Dictionary<string,double>()}});
            }
            d["passes"]=list;
        }
        if(!d.ContainsKey("passes"))throw new InvalidDataException("post 缺少 passes。");
        return d;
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
            int? expression=null;
            int epoch=generation;
            foreach(var worker in workers.Values.Where(w=>w.Package.manifest.frame).OrderBy(w=>w.Package.Id,StringComparer.Ordinal).ToArray()){
                if(epoch!=generation||disposed)break;
                var p=worker.Package;
                try{
                    var result=await worker.Call(new{kind="frame",pose=input,context=BaseContext(p)},450);
                    foreach(var prop in result.EnumerateObject()){
                        var v=prop.Value;
                        if(prop.Name=="expression"){
                            if(p.manifest.api<2||!p.Has("studio.expression")||v.ValueKind!=JsonValueKind.Number||!v.TryGetInt32(out var n)||n<0||n>128)throw new InvalidDataException("表情数值无效。");
                            expression=n;continue;
                        }
                        if(!p.Has("studio.write"))continue;
                        if(v.ValueKind!=JsonValueKind.Number)throw new InvalidDataException("动作数值无效。");
                        var f=v.GetSingle();
                        if(!float.IsFinite(f))throw new InvalidDataException("动作数值无效。");
                        output[prop.Name]=input[prop.Name]=Bound(prop.Name,f);
                    }
                }catch(Exception e){Fault(worker,e.Message);}
            }
            if(epoch==generation)Send(new{type="frame",token=ticket,generation,output,expression});
        }catch{}finally{processing=false;}
    }
    async Task StateEvent(JsonElement m){
        if(host!="studio"||safe||stateBusy||disposed)return;
        if(!m.TryGetProperty("state",out var st)||st.ValueKind!=JsonValueKind.Object)return;
        var state=st.Clone();
        stateBusy=true;
        try{
            foreach(var worker in workers.Values.ToArray()){
                if(disposed||!workers.ContainsKey(worker.Package.Id))continue;
                var p=worker.Package;
                if(p.manifest.api<2||!p.Has("studio.read"))continue;
                try{
                    var result=await worker.Call(new{kind="state",state,context=BaseContext(p)},700);
                    if(workers.ContainsKey(p.Id))Capture(p,result);
                }catch(Exception e){Fault(worker,e.Message);}
            }
        }catch{}finally{stateBusy=false;}
    }
}
