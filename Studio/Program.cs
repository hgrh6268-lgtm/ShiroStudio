using System.Diagnostics;
using System.Globalization;
using System.Reflection;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static partial class Program {
 static string Origin="http://127.0.0.1:17846";
 static readonly Assembly Asm=typeof(Program).Assembly;
 static readonly Dictionary<string,string> resources=Asm.GetManifestResourceNames().Where(x=>x.StartsWith("ui/")).ToDictionary(x=>x.Replace('\\','/').Substring(2));
 #if PORTABLE
 static string home=Path.Combine(Path.GetDirectoryName(Environment.ProcessPath!)!,"ShiroIndieData");
 #else
 static string home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"ShiroIndie");
 #endif
 #if FIXED_WEBVIEW
 static string? WebPath=>Path.Combine(Path.GetDirectoryName(Asm.Location)!,"WebRuntime");
 #else
 static string? WebPath=>null;
 #endif
 static string? pose;
 static int viewers;
 static WebApplication? srv;
 static Form window=null!;
 static WebView2 browser=null!;
 static Shiro.Extensions.ExtensionHost? extHost;
 static bool verify,safeExtensions,motionDone,headless;
 static string report="";
 static void Note(string text){if(verify)File.AppendAllText(report,text+Environment.NewLine);}
 [STAThread]
 static void Main(string[] args){
  if(args.Contains("--extension-worker")){Shiro.Extensions.ScriptWorker.Run();return;}
  if(args.Contains("--serve-headless")){
   headless=true;
   home=Environment.GetEnvironmentVariable("SHIRO_TEST_HOME")??Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Shiro","Data");
   Directory.CreateDirectory(home);
   var hlib=Path.Combine(home,"runtime");Directory.CreateDirectory(hlib);
   try{
    var hb=WebApplication.CreateSlimBuilder(new WebApplicationOptions{Args=Array.Empty<string>(),ContentRootPath=home});
    hb.Logging.ClearProviders();hb.WebHost.UseUrls(Origin);
    srv=hb.Build();srv.Run(Handle);srv.StartAsync().GetAwaiter().GetResult();
    try{Console.WriteLine("ready "+Origin);}catch{}
    new ManualResetEventSlim(false).Wait();
   }catch(Exception ex){try{File.WriteAllText(Path.Combine(home,"serve-error.txt"),ex.ToString());}catch{}}
   return;
  }
  safeExtensions=args.Contains("--safe-mode")||(Control.ModifierKeys&Keys.Control)!=0;
  verify=args.Length>0&&args[0] is "--verify" or "--verify-extensions";
  var normalHome=home;
  if(verify)Origin="http://127.0.0.1:17847";
  if(verify)home=Path.Combine(Path.GetTempPath(),"ShiroIndieDiagnostics");
  report=Path.Combine(home,"diagnostics.txt");
  if(verify){Directory.CreateDirectory(home);File.WriteAllText(report,"Data "+normalHome+Environment.NewLine);}
  ApplicationConfiguration.Initialize();
  using var gate=new Mutex(true,verify?@"Local\ShiroDeskVerify17847":@"Local\ShiroDeskApp17846",out bool first);
  if(!first){if(!verify)MessageBox.Show("直播助手已打开，请在任务栏切回。");return;}
  try{
   #if PORTABLE
   if (!verify) {
    var storage = new Storage(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ShiroIndie"), home);
    var selection = storage.Choose(args.Contains("--choose-data") || (Control.ModifierKeys & Keys.Shift) != 0);
    if (selection == null) return;
    home = selection;
   }
   #endif
   Directory.CreateDirectory(home);
   string lib=Path.Combine(home,"runtime");Directory.CreateDirectory(lib);
   var dll=Path.Combine(lib,"WebView2Loader.dll");
   using(var source=Asm.GetManifestResourceStream("loader")!){
    using var data=new MemoryStream();source.CopyTo(data);
    var bytes=data.ToArray();
    if(!File.Exists(dll)||!File.ReadAllBytes(dll).AsSpan().SequenceEqual(bytes))File.WriteAllBytes(dll,bytes);
   }
   CoreWebView2Environment.SetLoaderDllFolderPath(lib);
   var builder=WebApplication.CreateSlimBuilder(new WebApplicationOptions{Args=Array.Empty<string>(),ContentRootPath=home});
   builder.Logging.ClearProviders();
   builder.WebHost.UseUrls(Origin);
   srv=builder.Build();srv.Run(Handle);
   srv.StartAsync().GetAwaiter().GetResult();
   Note("Listening "+resources.Count);
   window=new Form{Text="Shiro Studio  ·  v0.13.0",StartPosition=FormStartPosition.CenterScreen,ClientSize=new Size(1152,774),MinimumSize=new Size(800,600),BackColor=Color.FromArgb(243,245,249),Icon=Icon.ExtractAssociatedIcon(Environment.ProcessPath!)};
   var area=Screen.PrimaryScreen!.WorkingArea;
   var factor=Math.Min(window.DeviceDpi/96.0,Math.Min(area.Width*.90/1152,(area.Height-72)/774.0));
   window.ClientSize=new Size((int)(1152*factor),(int)(774*factor));
   if(verify){window.ShowInTaskbar=false;window.Opacity=0;}
   browser=new WebView2{Dock=DockStyle.Fill};
   window.Controls.Add(browser);window.Shown+=Start;
   Application.Run(window);
  }catch(Exception ex){Note(ex.ToString());if(!verify)MessageBox.Show("启动失败。请确认本机端口 17846 未被占用，数据目录可写。\n"+ex.Message,"Shiro");}
  finally{if(srv!=null){using var timeout=new CancellationTokenSource(800);try{srv.StopAsync(timeout.Token).GetAwaiter().GetResult();}catch{}}}
 }
 static async Task TestPose(HttpContext ctx){
  var req=ctx.Request;var res=ctx.Response;
  if("http://"+req.Host.Value!=Origin||req.Method!="POST"||(req.Headers.Origin.Count>0&&req.Headers.Origin!=Origin)){res.StatusCode=403;return;}
  using var reader=new StreamReader(req.Body,Encoding.UTF8);var body=await reader.ReadToEndAsync();
  if(body.Length>9000||!body.StartsWith("{")||body.Contains('\n')||body.Contains('\r')){res.StatusCode=400;return;}
  try{
   using var doc=JsonDocument.Parse(body);var root=doc.RootElement;
   if(root.GetProperty("mode").GetString() is not ("idle" or "live" or "demo")){res.StatusCode=400;return;}
   Volatile.Write(ref pose,body);res.StatusCode=204;
  }catch{res.StatusCode=400;}
 }
 static async Task Fail(HttpContext ctx,int code,string text){
  ctx.Response.StatusCode=code;ctx.Response.ContentType="text/plain; charset=utf-8";ctx.Response.Headers.CacheControl="no-store";await ctx.Response.WriteAsync(text);
 }
 static async Task Handle(HttpContext ctx){
  var req=ctx.Request;var res=ctx.Response;
  var url=req.Path.Value??"/";
  if(headless&&url=="/test-pose"){await TestPose(ctx);return;}
  if("http://"+req.Host.Value!=Origin||req.Method!="GET"||(req.Headers.Origin.Count>0 && req.Headers.Origin!=Origin)||req.Headers["Sec-Fetch-Site"]=="cross-site"){res.StatusCode=403;return;}
  res.Headers.CacheControl="no-store";
  res.Headers["X-Content-Type-Options"]="nosniff";
  res.Headers["Cross-Origin-Resource-Policy"]="same-origin";
  res.Headers["Permissions-Policy"]=url=="/"?"microphone=(self), camera=(self)":"microphone=(), camera=()";
  res.Headers["Content-Security-Policy"]=(verify?"media-src blob:; ":"")+"default-src 'self'; connect-src 'self' http://127.0.0.1:*; img-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline' blob:; worker-src 'self' blob:; style-src 'unsafe-inline' 'self'; frame-ancestors 'self'; base-uri 'none'";
  // v0.13.0: merged studio.render payload of the running extensions; the renderer polls this and
  // builds the post chain (shaders + uniforms) from it. Empty object when no extension submits one.
  if(url=="/ext-render"){res.ContentType="application/json; charset=utf-8";await res.WriteAsync(extHost?.MergedRender()??"{}");return;}
  if(url.StartsWith("/asset/")){await Asset(ctx,url);return;}
  if(url=="/motion"){
   bool preview=req.Query.ContainsKey("preview");
   if(!preview)Interlocked.Increment(ref viewers);
   res.ContentType="text/event-stream";var ct=ctx.RequestAborted;
   try{
    await res.WriteAsync("retry: 1000\n\n",ct);await res.Body.FlushAsync(ct);
    string? last=null;int hold=0;
    while(!ct.IsCancellationRequested){
     var val=Volatile.Read(ref pose);
     if(val!=null&&val!=last){await res.WriteAsync("data: "+val+"\n\n",ct);last=val;hold=0;await res.Body.FlushAsync(ct);}
     else if(++hold>=40){hold=0;await res.WriteAsync(": ok\n\n",ct);await res.Body.FlushAsync(ct);}
     await Task.Delay(20,ct);
    }
   }catch(OperationCanceledException){}catch(IOException){}finally{if(!preview)Interlocked.Decrement(ref viewers);}
   return;
  }
  if(url=="/")url="/index.html";if(url=="/obs")url="/obs.html";
  if(url=="/favicon.ico"){res.StatusCode=204;return;}
  if(url.EndsWith(".shiro")||!resources.TryGetValue(url,out var asset)){res.StatusCode=404;return;}
  res.ContentType=Path.GetExtension(url) switch {".css"=>"text/css",".html"=>"text/html; charset=utf-8",".js" or ".mjs"=>"application/javascript",".wasm"=>"application/wasm",_=>"application/octet-stream"};
  using var stream=Asm.GetManifestResourceStream(asset)!;
  res.ContentLength=stream.Length;
  await stream.CopyToAsync(res.Body,ctx.RequestAborted);
 }
 static async void Start(object? sender,EventArgs e){
  try{
   Note("Runtime " + WebPath);
   var env=await CoreWebView2Environment.CreateAsync(WebPath,Path.Combine(home,verify?"Verify":"Profile"),new CoreWebView2EnvironmentOptions("--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --force_high_performance_gpu"));
   await browser.EnsureCoreWebView2Async(env);
   var core=browser.CoreWebView2;
   Note("WebView "+env.BrowserVersionString);
   core.Settings.AreBrowserAcceleratorKeysEnabled=false;
   void Fit(){
     if(window.WindowState==FormWindowState.Minimized || browser.ClientSize.Width==0)return;
     double dpi=window.DeviceDpi/96d;
     browser.ZoomFactor=Math.Clamp(Math.Min(1,Math.Min(browser.ClientSize.Width/(dpi*1030),browser.ClientSize.Height/(dpi*728))),.48,1);
   }
   Fit();window.Resize+=(_,_)=>Fit();window.DpiChanged+=(_,_)=>Fit();
   browser.DefaultBackgroundColor=Color.FromArgb(250,249,247);
   core.Settings.AreDefaultContextMenusEnabled=false;
   core.Settings.AreDevToolsEnabled=false;
   core.Settings.IsZoomControlEnabled=false;
   core.NewWindowRequested+=(_,a)=>a.Handled=true;
   core.NavigationStarting+=(_,a)=>{if(a.Uri!=Origin+"/")a.Cancel=true;};
   core.PermissionRequested+=(_,a)=>{
    if(verify||(a.PermissionKind!=CoreWebView2PermissionKind.Camera&&a.PermissionKind!=CoreWebView2PermissionKind.Microphone)||!a.Uri.StartsWith(Origin+"/"))a.State=CoreWebView2PermissionState.Deny;
   };
   var extensions=new Shiro.Extensions.ExtensionHost(window,core,"studio",safeExtensions,verify);
   extHost=extensions;
   core.WebMessageReceived+=(_,a)=>{
    if(a.Source!=Origin+"/")return;
    var msg=a.TryGetWebMessageAsString();
    if(msg.StartsWith("ext:")){extensions.Receive(msg[4..]);return;}
    if(msg.StartsWith("desktop:")||msg.StartsWith("deskFrame:")){Desktop(msg,env);return;}
    if(msg=="drop-model"){
     if(!verify && a.AdditionalObjects is { Count:1 } items && items[0] is CoreWebView2File file){
      string path=file.Path;
      window.BeginInvoke(new Action(()=>Browse("model",path)));
     }
     return;
    }
    if(msg is "permission:videoinput" or "permission:audioinput"){
     if(verify)return;
     bool cam=msg=="permission:videoinput";
     window.BeginInvoke(new Action(async ()=>{
      string label=cam?"摄像头":"麦克风";
      var kind=cam?CoreWebView2PermissionKind.Camera:CoreWebView2PermissionKind.Microphone;
      void Result(string message){if(!browser.IsDisposed)core.PostWebMessageAsString("devices:"+message);}
      try{
       var permissions=await core.Profile.GetNonDefaultPermissionSettingsAsync();
       if(permissions.Any(p=>p.PermissionKind==kind&&p.PermissionState==CoreWebView2PermissionState.Deny&&p.PermissionOrigin.TrimEnd('/')==Origin)){
        Result(label+"权限已被拒绝，请在设备帮助中重置后重新授权。");return;
       }
       var ok=MessageBox.Show(window,"允许 Shiro 的本地页面访问"+label+"吗？\n\n这会显示可选设备，当前不会开始采集。权限保存在本机，可在「设备帮助」中重置。\n"+Origin,
         "显示"+label+"列表",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2);
       if(ok!=DialogResult.Yes){Result("已取消授权。");return;}
       await core.Profile.SetPermissionStateAsync(kind,Origin,CoreWebView2PermissionState.Allow);
       Result("已允许访问"+label+"，请重新展开列表选择设备。");
      }catch{Result("授权失败，请使用启动按钮并检查系统权限。");}
     }));return;
    }
    if(msg=="reset-input-access"){
     if(verify)return;
     window.BeginInvoke(new Action(async ()=>{
      try{
       foreach(var kind in new[]{CoreWebView2PermissionKind.Camera,CoreWebView2PermissionKind.Microphone})
        await core.Profile.SetPermissionStateAsync(kind,Origin,CoreWebView2PermissionState.Default);
       core.PostWebMessageAsString("devices:授权已重置，下次使用时请重新确认。");
      }catch{if(!browser.IsDisposed)core.PostWebMessageAsString("devices:重置失败，请重启后再试。");}
     }));return;
    }
    if(msg is "privacy:camera" or "privacy:microphone"){
     if(!verify)try{
      var uri=msg=="privacy:camera"?"ms-settings:privacy-webcam":"ms-settings:privacy-microphone";
      System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(uri){UseShellExecute=true});
     }catch{}
     return;
    }

    if(msg=="list"){ListItems();return;}
    if(msg is "model" or "folder" or "image"){window.BeginInvoke(new Action(()=>Browse(msg)));return;}
    if(msg=="copy"){try{Clipboard.SetText(Origin+"/obs");core.PostWebMessageAsString("copied");}catch{}return;}
    if(verify&&(msg.StartsWith("wearSheet:")||msg.StartsWith("wearSweep:"))&&msg.Length<16000000){
     var shotName=msg.StartsWith("wearSheet:")?"accessories.png":"wear-sweep.png";
     File.WriteAllBytes(Path.Combine(home,shotName),Convert.FromBase64String(msg[10..]));
     Note("wear sheet");return;
    }
    if(verify&&msg.StartsWith("motionClip:")&&msg.Length<48000000){
     var chunk=msg.Split(':',3);
     if(chunk.Length==3&&(chunk[1]=="mp4"||chunk[1]=="webm")){
      File.WriteAllBytes(Path.Combine(home,"motion."+chunk[1]),Convert.FromBase64String(chunk[2]));
      Note("clip "+chunk[1]);motionDone=true;
     }
     return;
    }
    if(msg.StartsWith("verify:")){Note(msg);return;}
    if(msg.Length>4800||!msg.StartsWith("{")||msg.Contains('\n')||msg.Contains('\r'))return;
    try{
     using var doc=JsonDocument.Parse(msg);
     var root=doc.RootElement;
     if(root.GetProperty("mode").GetString() is not ("idle" or "live" or "demo"))return;
     if(root.GetProperty("zoom").GetInt32() is <0 or >2||root.GetProperty("fx").GetInt32() is <0 or >128)return;
     var q=root.GetProperty("q");if(q.EnumerateObject().Any(p=>p.Value.ValueKind!=JsonValueKind.Number||p.Name.Length>16))return;
     Volatile.Write(ref pose,msg);
    }catch{}
   };
   var timer=new System.Windows.Forms.Timer{Interval=850};
   timer.Tick+=(_,_)=>{if(!browser.IsDisposed)core.PostWebMessageAsString("viewers:"+Volatile.Read(ref viewers));};
   window.FormClosing+=(_,_)=>{timer.Stop();HideDesk();};window.FormClosed+=(_,_)=>{shared?.Dispose();};timer.Start();
   core.Navigate(Origin+"/");
   if(verify){
    if(Environment.GetCommandLineArgs().Contains("--verify-extensions")){await extensions.Inspect(home);window.Close();return;}
    await Task.Delay(3950);
    Note(await core.ExecuteScriptAsync("document.body.innerText.slice(0,300)"));
    using(var f=File.Create(Path.Combine(home,"preview.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
    Note(await core.ExecuteScriptAsync("window.runDiagnostics ? (window.runDiagnostics(), 'running') : 'missing'"));
    await Task.Delay(1500);
    await core.ExecuteScriptAsync("document.getElementById('pitchTest').click()");
    foreach(var phase in new[]{"up","down","center"}){
     await Task.Delay(phase=="up"?1250:phase=="down"?2500:1750);
     Note(phase+" "+await core.ExecuteScriptAsync("document.getElementById('bars').children[3].innerText"));
     using var shot=File.Create(Path.Combine(home,phase+".png"));await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,shot);
    }
    if(Environment.GetCommandLineArgs().Contains("--motion")){
     await core.ExecuteScriptAsync("window.recordMotion();void 0");
     await Task.Delay(2300);
     using(var panel=File.Create(Path.Combine(home,"wardrobe.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,panel);
     for(int i=0;i<320&&!motionDone;i++)await Task.Delay(125);
    }
    // Round-trip through the exact same importer and HTTP asset route as an external pack.
    var tmp=Path.Combine(home,"test-"+Guid.NewGuid().ToString("N")+".shiro");
    try{
     using(var input=Asm.GetManifestResourceStream(resources["/default.shiro"])!)
     using(var file=File.Create(tmp))input.CopyTo(file);
     var testId=Import(tmp,false);
     ListItems(testId);
     await Task.Delay(1600);
     Note("Import "+await core.ExecuteScriptAsync("document.getElementById('models').value==='"+testId+"' && document.getElementById('loading').hidden"));
     Note("Import alpha "+await core.ExecuteScriptAsync("document.querySelector('iframe').contentWindow.testAlpha()"));
     await core.ExecuteScriptAsync("var sel=document.getElementById('models');sel.value='shiro';sel.dispatchEvent(new Event('change'))");
     await Task.Delay(1000);
     Note("Return "+await core.ExecuteScriptAsync("document.getElementById('models').value==='shiro' && document.getElementById('loading').hidden"));
     foreach(var name in new[]{"item.json","mesh.bin","texture.png","model.json"})File.Delete(Path.Combine(Library,testId,name));
     Directory.Delete(Path.Combine(Library,testId));
    }finally{File.Delete(tmp);}
    Note("End "+pose);
    window.Close();
   }
  }catch(Exception ex){Note(ex.ToString());if(!verify&&!window.IsDisposed)MessageBox.Show("无法初始化，请检查系统 WebView2 运行环境。\n"+ex.Message,"Shiro");window.Close();}
 }
}