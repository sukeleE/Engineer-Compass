using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;
using System.Windows.Forms;

[assembly: AssemblyTitle("Engineer-Compass 桌面端")]
[assembly: AssemblyDescription("Engineer-Compass 完整桌面客户端")]
[assembly: AssemblyProduct("Engineer-Compass")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace EngineerCompass.Launcher
{
    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            string baseDirectory = AppDomain.CurrentDomain.BaseDirectory;
            string runtimeDirectory = Path.Combine(baseDirectory, "runtime");
            string runtimePath = Path.Combine(runtimeDirectory, "EngineerCompass.Runtime.exe");

            if (!File.Exists(runtimePath))
            {
                MessageBox.Show(
                    "桌面运行文件缺失，请重新解压完整安装包。\r\n\r\n缺少：" + runtimePath,
                    "Engineer-Compass",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return;
            }

            try
            {
                ProcessStartInfo startInfo = new ProcessStartInfo
                {
                    FileName = runtimePath,
                    Arguments = BuildArguments(args),
                    WorkingDirectory = runtimeDirectory,
                    UseShellExecute = false
                };
                Process.Start(startInfo);
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "桌面端启动失败：\r\n" + ex.Message,
                    "Engineer-Compass",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
            }
        }

        private static string BuildArguments(string[] args)
        {
            StringBuilder builder = new StringBuilder("--no-sandbox");
            if (args == null) return builder.ToString();
            foreach (string argument in args)
            {
                builder.Append(' ');
                builder.Append('"');
                builder.Append(argument.Replace("\\", "\\\\").Replace("\"", "\\\""));
                builder.Append('"');
            }
            return builder.ToString();
        }
    }
}
