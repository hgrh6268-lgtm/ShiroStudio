using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using System.Security.Cryptography;

namespace Shiro.Extensions;

internal record Command(string id,string title,string host);
internal record SettingOption(string value,string label);
internal record Setting(string key,string title,string type,JsonElement? @default=null,double? min=null,double? max=null,double? step=null,SettingOption[]? options=null,int? maxLength=null,string? hint=null,
    // The new UI-only fields must not appear in the digest hash when unset, otherwise records
    // written by older versions would stop matching Create()'s re-serialisation.
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] string? group=null,
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] string? unit=null,
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] bool? advanced=null);
// API 2 UI customization: extensions with studio.ui may add top-bar buttons and rearrange,
// rename or hide existing ones. The "openExtensions" button is intentionally never patchable
// so an extension cannot hide the management entry point.
internal record UiButton(string id,string label,string command,
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] string? title=null,
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] string? after=null,
    // v0.13.0: optional settings-driven behaviour. Each field names one of this extension's settings:
    // showSetting (toggle) hides the button when false, labelSetting (text, <=14 chars) overrides the label,
    // afterSetting (select of goBg/openExtensions) moves the button. Settings stay editable in the plugin card.
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] string? showSetting=null,
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] string? labelSetting=null,
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] string? afterSetting=null);
internal record UiPatch(
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] string[]? hide=null,
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] Dictionary<string,string>? rename=null,
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] string[]? order=null,
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] UiButton[]? buttons=null);
internal record Manifest(int api,string id,string name,string version,string[] hosts,string[] permissions,Command[] commands,string description="",bool frame=false,Setting[]? settings=null,
    [property: JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] UiPatch? ui=null);
