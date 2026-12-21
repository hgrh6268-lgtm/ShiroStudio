using System.Text.Json;
using System.IO.Compression;

using Microsoft.AspNetCore.Http;

using System.Text.RegularExpressions;
using System.Drawing.Imaging;

static partial class Program {
 static string Library => Path.Combine(home,verify?"Checks":"Library");
 class Item { public string id {get;set;}="";public string label {get;set;}=""; public string kind {get;set;}=""; }
 static readonly Regex SafeId=new Regex("^[0-9a-f]{32}$");
 static readonly Regex SafeAsset=new Regex(@"^(model\.json|mesh\.bin|texture\.png|image\.png)$");
 static readonly Lazy<Dictionary<string,byte[]>> DefaultModel=new(()=>Embedded("/default.shiro"));
 static readonly Lazy<Dictionary<string,byte[]>> StandardModel=new(()=>Embedded("/standard.shiro"));
 static Dictionary<string,byte[]> Embedded(string path){
  using var stream=Asm!.GetManifestResourceStream(resources![path])!;
  using var buffer=new MemoryStream();
  stream.CopyTo(buffer);buffer.Position=0;
  return ReadModel(buffer);
 }
 static Dictionary<string,byte[]> ReadModel(Stream file){
  using var zip=new ZipArchive(file,ZipArchiveMode.Read,true);
  Check(zip.Entries.Count==3,"需要包含三个文件的 .shiro 角色包。");
  byte[] ReadEntry(string name,int limit){
   var e=zip.GetEntry(name);
   Check(e!=null && e.Length>0 && e.Length<=limit*1024L*1024,"角色包缺少 "+name+" 或文件过大。");
   var b=new byte[checked((int)e!.Length)];
   using var stream=e.Open();
   stream.ReadExactly(b);
   Check(stream.ReadByte()==-1,"数据长度不一致。");
   return b;
  }
  var spec=ReadEntry("model.json",4);
  using var doc=JsonDocument.Parse(spec);
  var root=doc.RootElement;
  Check(root.GetProperty("format").GetString()=="shiro"&&root.GetProperty("version").GetInt32()==1,"暂时只支持 Shiro v1。");
  Check(root.GetProperty("layers").GetArrayLength() is >0 and <=1024,"部件数超出范围。");
  if(root.TryGetProperty("expressions",out var expressions))Check(expressions.GetArrayLength()<=128,"表情数量过多。");
  byte[] mesh=ReadEntry("mesh.bin",32),tex=ReadEntry("texture.png",64);
  Check(mesh.Length%4==0,"网格长度有误。");
  using(var src=new MemoryStream(tex))
  using(var im=Image.FromStream(src)){
   Check(im.RawFormat.Guid==ImageFormat.Png.Guid && im.Width<=8192 && im.Height<=8192,"贴图需为不超过 8192 × 8192 的 PNG。");
  }
  return new(){{"model.json",spec},{"mesh.bin",mesh},{"texture.png",tex}};
 }
 static void Reply(object obj){if(!browser.IsDisposed)browser.CoreWebView2.PostWebMessageAsString("library:"+JsonSerializer.Serialize(obj));}
 static void ListItems(string? select=null){
  var list=new List<Item>(); Directory.CreateDirectory(Library);
  foreach(var folder in Directory.GetDirectories(Library).OrderByDescending(d=>Directory.GetCreationTimeUtc(d))){
   try{
    var id=Path.GetFileName(folder);if(!SafeId.IsMatch(id))continue;
    var it=JsonSerializer.Deserialize<Item>(File.ReadAllText(Path.Combine(folder,"item.json")));
    if(it!=null && it.id==id)list.Add(it);
   }catch{}
  }
  Reply(new{list,select});
 }
 static async Task Asset(HttpContext ctx,string url){
  var p=url.Split('/');
  if(p.Length!=4||(p[2]!="shiro"&&!SafeId.IsMatch(p[2]))||!SafeAsset.IsMatch(p[3])){ctx.Response.StatusCode=404;return;}
  if(p[2]=="shiro"){
   var source=ctx.Request.Query.ContainsKey("standard")?StandardModel:DefaultModel;
   if(!source.Value.TryGetValue(p[3],out var data)){ctx.Response.StatusCode=404;return;}
   ctx.Response.ContentType=p[3]=="texture.png"?"image/png":p[3]=="model.json"?"application/json":"application/octet-stream";
   await ctx.Response.Body.WriteAsync(data,ctx.RequestAborted);
   return;
  }
  var f=Path.Combine(Library,p[2],p[3]);
  if(!File.Exists(f)){ctx.Response.StatusCode=404;return;}
  ctx.Response.ContentType=p[3].EndsWith(".png")?"image/png":p[3].EndsWith(".json")?"application/json":"application/octet-stream";
  await ctx.Response.SendFileAsync(f,ctx.RequestAborted);
 }
 static void Check(bool ok,string text){if(!ok)throw new InvalidDataException(text);}
 static string Import(string path,bool background){
  Directory.CreateDirectory(Library);
  string id=Guid.NewGuid().ToString("N"),folder=Path.Combine(Library,id);
  void Write(string name,byte[] data){Directory.CreateDirectory(folder);File.WriteAllBytes(Path.Combine(folder,name),data);}
  string label=Path.GetFileNameWithoutExtension(path);
  if(background){
   Check(new FileInfo(path).Length<40*1024*1024,"图片超过 40 MB。请缩小后再导入。");
   using var picture=Image.FromFile(path);
   Check((long)picture.Width*picture.Height<60000000,"图片尺寸过大，请使用小于 6000 万像素的图片。");
   if(picture.PropertyIdList.Contains(274)){
    var rotation=picture.GetPropertyItem(274)?.Value?[0];
    picture.RotateFlip(rotation switch{6=>RotateFlipType.Rotate90FlipNone,3=>RotateFlipType.Rotate180FlipNone,8=>RotateFlipType.Rotate270FlipNone,_=>RotateFlipType.RotateNoneFlipNone});
   }
   double scale=Math.Min(1,3840d/Math.Max(picture.Width,picture.Height));
   using var resized=new Bitmap(Math.Max(1,(int)(picture.Width*scale)),Math.Max(1,(int)(picture.Height*scale)));
   using(var g=Graphics.FromImage(resized)){g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;g.DrawImage(picture,0,0,resized.Width,resized.Height);}
   using var buf=new MemoryStream(); resized.Save(buf,ImageFormat.Png); Write("image.png",buf.ToArray());
  }else{
   Check(path.EndsWith(".shiro",StringComparison.OrdinalIgnoreCase),"请选择 .shiro 文件。");
   using var stream=File.OpenRead(path);
   Check(stream.Length<110*1024*1024,"模型包过大。");
   var model=ReadModel(stream);
   foreach(var item in model)Write(item.Key,item.Value);
  }
  var meta=new Item{id=id,label=label,kind=background?"bg":"model"};
  Write("item.json",JsonSerializer.SerializeToUtf8Bytes(meta));return id;
 }
 static bool importing=false;
 static async void Browse(string action,string? dropped=null){
  if(importing)return; importing=true;
  try{
   string path;bool bg=action=="image";
   if(dropped!=null){
    Check(!bg&&Path.GetExtension(dropped).Equals(".shiro",StringComparison.OrdinalIgnoreCase),"请拖入一个 .shiro 文件。");
    path=dropped;
   }else if(action=="folder"){
    using var picker=new FolderBrowserDialog{Description="请选择包含 .shiro 的角色目录",UseDescriptionForTitle=true};
    if(picker.ShowDialog(window)!=DialogResult.OK){Reply(new{cancel=true});return;}
    string[] list=Directory.GetFiles(picker.SelectedPath,"*.shiro");
    Check(list.Length==1,"文件夹中应有一个 .shiro，也可以直接选择模型文件。"); path=list[0];
   }else{
    using var picker=new OpenFileDialog{Filter=bg?"背景图片|*.png;*.jpg;*.jpeg;*.bmp":"Shiro 角色包|*.shiro",Title=bg?"选择背景图片":"导入 Shiro 模型",CheckFileExists=true,RestoreDirectory=true};
    if(picker.ShowDialog(window)!=DialogResult.OK){Reply(new{cancel=true});return;}path=picker.FileName;
   }
   var id=await Task.Run(()=>Import(path,bg));ListItems(id);
  }catch(Exception e){Reply(new{error=e is InvalidDataException?e.Message:"无法读取所选文件，请检查格式和文件完整性。"});}
  finally{importing=false;}
 }
}