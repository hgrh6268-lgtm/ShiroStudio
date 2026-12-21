#if PORTABLE
using System.Drawing;
using System.Windows.Forms;

internal sealed class Storage(string root, string beside)
{
    internal string Local => Path.Combine(root, "Data");
    internal string Beside => beside;
    string Preference => Path.Combine(root, "location.txt");
    static readonly string[] Folders = { "Library", @"Profile\EBWebView\Default\Local Storage" };

    internal string? Remembered()
    {
        if (!File.Exists(Preference)) return null;
        try {
            var choice = File.ReadAllText(Preference);
            var path = choice == "local" ? Local :
                choice.Equals("beside\n" + beside, StringComparison.OrdinalIgnoreCase) ? beside : null;
            // A moved executable or missing data directory needs fresh consent.
            return Directory.Exists(path) ? path : null;
        } catch (IOException) { return null; }
          catch (UnauthorizedAccessException) { return null; }
    }

    internal bool CanCopy => !Directory.Exists(Local) && !File.Exists(Local)
        && Folders.Any(name => Directory.Exists(Path.Combine(beside, name)));

    static void CheckPath(string path)
    {
        if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new IOException("为避免复制到其他位置，不能自动复制带有目录联接或符号链接的数据。");
    }

    static void CopyFolder(string source, string target)
    {
        Directory.CreateDirectory(target);
        foreach (var entry in new DirectoryInfo(source).EnumerateFileSystemInfos()) {
            CheckPath(entry.FullName);
            string dest = Path.Combine(target, entry.Name);
            if (entry is DirectoryInfo) CopyFolder(entry.FullName, dest);
            else File.Copy(entry.FullName, dest);
        }
    }

    void CopyPrevious()
    {
        if (!CanCopy) throw new IOException("原目录或目标目录已变化，请重新选择。");
        CheckPath(beside);
        Directory.CreateDirectory(root);
        var staging = Path.Combine(root, "import-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(staging);
        try {
            foreach (string folder in Folders) {
                string source = beside;
                foreach (string name in folder.Split('\\')) {
                    source = Path.Combine(source, name);
                    if (!Directory.Exists(source)) break;
                    CheckPath(source);
                }
                if (Directory.Exists(source)) CopyFolder(source, Path.Combine(staging, folder));
            }
            Directory.Move(staging, Local);
        } catch {
            try { if (Directory.Exists(staging)) Directory.Delete(staging, true); } catch { }
            throw;
        }
    }

    internal string Commit(bool useLocal, bool copy, bool remember)
    {
        var path = useLocal ? Local : beside;
        if (useLocal && copy) CopyPrevious();
        else Directory.CreateDirectory(path);
        if (remember) {
            Directory.CreateDirectory(root);
            var tmp = Preference + "." + Guid.NewGuid().ToString("N");
            try {
                File.WriteAllText(tmp, useLocal ? "local" : "beside\n" + beside);
                File.Move(tmp, Preference, true);
            } finally { if (File.Exists(tmp)) File.Delete(tmp); }
        } else if (File.Exists(Preference)) File.Delete(Preference);
        return path;
    }

    internal string? Choose(bool force)
    {
        string? saved = Remembered();
        if (!force && saved != null) return saved;
        using var dialog = new StorageDialog(this, saved);
        return dialog.ShowDialog() == DialogResult.OK ? dialog.Selected : null;
    }
}

internal sealed class StorageDialog : Form
{
    internal string? Selected { get; private set; }
    internal readonly RadioButton local = new(), portable = new();
    internal readonly CheckBox copy = new(), remember = new();
    internal readonly Button start = new(), cancel = new();
    readonly Color hint = Color.FromArgb(86, 100, 124);

    public StorageDialog(Storage store, string? saved)
    {
        SuspendLayout();
        AutoScaleDimensions = new SizeF(96, 96);
        AutoScaleMode = AutoScaleMode.Dpi;
        Text = "Shiro 独立引擎  ·  数据位置";
        Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = MinimizeBox = false;
        BackColor = Color.White;
        ForeColor = Color.FromArgb(40, 52, 78);
        Font = new Font("Microsoft YaHei UI", 10);
        ClientSize = new Size(564, 366);
        Label Caption(string value, int x, int y, int height) {
            var label = new Label { Text = value, AutoEllipsis = true, UseMnemonic = false,
                ForeColor = hint, Bounds = new Rectangle(x, y, 538-x, height) };
            Controls.Add(label);
            return label;
        }
        void Place(Control control, string title, int y) {
            control.Text = title;
            control.Bounds = new Rectangle(26, y, 514, 27);
            Controls.Add(control);
        }
        var heading = Caption("把数据保存在哪里？", 24, 20, 36);
        heading.Font = new Font(Font.FontFamily, 15, FontStyle.Bold);
        heading.ForeColor = ForeColor;
        Caption("这里会保存设置、导入的模型、自定义背景和运行缓存。", 26, 61, 26);
        Place(local, "本机用户目录（推荐）  ·  移动程序后仍可使用", 94);
        Caption(store.Local, 47, 123, 25);
        Place(portable, "随程序保存  ·  在 EXE 旁使用 ShiroIndieData 文件夹", 156);
        Caption(store.Beside, 47, 185, 25);
        var canCopy = store.CanCopy;
        Place(copy, "复制程序旁边的设置、模型和背景，保留原件", 218);
        copy.Checked = canCopy;
        var note = Caption("", 26, 221, 27);
        void RefreshChoice() {
            copy.Visible = canCopy && local.Checked;
            note.Visible = !canCopy || !local.Checked;
            var exists = Directory.Exists(local.Checked ? store.Local : store.Beside);
            note.Text = exists ? "将使用已有数据。切换位置不会合并或删除其他目录。" :
                local.Checked ? "确认后创建本机数据目录，桌面不会多出文件夹。" :
                "确认后将在程序旁创建文件夹，移动时请把它一起带走。";
        }
        local.CheckedChanged += (_,_) => RefreshChoice();
        if (saved == store.Beside) portable.Checked = true;
        else local.Checked = true;
        RefreshChoice();
        Place(remember, "记住选择（按住 Shift 启动可重新选择）", 254);
        remember.Checked = true;
        cancel.Text = "取消";
        cancel.Bounds = new Rectangle(324, 305, 88, 39);
        cancel.DialogResult = DialogResult.Cancel;
        cancel.FlatStyle = FlatStyle.Flat;
        cancel.FlatAppearance.BorderColor = Color.FromArgb(209, 216, 227);
        start.Text = "确认并启动";
        start.Bounds = new Rectangle(424, 305, 114, 39);
        start.BackColor = Color.FromArgb(55, 73, 110);
        start.ForeColor = Color.White;
        start.FlatStyle = FlatStyle.Flat;
        start.FlatAppearance.BorderSize = 0;
        Controls.AddRange(new Control[]{ cancel, start });
        AcceptButton = start;
        CancelButton = cancel;
        start.Click += (_,_) => {
            try {
                UseWaitCursor = true;
                Selected = store.Commit(local.Checked, local.Checked && canCopy && copy.Checked, remember.Checked);
                DialogResult = DialogResult.OK;
            } catch (Exception e) {
                MessageBox.Show(this, "无法保存到此位置，请检查可写权限和可用空间。\n" + e.Message,
                    "Shiro Studio", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            } finally { UseWaitCursor = false; }
        };
        ResumeLayout(true);
    }
}
#endif