internal record Package(Manifest manifest,string source,string[] enabled,string digest,Dictionary<string,JsonElement>? settings=null) {
    public string Id=>manifest.id;
    public bool Has(string permission)=>manifest.permissions.Contains(permission);
    public static readonly JsonSerializerOptions Options=new(){
        UnmappedMemberHandling=JsonUnmappedMemberHandling.Disallow,IgnoreReadOnlyProperties=true,MaxDepth=20,DefaultIgnoreCondition=JsonIgnoreCondition.WhenWritingNull
    };
    // Anonymous types are read-only, so Options (IgnoreReadOnlyProperties) would hash "{}" for every package.
    static string Hash(Manifest m,string source)=>Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new{m,source})));
    // v0.1.1 wrote the constant digest above into existing records; keep accepting those records.
    static readonly string LegacyDigest=Convert.ToHexString(SHA256.HashData("{}"u8));
    static void Check(bool yes,string why){if(!yes)throw new InvalidDataException(why);}
    public static bool SafeId(string? s)=>s!=null&&Regex.IsMatch(s,@"\A[a-z][a-z0-9_-]*(?:\.[a-z0-9_-]+)*\z",RegexOptions.NonBacktracking)&&s.Length<=64;
    static bool Text(string? s,int max)=>s!=null&&s.Length<=max&&!s.Any(c=>char.IsControl(c)||char.GetUnicodeCategory(c)==System.Globalization.UnicodeCategory.Format);
    static bool Finite(JsonElement e)=>e.ValueKind==JsonValueKind.Number&&e.TryGetDouble(out var x)&&double.IsFinite(x);
    static bool Plain(JsonElement e,int max)=>e.ValueKind==JsonValueKind.String&&e.GetString() is { } s&&Text(s,max);
    public static JsonElement Empty(){using var d=JsonDocument.Parse("{}");return d.RootElement.Clone();}
    public static Dictionary<string,JsonElement> Effective(Manifest m,Dictionary<string,JsonElement>? raw){
        var d=new Dictionary<string,JsonElement>();
        foreach(var s in m.settings??[])d[s.key]=raw!=null&&raw.TryGetValue(s.key,out var v)&&ValidValue(s,v)?v:s.@default!.Value;
        return d;
    }
    public static Dictionary<string,JsonElement> Effective(Package p)=>Effective(p.manifest,p.settings);
    public static bool ValidValue(Setting s,JsonElement v){
        switch(s.type){
            case "toggle":return v.ValueKind is JsonValueKind.True or JsonValueKind.False;
            case "number":
                if(!Finite(v))return false;
                double x=v.GetDouble();
                return s.min is double lo&&s.max is double hi&&x>=lo&&x<=hi;
            case "select":return v.ValueKind==JsonValueKind.String&&s.options!=null&&s.options.Any(o=>o.value==v.GetString());
            case "text":return Plain(v,s.maxLength??80);
            default:return false;
        }
    }
    static void CheckSetting(Setting s){
        Check(s!=null&&s.key!=null&&Regex.IsMatch(s.key,@"\A[a-zA-Z][a-zA-Z0-9_]{0,31}\z",RegexOptions.NonBacktracking),"设置项 key 无效。");
        Check(Text(s.title,40)&&!string.IsNullOrWhiteSpace(s.title),"设置项标题无效。");
        Check(s.hint==null||Text(s.hint,120),"设置项提示过长。");
        Check(s.group==null||(Text(s.group,24)&&!string.IsNullOrWhiteSpace(s.group)),"设置项分组无效。");
        Check(s.unit==null||(Text(s.unit,8)&&!string.IsNullOrWhiteSpace(s.unit)),"设置项单位无效。");
        Check(s.@default.HasValue,"设置项缺少默认值。");
        switch(s.type){
            case "toggle":
                Check(s.@default.Value.ValueKind is JsonValueKind.True or JsonValueKind.False,"开关默认值应为布尔值。");break;
            case "number":{
                Check(s.min is double lo&&s.max is double hi&&double.IsFinite(lo)&&double.IsFinite(hi)&&lo<hi,"数值范围无效。");
                Check(s.step==null||(double.IsFinite(s.step.Value)&&s.step.Value>0),"数值步长无效。");
                Check(Finite(s.@default.Value),"数值默认值无效。");
                double d=s.@default.Value.GetDouble();
                Check(d>=s.min!.Value&&d<=s.max!.Value,"数值默认值超出范围。");
                break;}
            case "select":
                Check(s.options is {Length:>=1 and <=12},"选项数量无效。");
                Check(s.options.All(o=>o!=null&&o.value!=null&&Regex.IsMatch(o.value,@"\A[a-zA-Z0-9_.-]{1,40}\z",RegexOptions.NonBacktracking)&&Text(o.label,40)&&!string.IsNullOrWhiteSpace(o.label))&&s.options.Select(o=>o.value).Distinct().Count()==s.options.Length,"选项内容无效。");
                Check(s.@default!.Value.ValueKind==JsonValueKind.String&&s.options.Any(o=>o.value==s.@default.Value.GetString()),"下拉默认值无效。");
                break;
            case "text":
                Check(s.maxLength is >=1 and <=200,"文本长度无效。");
                Check(Plain(s.@default!.Value,s.maxLength!.Value),"文本默认值无效。");
                break;
            default:Check(false,"未知设置项类型。");break;
        }
    }
    public static Package Create(Manifest m,string source){
        Check(m!=null&&m.api is 1 or 2,"仅支持扩展 API 1 或 2。");
        Check(SafeId(m.id)&&Text(m.name,60)&&!string.IsNullOrWhiteSpace(m.name)&&Text(m.description,300),"扩展 ID、名称或简介不符合规范。");
        Check(m.version!=null&&m.version.Length<=36&&Regex.IsMatch(m.version,@"\A[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?\z"),"版本号应为 x.y.z。");
        Check(m.hosts is {Length:1 or 2}&&m.hosts.All(x=>x is "studio" or "editor")&&m.hosts.Distinct().Count()==m.hosts.Length,"请声明支持的程序。");
        var allowed=m.api==1?new[]{"editor.read","editor.actions","studio.read","studio.write","studio.expression"}:new[]{"editor.read","editor.actions","studio.read","studio.write","studio.expression","studio.render","studio.ui","storage"};
        Check(m.permissions is {Length:<=8}&&m.permissions.All(x=>allowed.Contains(x))&&m.permissions.Distinct().Count()==m.permissions.Length,"包含未开放或重复的权限。");
        foreach(var p in m.permissions.Where(x=>x.Contains('.')))Check(m.hosts.Contains(p.Split('.')[0]),"权限和目标程序不匹配。");
        Check(m.commands is {Length:<=24}&&m.commands.All(x=>x!=null&&SafeId(x.id)&&Text(x.title,44)&&!string.IsNullOrWhiteSpace(x.title)&&x.host!=null&&m.hosts.Contains(x.host))&&m.commands.Select(c=>c.id).Distinct().Count()==m.commands.Length,"命令名称、编号或目标有误。");
        Check(!m.frame||m.permissions.Contains("studio.read"),"实时回调需要 studio.read 权限。");
        Check(!m.permissions.Contains("studio.write")||m.frame,"studio.write 需要启用实时回调。");
        Check(!m.permissions.Contains("studio.render")||(m.hosts.Contains("studio")&&m.commands.Any(c=>c.host=="studio")),"studio.render 需要 studio 命令。");
        foreach(var host in m.hosts)Check(host=="studio"&&m.frame||m.commands.Any(x=>x.host==host),"每个目标必须声明命令或实时回调。");
        if(m.api==1)Check(m.settings==null,"API 1 不支持设置项。");
        else if(m.settings!=null){
            Check(m.settings.Length<=16&&m.settings.All(x=>x!=null),"设置项过多。");
            foreach(var s in m.settings)CheckSetting(s);
            Check(m.settings.Select(s=>s.key).Distinct(StringComparer.Ordinal).Count()==m.settings.Length,"设置项 key 重复。");
        }
        if(m.ui!=null){
            Check(m.api==2&&m.hosts.Contains("studio")&&m.permissions.Contains("studio.ui"),"界面定制需要 studio.ui 权限。");
            var u=m.ui;
            // v0.13.0: the built-in 画面增强 button is gone; only the remaining top-bar buttons are patchable.
            string[] top={"openExtensions","goBg"};
            Check(u.hide==null||(u.hide.Length<=3&&u.hide.All(x=>x!=null&&top.Contains(x)&&x!="openExtensions")&&u.hide.Distinct().Count()==u.hide.Length),"隐藏按钮不在允许范围内。");
            Check(u.rename==null||(u.rename.Count<=3&&u.rename.All(kv=>top.Contains(kv.Key)&&kv.Key!="openExtensions"&&Text(kv.Value,24)&&!string.IsNullOrWhiteSpace(kv.Value))),"按钮改名无效。");
            Check(u.order==null||(u.order.Length<=top.Length&&u.order.All(x=>x!=null&&top.Contains(x))&&u.order.Distinct().Count()==u.order.Length),"按钮排序无效。");
            Check(u.buttons==null||(u.buttons.Length<=4&&u.buttons.All(b=>b!=null&&SafeId(b.id)&&Text(b.label,14)&&!string.IsNullOrWhiteSpace(b.label)&&(b.title==null||Text(b.title,80))&&(b.after==null||top.Contains(b.after))&&m.commands.Any(c=>c.host=="studio"&&c.id==b.command))),"新增按钮定义无效。");
            foreach(var b in u.buttons??[]){
                Setting? Find(string? key)=>key==null?null:m.settings?.FirstOrDefault(s=>s.key==key);
                if(b.showSetting!=null)Check(Find(b.showSetting) is {type:"toggle"},"按钮显示开关必须引用一个 toggle 设置项。");
                if(b.labelSetting!=null)Check(Find(b.labelSetting) is {type:"text",maxLength:<=14},"按钮文案必须引用一个最多 14 字的 text 设置项。");
                if(b.afterSetting!=null)Check(Find(b.afterSetting) is {type:"select",options:not null} pos&&pos.options.All(o=>o.value is "goBg" or "openExtensions"),"按钮位置只能引用取值为 goBg 或 openExtensions 的 select 设置项。");
            }
        }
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
        Check(s.Length<2400000,"扩展记录异常。");
        var p=JsonSerializer.Deserialize<Package>(s,Options)!;
        Check(p!=null&&(Create(p.manifest,p.source).digest==p.digest||p.digest==LegacyDigest)&&p.enabled!=null&&p.enabled.All(p.manifest.hosts.Contains),"扩展记录不完整，请重新安装。");
        if(p.settings!=null)Check(p.manifest.settings!=null&&p.settings.All(kv=>p.manifest.settings.Any(s=>s.key==kv.Key&&ValidValue(s,kv.Value))),"扩展设置记录无效。");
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
