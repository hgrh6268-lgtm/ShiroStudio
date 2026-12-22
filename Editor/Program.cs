using System.IO.Compression;
using System.Text.Json;
using System.Reflection;
using System.Drawing.Imaging;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static partial class Editor {
    const string Origin = "https://editor.shiro.invalid/";
    static readonly string Root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"ShiroEditor");
    static readonly string Tests=Path.Combine(Root,"Checks");
    static readonly Assembly Asm=typeof(Editor).Assembly;
    static Form win=null!;
    static WebView2 web=null!;
    static bool tests,dirty,busy,safeExtensions,checkExt;
    static Shiro.Extensions.ExtensionHost? extensions;
    static string? input;
    static readonly string[] names=["model.json","mesh.bin","texture.png"];
    static readonly int[] limits=[4,32,64];
    static Stream Resource(string key)=>Asm.GetManifestResourceStream(key)??throw new FileNotFoundException(key);
    [STAThread]
    static void Main(string[] args) {
        if(args.Contains("--extension-worker")){Shiro.Extensions.ScriptWorker.Run();return;}
        safeExtensions=args.Contains("--safe-mode")||(Control.ModifierKeys&Keys.Control)!=0;
        checkExt=args.Contains("--verify-extensions");
        tests=checkExt||args.Length==1 && (args[0]=="--verify"||args[0]=="--verify-hd");
        if(tests)Directory.CreateDirectory(Tests);
        if(args.Length==2&&args[0]=="--batch")jobPath=Path.GetFullPath(args[1]);
        try{
            using var batchQueue=jobPath==null?null:new Mutex(false,@"Local\ShiroEditor_Workshop_Batch_v1");
            bool own=false;
            if(batchQueue!=null){
                try{own=batchQueue.WaitOne(TimeSpan.FromSeconds(90));}catch(AbandonedMutexException){own=true;}
                if(!own)throw new TimeoutException("等待前一个建模任务超时");
            }
            try{
            if(jobPath!=null)PrepareBatch();
            ApplicationConfiguration.Initialize();
            Directory.CreateDirectory(Root);
            using(var stream=Resource("loader")){
                using var buf=new MemoryStream();stream.CopyTo(buf);
                string file=Path.Combine(Root,"WebView2Loader.dll");
                if(!File.Exists(file)||!File.ReadAllBytes(file).AsSpan().SequenceEqual(buf.ToArray())) File.WriteAllBytes(file,buf.ToArray());
            }
            CoreWebView2Environment.SetLoaderDllFolderPath(Root);
            win=new Form{Text="Shiro Editor  ·  v0.13.0",StartPosition=FormStartPosition.CenterScreen,
                MinimumSize=new Size(880,570),Icon=Icon.ExtractAssociatedIcon(Environment.ProcessPath!),BackColor=Color.FromArgb(246,248,252)};
            var area=Screen.PrimaryScreen!.WorkingArea;
            double factor=Math.Min(win.DeviceDpi/96d,Math.Min(area.Width*.95/1340,(area.Height-58d)/850));
            win.ClientSize=automated?new Size(1340,850):new Size((int)(1340*factor),(int)(850*factor));
            if(automated){win.ShowInTaskbar=false;win.Opacity=0;}
            web=new WebView2{Dock=DockStyle.Fill,AllowExternalDrop=true};
            win.Controls.Add(web);
            win.FormClosing+=FinishClose;
win.Shown+=async (_,_)=>{
                try{
                    var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Root,tests?"TestProfile":jobPath==null?"Profile":"BatchProfile"));
                    await web.EnsureCoreWebView2Async(env);
                    var core=web.CoreWebView2;
                    void Adapt(){
                        double logicalWidth=win.ClientSize.Width*96.0/win.DeviceDpi;
                        web.ZoomFactor=Math.Clamp(logicalWidth/1190.0,.65,1.0);
                    }
                    Adapt(); win.Resize+=(_,_)=>{if(win.WindowState!=FormWindowState.Minimized)Adapt();};
                    core.Settings.AreDefaultContextMenusEnabled=false;
                    core.Settings.AreBrowserAcceleratorKeysEnabled=false;
                    core.Settings.IsZoomControlEnabled=false;
                    core.Settings.AreDevToolsEnabled=false;
                    core.PermissionRequested+=(_,a)=>a.State=CoreWebView2PermissionState.Deny;
                    core.NewWindowRequested+=(_,a)=>a.Handled=true;
                    core.NavigationStarting+=(_,a)=>a.Cancel=a.Uri!=Origin+"index.html";
                    core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
                    core.WebResourceRequested+=(_,a)=>{
                        var uri=a.Request.Uri;
                        string file=uri.StartsWith(Origin,StringComparison.Ordinal)?uri[Origin.Length..]:"";
                        string mime=Path.GetExtension(file) switch{".html"=>"text/html",".css"=>"text/css",".js"=>"text/javascript",_=>""};
                        var stream=mime!=""&&!file.Contains('/')?Asm.GetManifestResourceStream("ui/"+file):null;
                        a.Response=stream==null?env.CreateWebResourceResponse(null,404,"Not Found",""):
                            env.CreateWebResourceResponse(stream,200,"OK","Content-Type: "+mime+"; charset=utf-8\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src blob: data:; base-uri 'none'");
                    };
                    if(jobPath==null)extensions=new(win,core,"editor",safeExtensions,tests);
                    core.WebMessageReceived+=Handle;
                    if(jobPath!=null){
                        core.ProcessFailed+=(_,e)=>{if(!win.IsDisposed&&e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited)Fail(new InvalidOperationException("批处理渲染进程意外退出"));};
                    }
                    core.Navigate(Origin+"index.html");
                    if(checkExt){await extensions!.Inspect(Tests);win.Close();}
                }catch(Exception ex){Fail(ex);}
            };
            using var timeout=new System.Windows.Forms.Timer{Interval=90000};
            timeout.Tick+=(_,_)=>Fail(new TimeoutException("运行超时"));
            if(automated)timeout.Start();
            Application.Run(win);
            }finally{if(own)batchQueue!.ReleaseMutex();}
        }catch(Exception ex){Fail(ex);}
    }
    static void Fail(Exception ex){
        Environment.ExitCode=1;
        if(jobPath!=null){
            if(outputDir!=null)File.WriteAllText(Path.Combine(outputDir,"error.txt"),ex.Message);
        }
        else if(tests) File.WriteAllText(Path.Combine(Tests,"result.txt"),ex.ToString());
        else MessageBox.Show("请确认系统已安装 Microsoft Edge WebView2 运行时。\n"+ex.Message,"Shiro Editor 启动失败");
        win?.Close();
    }
    static void Check(bool ok,string msg){if(!ok)throw new InvalidDataException(msg);}
    static void Send(object value)=>web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(value));
    static void Validate(byte[][] b){
        for(int i=0;i<3;i++)Check(b[i].Length>0 && b[i].Length<=limits[i]*1048576,names[i]+" 大小超出范围");
        using var json=JsonDocument.Parse(b[0]);var root=json.RootElement;
        Check(root.GetProperty("format").GetString()=="shiro"&&root.GetProperty("version").GetInt32()==1,"只支持 Shiro v1");
        Check(root.GetProperty("layers").GetArrayLength() is >=0 and <=1024 && b[1].Length%4==0,"模型数据有误");
        using var stream=new MemoryStream(b[2]);
        using var image=Image.FromStream(stream);
        Check(image.RawFormat.Guid==ImageFormat.Png.Guid&&image.Width<=8192&&image.Height<=8192,"图集必须为 8192 × 8192 以内的 PNG");
    }
    static byte[][] Load(Stream stream){
        Check(stream.Length<110L*1048576,"文件过大");
        using var zip=new ZipArchive(stream,ZipArchiveMode.Read);
        Check(zip.Entries.Count==3,"无效的 .shiro 角色包");
        byte[][] data=new byte[3][];
        for(int i=0;i<3;i++){
            var item=zip.GetEntry(names[i])??throw new InvalidDataException("缺少 "+names[i]);
            Check(item.Length>0&&item.Length<=limits[i]*1048576,"文件大小有误");
            data[i]=new byte[(int)item.Length];
            using var src=item.Open();src.ReadExactly(data[i]);Check(src.ReadByte()==-1,"解压长度有误");
        }
        Validate(data);return data;
    }
    static void Save(string path,byte[][] data){
        Validate(data);
        string tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try{
            using(var zip=ZipFile.Open(tmp,ZipArchiveMode.Create)){
                for(int i=0;i<3;i++){
                    using var stream=zip.CreateEntry(names[i],i==2?CompressionLevel.NoCompression:CompressionLevel.Fastest).Open();
                    stream.Write(data[i]);
                }
            }
            using(var file=File.OpenRead(tmp))Load(file);
            File.Move(tmp,path,true);
        }finally{if(File.Exists(tmp))File.Delete(tmp);}
    }
    static string? pending;
    static async void Handle(object? sender,CoreWebView2WebMessageReceivedEventArgs args){
        if(args.Source!=Origin+"index.html")return;
        try{
            var raw=args.WebMessageAsJson;
            if(raw.StartsWith('"')){
                string msg=args.TryGetWebMessageAsString();
                if(msg.StartsWith("ext:"))extensions?.Receive(msg[4..]);
                return;
            }
            using var doc=JsonDocument.Parse(raw);
            var m=doc.RootElement;
            string? action=m.GetProperty("type").GetString();
            if(action=="dirty"){dirty=m.GetProperty("value").GetBoolean();return;}
            if(action=="loaded"){input=pending;AssignDraft(pendingDraft);return;}
            if(action=="new"){input=null;AssignDraft(null);return;}
            if(jobPath==null&&action=="autosave"){await Autosave(m);return;}
            if(action=="exit"&&tests){Recent();return;}
            if(action=="exit"&&!automated){allowClose=true;win.Close();return;}
            if(busy)return;
            busy=true;
            try{
                if(jobPath!=null){RunBatch(action,m);return;}
                if(action=="sheet"){
                    using var picker=new SaveFileDialog{Filter="PNG 图片|*.png",FileName="九宫格.png",DefaultExt="png",RestoreDirectory=true};
                    if(picker.ShowDialog(win)==DialogResult.OK){
                        Check(picker.FileName.EndsWith(".png",StringComparison.OrdinalIgnoreCase),"请选择 PNG 路径");
                        File.WriteAllBytes(picker.FileName,m.GetProperty("data").GetBytesFromBase64());
                        Send(new{type="sheetSaved"});
                    }
                }
                if(action=="init"){started=true;Send(new{type="ready",tests=tests&&!checkExt,makeHD=tests&&Environment.GetCommandLineArgs().Contains("--verify-hd")});if(!tests)Recent();return;}
                if(action=="getRecent"){Recent();return;}
                if(action=="draftFolder"&&!automated){
                    Directory.CreateDirectory(DraftFolder);
                    System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(DraftFolder){UseShellExecute=true});return;
                }
                if(action is "open" or "sample" or "resume"){
                    string? file=null;pendingDraft=null;
                    if(action=="resume"){
                       var key=m.GetProperty("key").GetString();
                       file=DraftList().FirstOrDefault(f=>Path.GetFileName(f)[..32]==key)??throw new FileNotFoundException("该草稿已移动");pendingDraft=file;
                    }
                    if(action=="open"){
                        using var dlg=new OpenFileDialog{Filter="Shiro 工程和角色包|*.shiro;*.shiroproj",Title="打开模型",RestoreDirectory=true};
                        if(dlg.ShowDialog(win)!=DialogResult.OK){Send(new{type="cancel"});return;}
                        file=dlg.FileName;
                        if(string.Equals(Path.GetDirectoryName(file),DraftFolder,StringComparison.OrdinalIgnoreCase)&&file.EndsWith(".shiroproj",StringComparison.OrdinalIgnoreCase))pendingDraft=file;
                    }
                    bool sd=action=="sample"&&((m.TryGetProperty("standard",out var low)&&low.GetBoolean())||(tests&&Environment.GetCommandLineArgs().Contains("--verify-hd")));
                    using var stream=file==null?Resource(sd?"ui/standard.shiro":"ui/default.shiro"):File.OpenRead(file);
                    pending=file;
                    Send(new{type="model",data=Load(stream),proj=file?.EndsWith(".shiroproj",StringComparison.OrdinalIgnoreCase)==true,title=file==null?"小扒菜":pendingDraft!=null?Friendly(file):Path.GetFileNameWithoutExtension(file),tests});
                }
                if(action is "save" or "project"){
                    bool proj=action=="project";
                    var data=m.GetProperty("data").Deserialize<byte[][]>()!;
                    string path=Path.Combine(Tests,proj?"test.shiroproj":"roundtrip.shiro");
                    if(!tests){
                        var name=m.GetProperty("title").GetString()??"角色";
                        using var dlg=new SaveFileDialog{Filter=proj?"Shiro 工程|*.shiroproj":"Shiro 角色包|*.shiro",Title=proj?"保存工程":"导出为新模型",FileName=name+(proj?".shiroproj":"-编辑版.shiro"),DefaultExt=proj?"shiroproj":"shiro",RestoreDirectory=true,OverwritePrompt=true};
                        if(dlg.ShowDialog(win)!=DialogResult.OK){Send(new{type="cancel"});return;}
                        path=dlg.FileName;
                        Check(path.EndsWith(proj?".shiroproj":".shiro",StringComparison.OrdinalIgnoreCase),"文件扩展名有误");
                        Check(proj||!string.Equals(input,path,StringComparison.OrdinalIgnoreCase),"请另选文件名，保留打开的原件。");
                    }
                    Save(path,data);
                    Send(new{type="saved",proj,title=Path.GetFileName(path)});
                }
                if(tests&&action=="rigSample"){
                    Save(Path.Combine(Tests,m.TryGetProperty("hd",out var hd)&&hd.GetBoolean()?"hd.shiro":"motion.shiro"),m.GetProperty("data").Deserialize<byte[][]>()!);
                }
                if(tests&&action=="comparison"){
                    var file=m.GetProperty("shot").GetString() switch {"pose"=>"pose.png","swing"=>"swing.png","parts"=>"parts.png",_=>"detail.png"};
                    File.WriteAllBytes(Path.Combine(Tests,file),m.GetProperty("data").GetBytesFromBase64());
                }
                if(tests&&action=="source"){
                    File.WriteAllBytes(Path.Combine(Tests,"sprout.psd"),m.GetProperty("psd").GetBytesFromBase64());
                }
                if(tests&&action=="psd"){
                    string psd=Path.Combine(Tests,"input.psd");
                    Send(new{type="psd",data=File.Exists(psd)?File.ReadAllBytes(psd):null});
                }
                if(tests&&action=="capture"){
                    using(var f=File.Create(Path.Combine(Tests,m.GetProperty("shot").GetString() switch {"psd"=>"psd.png","sample"=>"sample.png","start"=>"start.png",_=>"editor.png"})))await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
                    Send(new{type="captured",shot=m.GetProperty("shot").GetString()});
                }
                if(tests&&action=="reload"){
                    using var stream=File.OpenRead(Path.Combine(Tests,"test.shiroproj"));
                    Send(new{type="reloaded",data=Load(stream)});
                }
                if(tests&&action=="finish"){
                    File.WriteAllText(Path.Combine(Tests,"result.txt"),m.GetProperty("report").GetString());win.Close();
                }
            }finally{busy=false;}
        }catch(Exception ex){if(automated)Fail(ex);else Send(new{type="error",message=ex.Message});}
    }
}