using System.Runtime.InteropServices;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

static partial class Program {
 static FloatForm? popup;
 static CoreWebView2SharedBuffer? shared;
 static int ticket;
 static bool onDesk;
 const int MaxPixels=1440*1100;
 static void Tell(string text){if(!browser.IsDisposed&&!window.IsDisposed)browser.CoreWebView2.PostWebMessageAsString("desktop:"+text);}
 static void HideDesk(){
  onDesk=false;
  if(popup!=null){popup.Dispose();popup=null;}
 }
 static void Desktop(string msg,CoreWebView2Environment env){
  try{
   if(msg.StartsWith("deskFrame:")){
    var data=msg.Split(':');
    if(!onDesk||data.Length!=4||!int.TryParse(data[1],out var rev)||rev!=ticket||shared==null||popup==null)return;
    int w=int.Parse(data[2]),h=int.Parse(data[3]);
    if(w<1||w>1440||h<1||h>1100)throw new ArgumentOutOfRangeException();
    popup.Display(shared.Buffer,w,h);
    Tell("ack:"+ticket);return;
   }
   if(msg.Length>400)return;
   using var doc=JsonDocument.Parse(msg.Substring("desktop:".Length));
   var q=doc.RootElement;
   if(!q.GetProperty("on").GetBoolean()){HideDesk();Tell("off");return;}
   bool first=!onDesk;
   onDesk=true;
   popup??=new FloatForm();
   popup.Settings(q.GetProperty("top").GetBoolean(),q.GetProperty("through").GetBoolean(),q.GetProperty("reset").GetBoolean());
   if(first){
    shared??=env.CreateSharedBuffer((ulong)MaxPixels*4);
    ticket++;
    browser.CoreWebView2.PostSharedBufferToScript(shared,CoreWebView2SharedBufferAccess.ReadWrite,JsonSerializer.Serialize(new {desk=ticket}));
   }
  }catch(Exception e){Note("Desktop error "+e);HideDesk();Tell("failed");}
 }
 sealed class FloatForm:Form {
  const int Layered=0x80000,NoActivate=0x8000000,Tool=0x80,Through=0x20;
  [StructLayout(LayoutKind.Sequential,Pack=1)] struct Blend {public byte Op,Flags,Alpha,Mode;}
  [StructLayout(LayoutKind.Sequential)] struct Header {
   public uint Bytes; public int Width,Height; public ushort Planes,Bits;
   public uint Compression,Size; public int X,Y; public uint Used,Important;
  }
  [DllImport("user32.dll",SetLastError=true)] static extern bool UpdateLayeredWindow(IntPtr hwnd, IntPtr dstDc, ref Point dst, ref Size size, IntPtr srcDc, ref Point src, int key, ref Blend blend, int flags);
  [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr source);
  [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr hdc);
  [DllImport("gdi32.dll")] static extern IntPtr CreateDIBSection(IntPtr dc, ref Header info, uint flags, out IntPtr bits, IntPtr file, uint offset);
  [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc,IntPtr obj);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr obj);
  [DllImport("user32.dll",EntryPoint="GetWindowLongW")] static extern int GetStyle(IntPtr win,int index);
  [DllImport("user32.dll",EntryPoint="SetWindowLongW")] static extern int SetStyle(IntPtr win,int index,int style);
  protected override CreateParams CreateParams{get{var p=base.CreateParams;p.ExStyle|=Layered|NoActivate|Tool;return p;}}
  protected override bool ShowWithoutActivation=>true;
  IntPtr dc,bitmap,original,bits;
  int w,h; bool reset=true,drag,through;
  Point dragStart,anchorStart,anchor;
  public FloatForm(){
   FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;AutoScaleMode=AutoScaleMode.None;
   Text="Shiro Studio · 桌面角色";
   Location=new Point(-20000,-20000);Size=new Size(1,1);
   dc=CreateCompatibleDC(IntPtr.Zero);if(dc==IntPtr.Zero)throw new Exception("DC");
   MouseDown+=(_,e)=>{
    if(e.Button==MouseButtons.Right){window.WindowState=FormWindowState.Normal;window.Activate();Tell("panel");return;}
    if(e.Button!=MouseButtons.Left||through)return;
    drag=true;Capture=true;dragStart=Cursor.Position;anchorStart=anchor;
   };
   MouseMove+=(_,_)=>{
    if(!drag||through)return;
    Point p=Cursor.Position;
    anchor=new Point(anchorStart.X+p.X-dragStart.X,anchorStart.Y+p.Y-dragStart.Y);
   };
   MouseUp+=(_,_)=>{drag=false;Capture=false;};
   MouseCaptureChanged+=(_,_)=>{if(!Capture)drag=false;};
   MouseWheel+=(_,e)=>{if(!through)Tell(e.Delta>0?"up":"down");};
  }
  public void Settings(bool top,bool pass,bool reposition){
   TopMost=top;through=pass;
   if(pass){drag=false;Capture=false;}
   int style=GetStyle(Handle,-20);
   SetStyle(Handle,-20,pass?style|Through:style&~Through);
   if(reposition)reset=true;
  }
  void Free(){
   if(bitmap!=IntPtr.Zero){SelectObject(dc,original);DeleteObject(bitmap);bitmap=IntPtr.Zero;}
  }
  protected override void Dispose(bool disposing){
   if(disposing){Free();if(dc!=IntPtr.Zero){DeleteDC(dc);dc=IntPtr.Zero;}}
   base.Dispose(disposing);
  }
  public unsafe void Display(IntPtr source,int width,int height){
   bool resize=width!=w||height!=h;
   if(resize){
    Free(); w=width;h=height;
    var info=new Header{Bytes=(uint)Marshal.SizeOf<Header>(),Width=w,Height=-h,Planes=1,Bits=32};
    bitmap=CreateDIBSection(dc,ref info,0,out bits,IntPtr.Zero,0);
    if(bitmap==IntPtr.Zero||bits==IntPtr.Zero)throw new Exception("Bitmap");
    original=SelectObject(dc,bitmap);
   }
   // Canvas pixels are straight RGBA. The compositor expects premultiplied BGRA.
   byte* s=(byte*)source,d=(byte*)bits;

   for(int n=w*h;n>0;n--,s+=4,d+=4){
    uint a=s[3];
    if(a==0){*(uint*)d=0;continue;}
    if(a==255){d[0]=s[2];d[1]=s[1];d[2]=s[0];d[3]=255;continue;}
    d[0]=(byte)((s[2]*a+127)/255);d[1]=(byte)((s[1]*a+127)/255);d[2]=(byte)((s[0]*a+127)/255);d[3]=(byte)a;
   }

   var area=reset?Screen.FromControl(window).WorkingArea:Screen.FromPoint(new Point(anchor.X,anchor.Y-1)).WorkingArea;
   if(reset){anchor=new Point(area.Right-w/2-24,area.Bottom);reset=false;}
   if(resize && !drag){
    anchor.X=Math.Clamp(anchor.X,area.Left+Math.Min(w/2,area.Width/2),area.Right-Math.Min(w/2,area.Width/2));
    anchor.Y=Math.Clamp(anchor.Y,area.Top+Math.Min(h,area.Height),area.Bottom);
   }
   var dst=verify?new Point(-20000,-20000):new Point(anchor.X-w/2,anchor.Y-h);
   var size=new Size(w,h);var origin=new Point();var blend=new Blend{Alpha=255,Mode=1};
   if(!UpdateLayeredWindow(Handle,IntPtr.Zero,ref dst,ref size,dc,ref origin,0,ref blend,2))
    throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
   if(!Visible)Show();

  }
 }
}