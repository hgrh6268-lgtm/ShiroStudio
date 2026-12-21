using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using System.Security.Cryptography;

namespace Shiro.Extensions;

internal record Command(string id,string title,string host);
internal record Manifest(int api,string id,string name,string version,string[] hosts,string[] permissions,Command[] commands,string description="",bool frame=false);
internal record Package(Manifest manifest,string source,string[] enabled,string digest) {
    public string Id=>manifest.id;
    public bool Has(string permission)=>manifest.permissions.Contains(permission);
    public static readonly JsonSerializerOptions Options=new(){
        UnmappedMemberHandling=JsonUnmappedMemberHandling.Disallow,IgnoreReadOnlyProperties=true,MaxDepth=20
    };
    static string Hash(Manifest m,string source)=>Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new{m,source},Options)));
    static void Check(bool yes,string why){if(!yes)throw new InvalidDataException(why);}
    public static bool SafeId(string? s)=>s!=null&&Regex.IsMatch(s,@"\A[a-z][a-z0-9_-]*(?:\.[a-z0-9_-]+)*\z",RegexOptions.NonBacktracking)&&s.Length<=64;
    static bool Text(string? s,int max)=>s!=null&&s.Length<=max&&!s.Any(c=>char.IsControl(c)||char.GetUnicodeCategory(c)==System.Globalization.UnicodeCategory.Format);
    public static Package Create(Manifest m,string source){
        Check(m.api==1,"仅支持扩展 API 1。");
        Check(SafeId(m.id)&&Text(m.name,60)&&!string.IsNullOrWhiteSpace(m.name)&&Text(m.description,300),"扩展 ID、名称或简介不符合规范。");
        Check(m.version!=null&&m.version.Length<=36&&Regex.IsMatch(m.version,@"\A[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?\z"),"版本号应为 x.y.z。");
        Check(m.hosts is {Length:1 or 2}&&m.hosts.All(x=>x is "studio" or "editor")&&m.hosts.Distinct().Count()==m.hosts.Length,"请声明支持的程序。");
        Check(m.permissions is {Length:<=5}&&m.permissions.All(x=>x is "editor.read" or "editor.actions" or "studio.read" or "studio.write" or "studio.expression")&&m.permissions.Distinct().Count()==m.permissions.Length,"包含未开放或重复的权限。");
        foreach(var p in m.permissions)Check(m.hosts.Contains(p.Split('.')[0]),"权限和目标程序不匹配。");
        Check(!m.frame||m.permissions.Contains("studio.read"),"实时回调需要 studio.read 权限。");
        Check(!m.permissions.Contains("studio.write")||m.frame,"studio.write 需要启用实时回调。");
        Check(m.commands is {Length:<=24}&&m.commands.All(x=>SafeId(x.id)&&Text(x.title,44)&&!string.IsNullOrWhiteSpace(x.title)&&m.hosts.Contains(x.host))&&m.commands.Select(c=>c.id).Distinct().Count()==m.commands.Length,"命令名称、编号或目标有误。");
        foreach(var host in m.hosts)Check(host=="studio"&&m.frame||m.commands.Any(x=>x.host==host),"每个目标必须声明命令或实时回调。");
        Check(!string.IsNullOrWhiteSpace(source)&&Encoding.UTF8.GetByteCount(source)<=262144,"main.js 为空或超过 256 KiB。");
        return new(m,source,[],Hash(m,source));
    }
    static string ReadFile(Stream s,int limit){
        var b=new byte[limit+1];
        int n=s.ReadAtLeast(b,b.Length,false);
        Check(n<=limit,"扩展文件超过大小限制。");
        return new UTF8Encoding(false,true).GetString(b,0,n).TrimStart('\uFEFF');
    }
    public static Package Read(string file){
        string json,code;
        if(Path.GetFileName(file).Equals("shiro.json",StringComparison.OrdinalIgnoreCase)){
            string entry=Path.Combine(Path.GetDirectoryName(file)!,"main.js");
            Check(!File.GetAttributes(file).HasFlag(FileAttributes.ReparsePoint)&&!File.GetAttributes(entry).HasFlag(FileAttributes.ReparsePoint),"请使用普通文件。");
            using var a=File.OpenRead(file);using var b=File.OpenRead(entry);
            json=ReadFile(a,32768);code=ReadFile(b,262144);
        }else{
            using var src=File.OpenRead(file);
            Check(src.Length<=524288,"插件包应小于 512 KiB。");
            using var zip=new ZipArchive(src,ZipArchiveMode.Read);
            Check(zip.Entries.Count==2&&zip.GetEntry("shiro.json")!=null&&zip.GetEntry("main.js")!=null,"请将 shiro.json 和 main.js 两个文件直接打包到 ZIP 根目录。");
            using(var a=zip.GetEntry("shiro.json")!.Open())json=ReadFile(a,32768);
            using(var b=zip.GetEntry("main.js")!.Open())code=ReadFile(b,262144);
        }
        return Create(JsonSerializer.Deserialize<Manifest>(json,Options)!,code);
    }
    public static Package Load(string file){
        using var s=File.OpenRead(file);
        Check(s.Length<2200000,"扩展记录异常。");
        var p=JsonSerializer.Deserialize<Package>(s,Options)!;
        Check(Create(p.manifest,p.source).digest==p.digest&&p.enabled.All(p.manifest.hosts.Contains),"扩展记录不完整，请重新安装。");
        return p;
    }
}
internal sealed class Registry(string folder) {
    public readonly string Folder=folder;
    public List<string> Problems=new();
    string FileOf(string id)=>Package.SafeId(id)?Path.Combine(Folder,"pkg-"+id+".json"):throw new InvalidDataException("无效 ID。");
    public IEnumerable<string> Files()=>Directory.Exists(Folder)?Directory.EnumerateFiles(Folder,"pkg-*.json").Order(StringComparer.Ordinal):[];
    public string Stamp()=>string.Join(' ',Files().Select(f=>new FileInfo(f)).Select(i=>$"{i.Name}/{i.LastWriteTimeUtc.Ticks}/{i.Length}"));
    public Dictionary<string,Package> Read(){
        Problems.Clear();var dict=new Dictionary<string,Package>();
        foreach(var file in Files()){
            try{
                var p=Package.Load(file);
                if(file!=FileOf(p.Id))throw new InvalidDataException();
                dict.Add(p.Id,p);
            }catch{Problems.Add(Path.GetFileName(file)+" 已跳过，请移走损坏记录后重新安装。");}
        }
        return dict;
    }
    public void Change(string id,string? previous,Func<Package?,Package?> mutate){
        Directory.CreateDirectory(Folder);
        using var gate=new FileStream(Path.Combine(Folder,".lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None,1,FileOptions.DeleteOnClose);
        string path=FileOf(id);
        Package? prior=null;
        if(File.Exists(path)){
            try{prior=Package.Load(path);}catch when(previous==null){throw new InvalidDataException("存在损坏记录，请先从扩展目录移走对应文件。");}
        }
        if(prior?.digest!=previous)throw new InvalidDataException("扩展已在另一程序中变更，请刷新后再试。");
        var next=mutate(prior);
        if(next==null){File.Delete(path);return;}
        var temp=Path.Combine(Folder,Guid.NewGuid().ToString("N")+".tmp");
        try{
            using(var f=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                JsonSerializer.Serialize(f,next,Package.Options);f.Flush(true);
            }
            Package.Load(temp);
            File.Move(temp,path,true);
        }finally{if(File.Exists(temp))File.Delete(temp);}
    }
}
