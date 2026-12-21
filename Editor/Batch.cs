using System.Text.Json;
using System.IO.Compression;
static partial class Editor {
    static string? jobPath,outputDir;
    static bool automated=>tests||jobPath!=null;
    static JsonElement job;
    static void PrepareBatch(){
        Check(new FileInfo(jobPath!).Length<2*1048576,"任务不能超过 2 MiB");
        string folder=Path.GetDirectoryName(jobPath!)!;
        string target=Path.Combine(folder,Path.GetFileNameWithoutExtension(jobPath!)+".out");
        Check(!Directory.Exists(target)&&!File.Exists(target),"输出已存在");
        Directory.CreateDirectory(target);outputDir=target;
        job=JsonSerializer.Deserialize<JsonElement>(File.ReadAllText(jobPath!));
    }
    static void RunBatch(string? action,JsonElement m){
        var folder=outputDir!;
        if(action=="init"){
            string name=job.GetProperty("input").GetString()??"";
            Check(!string.IsNullOrWhiteSpace(name)&&Path.GetFileName(name)==name&&!name.Contains(':'),"输入应为任务旁的文件名");
            var ext=Path.GetExtension(name).ToLowerInvariant();
            Check(ext is ".psd" or ".shiro" or ".shiroproj" or ".zip","仅支持 PSD、PNG 图层 ZIP、Shiro 工程与角色包");
            string file=Path.Combine(Path.GetDirectoryName(jobPath!)!,name);
            Check((File.GetAttributes(file)&FileAttributes.ReparsePoint)==0,"输入不能为链接");
            using var stream=File.OpenRead(file);
            Check(stream.Length<=160*1048576,"输入超过 160 MiB");
            byte[][] data;string[]? labels=null;
            if(ext==".psd"){data=[new byte[(int)stream.Length]];stream.ReadExactly(data[0]);}
            else if(ext==".zip"){
                using var zip=new ZipArchive(stream,ZipArchiveMode.Read,true);
                Check(zip.Entries.Count is >0 and <=256 && zip.Entries.Sum(e=>e.Length)<=160*1048576,"PNG 包过大");
                labels=zip.Entries.Select(e=>e.Name).ToArray();
                Check(labels.Distinct(StringComparer.OrdinalIgnoreCase).Count()==labels.Length,"图层文件名不能重复");
                data=new byte[labels.Length][];
                for(int i=0;i<labels.Length;i++){
                    var e=zip.Entries[i];
                    Check(e.Name==e.FullName&&e.Name.EndsWith(".png",StringComparison.OrdinalIgnoreCase)&&e.Length>0,"ZIP 根目录仅允许 PNG 图层");
                    data[i]=new byte[(int)e.Length];using var src=e.Open();src.ReadExactly(data[i]);
                    Check(src.ReadByte()==-1,"PNG 长度异常");
                }
            }
            else data=Load(stream);
            Send(new{type="batch",job,data,ext,labels});
        }
        if(action=="batchFail")throw new InvalidOperationException(m.GetProperty("message").GetString());
        if(action=="batchDone"){
            Save(Path.Combine(folder,"model.shiroproj"),m.GetProperty("project").Deserialize<byte[][]>()!);
            Save(Path.Combine(folder,"model.shiro"),m.GetProperty("runtime").Deserialize<byte[][]>()!);
            File.WriteAllBytes(Path.Combine(folder,"poses.png"),m.GetProperty("sheet").GetBytesFromBase64());
            File.WriteAllText(Path.Combine(folder,"report.json"),m.GetProperty("report").GetRawText());
            win.Close();
        }
    }
}