using Shiro.Extensions;
using System.IO.Compression;
using System.Text.Json;

static void Need(bool condition){if(!condition)throw new Exception("Assertion failed");}
static JsonElement El(string json){using var d=JsonDocument.Parse(json);return d.RootElement.Clone();}
var root=Path.Combine(Path.GetTempPath(),"Shiro-API-check-"+Guid.NewGuid().ToString("N"));
Directory.CreateDirectory(root);
var files=new Registry(Path.Combine(root,"checks"));
var sibling=new Registry(files.Folder);
var m=new Manifest(1,"test.check","检查","0.0.0",["editor","studio"],["studio.read"],[new("echo","检查","editor")],frame:true);
string code="function onCommand(id,c){return {echo:c.value,managed:typeof System,dom:typeof window,net:typeof fetch,host:shiroHost}} function onFrame(p){return p}";
var zip=Path.Combine(root,"check.zip");
using(var stream=ZipFile.Open(zip,ZipArchiveMode.Create)){
 using(var f=stream.CreateEntry("shiro.json").Open())JsonSerializer.Serialize(f,m);
 using(var w=new StreamWriter(stream.CreateEntry("main.js").Open()))w.Write(code);
}
var p=Package.Read(zip);
File.Delete(zip);
files.Change(p.Id,null,_=>p);
Need(sibling.Read().Single().Value.enabled.Length==0);
files.Change(p.Id,p.digest,q=>q! with{enabled=["editor"]});
Need(sibling.Read().Single().Value.enabled.SequenceEqual(new[]{"editor"}));
sibling.Change(p.Id,p.digest,q=>q! with{enabled=[..q.enabled,"studio"]});
Need(files.Read().Single().Value.enabled.Length==2);
files.Change(p.Id,p.digest,q=>q! with{enabled=["studio"]});
Need(sibling.Read().Single().Value.enabled.SequenceEqual(new[]{"studio"}));
var next=Package.Create(m with{version="0.1.0"},code);
sibling.Change(p.Id,p.digest,_=>next);
Need(files.Read().Single().Value.enabled.Length==0);
files.Change(p.Id,next.digest,_=>null);
Need(sibling.Read().Count==0);
Console.WriteLine("OK local archive, shared registry, per-host grants, disable, update resets grants, uninstall");
foreach(var bad in new[]{m with{api=3},m with{permissions=["file"]},m with{id="../bad"},m with{frame=true,permissions=[]},m with{permissions=["studio.render"]},m with{api=1,settings=[new Setting("a","甲","toggle",El("true"))]}}){
 try{Package.Create(bad,code);throw new Exception("unexpected acceptance");}catch(InvalidDataException){}
}
// API 2: manifest settings schema, new permissions and validation.
var m2=new Manifest(2,"test.api2","二代检查","1.0.0",["studio"],["studio.read","studio.write","studio.expression","studio.render","storage"],[new("ping","检查","studio")],frame:true,settings:[
 new Setting("gain","增益","number",El("0.5"),0,1,0.1,hint:"数值提示"),
 new Setting("on","开关","toggle",El("true")),
 new Setting("mode","模式","select",El("\"a\""),options:new[]{new SettingOption("a","甲"),new SettingOption("b","乙")}),
 new Setting("note","备注","text",El("\"hi\""),maxLength:20)
]);
foreach(var bad in new[]{
 m2 with{settings=new[]{new Setting("gain","增益","number",El("5"),0,1)}},
 m2 with{settings=new[]{new Setting("a","甲","toggle",El("\"yes\""))}},
 m2 with{settings=new[]{new Setting("a","甲","select",El("\"z\""),options:new[]{new SettingOption("a","甲")})}},
 m2 with{settings=new[]{new Setting("a","甲","toggle",El("true")),new Setting("a","重复","toggle",El("true"))}},
 m2 with{settings=Enumerable.Range(0,17).Select(i=>new Setting("k"+i,"项","toggle",El("true"))).ToArray()},
 m2 with{permissions=new[]{"storage","studio.render"},hosts=new[]{"editor"},commands=new[]{new Command("e","编","editor")},frame=false},
 m2 with{permissions=new[]{"file"},hosts=new[]{"studio"}},
}){
 try{Package.Create(bad,code);throw new Exception("unexpected acceptance");}catch(InvalidDataException){}
}
var p2=Package.Create(m2,"x");
Need(Package.Effective(p2)["gain"].GetDouble()==0.5&&Package.Effective(p2)["mode"].GetString()=="a");
var changed=Package.Effective(p2);changed["gain"]=El("0.9");changed["mode"]=El("\"b\"");
files.Change(p2.Id,null,_=>p2);
files.Change(p2.Id,p2.digest,q=>q! with{settings=changed});
var reloaded=files.Read()[p2.Id];
Need(reloaded.digest==p2.digest&&Package.Effective(reloaded)["gain"].GetDouble()==0.9&&Package.Effective(reloaded)["mode"].GetString()=="b");
files.Change(p2.Id,reloaded.digest,_=>null);
Console.WriteLine("OK API 2 manifest, settings schema, settings persistence, render/storage permissions");
foreach(var path in args){
 var host=path.Contains("Editor")?"editor":"studio";
 using(var w=new ScriptWorker(p,path)){
  await w.Start(host,Package.Empty(),Package.Empty());
  var r=await w.Call(new{kind="command",id="echo",context=new{value="回声"}});
  Need(r.GetProperty("echo").GetString()=="回声"&&r.GetProperty("host").GetString()==host);
  foreach(var k in new[]{"managed","dom","net"})Need(r.GetProperty(k).GetString()=="undefined");
  for(int i=0;i<80;i++){
   var t=await w.Call(new{kind="frame",pose=new{AngleY=i},context=new{}});
   Need(t.GetProperty("AngleY").GetInt32()==i);
  }
 }
 using(var w=new ScriptWorker(Package.Create(m,"for(;;){}"),path)){
  bool failed=false;
  try{await w.Start(host,Package.Empty(),Package.Empty());}catch(Exception){failed=true;}
  Need(failed);
 }
 Console.WriteLine("OK "+host+" subprocess, Unicode, 80 roundtrips, bounded loop");
}
var studio=args.FirstOrDefault(path=>path.Contains("Studio"));
if(studio!=null){
 string code2=@"var ticks=0;
function onInit(info,ctx){return {storage:{init:true,host:info.host,gain:info.settings.gain}}}
function onCommand(id,ctx){
 if(id==='ping'){var n=(ctx.storage&&ctx.storage.pings||0)+1;return {message:'gain='+ctx.settings.gain,echo:ctx.gain,storage:{pings:n,note:ctx.settings.note}};}
 return {};
}
function onSettings(values,ctx){return {storage:{saved:values.gain}}}
function onState(st,ctx){return {storage:{last:st.mode+'|'+st.model+'|'+st.expression}}}
function onFrame(p,ctx){ticks++;return {AngleX:p.AngleX*2,expression:1}}
function onDispose(ctx){}";
 var p3=Package.Create(m2,code2);
 var settings=Package.Effective(p3);
 using(var w=new ScriptWorker(p3,studio)){
  var init=await w.Start("studio",settings,Package.Empty());
  Need(init.GetProperty("storage").GetProperty("init").GetBoolean());
  Need(init.GetProperty("storage").GetProperty("host").GetString()=="studio");
  Need(init.GetProperty("storage").GetProperty("gain").GetDouble()==0.5);
  var storage=init.GetProperty("storage");
  var r=await w.Call(new{kind="command",id="ping",context=new{settings,storage,gain="读值"}});
  Need(r.GetProperty("echo").GetString()=="读值"&&r.GetProperty("message").GetString()=="gain=0.5");
  Need(r.GetProperty("storage").GetProperty("pings").GetInt32()==1);
  var saved=await w.Call(new{kind="settings",values=new{gain=0.8},context=new{settings,storage}});
  Need(saved.GetProperty("storage").GetProperty("saved").GetDouble()==0.8);
  var st=await w.Call(new{kind="state",state=new{mode="live",model="shiro",expression=2},context=new{settings,storage}});
  Need(st.GetProperty("storage").GetProperty("last").GetString()=="live|shiro|2");
  var f=await w.Call(new{kind="frame",pose=new{AngleX=20},context=new{settings,storage}});
  Need(f.GetProperty("AngleX").GetInt32()==40&&f.GetProperty("expression").GetInt32()==1);
  var f2=await w.Call(new{kind="frame",pose=new{AngleX=25},context=new{settings,storage}});
  Need(f2.GetProperty("AngleX").GetInt32()==50);
 }
 Console.WriteLine("OK API 2 worker init/settings/state/frame-expression/storage");
}
