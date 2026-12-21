using System.Text.Json;
static partial class Editor {
    static string DraftFolder=>Path.Combine(tests?Tests:Root,"Drafts");
    static string? currentDraft, pendingDraft;
    static DateTime draftStamp;
    static bool allowClose,started;
    static string Friendly(string path){
        string s=Path.GetFileNameWithoutExtension(path);
        return s.Length>33&&s[32]=='_'?s[33..]:s;
    }
    static IEnumerable<string> DraftList(){
        Directory.CreateDirectory(DraftFolder);
        return Directory.EnumerateFiles(DraftFolder,"*.shiroproj")
          .Where(f=>Path.GetFileName(f).Length>33 && Guid.TryParseExact(Path.GetFileName(f)[..32],"N",out _))
          .OrderByDescending(File.GetLastWriteTimeUtc);
    }
    static void Recent(){
        Send(new{type="recents",items=DraftList().Take(30).Select(f=>new{
            key=Path.GetFileName(f)[..32],name=Friendly(f),date=File.GetLastWriteTime(f).ToString("MM/dd  HH:mm")
        }).ToArray()});
    }
    static void AssignDraft(string? path){
        currentDraft=path;draftStamp=path==null?DateTime.MinValue:File.GetLastWriteTimeUtc(path);
    }
    static string DraftPath(string name){
        string safe=new string(name.Where(c=>!Path.GetInvalidFileNameChars().Contains(c)).Take(56).ToArray()).Trim(' ','.');
        if(safe.Length==0)safe="未命名工程";
        return Path.Combine(DraftFolder,Guid.NewGuid().ToString("N")+"_"+safe+".shiroproj");
    }
    static async Task Autosave(JsonElement m){
        var revision=m.GetProperty("revision").GetInt32();
        try{
            Directory.CreateDirectory(DraftFolder);
            var title=m.GetProperty("title").GetString()??"新角色";
            string dest=currentDraft??DraftPath(title);
            DateTime stamp=draftStamp;
            if(File.Exists(dest)&&File.GetLastWriteTimeUtc(dest)!=stamp)dest=DraftPath(title+" · 恢复副本");
            byte[][] bytes=m.GetProperty("data").Deserialize<byte[][]>()!;
            await Task.Run(()=>{
                if(File.Exists(dest)){
                    string backup=dest+".bak";
                    File.Copy(dest,backup,true);
                }
                Save(dest,bytes);
            });
            AssignDraft(dest);
            Send(new{type="autosaved",revision,at=DateTime.Now.ToString("HH:mm:ss")});
        }catch(Exception ex){Send(new{type="draftError",revision,message=ex.Message});}
    }
    static void FinishClose(object? sender,FormClosingEventArgs a){
        if(automated||allowClose||!started)return;
        a.Cancel=true;
        if(!busy)Send(new{type="closing"});
    }
}