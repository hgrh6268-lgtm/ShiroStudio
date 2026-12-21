using Shiro.Extensions;
using System.IO.Compression;
using System.Text.Json;

static void Need(bool condition){if(!condition)throw new Exception("Assertion failed");}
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
Directory.Delete(files.Folder);Directory.Delete(root);
Console.WriteLine("OK local archive, shared registry, per-host grants, disable, update resets grants, uninstall");
foreach(var bad in new[]{m with{api=2},m with{permissions=["file"]},m with{id="../bad"},m with{frame=true,permissions=[]}}){
 try{Package.Create(bad,code);throw new Exception("unexpected acceptance");}catch(InvalidDataException){}
}
Console.WriteLine("OK rejected wrong API, unknown permissions, invalid ID and missing permission");
foreach(var path in args){
 var host=path.Contains("Editor")?"editor":"studio";
 using(var w=new ScriptWorker(p,path)){
  await w.Start(host);
  var r=await w.Call(new{kind="command",id="echo",context=new{value="回声"}});
  Need(r.GetProperty("echo").GetString()=="回声"&&r.GetProperty("host").GetString()==host);
  foreach(var k in new[]{"managed","dom","net"})Need(r.GetProperty(k).GetString()=="undefined");
  for(int i=0;i<80;i++){
   var t=await w.Call(new{kind="frame",pose=new{AngleY=i}});
   Need(t.GetProperty("AngleY").GetInt32()==i);
  }
 }
 using(var w=new ScriptWorker(Package.Create(m,"for(;;){}"),path)){
  bool failed=false;
  try{await w.Start(host);}catch(Exception){failed=true;}
  Need(failed);
 }
 Console.WriteLine("OK "+host+" subprocess, Unicode, 80 roundtrips, bounded loop");
}
